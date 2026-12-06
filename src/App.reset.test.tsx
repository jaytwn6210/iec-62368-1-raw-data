// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it } from "vitest";
import { App } from "./App";
import { newProject } from "./domain/model";
import { serializeProject } from "./data/project-store";

let previousAutosave = "";

beforeEach(() => {
  window.history.replaceState({}, "", "?preview=4.7");
  previousAutosave = serializeProject(newProject());
  localStorage.setItem("iec62368.mvp.project.v1", previousAutosave);
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  window.history.replaceState({}, "", "/");
});

it("keeps the case on cancel, then clears data and returns to edition selection after confirmation", async () => {
  render(<App />);
  fireEvent.click(await screen.findByRole("tab", { name: "測試資料" }));
  fireEvent.change(screen.getAllByPlaceholderText("A")[0], { target: { value: "10" } });
  expect((screen.getAllByPlaceholderText("A")[0] as HTMLInputElement).value).toBe("10");

  fireEvent.click(screen.getByRole("button", { name: "重置" }));
  expect(screen.getByRole("dialog", { name: "確認重置案件" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "取消" }));
  expect(screen.queryByRole("dialog", { name: "確認重置案件" })).toBeNull();
  expect((screen.getAllByPlaceholderText("A")[0] as HTMLInputElement).value).toBe("10");
  expect(localStorage.getItem("iec62368.mvp.project.v1")).toBe(previousAutosave);

  fireEvent.click(screen.getByRole("button", { name: "重置" }));
  fireEvent.click(screen.getByRole("button", { name: "確認重置" }));
  await waitFor(() => expect(screen.getByRole("heading", { name: "請確認這個案件適用的 IEC 版本" })).toBeTruthy());
  expect(screen.getByText("未命名案件.iecproj")).toBeTruthy();
  expect(screen.queryByRole("tablist", { name: "測項工作區" })).toBeNull();
  expect(localStorage.getItem("iec62368.mvp.project.v1")).toBeNull();
  expect(window.location.search).toBe("");
});
