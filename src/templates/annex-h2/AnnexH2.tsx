import { useEffect, useState } from "react";
import { Badge, Button } from "../../components/ui";
import { SequentialInput, SequentialInputGroup, SequentialSelect } from "../../components/SequentialInput";
import { audit, uid, type H2RowData, type MeasurementGroup, type MeasurementRow } from "../../domain/model";
import type { TemplateEditorProps } from "../types";
import { displayMilliamp, displayedH2TimeMs, formatH2Time, H2_LOCATIONS, h2RowData, h2RunName, isValidH2Number } from "./calculations";
import { evaluateITS1, formatITS1WarningNumber, type ITS1Evaluation } from "./its1";
import { evaluateITS2, type ITS2Evaluation } from "./its2";

const NUMERIC_FIELDS = ["vdc", "vp", "vpp", "t1Ms", "t2Ms"] as const;
const FIELD_LABELS = ["Vdc", "Vp", "Vpp", "t1 (ms)", "t2 (ms)"];
const alertedITS1Signatures = new Map<string, string>();
const alertedITS2Signatures = new Map<string, string>();
let activeWarningProjectId: string | undefined;

interface ITS1Warning {
  key: string;
  signature: string;
  runName: string;
  condition: string;
  ringing: string;
  location: string;
  t1Ms: string;
  evaluation: ITS1Evaluation;
}

interface ITS2Warning {
  key: string;
  signature: string;
  runName: string;
  condition: string;
  location: string;
  evaluation: ITS2Evaluation;
}

function updateH2Run(props: TemplateEditorProps, change: (run: MeasurementGroup) => MeasurementGroup, action: string, detail: string) {
  props.update((state) => audit({
    ...state,
    groupsByTestItem: {
      ...state.groupsByTestItem,
      [props.activeItemId]: (state.groupsByTestItem[props.activeItemId] ?? []).map((run) => run.id === props.group.id ? change(run) : run),
    },
  }, action, props.group.id, detail));
}

function fixedRows(run: MeasurementGroup): MeasurementRow[] {
  return H2_LOCATIONS.map((location, index) => {
    const existing = run.rows.find((row) => row.h2?.location === location.id);
    return existing ? { ...existing, sequence: index + 1 } : { id: uid(), sequence: index + 1, h2: h2RowData(undefined, location.id) };
  });
}

function updateH2Row(props: TemplateEditorProps, location: H2RowData["location"], patch: Partial<H2RowData>, detail: string) {
  updateH2Run(props, (run) => ({ ...run, rows: fixedRows(run).map((row) => row.h2?.location === location ? { ...row, h2: { ...h2RowData(row, location), ...patch } } : row) }), "measurement.updated", detail);
}

