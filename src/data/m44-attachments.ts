import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import type { M44AttachmentReference } from "../domain/model";
import { isTauriDesktop } from "./word-export";

export async function chooseM44ExcelFile(): Promise<string | undefined> {
  if (!isTauriDesktop()) throw new Error("Excel 附件匯入僅能在 Windows 桌面版使用。");
  const selected = await open({
    multiple: false,
    directory: false,
    filters: [{ name: "Excel 文件", extensions: ["xlsx", "xlsm", "xls"] }],
  });
  if (!selected) return undefined;
  if (Array.isArray(selected)) throw new Error("每次只能選擇 1 個 Excel 檔案。");
  return selected;
}

export function importM44ExcelAttachment(projectId: string, testRunId: string, path: string, role: "dropped" | "reference") {
  return invoke<M44AttachmentReference>("import_m44_excel_attachment", { projectId, testRunId, path, role });
}

export function removeM44ExcelAttachment(id: string, testRunId: string) {
  return invoke<void>("remove_m44_excel_attachment", { id, testRunId });
}
