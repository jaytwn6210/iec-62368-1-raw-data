// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { exportProjectFile } from "./data/file-export";
import { newProject, uid, type ProjectState } from "./domain/model";
import { createTemperatureData, TEMPERATURE_ITEM_ID } from "./templates/temperature/calculations";

const storage = vi.hoisted(() => ({ project: null as ProjectState | null }));
vi.mock("./data/project-store", () => ({
  loadProject: vi.fn(async () => storage.project),
  serializeProject: vi.fn(),
  deserializeProject: vi.fn(),
}));
vi.mock("./data/file-export", () => ({ exportProjectFile: vi.fn(async () => true), exportWordFile: vi.fn(async () => true) }));
vi.mock("./templates/temperature/pdf-import", () => ({ readTemperaturePdf: vi.fn() }));

beforeEach(() => {
  vi.mocked(exportProjectFile).mockClear();
  const project = newProject();
  project.selectedEditions = ["4"];
  project.selectedTestItemIds = [TEMPERATURE_ITEM_ID];
  project.activeTestItemId = TEMPERATURE_ITEM_ID;
  storage.project = project;
  window.history.replaceState({}, "", "/");
});
afterEach(cleanup);

async function openStoredWorkspace() {
  render(<App />);
  const next = screen.getByRole("button", { name: /下一步：選擇測試項目/ });
  await waitFor(() => expect(next.hasAttribute("disabled")).toBe(false));
  fireEvent.click(next);
  fireEvent.click(screen.getByRole("button", { name: /進入工作區/ }));
}

