// @vitest-environment jsdom
// @ts-expect-error Browser tsconfig intentionally does not include Node declarations.
import { webcrypto } from "node:crypto";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { App } from "./App";

beforeEach(() => {
  vi.stubGlobal("crypto", webcrypto);
  vi.stubEnv("VITE_CASE_RECOVERY_PASSWORD", "test-recovery-only");
  window.history.replaceState({}, "", "?preview=main");
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  localStorage.clear();
  window.history.replaceState({}, "", "/");
  delete (window as Window & { showSaveFilePicker?: unknown }).showSaveFilePicker;
});

it("places 結案 in the main toolbar and exports an encrypted case after matching passwords", async () => {
  const write = vi.fn(async (_content: string) => undefined);
  Object.defineProperty(window, "showSaveFilePicker", {
    configurable: true,
    value: vi.fn(async () => ({
      createWritable: async () => ({ write, close: vi.fn(), abort: vi.fn() }),
    })),
  });
  render(<App />);
  await screen.findByRole("button", { name: "管理測試項目" });
  fireEvent.click(screen.getByRole("button", { name: "結案" }));
  expect(screen.getByRole("dialog", { name: "結案加密" })).toBeTruthy();
  const password = screen.getByLabelText("案件密碼") as HTMLInputElement;
  const confirmation = screen.getByLabelText("再次輸入密碼") as HTMLInputElement;
  expect(password.type).toBe("password");
  expect(confirmation.type).toBe("password");
  fireEvent.change(screen.getByLabelText("案件密碼"), { target: { value: "case-password" } });
  fireEvent.click(screen.getByRole("button", { name: "顯示案件密碼" }));
  expect(password.type).toBe("text");
  expect(password.value).toBe("case-password");
  expect(confirmation.type).toBe("password");
  fireEvent.click(screen.getByRole("button", { name: "隱藏案件密碼" }));
  expect(password.type).toBe("password");
  fireEvent.change(screen.getByLabelText("再次輸入密碼"), { target: { value: "case-password" } });
  fireEvent.click(screen.getByRole("button", { name: "顯示再次輸入密碼" }));
  expect(confirmation.type).toBe("text");
  expect(confirmation.value).toBe("case-password");
  fireEvent.click(screen.getByRole("button", { name: "加密並結案" }));
  await waitFor(() => expect(write).toHaveBeenCalledOnce());
  const content = write.mock.calls[0][0];
  expect(content).toContain('"format":"IEC62368-SEALED-1"');
  expect(content).not.toContain("主頁預覽");
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "結案加密" })).toBeNull());
});
