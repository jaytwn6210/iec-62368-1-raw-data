import { AlertTriangle, Plus, Trash2 } from "lucide-react";
import { isDecimalInputValue, SequentialInput, SequentialInputGroup } from "../../components/SequentialInput";
import { Badge, Button } from "../../components/ui";
import { getTestItemDefinition } from "../../domain/catalog";
import { audit, type MeasurementRow, type PowerSourceTable, type ProjectState } from "../../domain/model";
import { formatPowerOutputNumber } from "../../domain/number-display";
import type { TemplateEditorProps } from "../types";
import { calculateApparentPower, compareDecimalValues, createPowerSourceRow, createPowerSourceTable } from "../power-source-circuit/calculations";
import { PowerSourceOutputCard } from "../power-source-circuit/PowerSourceCircuitEditor";

type Q1InputField = "q1E2CurrentLimitA" | "q1E2PowerLimitVa" | "q1E34TimeS" | "q1E34CurrentLimitA" | "q1E34PowerLimitVa";
type Q1LimitField = Exclude<Q1InputField, "q1E34TimeS">;
type Q1ResultTable = PowerSourceTable & { runId: string; tableIndex: number };

const DEFAULT_LIMITS: Record<Q1LimitField, string> = {
  q1E2CurrentLimitA: "8",
  q1E2PowerLimitVa: "100",
  q1E34CurrentLimitA: "8",
  q1E34PowerLimitVa: "100",
};

function resultLimitValue(table: Q1ResultTable, field: Q1LimitField): string {
  return table[field] ?? table.rows[0]?.[field] ?? DEFAULT_LIMITS[field];
}

function maximumDecimal(rows: MeasurementRow[], field: "voltsV" | "loadA", requireNonzeroVolts = false): string {
  let maximum: string | undefined;
  for (const row of rows) {
    const volts = row.voltsV?.trim();
    if (requireNonzeroVolts && (!volts || !isDecimalInputValue(volts) || compareDecimalValues(volts, "0") === 0)) continue;
    const value = row[field]?.trim();
    if (!value || !isDecimalInputValue(value)) continue;
    if (maximum === undefined || compareDecimalValues(value, maximum) > 0) maximum = value;
  }
  return maximum ?? "";
}

function maximumVa(rows: MeasurementRow[]): { exact: string; display: string } {
  let exactMaximum: string | undefined;
  let displayMaximum = "";
  for (const row of rows) {
    const calculation = calculateApparentPower(row.voltsV ?? "", row.loadA ?? "");
    if (!calculation.valid) continue;
    if (exactMaximum === undefined || compareDecimalValues(calculation.exactVa, exactMaximum) > 0) {
      exactMaximum = calculation.exactVa;
      displayMaximum = formatPowerOutputNumber(calculation.exactVa);
    }
  }
  return { exact: exactMaximum ?? "", display: displayMaximum };
}

function exceedsLimit(measured: string, limit: string): boolean {
  return Boolean(measured && limit.trim() && isDecimalInputValue(limit) && compareDecimalValues(measured, limit) > 0);
}

function evaluateResultRow(table: Q1ResultTable, withTime: boolean) {
  const rawVolts = maximumDecimal(table.rows, "voltsV", true);
  const rawCurrent = maximumDecimal(table.rows, "loadA", true);
  const volts = rawVolts ? formatPowerOutputNumber(rawVolts) : "";
  const current = rawCurrent ? formatPowerOutputNumber(rawCurrent) : "";
  const power = maximumVa(table.rows);
  const currentLimit = resultLimitValue(table, withTime ? "q1E34CurrentLimitA" : "q1E2CurrentLimitA");
  const powerLimit = resultLimitValue(table, withTime ? "q1E34PowerLimitVa" : "q1E2PowerLimitVa");
  const voltageFailed = Boolean(volts && compareDecimalValues(volts, "60") > 0);
  const currentFailed = exceedsLimit(current, currentLimit);
  const powerFailed = exceedsLimit(power.display, powerLimit);
  return { volts, current, power, currentLimit, powerLimit, voltageFailed, currentFailed, powerFailed, hasFailure: voltageFailed || currentFailed || powerFailed };
}

function currentLimitReminder(volts: string): string {
  if (!volts || compareDecimalValues(volts, "30") <= 0 || compareDecimalValues(volts, "60") > 0) return "";
  const computed = (150 / Number(volts)).toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
  return `提醒：150/Uoc ≈ ${computed} A`;
}