describe("Temperature Test Run creation", () => {
  it("inherits Test Run 1 Tma, then saves an independent editable value for Test Run 2", async () => {
    const project = storage.project!;
    project.temperatureSettings = { customer: "other", tmaC: "35" };
    const first = createTemperatureData();
    first.tmaC = "40";
    project.groupsByTestItem[TEMPERATURE_ITEM_ID] = [{ id: uid(), name: "Test Run 1", sortOrder: 0, rows: [], temperature: first }];
    project.activeGroupId = project.groupsByTestItem[TEMPERATURE_ITEM_ID][0].id;
    await openStoredWorkspace();
    expect(await screen.findByRole("textbox", { name: "客戶定義 Tma" })).toHaveProperty("value", "40");
    fireEvent.click(screen.getByRole("button", { name: "新增" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "沿用溫升點位" })).getByRole("button", { name: "不沿用" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "沿用限制值" })).getByRole("button", { name: "不沿用" }));
    const tma = await screen.findByRole("textbox", { name: "客戶定義 Tma" });
    expect(tma).toHaveProperty("value", "40");
    fireEvent.change(tma, { target: { value: "45" } });
    expect(tma).toHaveProperty("value", "45");
    fireEvent.click(screen.getByRole("button", { name: /Test Run 1 0 列/ }));
    expect(screen.getByRole("textbox", { name: "客戶定義 Tma" })).toHaveProperty("value", "40");
    fireEvent.click(screen.getByRole("button", { name: "匯出" }));
    await waitFor(() => expect(exportProjectFile).toHaveBeenCalledOnce());
    const saved = vi.mocked(exportProjectFile).mock.calls[0][0];
    expect(saved.groupsByTestItem[TEMPERATURE_ITEM_ID].map((group) => group.temperature?.tmaC)).toEqual(["40", "45"]);
    expect(saved.temperatureSettings?.tmaC).toBe("35");
    cleanup();
    storage.project = saved;
    await openStoredWorkspace();
    fireEvent.click(await screen.findByRole("button", { name: /Test Run 2 0 列/ }));
    expect(screen.getByRole("textbox", { name: "客戶定義 Tma" })).toHaveProperty("value", "45");
  });

  it("updates an inherited Test Run 2 Tma when Test Run 1 is filled later, until Run 2 is edited", async () => {
    const project = storage.project!;
    project.temperatureSettings = { customer: "other", tmaC: "" };
    project.groupsByTestItem[TEMPERATURE_ITEM_ID] = [{ id: uid(), name: "Test Run 1", sortOrder: 0, rows: [], temperature: createTemperatureData() }];
    project.activeGroupId = project.groupsByTestItem[TEMPERATURE_ITEM_ID][0].id;
    await openStoredWorkspace();
    fireEvent.click(screen.getByRole("button", { name: "新增" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "沿用溫升點位" })).getByRole("button", { name: "不沿用" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "沿用限制值" })).getByRole("button", { name: "不沿用" }));
    expect(screen.getByRole("textbox", { name: "客戶定義 Tma" })).toHaveProperty("value", "");
    fireEvent.click(screen.getByRole("button", { name: /Test Run 1 0 列/ }));
    fireEvent.change(screen.getByRole("textbox", { name: "客戶定義 Tma" }), { target: { value: "35" } });
    fireEvent.click(screen.getByRole("button", { name: /Test Run 2 0 列/ }));
    expect(screen.getByRole("textbox", { name: "客戶定義 Tma" })).toHaveProperty("value", "35");
    fireEvent.change(screen.getByRole("textbox", { name: "客戶定義 Tma" }), { target: { value: "40" } });
    fireEvent.click(screen.getByRole("button", { name: /Test Run 1 0 列/ }));
    fireEvent.change(screen.getByRole("textbox", { name: "客戶定義 Tma" }), { target: { value: "37" } });
    fireEvent.click(screen.getByRole("button", { name: /Test Run 2 0 列/ }));
    expect(screen.getByRole("textbox", { name: "客戶定義 Tma" })).toHaveProperty("value", "40");
    fireEvent.click(screen.getByRole("button", { name: "匯出" }));
    await waitFor(() => expect(exportProjectFile).toHaveBeenCalledOnce());
    const saved = vi.mocked(exportProjectFile).mock.calls[0][0];
    expect(saved.groupsByTestItem[TEMPERATURE_ITEM_ID].map((run) => run.temperature?.tmaC)).toEqual(["37", "40"]);
    cleanup();
    storage.project = saved;
    await openStoredWorkspace();
    fireEvent.click(await screen.findByRole("button", { name: /Test Run 2 0 列/ }));
    expect(screen.getByRole("textbox", { name: "客戶定義 Tma" })).toHaveProperty("value", "40");
  });

  it("shows all run name suggestions from an empty field and links the sidebar name", async () => {
    const project = storage.project!;
    project.temperatureSettings = { customer: "other", tmaC: "35" };
    project.groupsByTestItem[TEMPERATURE_ITEM_ID] = [{ id: uid(), name: "Test Run 1", sortOrder: 0, rows: [], temperature: createTemperatureData() }];
    project.activeGroupId = project.groupsByTestItem[TEMPERATURE_ITEM_ID][0].id;
    await openStoredWorkspace();
    const field = await screen.findByRole("combobox", { name: "測試名稱" });
    expect(field).toHaveProperty("value", "");
    expect(field.classList.contains("input")).toBe(true);
    expect(field.closest(".temp-run-name")).toBeTruthy();
    expect(Array.from(document.querySelectorAll("datalist option"), (option) => (option as HTMLOptionElement).value)).toEqual([
      "5.4.1.4 - Heating Test", "B.3 - Abnormal condition", "B.4 - Single Fault condition", "G.5.3.3 - Transformer overload",
    ]);
    expect(screen.getByRole("heading", { name: "Temperature measurements" })).toBeTruthy();
    fireEvent.change(field, { target: { value: "B.3 - Abnormal condition" } });
    expect(screen.getByRole("button", { name: /B\.3 - Abnormal condition 0 列/ })).toBeTruthy();
    fireEvent.change(field, { target: { value: "Custom Heating" } });
    expect(screen.getByRole("button", { name: /Custom Heating 0 列/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "匯出" }));
    await waitFor(() => expect(exportProjectFile).toHaveBeenCalledOnce());
    expect(vi.mocked(exportProjectFile).mock.calls[0][0].groupsByTestItem[TEMPERATURE_ITEM_ID][0].name).toBe("Custom Heating");
  });

  it("shows every Test Run together on the calculation results page", async () => {
    const project = storage.project!;
    project.temperatureSettings = { customer: "advantech", tmaC: "35" };
    project.groupsByTestItem[TEMPERATURE_ITEM_ID] = [
      { id: uid(), name: "Test Run 1", sortOrder: 0, rows: [], temperature: createTemperatureData("advantech") },
      { id: uid(), name: "Test Run 2", sortOrder: 1, rows: [], temperature: createTemperatureData("advantech") },
    ];
    project.activeGroupId = project.groupsByTestItem[TEMPERATURE_ITEM_ID][0].id;
    await openStoredWorkspace();
    await screen.findByRole("combobox", { name: "測試名稱" });
    fireEvent.click(screen.getByRole("tab", { name: "計算結果" }));
    expect(screen.getByText("Test Run 1 · Temperature measurements")).toBeTruthy();
    expect(screen.getByText("Test Run 2 · Temperature measurements")).toBeTruthy();
    expect(document.querySelectorAll("table[data-result-export]")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "匯出 Word" }).hasAttribute("disabled")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: /Test Run 2 0 列/ }));
    expect(document.querySelectorAll("table[data-result-export]")).toHaveLength(2);
  });

  it("waits for the first customer choice, then reuses it for the next run", async () => {
    await openStoredWorkspace();
    await screen.findByText("尚無資料組");
    expect(screen.queryByText("Test Run 1")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "新增" }));
    expect(screen.getByRole("dialog", { name: "選擇客戶類型" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "其它客戶" })).toHaveProperty("checked", true);
    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    expect(screen.queryByText("Test Run 1")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "新增" }));
    fireEvent.click(screen.getByRole("radio", { name: "研華" }));
    fireEvent.click(screen.getByRole("button", { name: "建立 Test Run" }));
    await screen.findByRole("combobox", { name: "測試名稱" });
    expect(screen.getByText("研華")).toBeTruthy();
    expect(screen.getAllByText("原始 A / shift B")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "新增" }));
    expect(screen.queryByRole("dialog", { name: "選擇客戶類型" })).toBeNull();
    expect(screen.getByRole("dialog", { name: "沿用溫升點位" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "不沿用" }));
    expect(screen.getByRole("dialog", { name: "沿用限制值" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "不沿用" }));
    await waitFor(() => expect(screen.getByText("Test Run 2")).toBeTruthy());
    expect(screen.getByRole("combobox", { name: "測試名稱" })).toHaveProperty("value", "");
    expect(screen.getAllByText("原始 A / shift B")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "匯出" }));
    await waitFor(() => expect(exportProjectFile).toHaveBeenCalledOnce());
    const saved = vi.mocked(exportProjectFile).mock.calls[0][0];
    expect(saved.temperatureSettings?.customer).toBe("advantech");
    expect(saved.groupsByTestItem[TEMPERATURE_ITEM_ID]).toHaveLength(2);
    expect(saved.groupsByTestItem[TEMPERATURE_ITEM_ID].map((group) => group.temperature?.conditions.length)).toEqual([2, 2]);
  });

  it("can carry Test Run 1 point names, kinds and limits into Test Run 2 without PDF data", async () => {
    const project = storage.project!;
    project.temperatureSettings = { customer: "advantech", tmaC: "35" };
    const source = createTemperatureData("advantech");
    source.points = [
      { id: uid(), name: "Primary wire", kind: "component", channel: "CH0391", limitC: "105" },
      { id: uid(), name: "Enclosure", kind: "accessible", channel: "CH0392", limitC: "See note" },
    ];
    source.conditions[0].actualAmbientC = "23.8";
    source.conditions[0].measurements = { [source.points[0].id]: { rawC: "62.1" } };
    project.groupsByTestItem[TEMPERATURE_ITEM_ID] = [{ id: uid(), name: "Test Run 1", sortOrder: 0, rows: [], temperature: source }];
    project.activeGroupId = project.groupsByTestItem[TEMPERATURE_ITEM_ID][0].id;
    await openStoredWorkspace();
    await screen.findByRole("combobox", { name: "測試名稱" });
    fireEvent.click(screen.getByRole("button", { name: "新增" }));
    expect(screen.getByRole("dialog", { name: "沿用溫升點位" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    expect(screen.queryByText("Test Run 2")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "新增" }));
    fireEvent.click(screen.getByRole("button", { name: "沿用" }));
    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    expect(screen.queryByText("Test Run 2")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "新增" }));
    fireEvent.click(screen.getByRole("button", { name: "沿用" }));
    fireEvent.click(screen.getByRole("button", { name: "沿用" }));
    await screen.findByRole("combobox", { name: "測試名稱" });
    fireEvent.click(screen.getByRole("button", { name: "匯出" }));
    await waitFor(() => expect(exportProjectFile).toHaveBeenCalledOnce());
    const saved = vi.mocked(exportProjectFile).mock.calls[0][0];
    const [first, second] = saved.groupsByTestItem[TEMPERATURE_ITEM_ID];
    expect(second.temperature?.points.map(({ name, kind, limitC, channel }) => ({ name, kind, limitC, channel }))).toEqual([
      { name: "Primary wire", kind: "component", limitC: "105", channel: "" },
      { name: "Enclosure", kind: "accessible", limitC: "See note", channel: "" },
    ]);
    expect(second.temperature?.points[0].id).not.toBe(first.temperature?.points[0].id);
    expect(second.temperature?.conditions).toHaveLength(2);
    expect(second.temperature?.conditions.every((condition) => !condition.actualAmbientC && !condition.source && Object.keys(condition.measurements).length === 0)).toBe(true);
    expect(first.temperature?.conditions[0].measurements[source.points[0].id].rawC).toBe("62.1");
  });

  it("asks separately and uses the immediately previous run for point names and limits", async () => {
    const project = storage.project!;
    project.temperatureSettings = { customer: "other", tmaC: "35" };
    const first = createTemperatureData();
    first.points = [{ id: uid(), name: "First point", kind: "component", channel: "", limitC: "70" }];
    const second = createTemperatureData();
    second.points = [{ id: uid(), name: "Previous point", kind: "component", channel: "", limitC: "90" }];
    project.groupsByTestItem[TEMPERATURE_ITEM_ID] = [
      { id: uid(), name: "Test Run 1", sortOrder: 0, rows: [], temperature: first },
      { id: uid(), name: "Test Run 2", sortOrder: 1, rows: [], temperature: second },
    ];
    project.activeGroupId = project.groupsByTestItem[TEMPERATURE_ITEM_ID][1].id;
    await openStoredWorkspace();
    await screen.findByRole("combobox", { name: "測試名稱" });
    fireEvent.click(screen.getByRole("button", { name: "新增" }));
    const namesDialog = screen.getByRole("dialog", { name: "沿用溫升點位" });
    expect(namesDialog.textContent).toContain("來源：Test Run 2");
    fireEvent.click(within(namesDialog).getByRole("button", { name: "不沿用" }));
    const limitsDialog = screen.getByRole("dialog", { name: "沿用限制值" });
    expect(limitsDialog.textContent).toContain("來源：Test Run 2");
    fireEvent.click(within(limitsDialog).getByRole("button", { name: "沿用" }));
    expect(screen.getByRole("textbox", { name: "第 1 列點位名稱" })).toHaveProperty("value", "");
    expect(screen.getByRole("textbox", { name: "第 1 列限制值" })).toHaveProperty("value", "90");
  });

  it("uses the default other-customer table when the first choice is confirmed", async () => {
    await openStoredWorkspace();
    await screen.findByText("尚無資料組");
    fireEvent.click(screen.getByRole("button", { name: "新增" }));
    fireEvent.click(screen.getByRole("button", { name: "建立 Test Run" }));
    await screen.findByRole("combobox", { name: "測試名稱" });
    expect(screen.getByText("其它客戶")).toBeTruthy();
    expect(screen.getAllByText("PDF 原值 / shift")).toHaveLength(4);
  });

  it("can reselect a mistaken customer type without losing existing Test Run data", async () => {
    const project = storage.project!;
    project.temperatureSettings = { customer: "other", tmaC: "35" };
    const first = createTemperatureData("other");
    first.points[0] = { ...first.points[0], name: "Primary wire", limitC: "70", channel: "CH0391" };
    first.conditions[0].actualAmbientC = "25";
    first.conditions[0].ambientChannel = "CH0392";
    first.conditions[0].measurements[first.points[0].id] = { rawC: "50" };
    const second = createTemperatureData("other");
    second.points[0] = { ...second.points[0], name: "Enclosure", kind: "accessible", limitC: "60" };
    project.groupsByTestItem[TEMPERATURE_ITEM_ID] = [
      { id: uid(), name: "Test Run 1", sortOrder: 0, rows: [], temperature: first },
      { id: uid(), name: "Test Run 2", sortOrder: 1, rows: [], temperature: second },
    ];
    project.activeGroupId = project.groupsByTestItem[TEMPERATURE_ITEM_ID][0].id;
    await openStoredWorkspace();
    await screen.findByRole("combobox", { name: "測試名稱" });
    fireEvent.click(screen.getByRole("button", { name: "重新選擇" }));
    fireEvent.click(screen.getByRole("radio", { name: "研華" }));
    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    expect(screen.getAllByText("PDF 原值 / shift")).toHaveLength(4);
    fireEvent.click(screen.getByRole("button", { name: "重新選擇" }));
    fireEvent.click(screen.getByRole("radio", { name: "研華" }));
    fireEvent.click(screen.getByRole("button", { name: "確認變更" }));
    expect(screen.getAllByText("原始 A / shift B")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "匯出" }));
    await waitFor(() => expect(exportProjectFile).toHaveBeenCalledOnce());
    const saved = vi.mocked(exportProjectFile).mock.calls[0][0];
    expect(saved.temperatureSettings).toEqual({ customer: "advantech", tmaC: "35" });
    const [savedFirst, savedSecond] = saved.groupsByTestItem[TEMPERATURE_ITEM_ID];
    expect(savedFirst.temperature?.conditions).toHaveLength(2);
    expect(savedSecond.temperature?.conditions).toHaveLength(2);
    expect(savedFirst.temperature?.points[0]).toMatchObject({ name: "Primary wire", limitC: "70", channel: "CH0391" });
    expect(savedFirst.temperature?.conditions[0]).toMatchObject({ ambientChannel: "CH0392", actualAmbientC: "25" });
    expect(savedFirst.temperature?.conditions[0].measurements[first.points[0].id].rawC).toBe("50");
    expect(savedSecond.temperature?.points[0]).toMatchObject({ name: "Enclosure", kind: "accessible", limitC: "60" });
    expect(saved.audit.at(-1)?.detail).toContain("客戶類型改為研華");
    cleanup();
    storage.project = saved;
    await openStoredWorkspace();
    await screen.findByRole("combobox", { name: "測試名稱" });
    expect(screen.getAllByText("原始 A / shift B")).toHaveLength(2);
    expect(screen.getByRole("textbox", { name: "第 1 列點位名稱" })).toHaveProperty("value", "Primary wire");
  });

  it("closes the Test Run menu on outside click and deletes Test Run 2 after confirmation", async () => {
    const project = storage.project!;
    project.temperatureSettings = { customer: "advantech", tmaC: "35" };
    const first = { id: uid(), name: "Test Run 1", sortOrder: 0, rows: [], temperature: createTemperatureData("advantech") };
    const second = { id: uid(), name: "Test Run 2", sortOrder: 1, rows: [], temperature: createTemperatureData("advantech") };
    project.groupsByTestItem[TEMPERATURE_ITEM_ID] = [first, second];
    project.activeGroupId = second.id;
    await openStoredWorkspace();
    await screen.findByRole("combobox", { name: "測試名稱" });
    fireEvent.click(screen.getByRole("button", { name: "Test Run 2 更多操作" }));
    expect(screen.getByRole("menuitem", { name: "刪除" })).toBeTruthy();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("menuitem", { name: "刪除" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Test Run 2 更多操作" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "刪除" }));
    expect(screen.getByRole("dialog", { name: "刪除 Test Run" })).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: "刪除原因" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    expect(screen.getByRole("combobox", { name: "測試名稱" })).toHaveProperty("value", "");
    fireEvent.click(screen.getByRole("button", { name: "Test Run 2 更多操作" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "刪除" }));
    fireEvent.click(screen.getByRole("button", { name: "確認刪除" }));
    await screen.findByRole("combobox", { name: "測試名稱" });
    expect(screen.queryByRole("button", { name: /Test Run 2 0 列/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "匯出" }));
    await waitFor(() => expect(exportProjectFile).toHaveBeenCalledOnce());
    const saved = vi.mocked(exportProjectFile).mock.calls[0][0];
    expect(saved.groupsByTestItem[TEMPERATURE_ITEM_ID][0].voidedAt).toBeUndefined();
    expect(saved.groupsByTestItem[TEMPERATURE_ITEM_ID][1]).toMatchObject({ voidedBy: "目前使用者", voidReason: "使用者確認刪除" });
    expect(saved.activeGroupId).toBe(first.id);
    cleanup();
    storage.project = saved;
    await openStoredWorkspace();
    await screen.findByRole("combobox", { name: "測試名稱" });
    expect(screen.queryByRole("button", { name: "Test Run 2 更多操作" })).toBeNull();
  });
});
