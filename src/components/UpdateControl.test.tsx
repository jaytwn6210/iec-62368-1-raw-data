// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { check } from "@tauri-apps/plugin-updater";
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
    const downloadAndInstall = vi.fn(async () => { order.push("install"); });
    vi.mocked(check).mockResolvedValue({
      version: "1.0.5",
      body: "更新說明",
      downloadAndInstall,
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
    await waitFor(() => expect(downloadAndInstall).toHaveBeenCalledOnce());
    expect(order).toEqual(["save", "install"]);
  });

  it("does not install when the case cannot be saved", async () => {
    const downloadAndInstall = vi.fn(async () => undefined);
    vi.mocked(check).mockResolvedValue({
      version: "1.0.5",
      downloadAndInstall,
      close: vi.fn(async () => undefined),
    } as never);
    render(<UpdateControl prepareForInstall={vi.fn(async () => { throw new Error("save failed"); })} />);
    fireEvent.click(await screen.findByRole("button", { name: "下載並安裝" }));
    expect(await screen.findByRole("dialog", { name: "需要確認版本" })).toBeTruthy();
    expect(downloadAndInstall).not.toHaveBeenCalled();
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
