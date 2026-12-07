import { useState } from "react";
import { SequentialInput, SequentialInputGroup } from "../../components/SequentialInput";
import { Badge, Button } from "../../components/ui";
import { chooseG15Pdf, importG15Pdf } from "../../data/g15-import";
import { audit, type Edition, type MeasurementGroup } from "../../domain/model";
import type { TemplateEditorProps } from "../types";
import { calculateVariation, displayAverage, displayCeiling, processedAverage } from "./calculations";
import "./g15.css";
import { dataFamilyId } from "../../domain/catalog";

type Role = "before" | "after";
const rows = [0, 1, 2, 3, 4] as const;
const empty: [string, string, string, string, string] = ["", "", "", "", ""];
const source = (g: MeasurementGroup, role: Role) => role === "before" ? g.g15Before : g.g15After;
const label = (role: Role) => role === "before" ? "As-received" : "After conditioning Liquid";
const average = (g: MeasurementGroup, role: Role) => displayAverage(processedAverage(source(g, role)?.tensileStrengthMpa, 2), 2);
const clauseLabels = (editions: Edition[]) => [
  editions.includes("2") ? "E2: Annex G.15.3.3" : "",
  editions.some((edition) => edition === "3" || edition === "4") ? `${editions.filter((edition) => edition !== "2").map((edition) => `E${edition}`).join("/")}: Annex G.15.2.3` : "",
].filter(Boolean).join(" · ");

export function G15Editor({ group, activeItemId, selectedEditions, update }: TemplateEditorProps) {
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  function change(patch: Partial<MeasurementGroup>, action: string) {
    const storageId = dataFamilyId(activeItemId);
    update((state) => audit({ ...state, groupsByTestItem: { ...state.groupsByTestItem,
      [storageId]: (state.groupsByTestItem[storageId] ?? []).map((g) => g.id === group.id ? { ...g, ...patch } : g),
    } }, action, group.id, "Annex G.15"));
  }
  function sample(role: Role, index: number, value: string) {
    const next = [...(group.g15Samples?.[role] ?? empty)] as typeof empty;
    next[index] = value;
    change({ g15Samples: { before: group.g15Samples?.before ?? empty, after: group.g15Samples?.after ?? empty, [role]: next } }, "measurement.sample-updated");
  }
  async function importFile(role: Role) {
    setBusy(true); setFeedback("");
    try {
      const path = await chooseG15Pdf();
      if (!path) return;
      const result = await importG15Pdf(path, role);
      change(role === "before" ? { g15Before: result } : { g15After: result }, "attachment.pdf-imported");
      setFeedback(`${label(role)} 已匯入五筆拉伸強度。`);
    } catch (error) { setFeedback(`${error instanceof Error ? error.message : String(error)}；既有資料已保留。`); }
    finally { setBusy(false); }
  }
  return <div className="g15-editor"><div className="table-title"><div><h2>{group.g15ManufacturerModel?.trim() || group.name}</h2><p>{activeItemId === "family-tubing-compatibility-modular-lfc" ? "Annex G.15.3.4 Tubing and fittings compatibility test (For modular LFC)" : clauseLabels(selectedEditions)}</p></div><Badge>{activeItemId === "family-tubing-compatibility-modular-lfc" ? "E4" : selectedEditions.map((edition) => `E${edition}`).join(" / ")}</Badge></div>
    <SequentialInputGroup className="g15-fields"><label className="g15-manufacturer"><span>Manufacture / Model</span><SequentialInput aria-label="Manufacture / Model" value={group.g15ManufacturerModel ?? ""} isValidForAutoAdvance={(value) => Boolean(value.trim())} onChange={(event) => change({ g15ManufacturerModel: event.target.value, name: event.target.value.trim() || `Test Run ${group.sortOrder + 1}` }, "test-run.manufacturer-model-updated")} /></label>
      {(["before", "after"] as const).map((role) => <section className={`g15-group g15-group-${role}`} key={role}><h3>Tensile Strength, {label(role)} (MPa)</h3><div className="g15-grid"><strong>Sample No.</strong><strong>Measured tensile strength (MPa)</strong>{rows.map((i) => <div className="g15-row" key={i}><SequentialInput aria-label={`${role} Sample No. ${i + 1}`} value={group.g15Samples?.[role][i] ?? ""} isValidForAutoAdvance={(value) => Boolean(value.trim())} onChange={(event) => sample(role, i, event.target.value)} /><output title={source(group, role)?.tensileStrengthMpa[i]}>{displayCeiling(source(group, role)?.tensileStrengthMpa[i], 2)}</output></div>)}</div><div className="g15-average">Average: <output>{average(group, role)}</output></div></section>)}
    </SequentialInputGroup><section className="g15-import"><h3>PDF 匯入</h3><div className="g15-import-grid">{(["before", "after"] as const).map((role) => <article key={role}><strong>{label(role)}</strong><p>{source(group, role)?.fileName ?? "尚未選擇檔案"}</p><Button type="button" disabled={busy} onClick={() => void importFile(role)}>{source(group, role) ? "重新匯入 PDF" : "匯入 PDF"}</Button></article>)}</div>{feedback && <p role="status">{feedback}</p>}</section></div>;
}

