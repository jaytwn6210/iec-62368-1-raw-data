import { useState } from "react";
import { FileSpreadsheet, Trash2, Upload } from "lucide-react";
import { SequentialInput, SequentialInputGroup } from "../../components/SequentialInput";
import { Badge, Button } from "../../components/ui";
import { chooseM44ExcelFiles, importM44ExcelAttachments, removeM44ExcelAttachment } from "../../data/m44-attachments";
import { audit, type M44Result, type MeasurementGroup } from "../../domain/model";
import type { TemplateEditorProps } from "../types";
import { formatM44Value } from "./calculations";

type Feedback = { tone: "success" | "error" | "info"; message: string };

function message(error: unknown) {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  if (error && typeof error === "object" && "message" in error) return String(error.message);
  return "Excel 附件操作失敗。";
}

export function AnnexM44Editor({ projectId, group, activeItemId, update }: TemplateEditorProps) {
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>();
  const attachments = group.m44Attachments ?? [];

  function replaceGroup(next: MeasurementGroup, action: string, detail: string) {
    update((state) => audit({ ...state, groupsByTestItem: {
      ...state.groupsByTestItem,
      [activeItemId]: (state.groupsByTestItem[activeItemId] ?? []).map((item) => item.id === group.id ? next : item),
    } }, action, group.id, detail));
  }

  async function importFiles() {
    setBusy(true);
    setFeedback(undefined);
    try {
      const paths = await chooseM44ExcelFiles();
      if (!paths.length) { setFeedback({ tone: "info", message: "已取消選擇，附件未變更。" }); return; }
      if (!projectId) throw new Error("專案尚未初始化，無法保存 Excel 附件。");
      const imported = await importM44ExcelAttachments(projectId, group.id, paths);
      replaceGroup({ ...group, m44Attachments: [...attachments, ...imported], m44Result: undefined }, "attachment.imported", `Annex M.4.4：匯入 ${imported.length} 個 Excel 附件`);
      setFeedback({ tone: "success", message: `已附加 ${imported.length} 個 Excel 檔案。` });
    } catch (error) {
      setFeedback({ tone: "error", message: message(error) });
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string, fileName: string) {
    if (!confirm(`確定移除「${fileName}」？`)) return;
    setBusy(true);
    setFeedback(undefined);
    try {
      await removeM44ExcelAttachment(id, group.id);
      replaceGroup({ ...group, m44Attachments: attachments.filter((item) => item.id !== id), m44Result: undefined }, "attachment.removed", `Annex M.4.4：移除 Excel 附件 ${fileName}`);
      setFeedback({ tone: "success", message: `已移除 ${fileName}。` });
    } catch (error) {
      setFeedback({ tone: "error", message: message(error) });
    } finally {
      setBusy(false);
    }
  }

  return <div className="m44-editor">
    <div className="table-title"><div><h2>{group.name}</h2><p>Annex M.4.4 Drop test of equipment containing a secondary lithium battery</p></div><Badge tone="warning">欄位對應待提供</Badge></div>
    <SequentialInputGroup className="m44-meta-grid">
      <label><span>Model</span><SequentialInput value={group.m44Model ?? ""} isValidForAutoAdvance={(value) => Boolean(value.trim())} onChange={(event) => replaceGroup({ ...group, m44Model: event.target.value }, "test-run.model-updated", "Annex M.4.4：更新 Model")} /></label>
      <label><span>Manufacturer</span><SequentialInput value={group.m44Manufacturer ?? ""} isValidForAutoAdvance={(value) => Boolean(value.trim())} onChange={(event) => replaceGroup({ ...group, m44Manufacturer: event.target.value }, "test-run.manufacturer-updated", "Annex M.4.4：更新 Manufacturer")} /></label>
      <label><span>Type</span><SequentialInput value={group.m44Type ?? ""} isValidForAutoAdvance={(value) => Boolean(value.trim())} onChange={(event) => replaceGroup({ ...group, m44Type: event.target.value }, "test-run.type-updated", "Annex M.4.4：更新 Type")} /></label>
    </SequentialInputGroup>
    <section className="m44-attachments">
      <div className="m44-attachment-heading"><div><h3>Excel 原始資料</h3><p>附件只屬於目前 Test Run；累計最多 2 個。第一份為 Battery to be Dropped，第二份為 Reference Battery。</p></div><Button type="button" disabled={busy || attachments.length >= 2} onClick={() => void importFiles()}><Upload size={15} />匯入 Excel</Button></div>
      <div className="m44-attachment-list">
        {attachments.map((attachment, index) => <div className="m44-attachment" key={attachment.id}><FileSpreadsheet size={20} /><div><strong>{attachment.fileName}</strong><small>{index === 0 ? "Battery to be Dropped" : "Reference Battery"} · {(attachment.byteLength / 1024).toLocaleString("zh-TW", { maximumFractionDigits: 1 })} KB</small></div><Button type="button" className="icon-button danger" disabled={busy} aria-label={`移除 ${attachment.fileName}`} onClick={() => void remove(attachment.id, attachment.fileName)}><Trash2 size={14} /></Button></div>)}
        {!attachments.length && <p className="m44-empty">尚未附加 Excel。匯入兩份檔案後，仍需提供工作表與欄位位置才能解析並計算。</p>}
      </div>
      {feedback && <p className={`m44-feedback m44-feedback-${feedback.tone}`}>{feedback.message}</p>}
    </section>
  </div>;
}

function M44Header() {
  return <thead><tr><th colSpan={2}>Battery source</th><th colSpan={4}>Open Circuit Voltage, V</th><th rowSpan={3}>Voltage difference (%)</th><th rowSpan={3}>Voltage difference not exceed 5% (Pass/ Fail)</th></tr><tr><th colSpan={2} /><th colSpan={2}>Initial</th><th colSpan={2}>Max. difference during 24 h period</th></tr><tr><th>Manufacturer</th><th>Type</th><th>Battery to be Dropped</th><th>Reference Battery</th><th>Battery to be Dropped</th><th>Reference Battery</th></tr></thead>;
}

function M44Row({ group }: { group: MeasurementGroup }) {
  const result = group.m44Result;
  const value = (key: keyof M44Result) => result ? formatM44Value(String(result[key])) : "—";
  return <tr aria-label={group.name}><td>{group.m44Manufacturer || "—"}</td><td>{group.m44Type || "—"}</td><td>{value("initialDroppedV")}</td><td>{value("initialReferenceV")}</td><td>{value("maximumDifferenceDroppedV")}</td><td>{value("maximumDifferenceReferenceV")}</td><td>{value("voltageDifferencePercent")}</td><td className={result?.verdict === "FAIL" ? "m44-fail" : result?.verdict === "PASS" ? "m44-pass" : ""}>{result?.verdict ?? "—"}</td></tr>;
}

export function AnnexM44Results({ group, groups = [] }: TemplateEditorProps) {
  const active = groups.filter((item) => !item.voidedAt).sort((a, b) => a.sortOrder - b.sortOrder);
  return <div className="m44-results">
    <section><div className="table-title"><div><h2>M. 4.4 表格</h2><p>{group.name}{group.m44Model ? ` · ${group.m44Model}` : ""}</p></div></div><div className="m44-table-wrap"><table className="m44-table"><M44Header /><tbody><M44Row group={group} /></tbody></table></div></section>
    <section><div className="table-title"><div><h2>ANNEX M. 4.4 表格</h2><p>依 Test Run 排序彙總；已作廢的 Test Run 不顯示。</p></div><Badge tone="muted">{active.length} 筆</Badge></div><div className="m44-table-wrap"><table className="m44-table"><M44Header /><tbody>{active.map((item) => <M44Row key={item.id} group={item} />)}</tbody></table></div></section>
    <p className="precision-note">有效數據與公式已建立規則核心；Excel 工作表、日期、時間及電壓欄位位置尚未提供，因此目前不會解析附件或產生判定。</p>
  </div>;
}
