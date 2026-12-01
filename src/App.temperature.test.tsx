// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { saveProject } from "./data/project-store";
import { newProject, type ProjectState } from "./domain/model";
import { TEMPERATURE_ITEM_ID } from "./templates/temperature/calculations";

const storage = vi.hoisted(() => ({ project: null as ProjectState | null }));
vi.mock("./data/project-store", () => ({
  loadProject: vi.fn(async () => storage.project),
  saveProject: vi.fn(async () => undefined),
  serializeProject: vi.fn(),
  deserializeProject: vi.fn(),
}));
vi.mock("./templates/temperature/pdf-import", () => ({ readTemperaturePdf: vi.fn() }));

beforeEach(() => {
  vi.mocked(saveProject).mockClear();
  const project = newProject();
  project.selectedEditions = ["4"];
  project.selectedTestItemIds = [TEMPERATURE_ITEM_ID];
  project.activeTestItemId = TEMPERATURE_ITEM_ID;
  storage.project = project;
  window.history.replaceState({}, "", "/");
});
afterEach(cleanup);

describe("Temperature Test Run creation", () => {
  it("waits for the first customer choice, then reuses it for the next run", async () => {
    render(<App />);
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
    await screen.findByText("Test Run 1 · Temperature measurements");
    expect(screen.getByText("研華")).toBeTruthy();
    expect(screen.getAllByText("原始 A / shift B")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "新增" }));
    expect(screen.queryByRole("dialog", { name: "選擇客戶類型" })).toBeNull();
    await waitFor(() => expect(screen.getByText("Test Run 2")).toBeTruthy());
    expect(screen.getByText("Test Run 2 · Temperature measurements")).toBeTruthy();
    expect(screen.getAllByText("原始 A / shift B")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "儲存" }));
    await waitFor(() => expect(saveProject).toHaveBeenCalledOnce());
    const saved = vi.mocked(saveProject).mock.calls[0][0];
    expect(saved.temperatureSettings?.customer).toBe("advantech");
    expect(saved.groupsByTestItem[TEMPERATURE_ITEM_ID]).toHaveLength(2);
    expect(saved.groupsByTestItem[TEMPERATURE_ITEM_ID].map((group) => group.temperature?.conditions.length)).toEqual([2, 2]);
  });

  it("uses the default other-customer table when the first choice is confirmed", async () => {
    render(<App />);
    await screen.findByText("尚無資料組");
    fireEvent.click(screen.getByRole("button", { name: "新增" }));
    fireEvent.click(screen.getByRole("button", { name: "建立 Test Run" }));
    await screen.findByText("Test Run 1 · Temperature measurements");
    expect(screen.getByText("其它客戶")).toBeTruthy();
    expect(screen.getAllByText("PDF B 值 / shift")).toHaveLength(4);
  });
});
