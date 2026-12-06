// @vitest-environment jsdom
import { invoke } from "@tauri-apps/api/core";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { App } from "./App";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(async (command: string) => {
  if (command === "reset_project_snapshot") throw new Error("database unavailable");
  return null;
}) }));
vi.mock("@tauri-apps/api/window", () => ({ getCurrentWindow: () => ({ onCloseRequested: vi.fn(async () => () => undefined) }) }));

beforeEach(() => {
  Object.defineProperty(window, "__TAURI_INTERNALS__", { configurable: true, value: {} });
  window.history.replaceState({}, "", "?preview=4.7");
  vi.spyOn(window, "alert").mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  delete (window as Window & { __TAURI_INTERNALS__?: object }).__TAURI_INTERNALS__;
  window.history.replaceState({}, "", "/");
  vi.restoreAllMocks();
});

it("keeps the current desktop case visible when replacing the autosave fails", async () => {
  render(<App />);
  await screen.findByRole("tablist", { name: "測項工作區" });
  fireEvent.click(screen.getByRole("button", { name: "重置" }));
  fireEvent.click(screen.getByRole("button", { name: "確認重置" }));
  await waitFor(() => expect(window.alert).toHaveBeenCalledWith("database unavailable"));
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "reset_project_snapshot")).toBe(true);
  expect(screen.getByRole("dialog", { name: "確認重置案件" })).toBeTruthy();
  expect(screen.getByRole("tablist", { name: "測項工作區" })).toBeTruthy();
});
