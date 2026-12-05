// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { exportProjectFile } from "./data/file-export";
import { loadProject } from "./data/project-store";
import { newProject } from "./domain/model";

const desktop = vi.hoisted(() => ({
  onClose: null as null | ((event: { preventDefault: () => void }) => void),
  destroy: vi.fn(async () => undefined),
  unlisten: vi.fn(),
}));

vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({
    onCloseRequested: vi.fn(async (handler: (event: { preventDefault: () => void }) => void) => {
      desktop.onClose = handler;
      return desktop.unlisten;
    }),
    destroy: desktop.destroy,
  }),
}));
vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(async () => undefined) }));
vi.mock("./components/UpdateControl", () => ({ UpdateControl: () => null }));
vi.mock("./data/project-store", () => ({ loadProject: vi.fn(async () => null) }));
vi.mock("./data/file-export", () => ({ exportProjectFile: vi.fn(async () => true), exportWordFile: vi.fn(async () => true) }));

beforeEach(() => {
  Object.defineProperty(window, "__TAURI_INTERNALS__", { configurable: true, value: {} });
  desktop.onClose = null;
  desktop.destroy.mockClear();
  desktop.unlisten.mockClear();
  vi.mocked(exportProjectFile).mockReset();
  vi.mocked(exportProjectFile).mockResolvedValue(true);
  vi.mocked(loadProject).mockReset();
  vi.mocked(loadProject).mockResolvedValue(null);
});

afterEach(() => {
  cleanup();
  delete (window as Window & { __TAURI_INTERNALS__?: object }).__TAURI_INTERNALS__;
  vi.restoreAllMocks();
});

async function requestClose() {
  render(<App />);
  await waitFor(() => expect(desktop.onClose).toBeTypeOf("function"));
  const preventDefault = vi.fn();
  desktop.onClose!({ preventDefault });
  expect(preventDefault).toHaveBeenCalledOnce();
  expect(await screen.findByRole("dialog", { name: "關閉程式前匯出資料" })).toBeTruthy();
  await waitFor(() => expect(screen.getByRole("button", { name: "是，先匯出" }).hasAttribute("disabled")).toBe(false));
}

describe("desktop close reminder", () => {
  it("waits for a successful project export before closing", async () => {
    const stored = newProject();
    stored.selectedEditions = ["2", "4"];
    vi.mocked(loadProject).mockResolvedValue(stored);
    let finishExport!: (saved: boolean) => void;
    vi.mocked(exportProjectFile).mockImplementation(() => new Promise((resolve) => { finishExport = resolve; }));
    await requestClose();
    fireEvent.click(screen.getByRole("button", { name: "是，先匯出" }));
    expect(exportProjectFile).toHaveBeenCalledWith(stored);
    expect(desktop.destroy).not.toHaveBeenCalled();
    finishExport(true);
    await waitFor(() => expect(desktop.destroy).toHaveBeenCalledOnce());
  });

  it("closes directly when the user chooses no", async () => {
    await requestClose();
    fireEvent.click(screen.getByRole("button", { name: "否，直接關閉" }));
    await waitFor(() => expect(desktop.destroy).toHaveBeenCalledOnce());
    expect(exportProjectFile).not.toHaveBeenCalled();
  });

  it("stays open when the save picker is cancelled", async () => {
    vi.mocked(exportProjectFile).mockResolvedValue(false);
    await requestClose();
    fireEvent.click(screen.getByRole("button", { name: "是，先匯出" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "關閉程式前匯出資料" })).toBeNull());
    expect(desktop.destroy).not.toHaveBeenCalled();
  });

  it("stays open and reports an export failure", async () => {
    const alert = vi.spyOn(window, "alert").mockImplementation(() => undefined);
    vi.mocked(exportProjectFile).mockRejectedValue(new Error("磁碟寫入失敗"));
    await requestClose();
    fireEvent.click(screen.getByRole("button", { name: "是，先匯出" }));
    await waitFor(() => expect(alert).toHaveBeenCalledWith("磁碟寫入失敗"));
    expect(desktop.destroy).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "關閉程式前匯出資料" })).toBeTruthy();
  });

  it("keeps the application open when closing is cancelled", async () => {
    await requestClose();
    fireEvent.click(screen.getByRole("button", { name: "取消關閉" }));
    expect(screen.queryByRole("dialog", { name: "關閉程式前匯出資料" })).toBeNull();
    expect(exportProjectFile).not.toHaveBeenCalled();
    expect(desktop.destroy).not.toHaveBeenCalled();
  });
});
