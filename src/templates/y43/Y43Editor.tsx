import { useState } from "react";
import { FileText, Upload } from "lucide-react";
import { SequentialInput, SequentialInputGroup } from "../../components/SequentialInput";
import { Badge, Button } from "../../components/ui";
import { chooseY43Pdf, importY43Pdf } from "../../data/y43-import";
import { audit, type MeasurementGroup, type Y43PdfExtraction, type Y43SampleGroup } from "../../domain/model";
import type { TemplateEditorProps } from "../types";
import { calculateVariation, displayAverage, displayCeiling, processedAverage } from "./calculations";
import "./y43.css";

type Role = "before" | "after";
const DEFINITIONS: { key: Y43SampleGroup; title: string; role: Role; field: "tensileStrengthMpa" | "elongationMm"; decimalPlaces: 0 | 2 }[] = [
  { key: "beforeTensile", title: "Measured tensile strength before aged (MPa)", role: "before", field: "tensileStrengthMpa", decimalPlaces: 2 },
  { key: "afterTensile", title: "Measured tensile strength after aged (MPa)", role: "after", field: "tensileStrengthMpa", decimalPlaces: 2 },
  { key: "beforeElongation", title: "Measured elongation before aged (mm)", role: "before", field: "elongationMm", decimalPlaces: 0 },
  { key: "afterElongation", title: "Measured elongation after aged (mm)", role: "after", field: "elongationMm", decimalPlaces: 0 },
];
const EMPTY: [string, string, string] = ["", "", ""];

function attachment(group: MeasurementGroup, role: Role): Y43PdfExtraction | undefined {
  return role === "before" ? group.y43Before : group.y43After;
}

export function Y43Editor({ group, activeItemId, update }: TemplateEditorProps) {
  const [busy, setBusy] = useState<Role>();
  const [feedback, setFeedback] = useState("");
  const [failed, setFailed] = useState(false);
  function change(patch: Partial<MeasurementGroup>, action: string, detail: string) {
    update((state) => audit({ ...state, groupsByTestItem: { ...state.groupsByTestItem,
      [activeItemId]: (state.groupsByTestItem[activeItemId] ?? []).map((item) => item.id === group.id ? { ...item, ...patch } : item),
    } }, action, group.id, detail));
  }
  function sample(key: Y43SampleGroup, index: number, value: string) {
    const next = [...(group.y43Samples?.[key] ?? EMPTY)] as [string, string, string];
    next[index] = value;
    change({ y43Samples: { beforeTensile: group.y43Samples?.beforeTensile ?? EMPTY,
      beforeElongation: group.y43Samples?.beforeElongation ?? EMPTY,
      afterTensile: group.y43Samples?.afterTensile ?? EMPTY,
      afterElongation: group.y43Samples?.afterElongation ?? EMPTY, [key]: next } },
      "measurement.sample-updated", `Y.4.3 ${key} Sample No. ${index + 1}`);
  }
  async function importFile(role: Role) {
    setFeedback(""); setFailed(false); setBusy(role);
    try {
      const path = await chooseY43Pdf();
      if (!path) return;
      const extracted = await importY43Pdf(path, role);
      change(role === "before" ? { y43Before: extracted } : { y43After: extracted },
        "attachment.pdf-imported", `Y.4.3 ${role} PDF：${extracted.fileName}；SHA-256 ${extracted.sha256}`);
      setFeedback(`${role === "before" ? "Before aged" : "After aged"} 匯入成功：已擷取三筆應力與三筆位移。`);
    } catch (error) {
      setFailed(true);
      setFeedback(`${error instanceof Error ? error.message : String(error)} 既有有效資料已保留。`);
    } finally { setBusy(undefined); }
  }
  return <div className="y43-editor">
    <div className="table-title"><div><h2>{group.y43ManufacturerModel?.trim() || group.name}</h2><p>Y.4.3 Tensile strength and elongation tests</p></div><Badge>E3 / E4</Badge></div>
    <SequentialInputGroup className="y43-fields">
      <label className="y43-manufacturer"><span>Manufacturer / Model</span><SequentialInput aria-label="Manufacturer / Model" value={group.y43ManufacturerModel ?? ""} isValidForAutoAdvance={(value) => Boolean(value.trim())} onChange={(event) => change({ y43ManufacturerModel: event.target.value, name: event.target.value.trim() || `Test Run ${group.sortOrder + 1}` }, "test-run.manufacturer-model-updated", "Y.4.3 Manufacturer / Model")} /></label>
      {DEFINITIONS.map((definition) => {
        const source = attachment(group, definition.role);
        const values = source?.[definition.field];
        return <section className={`y43-group y43-group-${definition.role}`} key={definition.key}><h3>{definition.title}</h3><div className="y43-grid"><strong>Sample No.</strong><strong>{definition.title}</strong>{[0, 1, 2].map((index) => {
          const sampleValue = group.y43Samples?.[definition.key]?.[index] ?? "";
          return <div className="y43-row" key={index}><SequentialInput className={`y43-sample-input ${sampleValue.trim() ? "is-filled" : "is-empty"}`} aria-label={`${definition.key} Sample No. ${index + 1}`} value={sampleValue} isValidForAutoAdvance={(value) => Boolean(value.trim())} onChange={(event) => sample(definition.key, index, event.target.value)} /><output aria-label={`${definition.title} ${index + 1}`} title={values?.[index] ? `完整精度：${values[index]}` : undefined}>{displayCeiling(values?.[index], definition.decimalPlaces)}</output></div>;
        })}</div><div className="y43-average">Average {definition.title.replace(/^Measured /, "")}: <output title={processedAverage(values, definition.decimalPlaces)}>{displayAverage(processedAverage(values, definition.decimalPlaces), definition.decimalPlaces)}</output></div></section>;
      })}
    </SequentialInputGroup>
    <section className="y43-import"><h3>PDF 匯入</h3><div className="y43-import-grid">{(["before", "after"] as const).map((role) => {
      const source = attachment(group, role);
      return <article key={role}><div className="y43-import-title"><FileText size={19} /><strong>{role === "before" ? "Before aged" : "After aged"}</strong></div><p>{source ? `${source.fileName} · ${(source.byteLength / 1024).toFixed(1)} KB · 已擷取 3 筆` : "選擇固定版型單頁 PDF"}</p><Button type="button" disabled={Boolean(busy)} onClick={() => void importFile(role)}><Upload size={15} />{source ? "重新匯入 PDF" : "匯入 PDF"}</Button></article>;
    })}</div>{feedback && <p role="status" className={failed ? "y43-error" : "y43-success"}>{feedback}</p>}</section>
  </div>;
}

