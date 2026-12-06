import { useEffect, useRef, useState } from "react";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { FileSpreadsheet, Trash2, Upload } from "lucide-react";
import { SequentialInput, SequentialInputGroup } from "../../components/SequentialInput";
import { Badge, Button } from "../../components/ui";
import { chooseM44DataFile, importM44DataPair, removeM44DataSource } from "../../data/m44-attachments";
import { isTauriDesktop } from "../../data/word-export";
import { audit, type M44Result, type MeasurementGroup } from "../../domain/model";
import type { TemplateEditorProps } from "../types";
import { formatM44PeakVoltage, formatM44Percent, formatM44Value } from "./calculations";

type Feedback = { tone: "success" | "error" | "info"; message: string };
type M44AttachmentRole = "dropped" | "reference";
type PendingM44File = { path: string; fileName: string };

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
  const [pendingFiles, setPendingFiles] = useState<Partial<Record<M44AttachmentRole, PendingM44File>>>({});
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

  async function stageFile(role: M44AttachmentRole, path: string) {
    if (!projectId) throw new Error("專案尚未初始化，無法匯入 Excel／CSV 資料。");
    const staged = {
      ...pendingFiles,
      [role]: { path, fileName: path.split(/[\\/]/).pop() || path },
    };
    setPendingFiles(staged);
    if (!staged.dropped || !staged.reference) {
      setFeedback({ tone: "info", message: `已選擇 ${staged[role]!.fileName}；請再匯入另一個角色的檔案，兩份齊全後才會驗證與計算。` });
      return;
    }
    const imported = await importM44DataPair(projectId, group.id, staged.dropped.path, staged.reference.path);
    replaceGroup(
      { ...group, m44Attachments: imported.attachments, m44Result: imported.result },
      "attachment.pair-imported",
      `Annex M.4.4：完成兩份 CSV 驗證與計算，共 ${imported.result.validPairCount} 筆有效成對數據`,
    );
    setPendingFiles({});
    setFeedback({
      tone: "success",
      message: `匯入完成：${imported.result.validPairCount.toLocaleString("zh-TW")} 筆有效成對數據；已更新計算結果，未保存原始檔或完整 RAW DATA。`,
    });
  }

  async function importFile(role: M44AttachmentRole) {
    setBusy(true);
    setFeedback(undefined);
    try {
      const path = await chooseM44DataFile();
      if (!path) { setFeedback({ tone: "info", message: "已取消選擇，附件未變更。" }); return; }
      await stageFile(role, path);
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
      await stageFile(role, paths[0]);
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

  function clearPending(role: M44AttachmentRole) {
    setPendingFiles((current) => {
      const next = { ...current };
      delete next[role];
      return next;
    });
    setFeedback({ tone: "info", message: "已取消尚未提交的檔案；既有有效結果未變更。" });
  }

  return <div className="m44-editor">
    <div className="table-title"><div><h2>{group.name}</h2><p>Annex M.4.4 Drop test of equipment containing a secondary lithium battery</p></div><Badge>CSV 規則已啟用</Badge></div>
    <SequentialInputGroup className="m44-meta-grid">
      <label><span>Manufacturer</span><SequentialInput value={group.m44Manufacturer ?? ""} isValidForAutoAdvance={(value) => Boolean(value.trim())} onChange={(event) => replaceGroup({ ...group, m44Manufacturer: event.target.value }, "test-run.manufacturer-updated", "Annex M.4.4：更新 Manufacturer")} /></label>
      <label><span>Type</span><SequentialInput value={group.m44Type ?? ""} isValidForAutoAdvance={(value) => Boolean(value.trim())} onChange={(event) => replaceGroup({ ...group, m44Type: event.target.value }, "test-run.type-updated", "Annex M.4.4：更新 Type")} /></label>
    </SequentialInputGroup>
    <M44MeasurementCard group={group} />
    <section className="m44-attachments">
      <div className="m44-attachment-heading"><div><h3>Excel／CSV 資料匯入</h3><p>請為兩個角色各選 1 個檔案；兩份齊全後才會驗證並計算。各檔先以原始資料檢查候選首筆與後續第 2～10 筆誤差皆 ≤ 0.1%，再從兩檔合格候選中找最早 Time 相同者作為 T0；只計入 T0 至 T0＋24 小時（含兩端）的配對資料。</p></div></div>
      <div className="m44-upload-grid">
        {(["dropped", "reference"] as const).map((role) => {
          const attachment = attachmentFor(role);
          const pending = pendingFiles[role];
          const title = role === "dropped" ? "Battery to be Dropped 匯入口" : "Reference Battery 匯入口";
          return <article ref={(element) => { dropTargets.current[role] = element; }} className={`m44-upload-slot ${attachment ? "is-imported" : ""} ${pending ? "is-pending" : ""} ${dragOverRole === role ? "is-drag-over" : ""}`} key={role}>
            <div className="m44-upload-slot-title"><FileSpreadsheet size={20} /><h4>{title}</h4></div>
            {pending ? <div className="m44-uploaded-file"><div><strong>{pending.fileName}</strong><small>已選擇，等待另一份檔案後一併驗證與計算</small></div><div className="m44-uploaded-actions"><Button type="button" className="button-ghost" disabled={busy} onClick={() => void importFile(role)}><Upload size={14} />重新選擇</Button><Button type="button" className="icon-button danger" disabled={busy} aria-label={`取消 ${pending.fileName}`} onClick={() => clearPending(role)}><Trash2 size={14} /></Button></div></div>
              : attachment ? <div className="m44-uploaded-file"><div><strong>{attachment.fileName}</strong><small>{(attachment.byteLength / 1024).toLocaleString("zh-TW", { maximumFractionDigits: 1 })} KB · 已計算（未保存原始檔）</small></div><div className="m44-uploaded-actions"><Button type="button" className="button-ghost" disabled={busy} onClick={() => void importFile(role)}><Upload size={14} />重新匯入</Button><Button type="button" className="icon-button danger" disabled={busy} aria-label={`移除 ${attachment.fileName}`} onClick={() => void remove(attachment.id, attachment.fileName)}><Trash2 size={14} /></Button></div></div>
              : <><p>{dragOverRole === role ? "放開以匯入此角色" : "拖放 Excel／CSV 至此，或使用按鈕選擇"}</p><Button type="button" disabled={busy} onClick={() => void importFile(role)}><Upload size={15} />匯入 Excel／CSV</Button></>}
          </article>;
        })}
      </div>
      {feedback && <p className={`m44-feedback m44-feedback-${feedback.tone}`}>{feedback.message}</p>}
    </section>
  </div>;
}

// Fixed OOXML grid widths (twips) from the approved ANNEX M.4.4 table.
const M44_COLUMN_WIDTHS = [1872, 2410, 992, 992, 993, 992, 1239, 1239];
const M44_COLUMN_TOTAL = M44_COLUMN_WIDTHS.reduce((sum, width) => sum + width, 0);

function M44Header() {
  return <><colgroup>{M44_COLUMN_WIDTHS.map((width, index) => <col key={index} style={{ width: `${width / M44_COLUMN_TOTAL * 100}%` }} />)}</colgroup><thead><tr><th colSpan={2} rowSpan={2}>Battery source</th><th colSpan={4}>Open Circuit Voltage, V</th><th rowSpan={3}>Voltage difference (%)</th><th rowSpan={3}>Voltage difference not exceed 5%<br />(Pass/ Fail)</th></tr><tr><th colSpan={2}>Initial</th><th colSpan={2}>Max. difference during 24 h period</th></tr><tr><th>Manufacturer</th><th>Type</th><th>Battery to be Dropped</th><th>Reference Battery</th><th>Battery to be Dropped</th><th>Reference Battery</th></tr></thead></>;
}

function M44ResultCells({ group }: { group: MeasurementGroup }) {
  const result = group.m44Result;
  const value = (key: keyof M44Result) => result ? (key === "voltageDifferencePercent" ? formatM44Percent : formatM44Value)(String(result[key])) : "—";
  return <><td>{value("initialDroppedV")}</td><td>{value("initialReferenceV")}</td><td>{(result ? (result.maximumPairDroppedV !== undefined ? formatM44Value(result.maximumPairDroppedV) : formatM44PeakVoltage(result.initialDroppedV, result.maximumDifferenceDroppedV)) : "—")}</td><td>{(result ? (result.maximumPairReferenceV !== undefined ? formatM44Value(result.maximumPairReferenceV) : formatM44PeakVoltage(result.initialReferenceV, result.maximumDifferenceReferenceV)) : "—")}</td><td>{value("voltageDifferencePercent")}</td><td className={result?.verdict === "FAIL" ? "m44-fail" : result?.verdict === "PASS" ? "m44-pass" : ""}>{result?.verdict ?? "—"}</td></>;
}

function M44VoltageFormula() {
  return <div className="m44-formula" aria-label="Voltage Difference (%) = |V dropped − V reference| / V reference × 100%">
    <span>=</span><span className="m44-formula-fraction"><span>|V<sub>dropped</sub> − V<sub>reference</sub>|</span><span>V<sub>reference</sub></span></span><span>× 100%</span>
  </div>;
}

function M44MeasurementField({ label, value, tone = "", formula = false, sourceRow, showSourceRow = false }: { label: string; value: string; tone?: string; formula?: boolean; sourceRow?: number; showSourceRow?: boolean }) {
  return <div className="m44-result-field"><span>{label}</span><output className={`calculated-cell m44-result-value ${tone}`.trim()}>{value}</output>{showSourceRow && <small className="m44-source-row">{sourceRow !== undefined ? `來源檔第 ${sourceRow.toLocaleString("zh-TW")} 行` : "來源行號：—（重新匯入可取得）"}</small>}{formula && <M44VoltageFormula />}</div>;
}

function M44MeasurementCard({ group }: { group: MeasurementGroup }) {
  const result = group.m44Result;
  const value = (key: keyof M44Result) => result ? (key === "voltageDifferencePercent" ? formatM44Percent : formatM44Value)(String(result[key])) : "—";
  const verdictTone = result?.verdict === "FAIL" ? "m44-fail" : result?.verdict === "PASS" ? "m44-pass" : "";
  return <section className="m44-measurement-card" aria-label="M. 4.4 結果欄位">
    <div className="m44-result-block">
      <h3>Open Circuit Voltage, V</h3>
      <div className="m44-result-group-grid">
        <section className="m44-result-group" aria-labelledby={`m44-initial-${group.id}`}>
          <h4 id={`m44-initial-${group.id}`}>Initial</h4>
          <div className="m44-result-field-grid"><M44MeasurementField label="Battery to be Dropped" value={value("initialDroppedV")} sourceRow={result?.initialDroppedSourceRow} showSourceRow /><M44MeasurementField label="Reference Battery" value={value("initialReferenceV")} sourceRow={result?.initialReferenceSourceRow} showSourceRow /></div>
        </section>
        <section className="m44-result-group" aria-labelledby={`m44-maximum-${group.id}`}>
          <h4 id={`m44-maximum-${group.id}`}>Max. difference during 24 h period</h4>
          <div className="m44-result-field-grid"><M44MeasurementField label="Battery to be Dropped" value={(result ? (result.maximumPairDroppedV !== undefined ? formatM44Value(result.maximumPairDroppedV) : formatM44PeakVoltage(result.initialDroppedV, result.maximumDifferenceDroppedV)) : "—")} sourceRow={result?.maximumPairDroppedSourceRow} showSourceRow /><M44MeasurementField label="Reference Battery" value={(result ? (result.maximumPairReferenceV !== undefined ? formatM44Value(result.maximumPairReferenceV) : formatM44PeakVoltage(result.initialReferenceV, result.maximumDifferenceReferenceV)) : "—")} sourceRow={result?.maximumPairReferenceSourceRow} showSourceRow /></div>
        </section>
      </div>
    </div>
    <div className="m44-result-summary-grid"><M44MeasurementField label="Voltage difference (%)" value={value("voltageDifferencePercent")} formula /><M44MeasurementField label="Voltage difference not exceed 5% (Pass/ Fail)" value={result?.verdict ?? "—"} tone={verdictTone} /></div>
    {result && <p className="m44-result-meta">{result.ruleVersion === "m44-stable-before-pair-0p1-v7" ? "Time 成對有效數據" : "舊版計算結果（請重新匯入以套用兩個 Initial 的 0.1% 穩定條件）"}：{result.validPairCount.toLocaleString("zh-TW")} 筆 · T0：{result.t0.replace("T", " ")} · T1：{result.t1.replace("T", " ")}{result.maximumPairTime ? <> · 最大值 Time：{result.maximumPairTime.replace("T", " ")}</> : result.maximumPairTotalTime && <> · 最大值 TotalTime：{result.maximumPairTotalTime}</>}</p>}
  </section>;
}

function M44Row({ group }: { group: MeasurementGroup }) {
  return <tr aria-label={group.name}><td>{group.m44Manufacturer || "—"}</td><td>{group.m44Type || "—"}</td><M44ResultCells group={group} /></tr>;
}

export function AnnexM44Results({ group, groups = [] }: TemplateEditorProps) {
  const active = groups.filter((item) => !item.voidedAt).sort((a, b) => a.sortOrder - b.sortOrder);
  return <div className="m44-results">
    <section><div className="table-title"><div><h2>ANNEX M. 4.4 表格</h2><p>依 Test Run 排序彙總；已作廢的 Test Run 不顯示。</p></div><Badge tone="muted">{active.length} 筆</Badge></div><div className="m44-table-wrap"><table className="m44-table" aria-label="ANNEX M. 4.4 表格"><M44Header /><tbody>{active.map((item) => <M44Row key={item.id} group={item} />)}</tbody></table></div></section>
    <p className="precision-note">CSV 依 Time 與 Voltage 欄位解析，僅保存必要來源資訊、計算結果及判定；不保存原始檔或完整 RAW DATA。Excel 欄位格式尚未取得實檔驗證，若需以 Excel 計算請另提供範例檔。</p>
  </div>;
}
