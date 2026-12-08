// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { TEST_CATALOG, dataFamilyId } from "./domain/catalog";
import { newProject, uid, type ProjectState } from "./domain/model";
import { exportProjectFile } from "./data/file-export";
import { createInitialInputTestRows, defaultInputTestSettings } from "./templates/input-test/calculations";

const storage = vi.hoisted(() => ({ project: null as ProjectState | null }));
vi.mock("./data/project-store", () => ({
  loadProject: vi.fn(async () => storage.project),
  serializeProject: vi.fn(),
  deserializeProject: vi.fn(),
}));
vi.mock("./data/file-export", () => ({ exportProjectFile: vi.fn(async () => true), exportWordFile: vi.fn(async () => true) }));
vi.mock("./templates/temperature/pdf-import", () => ({ readTemperaturePdf: vi.fn() }));

beforeEach(() => { vi.mocked(exportProjectFile).mockClear(); });
afterEach(cleanup);

async function openStoredWorkspace() {
  render(<App />);
  const next = screen.getByRole("button", { name: /下一步：選擇測試項目/ });
  await waitFor(() => expect(next.hasAttribute("disabled")).toBe(false));
  fireEvent.click(next);
  fireEvent.click(screen.getByRole("button", { name: /進入工作區/ }));
}

describe("shared test item group deletion", () => {
  it.each(TEST_CATALOG)("confirms deletion of $groupLabel in $name without asking for a reason", async (item) => {
    const project = newProject();
    const first = { id: uid(), name: `${item.groupLabel} 1`, sortOrder: 0, rows: [] };
    const second = { id: uid(), name: `${item.groupLabel} 2`, sortOrder: 1, rows: [] };
    project.selectedEditions = [item.editions[0]];
    project.selectedTestItemIds = [item.id];
    project.activeTestItemId = item.id;
    project.activeGroupId = second.id;
    project.groupsByTestItem[dataFamilyId(item.id)] = [first, second];
    storage.project = project;
    await openStoredWorkspace();

    fireEvent.click(await screen.findByRole("button", { name: `${second.name} 更多操作` }));
    fireEvent.click(screen.getByRole("menuitem", { name: "刪除" }));
    expect(screen.getByRole("dialog", { name: `刪除 ${item.groupLabel}` })).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: "刪除原因" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    expect(screen.getByRole("button", { name: `${second.name} 更多操作` })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: `${second.name} 更多操作` }));
    fireEvent.click(screen.getByRole("menuitem", { name: "刪除" }));
    fireEvent.click(screen.getByRole("button", { name: "確認刪除" }));
    expect(screen.queryByRole("button", { name: `${second.name} 更多操作` })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "匯出" }));
    await waitFor(() => expect(exportProjectFile).toHaveBeenCalledOnce());
    const saved = vi.mocked(exportProjectFile).mock.calls[0][0];
    expect(saved.groupsByTestItem[dataFamilyId(item.id)][0].voidedAt).toBeUndefined();
    expect(saved.groupsByTestItem[dataFamilyId(item.id)][1]).toMatchObject({ voidedBy: "目前使用者", voidReason: "使用者確認刪除" });
    expect(saved.activeGroupId).toBe(first.id);
  });
});

it("carries the first Input test run's Fuse settings into existing and newly created runs without linking later edits", async () => {
  const project = newProject();
  const itemId = "family-input-test-verification";
  const first = { id: uid(), name: "Test Run 1", sortOrder: 0, rows: createInitialInputTestRows(), inputTestSettings: { ...defaultInputTestSettings(), considerFuse: true, commonFuseNo: "F1" } };
  const second = { id: uid(), name: "Test Run 2", sortOrder: 1, rows: createInitialInputTestRows(), inputTestSettings: defaultInputTestSettings() };
  project.selectedEditions = ["2"];
  project.selectedTestItemIds = [itemId];
  project.activeTestItemId = itemId;
  project.activeGroupId = second.id;
  project.groupsByTestItem[itemId] = [first, second];
  storage.project = project;
  await openStoredWorkspace();
  fireEvent.click(screen.getByRole("tab", { name: "計算結果" }));
  await waitFor(() => expect((screen.getByLabelText("共用 Fuse No") as HTMLInputElement).value).toBe("F1"));
  expect((screen.getByLabelText("考量 Fuse No & I fuse (A) 欄位") as HTMLInputElement).checked).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "新增" }));
  expect((screen.getByLabelText("共用 Fuse No") as HTMLInputElement).value).toBe("F1");
  fireEvent.change(screen.getByLabelText("共用 Fuse No"), { target: { value: "F3" } });
  fireEvent.click(screen.getByLabelText("考量 Fuse No & I fuse (A) 欄位"));
  fireEvent.click(screen.getByRole("button", { name: /Test Run 1 .*列/ }));
  expect((screen.getByLabelText("共用 Fuse No") as HTMLInputElement).value).toBe("F1");
  expect((screen.getByLabelText("考量 Fuse No & I fuse (A) 欄位") as HTMLInputElement).checked).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: /Test Run 3 .*列/ }));
  expect((screen.getByLabelText("共用 Fuse No") as HTMLInputElement).value).toBe("F3");
  expect((screen.getByLabelText("考量 Fuse No & I fuse (A) 欄位") as HTMLInputElement).checked).toBe(false);
});