function ResultBlock({ group }: { group: MeasurementGroup }) {
  const sample = (key: Y43SampleGroup, index: number) => group.y43Samples?.[key]?.[index] ?? "";
  const value = (role: Role, field: "tensileStrengthMpa" | "elongationMm", index: number) => {
    const raw = attachment(group, role)?.[field]?.[index];
    return raw ? displayCeiling(raw, field === "tensileStrengthMpa" ? 2 : 0) : "";
  };
  const avg = (role: Role, field: "tensileStrengthMpa" | "elongationMm") => {
    const places = field === "tensileStrengthMpa" ? 2 : 0;
    const source = attachment(group, role);
    return source ? displayAverage(processedAverage(source[field], places), places) : "";
  };
  const tensileVariation = calculateVariation(avg("before", "tensileStrengthMpa"), avg("after", "tensileStrengthMpa"), 75);
  const elongationVariation = calculateVariation(avg("before", "elongationMm"), avg("after", "elongationMm"), 60);
  const variationCell = (result: ReturnType<typeof calculateVariation>, limit: 75 | 60) =>
    <td rowSpan={3} className={result?.verdict === "FAIL" ? "y43-variation-fail" : ""} aria-label={result ? `${result.percent}% ${result.verdict}` : undefined} title={result?.verdict === "FAIL" ? `低於 ${limit}%：FAIL` : undefined}>{result?.percent}{result?.verdict === "FAIL" && <strong>FAIL</strong>}</td>;
  return <tbody aria-label={group.y43ManufacturerModel?.trim() || group.name}>
    <tr className="y43-first-header"><th>Manufacturer<br />/ Model</th><th>Sample No.</th><th>Measured<br />tensile<br />strength<br />before aged<br />(MPa)</th><th>Average<br />tensile<br />strength<br />before aged<br />(MPa)</th><th>Sample No.</th><th>Measured<br />tensile<br />strength after<br />aged<br />(MPa)</th><th>Average<br />tensile<br />strength after<br />aged<br />(MPa)</th><th>The tensile<br />strength<br />variation (%)</th></tr>
    {[0, 1, 2].map((index) => <tr key={`t-${index}`}>{index === 0 && <td rowSpan={7}>{group.y43ManufacturerModel}</td>}<td>{sample("beforeTensile", index)}</td><td>{value("before", "tensileStrengthMpa", index)}</td>{index === 0 && <td rowSpan={3}>{avg("before", "tensileStrengthMpa")}</td>}<td>{sample("afterTensile", index)}</td><td>{value("after", "tensileStrengthMpa", index)}</td>{index === 0 && <><td rowSpan={3}>{avg("after", "tensileStrengthMpa")}</td>{variationCell(tensileVariation, 75)}</>}</tr>)}
    <tr className="y43-second-header"><th>Sample No.</th><th>Measured<br />elongation<br />before aged<br />(mm)</th><th>Average<br />elongation<br />before aged<br />(mm)</th><th>Sample No.</th><th>Measured<br />elongation<br />after aged<br />(mm)</th><th>Average<br />elongation<br />after aged<br />(mm)</th><th>The<br />elongation<br />variation (%)</th></tr>
    {[0, 1, 2].map((index) => <tr key={`e-${index}`}><td>{sample("beforeElongation", index)}</td><td>{value("before", "elongationMm", index)}</td>{index === 0 && <td rowSpan={3}>{avg("before", "elongationMm")}</td>}<td>{sample("afterElongation", index)}</td><td>{value("after", "elongationMm", index)}</td>{index === 0 && <><td rowSpan={3}>{avg("after", "elongationMm")}</td>{variationCell(elongationVariation, 60)}</>}</tr>)}
  </tbody>;
}

export function Y43Results({ groups = [] }: TemplateEditorProps) {
  const active = groups.filter((item) => !item.voidedAt).sort((a, b) => a.sortOrder - b.sortOrder);
  return <div className="y43-results"><div className="table-title"><div><h2>Y.4.3 計算結果表格</h2><p>Test Run 依序接續在同一張表格。</p></div><Badge tone="muted">{active.length} 筆</Badge></div><div className="y43-table-wrap"><table className="y43-table" aria-label="Y.4.3 計算結果"><colgroup>{Array.from({ length: 8 }, (_, index) => <col key={index} />)}</colgroup>{active.map((item) => <ResultBlock key={item.id} group={item} />)}</table></div><p className="precision-note">應力與延伸量先各自無條件進位，再以三筆處理值算出平均並進位。Variation = After 平均值 ÷ Before 平均值 × 100，顯示整數且捨去小數；應力低於 75%、延伸量低於 60% 時標示 FAIL。</p></div>;
}
