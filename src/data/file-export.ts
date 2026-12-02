import { invoke } from "@tauri-apps/api/core";
import { save } from "@tauri-apps/plugin-dialog";
import type { ProjectState } from "../domain/model";
import { serializeProject } from "./project-store";

type SaveHandle = { createWritable: () => Promise<{ write: (data: Blob | string) => Promise<void>; close: () => Promise<void>; abort: () => Promise<void> }> };
type PickerWindow = Window & { showSaveFilePicker?: (options: { suggestedName: string; types: { description: string; accept: Record<string, string[]> }[] }) => Promise<SaveHandle> };

const isDesktop = () => "__TAURI_INTERNALS__" in window;

function cancelled(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

function downloadInPreview(name: string, data: Blob | string, mime: string): void {
  const blob = typeof data === "string" ? new Blob([data], { type: mime }) : data;
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function saveBrowserFile(name: string, mime: string, extension: string, data: Blob | string): Promise<boolean> {
  const picker = (window as PickerWindow).showSaveFilePicker;
  if (!picker) {
    downloadInPreview(name, data, mime);
    return true;
  }
  let handle: SaveHandle;
  try {
    handle = await picker({ suggestedName: name, types: [{ description: extension === ".docx" ? "Word 文件" : "案件快照", accept: { [mime]: [extension] } }] });
  } catch (error) {
    if (cancelled(error)) return false;
    throw error;
  }
  const writable = await handle.createWritable();
  try {
    await writable.write(data);
    await writable.close();
  } catch (error) {
    await writable.abort();
    throw error;
  }
  return true;
}

export async function exportProjectFile(project: ProjectState): Promise<boolean> {
  const baseName = project.fileName.replace(/\.iecproj$/i, "");
  if (isDesktop()) {
    const path = await save({ defaultPath: `${baseName}.iecproj`, filters: [{ name: "IEC 案件", extensions: ["iecproj"] }] });
    if (!path) return false;
    await invoke("save_project_as", { path, snapshot: project });
    return true;
  }
  return saveBrowserFile(`${baseName}.demo.json`, "application/json", ".json", serializeProject(project));
}

export async function exportWordFile(name: string, createDocument: () => Blob): Promise<boolean> {
  if (isDesktop()) {
    const path = await save({ defaultPath: name, filters: [{ name: "Word 文件", extensions: ["docx"] }] });
    if (!path) return false;
    const bytes = new Uint8Array(await createDocument().arrayBuffer());
    await invoke("write_result_word_file", { path, bytes: Array.from(bytes) });
    return true;
  }
  // Open the picker before constructing the document so the browser keeps the user gesture.
  const picker = (window as PickerWindow).showSaveFilePicker;
  if (!picker) {
    downloadInPreview(name, createDocument(), "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    return true;
  }
  let handle: SaveHandle;
  try {
    handle = await picker({ suggestedName: name, types: [{ description: "Word 文件", accept: { "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"] } }] });
  } catch (error) {
    if (cancelled(error)) return false;
    throw error;
  }
  const writable = await handle.createWritable();
  try {
    await writable.write(createDocument());
    await writable.close();
  } catch (error) {
    await writable.abort();
    throw error;
  }
  return true;
}
