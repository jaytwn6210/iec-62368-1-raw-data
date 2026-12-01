// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { newProject, uid, type ProjectState } from "../../domain/model";
import { createTemperatureData, TEMPERATURE_ITEM_ID } from "./calculations";
import { TemperatureEditor } from "./TemperatureEditor";
import { readTemperaturePdf } from "./pdf-import";

vi.mock("./pdf-import", () => ({ readTemperaturePdf: vi.fn() }));
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

function Harness() {
  const [project, setProject] = useState<ProjectState>(() => {
    const initial = newProject();
    initial.groupsByTestItem[TEMPERATURE_ITEM_ID] = [{ id: uid(), name: "Test Run 1", sortOrder: 0, rows: [], temperature: createTemperatureData() }];
    return initial;
  });
  const group = project.groupsByTestItem[TEMPERATURE_ITEM_ID][0];
  return <>
    <TemperatureEditor project={project} group={group} activeItemId={TEMPERATURE_ITEM_ID} update={setProject} />
    <output data-testid="stored-points">{JSON.stringify(group.temperature?.points.map(({ name, kind, channel, limitC }) => ({ name, kind, channel, limitC })))}</output>
    <output data-testid="stored-temperature">{JSON.stringify(group.temperature)}</output>
  </>;
}

function points() {
  return JSON.parse(screen.getByTestId("stored-points").textContent ?? "[]") as Array<{ name: string; kind: string; channel: string; limitC: string }>;
}

function paste(target: HTMLElement, text: string) {
  fireEvent.paste(target, { clipboardData: { getData: () => text } });
}

describe("TemperatureEditor table input", () => {
  it("pastes component and accessible point tables in their rows without losing the other category", () => {
    render(<Harness />);
    expect(screen.queryByRole("button", { name: "貼上元件點位與限制值" })).toBeNull();
    paste(screen.getByDisplayValue("Tamb（元件）"), "Part A\t105\nPart B\t110");
    paste(screen.getByDisplayValue("Tamb（可碰觸）"), "Cover\t60\nHandle\t65");
    expect(points().map(({ name, kind, limitC }) => ({ name, kind, limitC }))).toEqual([
      { name: "Part A", kind: "component", limitC: "105" },
      { name: "Part B", kind: "component", limitC: "110" },
      { name: "Tamb（元件）", kind: "ambient", limitC: "" },
      { name: "Cover", kind: "accessible", limitC: "60" },
      { name: "Handle", kind: "accessible", limitC: "65" },
      { name: "Tamb（可碰觸）", kind: "ambient", limitC: "" },
    ]);
    paste(screen.getByDisplayValue("Part A"), "Bad\tinvalid");
    expect(screen.getByRole("alert").textContent).toContain("資料未變更");
    expect(points()[0].name).toBe("Part A");
  });

  it("inserts a point before any row within its component or accessible section", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "在第 1 列上方插入點位" }));
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "第 1 列點位名稱" }));
    fireEvent.change(screen.getByRole("textbox", { name: "第 1 列點位名稱" }), { target: { value: "Part A" } });
    fireEvent.click(screen.getByRole("button", { name: "在第 2 列上方插入點位" }));
    fireEvent.change(screen.getByRole("textbox", { name: "第 2 列點位名稱" }), { target: { value: "Part C" } });
    fireEvent.click(screen.getByRole("button", { name: "在第 2 列上方插入點位" }));
    fireEvent.change(screen.getByRole("textbox", { name: "第 2 列點位名稱" }), { target: { value: "Part B" } });
    fireEvent.click(screen.getByRole("button", { name: "在第 5 列上方插入點位" }));
    expect(points().map(({ name }) => name)).toEqual(["Part A", "Part B", "Part C", "Tamb（元件）", "", "Tamb（可碰觸）"]);
    expect(points()[4].kind).toBe("accessible");
  });
});

describe("TemperatureEditor PDF import", () => {
  it("shows B values immediately in table rows and preserves them after a failed reimport", async () => {
    vi.mocked(readTemperaturePdf).mockResolvedValueOnce({ channels: ["CH0001", "CH0002", "CH0003"], values: { CH0001: "40.1", CH0002: "33.3", CH0003: "23.8" }, pageNumber: 1, sha256: "sample-hash", byteLength: 100 });
    const { container } = render(<Harness />);
    const file = new File(["%PDF- temporary full file"], "sample.pdf", { type: "application/pdf" });
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
    fireEvent.click(screen.getByRole("button", { name: "匯入 PDF" }));
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => expect(points().map(({ channel }) => channel)).toEqual(["CH0001", "CH0002", "CH0003", "CH0003"]));
    expect(screen.queryByRole("button", { name: "確認配對並更新此 condition" })).toBeNull();
    expect(screen.getByText("40.1")).toBeTruthy();
    expect(screen.getByText("33.3")).toBeTruthy();
    const stored = screen.getByTestId("stored-temperature").textContent ?? "";
    expect(stored).toContain('"actualAmbientC":"23.8"');
    expect(stored).not.toContain("temporary full file");
    expect(stored).not.toContain("base64");

    vi.spyOn(window, "confirm").mockReturnValue(true);
    fireEvent.change(screen.getByRole("combobox", { name: "第 2 列類別" }), { target: { value: "accessible" } });
    paste(screen.getByRole("textbox", { name: "第 1 列點位名稱" }), "Part A\t105");
    paste(screen.getByDisplayValue("Tamb（可碰觸）"), "Cover\t60");
    expect(points().map(({ name, channel }) => [name, channel])).toEqual([
      ["Part A", "CH0001"], ["Tamb（元件）", "CH0003"], ["Cover", "CH0002"], ["Tamb（可碰觸）", "CH0003"],
    ]);
    fireEvent.change(screen.getByRole("textbox", { name: "客戶定義 Tma" }), { target: { value: "35" } });
    expect(screen.getByTestId("stored-temperature").textContent).toContain('"shiftedC":"51.3"');

    vi.mocked(readTemperaturePdf).mockRejectedValueOnce(new Error("無效 PDF"));
    const beforeFailure = screen.getByTestId("stored-temperature").textContent;
    fireEvent.click(screen.getByRole("button", { name: "重新匯入" }));
    fireEvent.change(input, { target: { files: [file] } });
    await screen.findByRole("alert");
    expect(screen.getByTestId("stored-temperature").textContent).toBe(beforeFailure);
  });
});