export function AnnexH2Editor(props: TemplateEditorProps) {
  const { group } = props;
  useEffect(() => {
    if (group.rows.length === 3 && H2_LOCATIONS.every((location) => group.rows.some((row) => row.h2?.location === location.id))) return;
    updateH2Run(props, (run) => ({ ...run, rows: fixedRows(run) }), "measurement.rows-initialized", "Annex H.2：建立三個固定 Location");
  }, [group, props.activeItemId]);

  const condition = group.h2Condition ?? "";
  const description = group.h2FaultDescription ?? "";
  function changeCondition(value: "normal" | "single-fault") {
    updateH2Run(props, (run) => ({ ...run, h2Condition: value, name: h2RunName(value, run.h2FaultDescription) }), "group.renamed", `Annex H.2：選擇 ${value}`);
  }

  return <div className="h2-editor">
    <div className="table-title"><div><h2>{group.h2Condition ? h2RunName(group.h2Condition, group.h2FaultDescription) : group.name}</h2><p>Annex H.2 · 測試資料</p></div><Badge tone="warning">demo／不可用於合規判定</Badge></div>
    <div className="h2-run-controls">
      <label>Test Run {group.sortOrder + 1} 條件
        <select aria-label="Test Run 條件" className={condition ? undefined : "h2-select-pending"} value={condition} onChange={(event) => changeCondition(event.target.value as "normal" | "single-fault")}>
          <option value="" disabled>請選擇</option><option value="normal">Normal</option><option value="single-fault">Single-fault:</option>
        </select>
      </label>
      {condition === "single-fault" && <label>故障說明
        <SequentialInput autoAdvance={false} aria-label="Single-fault 故障說明" placeholder="例：U7 pin 2 to 1 short" value={description} onChange={(event) => {
          const next = event.target.value;
          updateH2Run(props, (run) => ({ ...run, h2FaultDescription: next, name: h2RunName("single-fault", next) }), "group.renamed", "Annex H.2：更新 Single-fault 說明");
        }} />
      </label>}
    </div>
    <div className="h2-table-wrap"><SequentialInputGroup>
      <table className="h2-data-table" aria-label="Annex H.2 測試資料">
        <thead><tr><th>Location</th><th>Vdc</th><th>Vp</th><th>Vpp</th><th>t1 (ms)</th><th>t2 (ms)</th><th>響鈴形式</th></tr></thead>
        <tbody>{H2_LOCATIONS.map((location) => {
          const data = h2RowData(group.rows.find((row) => row.h2?.location === location.id), location.id);
          return <tr key={location.id}>
            <th scope="row">{location.dataLabel}</th>
            {NUMERIC_FIELDS.map((field, index) => <td key={field}><SequentialInput className="numeric-input" aria-label={`${location.dataLabel} ${FIELD_LABELS[index]}`} inputMode="decimal" value={data[field]} aria-invalid={Boolean(data[field].trim() && !isValidH2Number(data[field]))} isValidForAutoAdvance={isValidH2Number} onChange={(event) => updateH2Row(props, location.id, { [field]: event.target.value }, `${location.dataLabel} ${FIELD_LABELS[index]}`)} /></td>)}
            <td><SequentialSelect aria-label={`${location.dataLabel} 響鈴形式`} className={data.ringing ? undefined : "h2-select-pending"} value={data.ringing} onChange={(event) => updateH2Row(props, location.id, { ringing: event.target.value as H2RowData["ringing"] }, `${location.dataLabel} 響鈴形式`)}><option value="">請選擇</option><option value="intermittent">間歇性</option><option value="continuous">連續性</option></SequentialSelect></td>
          </tr>;
        })}</tbody>
      </table>
    </SequentialInputGroup></div>
  </div>;
}

