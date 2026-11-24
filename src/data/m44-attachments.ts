import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import type { M44AttachmentReference } from "../domain/model";
import { isTauriDesktop } from "./word-export";

export async function chooseM44ExcelFiles(): Promise<string[]> {
  if (!isTauriDesktop()) throw new Error("Excel 附件匯入僅能在 Windows 桌面版使用。");
  const selected = await open({
    multiple: true,
    directory: false,
    filters: [{ name: "Excel 文件", extensions: ["xlsx", "xlsm", "xls"] }],
  });
  if (!selected) return [];
  const paths = Array.isArray(selected) ? selected : [selected];
  if (paths.length > 2) throw new Error("每次最多只能選擇 2 個 Excel 檔案。");
  return paths;
}

export function importM44ExcelAttachments(projectId: string, testRunId: string, paths: string[]) {
  return invoke<M44AttachmentReference[]>("import_m44_excel_attachments", { projectId, testRunId, paths });
}

export function removeM44ExcelAttachment(id: string, testRunId: string) {
  return invoke<void>("remove_m44_excel_attachment", { id, testRunId });
}
