import { useEffect, useState } from "react";
import { Badge, Button } from "../../components/ui";
import { SequentialInput, SequentialInputGroup, SequentialSelect } from "../../components/SequentialInput";
import { audit, uid, type H2RowData, type MeasurementGroup, type MeasurementRow } from "../../domain/model";
import type { TemplateEditorProps } from "../types";
import { currentMilliampExact, formatH2Time, H2_LOCATIONS, h2RowData, h2RunName, isValidH2Number } from "./calculations";
import { evaluateITS1, formatITS1WarningNumber, type ITS1Evaluation } from "./its1";

const NUMERIC_FIELDS = ["vdc", "vp", "vpp", "t1Ms", "t2Ms"] as const;
const FIELD_LABELS = ["Vdc", "Vp", "Vpp", "t1 (ms)", "t2 (ms)"];
const alertedITS1Signatures = new Map<string, string>();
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
        <select aria-label="Test Run 條件" value={condition} onChange={(event) => changeCondition(event.target.value as "normal" | "single-fault")}>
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
            <td><SequentialSelect aria-label={`${location.dataLabel} 響鈴形式`} value={data.ringing} onChange={(event) => updateH2Row(props, location.id, { ringing: event.target.value as H2RowData["ringing"] }, `${location.dataLabel} 響鈴形式`)}><option value="">請選擇</option><option value="intermittent">間歇性</option><option value="continuous">連續性</option></SequentialSelect></td>
          </tr>;
        })}</tbody>
      </table>
    </SequentialInputGroup></div>
  </div>;
}

export function AnnexH2Results(props: TemplateEditorProps) {
  const runs = [...(props.groups ?? [props.group])].filter((run) => !run.voidedAt).sort((a, b) => a.sortOrder - b.sortOrder);
  const [warnings, setWarnings] = useState<ITS1Warning[]>([]);
  const resultRows = runs.flatMap((run) => H2_LOCATIONS.map((location) => {
    const row = run.rows.find((candidate) => candidate.h2?.location === location.id);
    const data = h2RowData(row, location.id);
    const evaluation = evaluateITS1(run, data);
    const key = `${props.projectId ?? "preview"}:${run.id}:${location.id}`;
    const runName = run.h2Condition ? h2RunName(run.h2Condition, run.h2FaultDescription) : run.name;
    const signature = JSON.stringify([runName, run.h2Condition, data.ringing, data.t1Ms, data.vp, data.vpp, evaluation.calculation?.displayMa, evaluation.limitMa]);
    return { run, location, data, evaluation, key, runName, signature };
  }));

  useEffect(() => {
    if (activeWarningProjectId !== props.projectId) {
      alertedITS1Signatures.clear();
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
        location: item.location.resultLabel, t1Ms: item.data.t1Ms, evaluation: item.evaluation,
      };
    });
    setWarnings((previous) => {
      const retained = previous.filter((warning) => currentFailures.get(warning.key) === warning.signature);
      return fresh.length || retained.length !== previous.length ? [...retained, ...fresh] : previous;
    });
  });

  const outOfRange = resultRows.filter((item) => item.evaluation.status === "out-of-range");
  const warning = warnings[0];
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
          const its1Display = evaluation.status === "inactive" ? "" : evaluation.status === "incomplete" ? "--" : evaluation.calculation?.displayMa ?? "--";
          return <tr key={location.id}><th scope="row">{location.resultLabel}</th>
            <td>{currentMilliampExact(data.vdc) ?? ""}</td><td>{currentMilliampExact(data.vp) ?? ""}</td><td>{currentMilliampExact(data.vpp) ?? ""}</td>
            <td>{formatH2Time(data.t1Ms)}</td><td>{formatH2Time(data.t2Ms)}</td>
            <td className={evaluation.status === "FAIL" ? "h2-its1-fail" : ""} aria-label={evaluation.status === "inactive" ? "未選擇測試條件或響鈴形式，ITS1 留空" : `ITS1 ${its1Display} ${evaluation.status}`}>
              {its1Display}{(evaluation.status === "PASS" || evaluation.status === "FAIL") && <small>{evaluation.status}</small>}
            </td><td aria-label={data.ringing ? "ITS2 公式待補" : "未選擇響鈴形式，ITS2 留空"} />
          </tr>;
        })}
      </tbody>)}
    </table></div>
    {outOfRange.map((item) => <p className="h2-curve-notice" role="alert" key={item.key}>{item.runName} · {item.location.resultLabel}：t1 超出 Figure H.2 適用範圍（{item.data.t1Ms} ms）；ITS1 暫不判定。</p>)}
    <p className="precision-note">IDC、IP、IPP 依原始輸入除以 5。ITS1 依顯示後數值與完整精度限制值判定；ITS2 公式待提供。</p>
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
  </div>;
}