export function AnnexH2Results(props: TemplateEditorProps) {
  const runs = [...(props.groups ?? [props.group])].filter((run) => !run.voidedAt).sort((a, b) => a.sortOrder - b.sortOrder);
  const [warnings, setWarnings] = useState<ITS1Warning[]>([]);
  const [its2Warnings, setITS2Warnings] = useState<ITS2Warning[]>([]);
  const resultRows = runs.flatMap((run) => H2_LOCATIONS.map((location) => {
    const row = run.rows.find((candidate) => candidate.h2?.location === location.id);
    const data = h2RowData(row, location.id);
    const evaluation = evaluateITS1(run, data);
    const its2 = evaluateITS2(run, data, evaluation);
    const key = `${props.projectId ?? "preview"}:${run.id}:${location.id}`;
    const runName = run.h2Condition ? h2RunName(run.h2Condition, run.h2FaultDescription) : run.name;
    const signature = JSON.stringify([runName, run.h2Condition, data.ringing, data.t1Ms, data.vp, data.vpp, evaluation.calculation?.displayMa, evaluation.limitMa]);
    const its2Signature = JSON.stringify([runName, run.h2Condition, data.ringing, data.t1Ms, data.t2Ms, data.vdc, evaluation.calculation?.displayMa, its2.calculation?.displayMa, its2.limitMa]);
    return { run, location, data, evaluation, its2, key, runName, signature, its2Signature };
  }));

  useEffect(() => {
    if (activeWarningProjectId !== props.projectId) {
      alertedITS1Signatures.clear();
      alertedITS2Signatures.clear();
      activeWarningProjectId = props.projectId;
    }
    const currentFailures = new Map(resultRows.filter((item) => item.evaluation.status === "FAIL").map((item) => [item.key, item.signature]));
    for (const key of alertedITS1Signatures.keys()) if (!currentFailures.has(key)) alertedITS1Signatures.delete(key);
    const fresh = resultRows.filter((item) => item.evaluation.status === "FAIL" && alertedITS1Signatures.get(item.key) !== item.signature).map((item) => {
      alertedITS1Signatures.set(item.key, item.signature);
      return {
        key: item.key, signature: item.signature, runName: item.runName,
        condition: item.run.h2Condition === "normal" ? "Normal" : "Single-fault",
        ringing: item.data.ringing === "continuous" ? "連續性" : "間歇性",
        location: item.location.resultLabel, t1Ms: displayedH2TimeMs(item.data.t1Ms) ?? item.data.t1Ms, evaluation: item.evaluation,
      };
    });
    setWarnings((previous) => {
      const retained = previous.filter((warning) => currentFailures.get(warning.key) === warning.signature);
      return fresh.length || retained.length !== previous.length ? [...retained, ...fresh] : previous;
    });
    const currentITS2Failures = new Map(resultRows.filter((item) => item.its2.status === "FAIL").map((item) => [item.key, item.its2Signature]));
    for (const key of alertedITS2Signatures.keys()) if (!currentITS2Failures.has(key)) alertedITS2Signatures.delete(key);
    const freshITS2 = resultRows.filter((item) => item.its2.status === "FAIL" && alertedITS2Signatures.get(item.key) !== item.its2Signature).map((item) => {
      alertedITS2Signatures.set(item.key, item.its2Signature);
      return {
        key: item.key, signature: item.its2Signature, runName: item.runName,
        condition: item.run.h2Condition === "normal" ? "Normal" : "Single-fault",
        location: item.location.resultLabel, evaluation: item.its2,
      };
    });
    setITS2Warnings((previous) => {
      const retained = previous.filter((warning) => currentITS2Failures.get(warning.key) === warning.signature);
      return freshITS2.length || retained.length !== previous.length ? [...retained, ...freshITS2] : previous;
    });
  });

  const outOfRange = resultRows.filter((item) => item.evaluation.status === "out-of-range");
  const warning = warnings[0];
  const its2Warning = !warning ? its2Warnings[0] : undefined;
  return <div className="h2-results">
    <div className="table-title"><div><h2>計算結果</h2><p>Annex H.2 · {runs.length} 組 Test Run</p></div><Badge tone="warning">demo／不可用於合規判定</Badge></div>
    <div className="h2-results-wrap"><table className="h2-results-table" aria-label="Annex H.2 計算結果" data-result-export="true">
      <colgroup><col className="h2-condition-col" />{Array.from({ length: 7 }, (_, index) => <col key={index} />)}</colgroup>
      <thead><tr><th>Condition</th><th>I<sub>DC</sub><br />(mA)</th><th>I<sub>P</sub><br />(mA)</th><th>I<sub>PP</sub><br />(mA)</th><th>t<sub>1</sub><br />(ms)</th><th>t<sub>2</sub><br />(ms)</th><th>I<sub>TS1</sub><br />(mA)</th><th>I<sub>TS2</sub><br />(mA)</th></tr></thead>
      {runs.map((run) => <tbody key={run.id}>
        <tr className="h2-run-divider"><th colSpan={8} scope="rowgroup">{run.h2Condition ? h2RunName(run.h2Condition, run.h2FaultDescription) : run.name}</th></tr>
        {H2_LOCATIONS.map((location) => {
          const data = h2RowData(run.rows.find((row) => row.h2?.location === location.id), location.id);
          const evaluation = evaluateITS1(run, data);
          const its2 = evaluateITS2(run, data, evaluation);
          const its1Display = evaluation.status === "inactive" ? "" : evaluation.status === "incomplete" ? "--" : evaluation.calculation?.displayMa ?? "--";
          const its2Display = its2.status === "inactive" ? "" : its2.status === "incomplete" ? "--" : its2.calculation?.displayMa ?? "--";
          return <tr key={location.id}><th scope="row">{location.resultLabel}</th>
            <td>{displayMilliamp(data.vdc)}</td><td>{displayMilliamp(data.vp)}</td><td>{displayMilliamp(data.vpp)}</td>
            <td>{formatH2Time(data.t1Ms)}</td><td>{formatH2Time(data.t2Ms)}</td>
            <td className={evaluation.status === "FAIL" ? "h2-its1-fail" : ""} aria-label={evaluation.status === "inactive" ? "未選擇測試條件或響鈴形式，ITS1 留空" : `ITS1 ${its1Display} ${evaluation.status}`}>
              {its1Display}{evaluation.status === "FAIL" && <small>FAIL</small>}
            </td><td className={its2.status === "FAIL" ? "h2-its2-fail" : ""} aria-label={its2.status === "inactive" ? "未選擇測試條件或響鈴形式，ITS2 留空" : `ITS2 ${its2Display} ${its2.status}`}>
              {its2Display}{its2.status === "FAIL" && <small>FAIL</small>}
            </td>
          </tr>;
        })}
      </tbody>)}
    </table></div>
    {outOfRange.map((item) => <p className="h2-curve-notice" role="alert" key={item.key}>{item.runName} · {item.location.resultLabel}：t1 超出 Figure H.2 適用範圍（{item.data.t1Ms} ms）；ITS1 暫不判定。</p>)}
    <p className="precision-note">IDC、IP、IPP 依原始輸入除以 5；後續計算引用各欄目前顯示的數值，時間以 ms 換算。ITS1 與 ITS2 依顯示後數值判定。</p>
    {warning && <div className="h2-warning-overlay" onKeyDown={(event) => { if (event.key === "Escape") setWarnings((items) => items.slice(1)); }}>
      <div className="h2-warning-dialog" role="alertdialog" aria-modal="true" aria-label="ITS1 超限警示">
        <h3>ITS1 超限警示</h3>
        <p><strong>Test Run：</strong>{warning.runName}　<strong>Location：</strong>{warning.location}</p>
        <p><strong>測試條件：</strong>{warning.condition}　<strong>響鈴形式：</strong>{warning.ringing}　<strong>t1：</strong>{warning.t1Ms} ms</p>
        <p><strong>ITS1：</strong>{warning.evaluation.calculation?.displayMa} mA　<strong>ITS1_Limit：</strong>{formatITS1WarningNumber(warning.evaluation.limitMa)} mA</p>
        <p><strong>ITS1 公式：</strong>{warning.evaluation.calculation?.formulaText}</p>
        <p><strong>限制值公式：</strong>{warning.evaluation.limitFormula}</p>
        {warning.evaluation.curveFormula && <p><strong>Figure H.2 曲線公式：</strong>{warning.evaluation.curveFormula}</p>}
        {warning.condition === "Single-fault" && <p><strong>Figure H.2 Curve_Limit：</strong>{formatITS1WarningNumber(warning.evaluation.curveLimitMa)} mA；固定比較值：20 mA；MAX(Curve_Limit, 20) = {formatITS1WarningNumber(warning.evaluation.limitMa)} mA</p>}
        <p><strong>超限差值（ITS1 − ITS1_Limit）：</strong>{formatITS1WarningNumber(warning.evaluation.overageMa)} mA</p>
        <Button autoFocus onClick={() => setWarnings((items) => items.slice(1))}>關閉警示</Button>
      </div>
    </div>}
    {its2Warning && <div className="h2-warning-overlay" onKeyDown={(event) => { if (event.key === "Escape") setITS2Warnings((items) => items.slice(1)); }}>
      <div className="h2-warning-dialog" role="alertdialog" aria-modal="true" aria-label="ITS2 超限警示">
        <h3>ITS2 超限警示</h3>
        <p><strong>Test Run：</strong>{its2Warning.runName}　<strong>Location：</strong>{its2Warning.location}</p>
        <p><strong>測試條件：</strong>{its2Warning.condition}</p>
        <p><strong>ITS2：</strong>{its2Warning.evaluation.calculation?.displayMa} mA　<strong>Limit：</strong>{its2Warning.evaluation.limitMa} mA</p>
        <p><strong>超限差值：</strong>{formatITS1WarningNumber(its2Warning.evaluation.overageMa)} mA</p>
        <Button autoFocus onClick={() => setITS2Warnings((items) => items.slice(1))}>關閉警示</Button>
      </div>
    </div>}
  </div>;
}
