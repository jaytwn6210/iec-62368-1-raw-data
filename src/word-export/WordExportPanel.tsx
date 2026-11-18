import { FileCheck2, FileOutput, FolderOpen, RotateCcw } from "lucide-react";
import { useState } from "react";
import { Badge, Button } from "../components/ui";
import { audit, type Edition, type MeasurementGroup, type ProjectState } from "../domain/model";
import { WordExportIssue, type WordDocumentInfo } from "../domain/word-export";
import { chooseWordDocument, inspectWordDocument, isTauriDesktop, writeWordDocument } from "../data/word-export";
import { createWordExportRequest, getWordFieldMapping } from "./mapping-registry";

interface WordExportPanelProps {
  familyId: string;
  editions: Edition[];
  testRuns: MeasurementGroup[];
  project: ProjectState;
  update: (mutator: (project: ProjectState) => ProjectState) => void;
}

type Feedback = { tone: "success" | "error" | "info"; message: string };

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  if (error && typeof error === "object" && "message" in error) return String(error.message);
  return "發生未預期的 Word 匯出錯誤。";
}

export function WordExportPanel({ familyId, editions, testRuns, project, update }: WordExportPanelProps) {
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>();
  const settings = project.wordExport ?? {};
  const mapping = getWordFieldMapping(familyId);
  const desktop = isTauriDesktop();

  function rememberDocument(info: WordDocumentInfo) {
    const now = new Date().toISOString();
    update((state) => audit({
      ...state,
      wordExport: {
        documentPath: info.path,
        documentName: info.fileName,
        selectedAt: now,
        lastValidatedAt: now,
      },
    }, "word-export.document-selected", state.id, `指定 ${info.fileName}`));
  }

  async function selectDocument() {
    setBusy(true);
    setFeedback(undefined);
    try {
      const path = await chooseWordDocument();
      if (!path) {
        setFeedback({ tone: "info", message: "已取消選擇，原 Word 設定未變更。" });
        return;
      }
      const info = await inspectWordDocument(path);
      rememberDocument(info);
      setFeedback({ tone: "success", message: `已指定並驗證 ${info.fileName}。` });
    } catch (error) {
      setFeedback({ tone: "error", message: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  async function validateDocument() {
    if (!settings.documentPath) return;
    setBusy(true);
    setFeedback(undefined);
    try {
      const info = await inspectWordDocument(settings.documentPath);
      rememberDocument(info);
      setFeedback({ tone: "success", message: `Word 文件可讀取，大小 ${info.byteLength.toLocaleString("zh-TW")} bytes。` });
    } catch (error) {
      setFeedback({ tone: "error", message: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  function resetDocument() {
    const previousName = settings.documentName ?? "Word 文件";
    update((state) => audit({ ...state, wordExport: {} }, "word-export.document-reset", state.id, `重置 ${previousName}`));
    setFeedback({ tone: "info", message: "已重置共用 Word 文件設定，未刪除或修改原檔案。" });
  }

  async function exportCurrentItem() {
    setBusy(true);
    setFeedback(undefined);
    try {
      const request = createWordExportRequest(settings.documentPath, { familyId, editions, testRuns });
      const result = await writeWordDocument(request);
      update((state) => audit(state, "word-export.completed", familyId, `寫入 ${result.updatedFields} 個欄位`));
      setFeedback({ tone: "success", message: `已寫入 ${result.updatedFields} 個欄位。` });
    } catch (error) {
      const message = errorMessage(error);
      setFeedback({ tone: "error", message });
      if (!(error instanceof WordExportIssue && error.code === "mapping_not_configured")) {
        update((state) => audit(state, "word-export.failed", familyId, message));
      }
    } finally {
      setBusy(false);
    }
  }

  return <div className="word-export-panel">
    <div className="table-title">
      <div><h2>Word 測試數據匯出</h2><p>所有測試項目共用同一個 DOCX；每個測項各自提供欄位映射。</p></div>
      <Badge tone={mapping ? "warning" : "muted"}>{mapping ? `Mapping ${mapping.mappingVersion}` : "尚未設定 Mapping"}</Badge>
    </div>

    {!desktop && <div className="word-export-notice">瀏覽器預覽不具備本機檔案權限；選擇、檢查與寫入 DOCX 須在 Windows 桌面版操作。</div>}

    <div className="word-document-card">
      <div className="word-document-icon"><FileOutput size={24} /></div>
      <div className="word-document-detail">
        <strong>{settings.documentName ?? "尚未指定共用 Word 文件"}</strong>
        <span title={settings.documentPath}>{settings.documentPath ?? "請選擇既有的 .docx 文件"}</span>
        {settings.lastValidatedAt && <small>最後驗證：{new Date(settings.lastValidatedAt).toLocaleString("zh-TW")}</small>}
      </div>
      <div className="word-document-actions">
        <Button className="button-ghost" disabled={busy || !desktop} onClick={() => void selectDocument()}><FolderOpen size={15} />{settings.documentPath ? "重新指定" : "選擇 DOCX"}</Button>
        <Button className="button-ghost" disabled={busy || !desktop || !settings.documentPath} onClick={() => void validateDocument()}><FileCheck2 size={15} />檢查</Button>
        <Button className="button-ghost" disabled={busy || !settings.documentPath} onClick={resetDocument}><RotateCcw size={15} />重置</Button>
      </div>
    </div>

    <div className="word-export-summary">
      <span>目前測項</span><strong>{familyId}</strong>
      <span>Test Run</span><strong>{testRuns.filter((run) => !run.voidedAt).length} 組</strong>
      <span>寫入策略</span><strong>僅更新 Mapping 指定欄位</strong>
    </div>

    {feedback && <div className={`word-export-feedback ${feedback.tone}`} role="status">{feedback.message}</div>}

    <div className="word-export-footer">
      <p>{mapping ? "寫入時只更新此測項 Mapping 指定的 Word 欄位；其他內容與版面保持不變。" : "未設定 Mapping 時會在寫檔前停止，不會修改 Word。實際欄位位置將隨各測項分別定義。"}</p>
      <Button disabled={busy || !desktop || !settings.documentPath || !testRuns.some((run) => !run.voidedAt)} onClick={() => void exportCurrentItem()}><FileOutput size={15} />寫入目前測項</Button>
    </div>
  </div>;
}
