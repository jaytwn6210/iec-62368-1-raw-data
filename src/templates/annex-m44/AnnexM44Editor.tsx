import { useState } from "react";
import { FileSpreadsheet, Trash2, Upload } from "lucide-react";
import { SequentialInput, SequentialInputGroup } from "../../components/SequentialInput";
import { Badge, Button } from "../../components/ui";
import { chooseM44ExcelFile, importM44ExcelAttachment, removeM44ExcelAttachment } from "../../data/m44-attachments";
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

  const hasExplicitRoles = attachments.some((attachment) => attachment.role);
  const attachmentFor = (role: "dropped" | "reference") => attachments.find((attachment, index) =>
    attachment.role === role || (!hasExplicitRoles && index === (role === "dropped" ? 0 : 1)));

  async function importFile(role: "dropped" | "reference") {
    setBusy(true);
    setFeedback(undefined);
    try {
      const path = await chooseM44ExcelFile();
      if (!path) { setFeedback({ tone: "info", message: "已取消選擇，附件未變更。" }); return; }
      if (!projectId) throw new Error("專案尚未初始化，無法保存 Excel 附件。");
      const imported = await importM44ExcelAttachment(projectId, group.id, path, role);
      replaceGroup({ ...group, m44Attachments: [...attachments, imported], m44Result: undefined }, "attachment.imported", `Annex M.4.4：匯入 ${role === "dropped" ? "Battery to be Dropped" : "Reference Battery"} Excel 附件`);
      setFeedback({ tone: "success", message: `已附加 ${imported.fileName}。` });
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
      <label><span>Manufacturer</span><SequentialInput value={group.m44Manufacturer ?? ""} isValidForAutoAdvance={(value) => Boolean(value.trim())} onChange={(event) => replaceGroup({ ...group, m44Manufacturer: event.target.value }, "test-run.manufacturer-updated", "Annex M.4.4：更新 Manufacturer")} /></label>
      <label><span>Type</span><SequentialInput value={group.m44Type ?? ""} isValidForAutoAdvance={(value) => Boolean(value.trim())} onChange={(event) => replaceGroup({ ...group, m44Type: event.target.value }, "test-run.type-updated", "Annex M.4.4：更新 Type")} /></label>
    </SequentialInputGroup>
    <section className="m44-attachments">
      <div className="m44-attachment-heading"><div><h3>Excel 原始資料</h3><p>兩個附件只屬於目前 Test Run；每個匯入口各接受 1 個 Excel。</p></div></div>
      <div className="m44-upload-grid">
        {(["dropped", "reference"] as const).map((role) => {
          const attachment = attachmentFor(role);
          const title = role === "dropped" ? "Battery to be Dropped 匯入口" : "Reference Battery 匯入口";
          return <article className={`m44-upload-slot ${attachment ? "is-imported" : ""}`} key={role}>
            <div className="m44-upload-slot-title"><FileSpreadsheet size={20} /><h4>{title}</h4></div>
            {attachment ? <div className="m44-uploaded-file"><div><strong>{attachment.fileName}</strong><small>{(attachment.byteLength / 1024).toLocaleString("zh-TW", { maximumFractionDigits: 1 })} KB · 已匯入</small></div><Button type="button" className="icon-button danger" disabled={busy} aria-label={`移除 ${attachment.fileName}`} onClick={() => void remove(attachment.id, attachment.fileName)}><Trash2 size={14} /></Button></div>
              : <><p>尚未匯入 Excel 檔案</p><Button type="button" disabled={busy} onClick={() => void importFile(role)}><Upload size={15} />匯入 Excel</Button></>}
          </article>;
        })}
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
    <section><div className="table-title"><div><h2>M. 4.4 表格</h2><p>{group.m44Type?.trim() || group.name}</p></div></div><div className="m44-table-wrap"><table className="m44-table"><M44Header /><tbody><M44Row group={group} /></tbody></table></div></section>
    <section><div className="table-title"><div><h2>ANNEX M. 4.4 表格</h2><p>依 Test Run 排序彙總；已作廢的 Test Run 不顯示。</p></div><Badge tone="muted">{active.length} 筆</Badge></div><div className="m44-table-wrap"><table className="m44-table"><M44Header /><tbody>{active.map((item) => <M44Row key={item.id} group={item} />)}</tbody></table></div></section>
    <p className="precision-note">有效數據與公式已建立規則核心；Excel 工作表、日期、時間及電壓欄位位置尚未提供，因此目前不會解析附件或產生判定。</p>
  </div>;
}
