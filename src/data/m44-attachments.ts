import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import type { M44AttachmentReference, M44Result } from "../domain/model";
import { isTauriDesktop } from "./word-export";

export async function chooseM44DataFile(): Promise<string | undefined> {
  if (!isTauriDesktop()) throw new Error("Excel／CSV 附件匯入僅能在 Windows 桌面版使用。");
  const selected = await open({
    multiple: false,
    directory: false,
    filters: [{ name: "Excel／CSV 文件", extensions: ["xlsx", "xlsm", "xls", "csv"] }],
  });
  if (!selected) return undefined;
  if (Array.isArray(selected)) throw new Error("每次只能選擇 1 個 Excel／CSV 檔案。");
  return selected;
}

export function importM44DataAttachment(projectId: string, testRunId: string, path: string, role: "dropped" | "reference") {
  return invoke<M44AttachmentReference>("import_m44_data_attachment", { projectId, testRunId, path, role });
}

export interface M44PairImportResult {
  attachments: M44AttachmentReference[];
  result: M44Result;
}

export function importM44DataPair(projectId: string, testRunId: string, droppedPath: string, referencePath: string) {
  return invoke<M44PairImportResult>("import_m44_data_pair", { projectId, testRunId, droppedPath, referencePath });
}

export function removeM44DataSource(id: string, testRunId: string) {
  return invoke<void>("remove_m44_data_source", { id, testRunId });
}
