// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { newProject, uid, type ProjectState } from "../../domain/model";
import { createTemperatureData, TEMPERATURE_ITEM_ID } from "./calculations";
import { TemperatureEditor } from "./TemperatureEditor";
import { readTemperaturePdf } from "./pdf-import";

vi.mock("./pdf-import", () => ({ readTemperaturePdf: vi.fn() }));
afterEach(cleanup);

function Harness() {
  const [project, setProject] = useState<ProjectState>(() => {
    const initial = newProject();
    initial.groupsByTestItem[TEMPERATURE_ITEM_ID] = [{ id: uid(), name: "Test Run 1", sortOrder: 0, rows: [], temperature: createTemperatureData() }];
    return initial;
  });
  const group = project.groupsByTestItem[TEMPERATURE_ITEM_ID][0];
  return <>
    <TemperatureEditor project={project} group={group} activeItemId={TEMPERATURE_ITEM_ID} update={setProject} />
    <output data-testid="stored-points">{JSON.stringify(group.temperature?.points.map(({ name, kind, limitC }) => ({ name, kind, limitC })))}</output>
    <output data-testid="stored-temperature">{JSON.stringify(group.temperature)}</output>
  </>;
}

describe("TemperatureEditor category paste", () => {
  it("pastes component and accessible points separately without losing the first category", async () => {
    render(<Harness />);

    fireEvent.click(screen.getByRole("button", { name: "貼上元件點位與限制值" }));
    expect(screen.getByRole("dialog", { name: "元件點位與限制值貼上" })).toBeTruthy();
    fireEvent.change(screen.getByRole("textbox", { name: "元件點位與限制值資料" }), { target: { value: "Part A\t105\nPart B\t110" } });
    fireEvent.click(screen.getByRole("button", { name: "套用元件點位" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "貼上可碰觸點位與限制值" }));
    expect(screen.getByRole("dialog", { name: "可碰觸點位與限制值貼上" })).toBeTruthy();
    fireEvent.change(screen.getByRole("textbox", { name: "可碰觸點位與限制值資料" }), { target: { value: "Cover\t60\nHandle\t65" } });
    fireEvent.click(screen.getByRole("button", { name: "套用可碰觸點位" }));
    expect(screen.queryByRole("dialog")).toBeNull();

    const expected = [
      { name: "Part A", kind: "component", limitC: "105" },
      { name: "Part B", kind: "component", limitC: "110" },
      { name: "Tamb（元件）", kind: "ambient", limitC: "" },
      { name: "Cover", kind: "accessible", limitC: "60" },
      { name: "Handle", kind: "accessible", limitC: "65" },
      { name: "Tamb（可碰觸）", kind: "ambient", limitC: "" },
    ];
    await waitFor(() => expect(JSON.parse(screen.getByTestId("stored-points").textContent ?? "[]")).toEqual(expected));
    fireEvent.click(screen.getByRole("button", { name: "貼上元件點位與限制值" }));
    fireEvent.change(screen.getByRole("textbox", { name: "元件點位與限制值資料" }), { target: { value: "Bad\tinvalid" } });
    fireEvent.click(screen.getByRole("button", { name: "套用元件點位" }));
    expect(screen.getByRole("alert").textContent).toContain("資料未變更");
    expect(screen.getByRole("dialog", { name: "元件點位與限制值貼上" })).toBeTruthy();
    expect(JSON.parse(screen.getByTestId("stored-points").textContent ?? "[]")).toEqual(expected);
    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("TemperatureEditor PDF storage", () => {
  it("retains mapped B values only and preserves valid data after a failed reimport", async () => {
    vi.mocked(readTemperaturePdf).mockResolvedValueOnce({ channels: ["CH0001", "CH0002", "CH0003"], values: { CH0001: "40.1", CH0002: "33.3", CH0003: "23.8" }, pageNumber: 1, sha256: "sample-hash", byteLength: 100 });
    const { container } = render(<Harness />);
    fireEvent.change(screen.getByRole("textbox", { name: "客戶定義 Tma" }), { target: { value: "35" } });
    fireEvent.click(screen.getByRole("button", { name: "貼上元件點位與限制值" }));
    fireEvent.change(screen.getByRole("textbox", { name: "元件點位與限制值資料" }), { target: { value: "Part A\t105" } });
    fireEvent.click(screen.getByRole("button", { name: "套用元件點位" }));
    fireEvent.click(screen.getByRole("button", { name: "匯入 PDF" }));
    const file = new File(["%PDF- temporary full file"], "sample.pdf", { type: "application/pdf" });
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
    fireEvent.change(input, { target: { files: [file] } });
    await screen.findByRole("button", { name: "確認配對並更新此 condition" });
    const mapping = screen.getByRole("region", { name: "PDF 通道配對" }).querySelector("select")!;
    fireEvent.change(mapping, { target: { value: "CH0001" } });
    fireEvent.click(screen.getByRole("button", { name: "確認配對並更新此 condition" }));
    await waitFor(() => expect(screen.getByTestId("stored-temperature").textContent).toContain('"rawC":"40.1"'));
    const stored = screen.getByTestId("stored-temperature").textContent ?? "";
    expect(stored).toContain('"rawC":"40.1"');
    expect(stored).toContain('"actualAmbientC":"23.8"');
    expect(stored).not.toContain("33.3");
    expect(stored).not.toContain("temporary full file");
    expect(stored).not.toContain("base64");

    vi.mocked(readTemperaturePdf).mockRejectedValueOnce(new Error("無效 PDF"));
    fireEvent.click(screen.getByRole("button", { name: "重新匯入" }));
    fireEvent.change(input, { target: { files: [file] } });
    await screen.findByRole("alert");
    expect(screen.getByTestId("stored-temperature").textContent).toBe(stored);
  });
});
