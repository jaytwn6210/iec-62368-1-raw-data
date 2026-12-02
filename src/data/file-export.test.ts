// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import { save } from "@tauri-apps/plugin-dialog";
import { newProject } from "../domain/model";
import { exportProjectFile, exportWordFile } from "./file-export";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ save: vi.fn() }));

afterEach(() => {
  delete (window as Window & { __TAURI_INTERNALS__?: object; showSaveFilePicker?: unknown }).__TAURI_INTERNALS__;
  delete (window as Window & { showSaveFilePicker?: unknown }).showSaveFilePicker;
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("export path selection", () => {
  it("writes the current browser project to the chosen file", async () => {
    const write = vi.fn(async () => undefined);
    const close = vi.fn(async () => undefined);
    Object.defineProperty(window, "showSaveFilePicker", { configurable: true, value: vi.fn(async () => ({ createWritable: async () => ({ write, close, abort: vi.fn() }) })) });
    const project = newProject();
    project.selectedEditions = ["4"];
    expect(await exportProjectFile(project)).toBe(true);
    expect(write).toHaveBeenCalledWith(expect.stringContaining('"selectedEditions":["4"]'));
    expect(close).toHaveBeenCalledOnce();
  });

  it("downloads the project in a browser preview without a native Save As API", async () => {
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: vi.fn(() => "blob:test") });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    expect(await exportProjectFile(newProject())).toBe(true);
    expect(click).toHaveBeenCalledOnce();
  });

  it("uses the desktop Save As dialog for the project", async () => {
    Object.defineProperty(window, "__TAURI_INTERNALS__", { configurable: true, value: {} });
    vi.mocked(save).mockResolvedValue("C:\\reports\\test.iecproj");
    const project = newProject();
    expect(await exportProjectFile(project)).toBe(true);
    expect(invoke).toHaveBeenCalledWith("save_project_as", { path: "C:\\reports\\test.iecproj", snapshot: project });
  });

  it("writes all displayed result sections after choosing a browser Word path", async () => {
    const write = vi.fn(async () => undefined);
    Object.defineProperty(window, "showSaveFilePicker", { configurable: true, value: vi.fn(async () => ({ createWritable: async () => ({ write, close: vi.fn(), abort: vi.fn() }) })) });
    const document = new Blob(["word"], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
    expect(await exportWordFile("results.docx", () => document)).toBe(true);
    expect(write).toHaveBeenCalledWith(document);
  });
});