function ResultBlock({ group }: { group: MeasurementGroup }) {
  const variation = calculateVariation(average(group, "before"), average(group, "after"), 75);
  return <tbody aria-label={group.g15ManufacturerModel?.trim() || group.name}><tr className="g15-first-header"><th>Manufacture / Model</th><th>Sample No.</th><th>Tensile Strength,<br />As-received<br />(MPa)</th><th>Average tensile Strength,<br />As-received<br />(MPa)</th><th>Sample No.</th><th>Tensile Strength,<br />After conditioning Liquid<br />(MPa)</th><th>Average tensile Strength,<br />After conditioning Liquid<br />(MPa)</th><th>Average of after condition<br />As-received * 100%<br />(%)</th></tr>{rows.map((i) => <tr key={i}>{i === 0 && <td rowSpan={5}>{group.g15ManufacturerModel}</td>}<td>{group.g15Samples?.before[i] ?? ""}</td><td>{displayCeiling(group.g15Before?.tensileStrengthMpa[i], 2)}</td>{i === 0 && <td rowSpan={5}>{average(group, "before")}</td>}<td>{group.g15Samples?.after[i] ?? ""}</td><td>{displayCeiling(group.g15After?.tensileStrengthMpa[i], 2)}</td>{i === 0 && <><td rowSpan={5}>{average(group, "after")}</td><td rowSpan={5} className={variation?.verdict === "FAIL" ? "g15-variation-fail" : ""}>{variation?.percent}{variation?.verdict === "FAIL" && <strong>FAIL</strong>}</td></>}</tr>)}</tbody>;
}

export function G15Results({ groups = [], activeItemId, selectedEditions }: TemplateEditorProps) {
  const active = groups.filter((g) => !g.voidedAt).sort((a, b) => a.sortOrder - b.sortOrder);
  const title = activeItemId === "family-tubing-compatibility-modular-lfc" ? "Annex G.15.3.4" : "Annex G.15";
  return <div className="g15-results"><div className="table-title"><div><h2>{title} 計算結果表格</h2>{activeItemId !== "family-tubing-compatibility-modular-lfc" && <p>{clauseLabels(selectedEditions)}</p>}</div></div><div className="g15-table-wrap"><table className="g15-table" aria-label={`${title} 計算結果`}><colgroup>{Array.from({ length: 8 }, (_, i) => <col key={i} />)}</colgroup>{active.map((g) => <ResultBlock key={g.id} group={g} />)}</table></div><p className="precision-note">五筆應力各自無條件進位至小數第二位，再計算平均並進位。百分比為 After 平均值 ÷ Before 平均值 × 100，顯示整數且捨去小數；低於 75% 時標示 FAIL。</p></div>;
}
