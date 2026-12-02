// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { TEST_CATALOG } from "./domain/catalog";
import { newProject, uid, type ProjectState } from "./domain/model";
import { saveProject } from "./data/project-store";

const storage = vi.hoisted(() => ({ project: null as ProjectState | null }));
vi.mock("./data/project-store", () => ({
  loadProject: vi.fn(async () => storage.project),
  saveProject: vi.fn(async () => undefined),
  serializeProject: vi.fn(),
  deserializeProject: vi.fn(),
}));
vi.mock("./templates/temperature/pdf-import", () => ({ readTemperaturePdf: vi.fn() }));

beforeEach(() => { vi.mocked(saveProject).mockClear(); });
afterEach(cleanup);

describe("shared test item group deletion", () => {
  it.each(TEST_CATALOG)("confirms deletion of $groupLabel in $name without asking for a reason", async (item) => {
    const project = newProject();
    const first = { id: uid(), name: `${item.groupLabel} 1`, sortOrder: 0, rows: [] };
    const second = { id: uid(), name: `${item.groupLabel} 2`, sortOrder: 1, rows: [] };
    project.selectedEditions = [item.editions[0]];
    project.selectedTestItemIds = [item.id];
    project.activeTestItemId = item.id;
    project.activeGroupId = second.id;
    project.groupsByTestItem[item.id] = [first, second];
    storage.project = project;
    render(<App />);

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
    fireEvent.click(screen.getByRole("button", { name: "儲存" }));
    await waitFor(() => expect(saveProject).toHaveBeenCalledOnce());
    const saved = vi.mocked(saveProject).mock.calls[0][0];
    expect(saved.groupsByTestItem[item.id][0].voidedAt).toBeUndefined();
    expect(saved.groupsByTestItem[item.id][1]).toMatchObject({ voidedBy: "目前使用者", voidReason: "使用者確認刪除" });
    expect(saved.activeGroupId).toBe(first.id);
  });
});
