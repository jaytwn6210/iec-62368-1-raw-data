import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import type { G15PdfExtraction } from "../domain/model";
import { isTauriDesktop } from "./word-export";

export async function chooseG15Pdf(): Promise<string | undefined> {
  if (!isTauriDesktop()) throw new Error("G.15 PDF 匯入僅能在 Windows 桌面版操作。");
  const selected = await open({ multiple: false, directory: false, filters: [{ name: "PDF 文件", extensions: ["pdf"] }] });
  if (!selected) return undefined;
  if (Array.isArray(selected)) throw new Error("每次只能選擇一份 PDF。");
  return selected;
}

export function importG15Pdf(path: string, role: "before" | "after") {
  return invoke<G15PdfExtraction>("import_g15_pdf", { path, role });
}
