import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import type { WordDocumentInfo, WordExportRequest, WordExportResult } from "../domain/word-export";
import { WordExportIssue } from "../domain/word-export";

export function isTauriDesktop(): boolean {
  return "__TAURI_INTERNALS__" in window;
}

export async function chooseWordDocument(): Promise<string | null> {
  if (!isTauriDesktop()) {
    throw new WordExportIssue("desktop_required", "選擇 Word 檔案僅能在 Windows 桌面版使用。");
  }
  const selected = await open({
    multiple: false,
    directory: false,
    filters: [{ name: "Word 文件", extensions: ["docx"] }],
  });
  return typeof selected === "string" ? selected : null;
}

export async function inspectWordDocument(path: string): Promise<WordDocumentInfo> {
  if (!isTauriDesktop()) {
    throw new WordExportIssue("desktop_required", "Word 文件檢查僅能在 Windows 桌面版使用。");
  }
  return invoke<WordDocumentInfo>("inspect_word_document", { path });
}

export async function writeWordDocument(request: WordExportRequest): Promise<WordExportResult> {
  if (!isTauriDesktop()) {
    throw new WordExportIssue("desktop_required", "Word 資料寫入僅能在 Windows 桌面版使用。");
  }
  return invoke<WordExportResult>("write_word_document", { request });
}
