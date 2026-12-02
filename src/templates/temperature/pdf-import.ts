import workerUrl from "./pdfjs/pdf.worker.min.mjs?url";
import { extractTemperatureValues, isTextItem, type TemperaturePdfValues } from "./pdf-values";

export async function readTemperaturePdf(file: File): Promise<TemperaturePdfValues & { sha256: string; byteLength: number }> {
  if (!/\.pdf$/i.test(file.name)) throw new Error("請選擇 PDF 檔案。");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length < 5 || new TextDecoder("ascii").decode(bytes.subarray(0, 5)) !== "%PDF-") throw new Error("檔案不是有效的 PDF。");
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const sha256 = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  const { getDocument, GlobalWorkerOptions } = await import("./pdfjs/pdf.min.mjs");
  GlobalWorkerOptions.workerSrc = workerUrl;
  const task = getDocument({ data: bytes });
  try {
    const document = await task.promise;
    const matches: TemperaturePdfValues[] = [];
    try {
      for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
        const page = await document.getPage(pageNumber);
        const content = await page.getTextContent();
        const extracted = extractTemperatureValues(content.items.filter(isTextItem), pageNumber);
        if (extracted) matches.push(extracted);
      }
    } finally {
      await document.destroy();
    }
    if (matches.length !== 1) throw new Error(matches.length ? "PDF 有多個符合的溫升表格，請使用單一 condition 的 PDF。" : "找不到完整的通道與「值 B」或「最大」欄數值；既有資料未變更。");
    return { ...matches[0], sha256, byteLength: file.size };
  } finally {
    await task.destroy();
  }
}
