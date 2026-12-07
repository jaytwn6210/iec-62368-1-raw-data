// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { check, type DownloadEvent } from "@tauri-apps/plugin-updater";
import { UpdateControl } from "./UpdateControl";

vi.mock("@tauri-apps/api/app", () => ({ getVersion: vi.fn(async () => "1.0.4") }));
vi.mock("@tauri-apps/plugin-updater", () => ({ check: vi.fn() }));

beforeEach(() => {
  vi.stubEnv("VITE_UPDATES_ENABLED", "true");
  Object.defineProperty(window, "__TAURI_INTERNALS__", { configurable: true, value: {} });
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.mocked(check).mockReset();
  delete (window as Window & { __TAURI_INTERNALS__?: object }).__TAURI_INTERNALS__;
});

describe("mandatory desktop update", () => {
  it("blocks the old version and saves the case before installing", async () => {
    const order: string[] = [];
    let emitDownload: (event: DownloadEvent) => void = () => undefined;
    let finishDownload: () => void = () => undefined;
    let finishInstall: () => void = () => undefined;
    const download = vi.fn((onEvent: (event: DownloadEvent) => void) => {
      order.push("download");
      emitDownload = onEvent;
      return new Promise<void>((resolve) => { finishDownload = resolve; });
    });
    const install = vi.fn(() => {
      order.push("install");
      return new Promise<void>((resolve) => { finishInstall = resolve; });
    });
    vi.mocked(check).mockResolvedValue({
      version: "1.0.5",
      body: "更新說明",
      download,
      install,
      close: vi.fn(async () => undefined),
    } as never);
    const prepareForInstall = vi.fn(async () => { order.push("save"); });

    const appRoot = document.createElement("div");
    appRoot.id = "root";
    document.body.appendChild(appRoot);
    render(<><button type="button">舊版操作</button><UpdateControl prepareForInstall={prepareForInstall} /></>, { container: appRoot });
    const dialog = await screen.findByRole("dialog", { name: "發現新版本 1.0.5" });
    expect(appRoot.hasAttribute("inert")).toBe(true);
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(dialog.closest(".update-overlay")).toBeTruthy();
    expect(screen.getByText(/目前版本 v1\.0\.4 已停止使用/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "稍後" })).toBeNull();
    expect(screen.queryByRole("button", { name: "關閉更新訊息" })).toBeNull();
    expect(within(dialog).getAllByRole("button")).toHaveLength(1);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "下載並安裝" }));
    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "下載並安裝" }));
    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.click(dialog.closest(".update-overlay")!);
    expect(screen.getByRole("dialog", { name: "發現新版本 1.0.5" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "下載並安裝" }));
    await waitFor(() => expect(download).toHaveBeenCalledOnce());
    expect(order).toEqual(["save", "download"]);
    await act(async () => {
      emitDownload({ event: "Started", data: { contentLength: 1000 } });
      emitDownload({ event: "Progress", data: { chunkLength: 250 } });
    });
    expect(screen.getByRole("dialog", { name: "正在下載更新" })).toBeTruthy();
    await waitFor(() => expect(screen.getByText("25.0%")).toBeTruthy());
    expect(screen.getByText("250 B")).toBeTruthy();
    expect(screen.getByText("1.0 KB")).toBeTruthy();
    expect(screen.getByRole("progressbar", { name: "更新檔案下載進度" }).getAttribute("aria-valuenow")).toBe("25");
    expect(install).not.toHaveBeenCalled();
    await act(async () => { emitDownload({ event: "Finished" }); });
    expect(screen.getByRole("dialog", { name: "正在驗證檔案" })).toBeTruthy();
    await act(async () => { finishDownload(); });
    expect(screen.getByRole("dialog", { name: "正在安裝更新" })).toBeTruthy();
    expect(install).toHaveBeenCalledOnce();
    await act(async () => { finishInstall(); });
    expect(screen.getByRole("dialog", { name: "更新安裝已啟動" })).toBeTruthy();
  });

  it("does not install when the case cannot be saved", async () => {
    const download = vi.fn(async () => undefined);
    vi.mocked(check).mockResolvedValue({
      version: "1.0.5",
      download,
      close: vi.fn(async () => undefined),
    } as never);
    render(<UpdateControl prepareForInstall={vi.fn(async () => { throw new Error("save failed"); })} />);
    fireEvent.click(await screen.findByRole("button", { name: "下載並安裝" }));
    expect(await screen.findByRole("dialog", { name: "需要確認版本" })).toBeTruthy();
    expect(download).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "重試檢查" })).toBeTruthy();
  });

  it("keeps the gate visible and offers retry when version checking fails", async () => {
    vi.mocked(check).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(null);
    render(<UpdateControl prepareForInstall={vi.fn(async () => undefined)} />);
    expect(await screen.findByRole("dialog", { name: "需要確認版本" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "重試檢查" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(check).toHaveBeenCalledTimes(2);
  });
});