export function AnnexQ1Results({ group, groups, activeItemId, selectedEditions, update }: TemplateEditorProps) {
  const item = getTestItemDefinition(activeItemId);
  if (!item) return null;
  const orderedRuns = [...(groups ?? [group])].filter((run) => !run.voidedAt).sort((a, b) => a.sortOrder - b.sortOrder);
  const tables: Q1ResultTable[] = orderedRuns.flatMap((run) => (run.powerSourceTables ?? [
    { id: run.id, source: run.eutDescription ?? "", description: run.description ?? "", rows: run.rows },
  ]).map((table, tableIndex) => ({ ...table, runId: run.id, tableIndex })));
  const displayName = group.powerSourceTables?.[0]?.source.trim() || group.eutDescription?.trim() || group.name;
  const sharedEditions = selectedEditions.filter((edition) => edition === "3" || edition === "4");
  const e2Tables = tables.filter((table) => !table.q1ResultHidden && !table.q1E2ResultHidden);
  const e34Tables = tables.filter((table) => !table.q1ResultHidden && !table.q1E34ResultHidden);
  const e2HasFailure = e2Tables.some((table) => evaluateResultRow(table, false).hasFailure);
  const e34HasFailure = e34Tables.some((table) => evaluateResultRow(table, true).hasFailure);

  function changeTable(table: Q1ResultTable, patch: Partial<PowerSourceTable>, action: string, detail: string) {
    update((state: ProjectState) => audit({
      ...state,
      groupsByTestItem: {
        ...state.groupsByTestItem,
        [activeItemId]: (state.groupsByTestItem[activeItemId] ?? []).map((run) => {
          if (run.id !== table.runId) return run;
          if (!run.powerSourceTables) return { ...run, rows: [], powerSourceTables: [{ id: table.id, source: table.source, description: table.description, rows: run.rows, ...patch }] };
          return { ...run, powerSourceTables: run.powerSourceTables.map((candidate) => candidate.id === table.id ? { ...candidate, ...patch } : candidate) };
        }),
      },
    }, action, table.id, detail));
  }

  function addResultRow(withTime: boolean) {
    const hiddenField = withTime ? "q1E34ResultHidden" : "q1E2ResultHidden";
    const hiddenTarget = tables.find((table) => table[hiddenField] || table.q1ResultHidden);
    update((state) => audit({
      ...state,
      groupsByTestItem: {
        ...state.groupsByTestItem,
        [activeItemId]: (state.groupsByTestItem[activeItemId] ?? []).map((run) => {
          if (run.id !== (hiddenTarget?.runId ?? group.id)) return run;
          const existing = run.powerSourceTables ?? [{ id: run.id, source: run.eutDescription ?? "", description: run.description ?? "", rows: run.rows }];
          const next = hiddenTarget ? existing.map((table) => table.id === hiddenTarget.id ? { ...table, q1ResultHidden: false, [hiddenField]: false } : table)
            : [...existing, createPowerSourceTable("", undefined, [createPowerSourceRow(1)])];
          return { ...run, rows: [], powerSourceTables: next };
        }),
      },
    }, "measurement.result-row-created", group.id, "Annex Q.1：新增或恢復結果列"));
  }

  function resultInput(table: Q1ResultTable, field: Q1LimitField, label: string) {
    const value = resultLimitValue(table, field);
    return <SequentialInput className="annex-q1-result-input" aria-label={label} aria-invalid={Boolean(value.trim() && !isDecimalInputValue(value))} isValidForAutoAdvance={isDecimalInputValue} inputMode="decimal" value={value} onChange={(event) => changeTable(table, { [field]: event.target.value }, "measurement.updated", `Annex Q.1：更新 ${field}`)} />;
  }

  function resultRow(table: Q1ResultTable, withTime: boolean) {
    const editionLabel = withTime ? "E3／E4" : "E2";
    const labelPrefix = `${editionLabel} 第 ${table.tableIndex + 1} 組`;
    const { volts, current, power, voltageFailed, currentFailed, powerFailed } = evaluateResultRow(table, withTime);
    const currentLimitField = withTime ? "q1E34CurrentLimitA" : "q1E2CurrentLimitA";
    const powerLimitField = withTime ? "q1E34PowerLimitVa" : "q1E2PowerLimitVa";
    const reminder = currentLimitReminder(volts);
    const time = table.q1E34TimeS ?? table.rows[0]?.q1E34TimeS ?? "";
    return <tr key={`${table.runId}-${table.id}`}>
      <td>{table.tableIndex === 0 ? table.source.trim() || "--" : "--"}</td>
      <td>{table.description.trim() || "—"}</td>
      <td className={`power-source-output-value${voltageFailed ? " annex-q1-over-limit" : ""}`}>{volts || "—"}</td>
      {withTime && <td className="annex-q1-edit-cell"><select className={`input annex-q1-result-input${time === "5" || time === "60" ? "" : " annex-q1-time-unselected"}`} aria-label={`${labelPrefix} Time (s)`} aria-required="true" aria-invalid={time !== "5" && time !== "60"} value={time} onChange={(event) => changeTable(table, { q1E34TimeS: event.target.value }, "measurement.updated", "Annex Q.1：更新 Time (s)")}><option value="">請選擇</option><option value="5">5</option><option value="60">60</option>{time && time !== "5" && time !== "60" && <option value={time}>既有值：{time}（請改選）</option>}</select></td>}
      <td className={`power-source-output-value${currentFailed ? " annex-q1-over-limit" : ""}`}>{current || "—"}</td>
      <td className="annex-q1-edit-cell">{resultInput(table, currentLimitField, `${labelPrefix} Isc Limit (A)`)}{reminder && <span className="annex-q1-limit-hint" role="note">{reminder}</span>}</td>
      <td className={`power-source-output-value${powerFailed ? " annex-q1-over-limit" : ""}`}>{power.display || "—"}</td>
      <td className="annex-q1-edit-cell">{resultInput(table, powerLimitField, `${labelPrefix} S Limit (VA)`)}</td>
      <td className="annex-q1-row-action"><Button className="icon-button danger power-source-row-delete" type="button" title="只移除結果列，保留量測資料" aria-label={`刪除${editionLabel}第 ${table.tableIndex + 1} 組結果列`} onClick={() => changeTable(table, { [withTime ? "q1E34ResultHidden" : "q1E2ResultHidden"]: true }, "measurement.result-row-hidden", `Annex Q.1：隱藏${editionLabel}結果列，保留量測資料`)}><Trash2 size={14} /></Button></td>
    </tr>;
  }

  function addAction(withTime: boolean) {
    return <div className="annex-q1-table-actions"><Button className="button-ghost" type="button" onClick={() => addResultRow(withTime)}><Plus size={15} />新增一列</Button></div>;
  }

  return <div className="power-source-results">
    <div className="table-title annex-q1-title">
      <div><h2>{displayName}</h2><p>{item.code} {item.name}</p></div>
      <Badge tone="warning">demo・不可用於合規判定</Badge>
    </div>
    <div className="annex-q1-limit-description" role="note">
      <AlertTriangle size={20} aria-hidden="true" />
      <div><strong>限制值使用提醒</strong><p>以下表格適用於 Table Q.1 限制值。若需使用 Table Q.2，請先手動修改表格中的限制值。</p></div>
    </div>
    <div className="power-source-layout-grid">
      {selectedEditions.includes("2") && <PowerSourceOutputCard title="E2 輸出格式" editions={["2"]} headingNotice={e2HasFailure && <p className="annex-q1-fail-notice" role="alert">Fail：下方有數值超過目前限制，請檢查紅色欄位。（demo）</p>}>
        <SequentialInputGroup>
        <table className="power-source-output-table annex-q1-output annex-q1-e2-output">
          <thead><tr><th rowSpan={2} scope="col">Output Circuit</th><th rowSpan={2} scope="col">Components</th><th rowSpan={2} scope="col">U<sub>oc</sub> (V)</th><th colSpan={2} scope="colgroup">I<sub>sc</sub> (A)</th><th colSpan={2} scope="colgroup">S (VA)</th><th rowSpan={2} scope="col" aria-label="操作" /></tr>
            <tr><th scope="col">Meas.</th><th scope="col">Limit</th><th scope="col">Meas.</th><th scope="col">Limit</th></tr></thead>
          <tbody>{e2Tables.map((table) => resultRow(table, false))}</tbody>
        </table>
        {addAction(false)}
        </SequentialInputGroup>
      </PowerSourceOutputCard>}
      {sharedEditions.length > 0 && <PowerSourceOutputCard title="E3／E4 共用輸出格式" editions={sharedEditions} headingNotice={e34HasFailure && <p className="annex-q1-fail-notice" role="alert">Fail：下方有數值超過目前限制，請檢查紅色欄位。（demo）</p>}>
        <SequentialInputGroup>
        <table className="power-source-output-table annex-q1-output annex-q1-e34-output">
          <thead><tr><th rowSpan={2} scope="col">Output Circuit</th><th rowSpan={2} scope="col">Condition</th><th rowSpan={2} scope="col">U<sub>oc</sub> (V)</th><th rowSpan={2} scope="col">Time (s)</th><th colSpan={2} scope="colgroup">I<sub>sc</sub> (A)</th><th colSpan={2} scope="colgroup">S (VA)</th><th rowSpan={2} scope="col" aria-label="操作" /></tr>
            <tr><th scope="col">Meas.</th><th scope="col">Limit</th><th scope="col">Meas.</th><th scope="col">Limit</th></tr></thead>
          <tbody>{e34Tables.map((table) => resultRow(table, true))}</tbody>
        </table>
        {addAction(true)}
        </SequentialInputGroup>
      </PowerSourceOutputCard>}
    </div>
    <p className="precision-note">每組 Output Circuit 顯示一列；Uoc 取非零 Volts 最大值；Isc Meas. 只取同列 Volts 非零的 Load 最大值；S Meas. 取 VA 最大有效值，依數值區間無條件進位顯示。Time 選擇 5 或 60 秒；E2 與 E3／E4 的 S Limit 預設 100，其餘 Limit 預設 8，均可修改。紅色表示顯示值超過目前限制。30 V &lt; Uoc ≤ 60 V 時顯示 150/Uoc 的 Isc 限值提醒。刪除結果列會保留量測資料；不可用於合規判定。</p>
  </div>;
}
