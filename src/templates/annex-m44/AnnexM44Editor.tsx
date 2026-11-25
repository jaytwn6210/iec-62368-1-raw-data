import { useEffect, useRef, useState } from "react";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { FileSpreadsheet, Trash2, Upload } from "lucide-react";
import { SequentialInput, SequentialInputGroup } from "../../components/SequentialInput";
import { Badge, Button } from "../../components/ui";
import { chooseM44DataFile, importM44DataAttachment, removeM44DataSource } from "../../data/m44-attachments";
import { isTauriDesktop } from "../../data/word-export";
import { audit, type M44Result, type MeasurementGroup } from "../../domain/model";
import type { TemplateEditorProps } from "../types";
import { formatM44Value } from "./calculations";

type Feedback = { tone: "success" | "error" | "info"; message: string };
type M44AttachmentRole = "dropped" | "reference";

function message(error: unknown) {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  if (error && typeof error === "object" && "message" in error) return String(error.message);
  return "Excel／CSV 附件操作失敗。";
}

export function AnnexM44Editor({ projectId, group, activeItemId, update }: TemplateEditorProps) {
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>();
  const [dragOverRole, setDragOverRole] = useState<M44AttachmentRole>();
  const dropTargets = useRef<Record<M44AttachmentRole, HTMLElement | null>>({ dropped: null, reference: null });
  const attachments = group.m44Attachments ?? [];

  function replaceGroup(next: MeasurementGroup, action: string, detail: string) {
    update((state) => audit({ ...state, groupsByTestItem: {
      ...state.groupsByTestItem,
      [activeItemId]: (state.groupsByTestItem[activeItemId] ?? []).map((item) => item.id === group.id ? next : item),
    } }, action, group.id, detail));
  }

  const hasExplicitRoles = attachments.some((attachment) => attachment.role);
  const attachmentFor = (role: M44AttachmentRole) => attachments.find((attachment, index) =>
    attachment.role === role || (!hasExplicitRoles && index === (role === "dropped" ? 0 : 1)));

  async function persistFile(role: M44AttachmentRole, path: string) {
    if (!projectId) throw new Error("專案尚未初始化，無法保存 Excel／CSV 附件。");
    const imported = await importM44DataAttachment(projectId, group.id, path, role);
    const nextAttachments = attachments.filter((attachment, index) =>
      !(attachment.role === role || (!hasExplicitRoles && index === (role === "dropped" ? 0 : 1))));
    replaceGroup({ ...group, m44Attachments: [...nextAttachments, imported], m44Result: undefined }, "attachment.imported", `Annex M.4.4：匯入或取代 ${role === "dropped" ? "Battery to be Dropped" : "Reference Battery"} 來源資訊`);
    setFeedback({ tone: "success", message: `已驗證 ${imported.fileName} 並保存必要來源資訊；未保存原始檔案。` });
  }

  async function importFile(role: M44AttachmentRole) {
    setBusy(true);
    setFeedback(undefined);
    try {
      const path = await chooseM44DataFile();
      if (!path) { setFeedback({ tone: "info", message: "已取消選擇，附件未變更。" }); return; }
      await persistFile(role, path);
    } catch (error) {
      setFeedback({ tone: "error", message: message(error) });
    } finally {
      setBusy(false);
    }
  }

  async function importDroppedFiles(role: M44AttachmentRole, paths: string[]) {
    setDragOverRole(undefined);
    setFeedback(undefined);
    if (paths.length !== 1) {
      setFeedback({ tone: "error", message: "每個匯入口一次只能拖放 1 個 Excel／CSV 檔案。" });
      return;
    }
    setBusy(true);
    try {
      await persistFile(role, paths[0]);
    } catch (error) {
      setFeedback({ tone: "error", message: message(error) });
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!isTauriDesktop()) return;
    let disposed = false;
    let unlisten: (() => void) | undefined;
    const roleAt = (x: number, y: number) => (Object.entries(dropTargets.current) as [M44AttachmentRole, HTMLElement | null][])
      .find(([, element]) => element && x >= element.getBoundingClientRect().left && x <= element.getBoundingClientRect().right && y >= element.getBoundingClientRect().top && y <= element.getBoundingClientRect().bottom)?.[0];
    void (async () => {
      const scaleFactor = await getCurrentWindow().scaleFactor();
      unlisten = await getCurrentWebview().onDragDropEvent((event) => {
        if (disposed || busy) return;
        if (event.payload.type === "leave") { setDragOverRole(undefined); return; }
        const role = roleAt(event.payload.position.x / scaleFactor, event.payload.position.y / scaleFactor);
        if (event.payload.type === "drop") {
          if (role) void importDroppedFiles(role, event.payload.paths);
          else setDragOverRole(undefined);
          return;
        }
        setDragOverRole(role);
      });
      if (disposed) unlisten();
    })().catch((error) => {
      if (!disposed) setFeedback({ tone: "error", message: `無法啟用檔案拖放：${message(error)}` });
    });
    return () => { disposed = true; unlisten?.(); };
  }, [attachments, busy, group, projectId]);

  async function remove(id: string, fileName: string) {
    if (!confirm(`確定移除「${fileName}」？`)) return;
    setBusy(true);
    setFeedback(undefined);
    try {
      await removeM44DataSource(id, group.id);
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
    <M44MeasurementCard group={group} />
    <section className="m44-attachments">
      <div className="m44-attachment-heading"><div><h3>Excel／CSV 資料匯入</h3><p>每個角色一次接受 1 個 Excel 或 CSV，也可直接拖放至指定框。程式只保存必要來源資訊，不保存原始檔或完整 RAW DATA。</p></div></div>
      <div className="m44-upload-grid">
        {(["dropped", "reference"] as const).map((role) => {
          const attachment = attachmentFor(role);
          const title = role === "dropped" ? "Battery to be Dropped 匯入口" : "Reference Battery 匯入口";
          return <article ref={(element) => { dropTargets.current[role] = element; }} className={`m44-upload-slot ${attachment ? "is-imported" : ""} ${dragOverRole === role ? "is-drag-over" : ""}`} key={role}>
            <div className="m44-upload-slot-title"><FileSpreadsheet size={20} /><h4>{title}</h4></div>
            {attachment ? <div className="m44-uploaded-file"><div><strong>{attachment.fileName}</strong><small>{(attachment.byteLength / 1024).toLocaleString("zh-TW", { maximumFractionDigits: 1 })} KB · 來源已驗證（未保存原始檔）</small></div><div className="m44-uploaded-actions"><Button type="button" className="button-ghost" disabled={busy} onClick={() => void importFile(role)}><Upload size={14} />重新匯入</Button><Button type="button" className="icon-button danger" disabled={busy} aria-label={`移除 ${attachment.fileName}`} onClick={() => void remove(attachment.id, attachment.fileName)}><Trash2 size={14} /></Button></div></div>
              : <><p>{dragOverRole === role ? "放開以匯入此角色" : "拖放 Excel／CSV 至此，或使用按鈕選擇"}</p><Button type="button" disabled={busy} onClick={() => void importFile(role)}><Upload size={15} />匯入 Excel／CSV</Button></>}
          </article>;
        })}
      </div>
      {feedback && <p className={`m44-feedback m44-feedback-${feedback.tone}`}>{feedback.message}</p>}
    </section>
  </div>;
}

function M44Header() {
  return <thead><tr><th colSpan={2} aria-hidden="true" /><th colSpan={4}>Open Circuit Voltage, V</th><th rowSpan={3}>Voltage difference (%)</th><th rowSpan={3}>Voltage difference not exceed 5% (Pass/ Fail)</th></tr><tr><th colSpan={2}>Battery source</th><th colSpan={2}>Initial</th><th colSpan={2}>Max. difference during 24 h period</th></tr><tr><th>Manufacturer</th><th>Type</th><th>Battery to be Dropped</th><th>Reference Battery</th><th>Battery to be Dropped</th><th>Reference Battery</th></tr></thead>;
}

function M44ResultCells({ group }: { group: MeasurementGroup }) {
  const result = group.m44Result;
  const value = (key: keyof M44Result) => result ? formatM44Value(String(result[key])) : "—";
  return <><td>{value("initialDroppedV")}</td><td>{value("initialReferenceV")}</td><td>{value("maximumDifferenceDroppedV")}</td><td>{value("maximumDifferenceReferenceV")}</td><td>{value("voltageDifferencePercent")}</td><td className={result?.verdict === "FAIL" ? "m44-fail" : result?.verdict === "PASS" ? "m44-pass" : ""}>{result?.verdict ?? "—"}</td></>;
}

function M44MeasurementField({ label, value, tone = "" }: { label: string; value: string; tone?: string }) {
  return <div className="m44-result-field"><span>{label}</span><output className={`calculated-cell m44-result-value ${tone}`.trim()}>{value}</output></div>;
}

function M44MeasurementCard({ group }: { group: MeasurementGroup }) {
  const result = group.m44Result;
  const value = (key: keyof M44Result) => result ? formatM44Value(String(result[key])) : "—";
  const verdictTone = result?.verdict === "FAIL" ? "m44-fail" : result?.verdict === "PASS" ? "m44-pass" : "";
  return <section className="m44-measurement-card" aria-label="M. 4.4 結果欄位">
    <div className="m44-result-block">
      <h3>Open Circuit Voltage, V</h3>
      <div className="m44-result-group-grid">
        <section className="m44-result-group" aria-labelledby={`m44-initial-${group.id}`}>
          <h4 id={`m44-initial-${group.id}`}>Initial</h4>
          <div className="m44-result-field-grid"><M44MeasurementField label="Battery to be Dropped" value={value("initialDroppedV")} /><M44MeasurementField label="Reference Battery" value={value("initialReferenceV")} /></div>
        </section>
        <section className="m44-result-group" aria-labelledby={`m44-maximum-${group.id}`}>
          <h4 id={`m44-maximum-${group.id}`}>Max. difference during 24 h period</h4>
          <div className="m44-result-field-grid"><M44MeasurementField label="Battery to be Dropped" value={value("maximumDifferenceDroppedV")} /><M44MeasurementField label="Reference Battery" value={value("maximumDifferenceReferenceV")} /></div>
        </section>
      </div>
    </div>
    <div className="m44-result-summary-grid"><M44MeasurementField label="Voltage difference (%)" value={value("voltageDifferencePercent")} /><M44MeasurementField label="Voltage difference not exceed 5% (Pass/ Fail)" value={result?.verdict ?? "—"} tone={verdictTone} /></div>
  </section>;
}

function M44Row({ group }: { group: MeasurementGroup }) {
  return <tr aria-label={group.name}><td>{group.m44Manufacturer || "—"}</td><td>{group.m44Type || "—"}</td><M44ResultCells group={group} /></tr>;
}

export function AnnexM44Results({ group, groups = [] }: TemplateEditorProps) {
  const active = groups.filter((item) => !item.voidedAt).sort((a, b) => a.sortOrder - b.sortOrder);
  return <div className="m44-results">
    <section><div className="table-title"><div><h2>ANNEX M. 4.4 表格</h2><p>依 Test Run 排序彙總；已作廢的 Test Run 不顯示。</p></div><Badge tone="muted">{active.length} 筆</Badge></div><div className="m44-table-wrap"><table className="m44-table" aria-label="ANNEX M. 4.4 表格"><M44Header /><tbody>{active.map((item) => <M44Row key={item.id} group={item} />)}</tbody></table></div></section>
    <p className="precision-note">有效數據與公式已建立規則核心；工作表、日期、時間及電壓欄位位置尚未提供，因此目前只保存必要來源資訊，不保存原始檔或 RAW DATA，也不會產生判定。欄位規則完成後需重新匯入來源檔案。</p>
  </div>;
}
