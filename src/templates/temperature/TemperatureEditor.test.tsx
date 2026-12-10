// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { newProject, uid, type ProjectState } from "../../domain/model";
import { createTemperatureCondition, createTemperatureData, TEMPERATURE_ITEM_ID } from "./calculations";
import { TemperatureEditor } from "./TemperatureEditor";
import { readTemperaturePdf } from "./pdf-import";

vi.mock("./pdf-import", () => ({ readTemperaturePdf: vi.fn() }));
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

function Harness({ initialConditions = 1, legacyNames = false }: { initialConditions?: number; legacyNames?: boolean }) {
  const [project, setProject] = useState<ProjectState>(() => {
    const initial = newProject();
    const temperature = createTemperatureData();
    temperature.conditions = Array.from({ length: initialConditions }, (_, index) => ({ ...createTemperatureCondition(index + 1), name: legacyNames ? `Condition ${index + 1}` : "" }));
    initial.groupsByTestItem[TEMPERATURE_ITEM_ID] = [{ id: uid(), name: "Test Run 1", sortOrder: 0, rows: [], temperature }];
    return initial;
  });
  const group = project.groupsByTestItem[TEMPERATURE_ITEM_ID][0];
  return <>
    <TemperatureEditor project={project} selectedEditions={project.selectedEditions} group={group} activeItemId={TEMPERATURE_ITEM_ID} update={setProject} />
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
  it("marks the run name, Tma and condition name as empty only until entered", () => {
    render(<Harness />);
    const fields = [
      screen.getByRole("combobox", { name: "測試名稱" }),
      screen.getByRole("textbox", { name: "客戶定義 Tma" }),
      screen.getByRole("textbox", { name: "第 1 組測試條件名稱" }),
    ];
    expect(fields.map((field) => field.getAttribute("data-entry-empty"))).toEqual(["true", "true", "true"]);
    fireEvent.change(fields[0], { target: { value: "B.4 - Single Fault condition" } });
    fireEvent.change(fields[1], { target: { value: "35" } });
    fireEvent.change(fields[2], { target: { value: "Normal" } });
    expect(fields.map((field) => field.getAttribute("data-entry-empty"))).toEqual(["false", "false", "false"]);
    fireEvent.change(fields[2], { target: { value: "" } });
    expect(fields[2].getAttribute("data-entry-empty")).toBe("true");
  });

  it("keeps up to eight conditions on one equal-width row without visible ordinal labels", () => {
    const { container } = render(<Harness />);
    const add = screen.getByRole("button", { name: "新增 condition" });
    for (let index = 1; index < 8; index += 1) fireEvent.click(add);
    expect(container.querySelectorAll(".temp-condition")).toHaveLength(8);
    expect(container.querySelector<HTMLElement>(".temp-conditions")?.style.gridTemplateColumns).toBe("repeat(8, minmax(0, 1fr))");
    expect(add).toHaveProperty("disabled", true);
    expect(screen.getAllByPlaceholderText("未命名條件")).toHaveLength(8);
    fireEvent.change(screen.getByRole("textbox", { name: "第 1 組測試條件名稱" }), { target: { value: "Heating 180 V" } });
    expect(container.querySelector(".temp-grid-head")?.textContent).toContain("Heating 180 V");
  });

  it("preserves existing cases with more than eight conditions without showing generated names", () => {
    const { container } = render(<Harness initialConditions={9} legacyNames />);
    expect(container.querySelectorAll(".temp-condition")).toHaveLength(9);
    expect(container.querySelector<HTMLElement>(".temp-conditions")?.style.minWidth).toBe("1098px");
    expect(screen.getByRole("button", { name: "新增 condition" })).toHaveProperty("disabled", true);
    expect(screen.getByRole("textbox", { name: "第 1 組測試條件名稱" })).toHaveProperty("value", "");
    expect(container.querySelector(".temp-conditions")?.textContent).not.toContain("Condition 1");
    expect(screen.getByTestId("stored-temperature").textContent).toContain('"name":"Condition 1"');
  });

  it("pastes multi-column names and limits downward from the chosen fields", () => {
    render(<Harness />);
    expect(screen.queryByRole("button", { name: "貼上元件點位與限制值" })).toBeNull();
    expect(screen.queryByDisplayValue("Tamb（元件）")).toBeNull();
    expect(screen.queryByDisplayValue("Tamb（可碰觸）")).toBeNull();
    paste(screen.getByRole("textbox", { name: "第 1 列點位名稱" }), "Part A\tPart B\nPart C\tPart D");
    paste(screen.getByRole("textbox", { name: "第 1 列限制值" }), "105\t110\n115\t120");
    fireEvent.change(screen.getByRole("combobox", { name: "第 3 列類別" }), { target: { value: "accessible" } });
    paste(screen.getByRole("textbox", { name: "第 3 列點位名稱" }), "Cover\tHandle");
    paste(screen.getByRole("textbox", { name: "第 3 列限制值" }), "60\t65");
    expect(points().map(({ name, kind, limitC }) => ({ name, kind, limitC }))).toEqual([
      { name: "Part A", kind: "component", limitC: "105" },
      { name: "Part B", kind: "component", limitC: "110" },
      { name: "Cover", kind: "accessible", limitC: "60" },
      { name: "Handle", kind: "accessible", limitC: "65" },
    ]);
    paste(screen.getByRole("textbox", { name: "第 3 列點位名稱" }), "Middle\tNext");
    expect(points().slice(0, 4).map(({ name }) => name)).toEqual(["Part A", "Part B", "Middle", "Next"]);
    paste(screen.getByRole("textbox", { name: "第 1 列限制值" }), "70\tSee note");
    expect(points().slice(0, 2).map(({ limitC }) => limitC)).toEqual(["70", "See note"]);
    fireEvent.change(screen.getByRole("textbox", { name: "第 2 列限制值" }), { target: { value: "依客戶規範" } });
    expect(points()[1].limitC).toBe("依客戶規範");
  });

  it("inserts a point before any row within its component or accessible section", () => {
    render(<Harness />);
    expect(points()).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "在第 1 列上方插入點位" }));
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "第 1 列點位名稱" }));
    fireEvent.change(screen.getByRole("textbox", { name: "第 1 列點位名稱" }), { target: { value: "Part A" } });
    fireEvent.click(screen.getByRole("button", { name: "在第 2 列上方插入點位" }));
    fireEvent.change(screen.getByRole("textbox", { name: "第 2 列點位名稱" }), { target: { value: "Part B" } });
    fireEvent.change(screen.getByRole("combobox", { name: "第 2 列類別" }), { target: { value: "accessible" } });
    fireEvent.click(screen.getByRole("button", { name: "在第 3 列上方插入點位" }));
    expect(points().map(({ name, kind }) => [name, kind])).toEqual([["Part A", "component"], ["Part B", "accessible"], ["", "accessible"], ["", "accessible"]]);
  });

  it("can recreate the first point after the last row is removed", () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "刪除 未命名點位" }));
    expect(points()).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "新增第一個點位" }));
    expect(points()).toMatchObject([{ name: "", kind: "component" }]);
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "第 1 列點位名稱" }));
  });

  it("accepts Word paste in newly inserted name and limit fields", () => {
    render(<Harness />);
    paste(screen.getByRole("textbox", { name: "第 1 列點位名稱" }), "Part A\tPart C");
    paste(screen.getByRole("textbox", { name: "第 1 列限制值" }), "105\t115");
    fireEvent.click(screen.getByRole("button", { name: "在第 2 列上方插入點位" }));
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "第 2 列點位名稱" }));
    paste(screen.getByRole("textbox", { name: "第 2 列點位名稱" }), "Part B\tPart D");
    paste(screen.getByRole("textbox", { name: "第 2 列限制值" }), "110\t120");
    expect(points().slice(0, 3).map(({ name, limitC }) => [name, limitC])).toEqual([
      ["Part A", "105"], ["Part B", "110"], ["Part D", "120"],
    ]);
    fireEvent.change(screen.getByRole("combobox", { name: "第 3 列類別" }), { target: { value: "accessible" } });
    fireEvent.click(screen.getByRole("button", { name: "在第 3 列上方插入點位" }));
    paste(screen.getByRole("textbox", { name: "第 3 列點位名稱" }), "Cover\n");
    paste(screen.getByRole("textbox", { name: "第 3 列限制值" }), "60\n");
    expect(points()[2]).toMatchObject({ name: "Cover", kind: "accessible", limitC: "60" });
  });
});

describe("TemperatureEditor PDF import", () => {
  it("prefills the condition from the PDF filename and preserves a manual rename on reimport", async () => {
    const parsed = { channels: ["CH0001", "CH0002"], values: { CH0001: "40.1", CH0002: "23.8" }, pageNumber: 1, sha256: "sample-hash", byteLength: 100 };
    vi.mocked(readTemperaturePdf).mockResolvedValue(parsed);
    const { container } = render(<Harness />);
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
    const conditionName = screen.getByRole("textbox", { name: "第 1 組測試條件名稱" });
    const tma = screen.getByRole("textbox", { name: "客戶定義 Tma" });
    fireEvent.change(tma, { target: { value: "35" } });
    const importFile = (name: string) => {
      fireEvent.click(screen.getByRole("button", { name: `${input.files?.length ? "重新匯入" : "匯入"} PDF：第 1 組` }));
      fireEvent.change(input, { target: { files: [new File(["%PDF- sample"], name, { type: "application/pdf" })] } });
    };
    importFile("Heating 180 V.pdf");
    await waitFor(() => expect(conditionName).toHaveProperty("value", "Heating 180 V"));
    expect(screen.getByTestId("stored-temperature").textContent).toContain('"fileName":"Heating 180 V.pdf"');
    expect(tma).toHaveProperty("value", "35");
    expect(screen.getByTestId("stored-temperature").textContent).toContain('"tmaC":"35"');

    fireEvent.click(screen.getByRole("button", { name: "重新匯入 PDF：第 1 組" }));
    fireEvent.change(input, { target: { files: [new File(["%PDF- sample"], "Heating 240 V.pdf", { type: "application/pdf" })] } });
    await waitFor(() => expect(conditionName).toHaveProperty("value", "Heating 240 V"));
    expect(tma).toHaveProperty("value", "35");

    fireEvent.change(conditionName, { target: { value: "Customer override" } });
    fireEvent.click(screen.getByRole("button", { name: "重新匯入 PDF：第 1 組" }));
    fireEvent.change(input, { target: { files: [new File(["%PDF- sample"], "Heating 264 V.pdf", { type: "application/pdf" })] } });
    await waitFor(() => expect(screen.getByTestId("stored-temperature").textContent).toContain('"fileName":"Heating 264 V.pdf"'));
    expect(conditionName).toHaveProperty("value", "Customer override");
    expect(tma).toHaveProperty("value", "35");
  });

  it("auto-maps existing points without a confirmation panel and allows immediate channel adjustment", async () => {
    vi.mocked(readTemperaturePdf).mockResolvedValueOnce({ channels: ["CH0001", "CH0002", "CH0003", "CH0004"], values: { CH0001: "40.1", CH0002: "41.2", CH0003: "42.3", CH0004: "23.8" }, pageNumber: 1, sha256: "sample-hash", byteLength: 120 });
    const { container } = render(<Harness />);
    paste(screen.getByRole("textbox", { name: "第 1 列點位名稱" }), "Part A\tPart B");
    const file = new File(["%PDF- temporary full file"], "sample.pdf", { type: "application/pdf" });
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
    fireEvent.click(screen.getByRole("button", { name: "匯入 PDF：第 1 組" }));
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => expect(points().map(({ channel }) => channel)).toEqual(["CH0001", "CH0002"]));
    expect(screen.queryByRole("heading", { name: "確認 PDF 通道配對" })).toBeNull();
    expect(screen.getByTestId("stored-temperature").textContent).toContain('"actualAmbientC":"23.8"');
    fireEvent.click(screen.getByText("進階"));
    fireEvent.change(screen.getByRole("combobox", { name: "第 1 組第 1 列通道" }), { target: { value: "CH0002" } });
    expect(points().map(({ channel }) => channel)).toEqual(["CH0002", "CH0003"]);
    expect(screen.getByTestId("stored-temperature").textContent).toContain('"rawC":"42.3"');
    const valid = screen.getByTestId("stored-temperature").textContent;
    vi.mocked(readTemperaturePdf).mockResolvedValueOnce({ channels: ["CH0001", "CH0004"], values: { CH0001: "55", CH0004: "24" }, pageNumber: 1, sha256: "short-hash", byteLength: 80 });
    fireEvent.click(screen.getByRole("button", { name: "重新匯入 PDF：第 1 組" }));
    fireEvent.change(input, { target: { files: [file] } });
    await screen.findByRole("alert");
    expect(screen.getByTestId("stored-temperature").textContent).toBe(valid);
  });

  it("shows B values immediately in table rows and preserves them after a failed reimport", async () => {
    vi.mocked(readTemperaturePdf).mockResolvedValueOnce({ channels: ["CH0001", "CH0002", "CH0003"], values: { CH0001: "40.1", CH0002: "33.3", CH0003: "23.8" }, pageNumber: 1, sha256: "sample-hash", byteLength: 100 });
    const { container } = render(<Harness />);
    const file = new File(["%PDF- temporary full file"], "sample.pdf", { type: "application/pdf" });
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
    fireEvent.click(screen.getByRole("button", { name: "匯入 PDF：第 1 組" }));
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => expect(points().map(({ channel }) => channel)).toEqual(["CH0001", "CH0002"]));
    expect(screen.queryByRole("button", { name: "確認配對並更新此 condition" })).toBeNull();
    expect(screen.getByText("40.1")).toBeTruthy();
    expect(screen.getByText("33.3")).toBeTruthy();
    const stored = screen.getByTestId("stored-temperature").textContent ?? "";
    expect(stored).toContain('"actualAmbientC":"23.8"');
    expect(stored).not.toContain("temporary full file");
    expect(stored).not.toContain("base64");

    fireEvent.change(screen.getByRole("combobox", { name: "第 2 列類別" }), { target: { value: "accessible" } });
    paste(screen.getByRole("textbox", { name: "第 1 列點位名稱" }), "Part A\n");
    paste(screen.getByRole("textbox", { name: "第 1 列限制值" }), "105\n");
    paste(screen.getByRole("textbox", { name: "第 2 列點位名稱" }), "Cover\n");
    paste(screen.getByRole("textbox", { name: "第 2 列限制值" }), "60\n");
    expect(points().map(({ name, channel }) => [name, channel])).toEqual([
      ["Part A", "CH0001"], ["Cover", "CH0002"],
    ]);
    fireEvent.change(screen.getByRole("textbox", { name: "客戶定義 Tma" }), { target: { value: "35" } });
    expect(screen.getByTestId("stored-temperature").textContent).toContain('"shiftedC":"51.3"');
    fireEvent.change(screen.getByRole("combobox", { name: "第 1 列類別" }), { target: { value: "accessible" } });
    expect(points().map(({ kind }) => kind)).toEqual(["accessible", "accessible"]);
    expect(screen.getByTestId("stored-temperature").textContent).toContain('"shiftedC":"41.3"');
    expect(screen.getByTestId("stored-temperature").textContent).toContain('"rawC":"40.1"');
    fireEvent.change(screen.getByRole("combobox", { name: "第 2 列類別" }), { target: { value: "component" } });
    expect(points().map(({ kind }) => kind)).toEqual(["component", "component"]);

    vi.mocked(readTemperaturePdf).mockRejectedValueOnce(new Error("無效 PDF"));
    const beforeFailure = screen.getByTestId("stored-temperature").textContent;
    fireEvent.click(screen.getByRole("button", { name: "重新匯入 PDF：第 1 組" }));
    fireEvent.change(input, { target: { files: [file] } });
    await screen.findByRole("alert");
    expect(screen.getByTestId("stored-temperature").textContent).toBe(beforeFailure);
  });
});
