import { Plus, Trash2 } from "lucide-react";
import { Badge, Button, Input } from "../../components/ui";
import { isDecimalInputValue } from "../../components/SequentialInput";
import { getTestItemDefinition } from "../../domain/catalog";
import { audit, type MeasurementRow, type ProjectState } from "../../domain/model";
import type { TemplateEditorProps } from "../types";
import { calculateApparentPower, createPowerSourceRow } from "../power-source-circuit/calculations";
import { PowerSourceOutputCard } from "../power-source-circuit/PowerSourceCircuitEditor";

interface Q1ResultTable {
  id: string;
  runId: string;
  source: string;
  description: string;
  rows: MeasurementRow[];
}

type Q1InputField = "q1E2CurrentLimitA" | "q1E2PowerLimitVa" | "q1E34TimeS" | "q1E34CurrentLimitA" | "q1E34PowerLimitVa";

export function AnnexQ1Results({ group, groups, activeItemId, selectedEditions, update }: TemplateEditorProps) {
  const item = getTestItemDefinition(activeItemId);
  if (!item) return null;
  const orderedRuns = [...(groups ?? [group])].filter((run) => !run.voidedAt).sort((a, b) => a.sortOrder - b.sortOrder);
  const tables: Q1ResultTable[] = orderedRuns.flatMap((run) => (run.powerSourceTables ?? [
    { id: run.id, source: run.eutDescription ?? "", description: run.description ?? "", rows: run.rows },
  ]).map((table, index) => ({ ...table, runId: run.id, source: index === 0 ? table.source : "" })));
  const displayName = group.powerSourceTables?.[0]?.source.trim() || group.eutDescription?.trim() || group.name;
  const sharedEditions = selectedEditions.filter((edition) => edition === "3" || edition === "4");

  function changeRows(table: Q1ResultTable, transform: (rows: MeasurementRow[]) => MeasurementRow[], action: string, detail: string) {
    update((state: ProjectState) => audit({
      ...state,
      groupsByTestItem: {
        ...state.groupsByTestItem,
        [activeItemId]: (state.groupsByTestItem[activeItemId] ?? []).map((run) => {
          if (run.id !== table.runId) return run;
          if (!run.powerSourceTables) return { ...run, rows: transform(run.rows) };
          return { ...run, powerSourceTables: run.powerSourceTables.map((candidate) => candidate.id === table.id ? { ...candidate, rows: transform(candidate.rows) } : candidate) };
        }),
      },
    }, action, table.id, detail));
  }

  function addRow(table: Q1ResultTable) {
    changeRows(table, (rows) => [...rows, createPowerSourceRow(rows.length + 1)], "measurement.row-created", "Annex Q.1：新增量測列");
  }

  function deleteRow(table: Q1ResultTable, rowId: string) {
    if (table.rows.length <= 1) return;
    changeRows(table, (rows) => rows.length <= 1 ? rows : rows.filter((row) => row.id !== rowId).map((row, index) => ({ ...row, sequence: index + 1 })), "measurement.row-deleted", "Annex Q.1：刪除量測列");
  }

  function updateRowField(table: Q1ResultTable, rowId: string, field: Q1InputField, value: string) {
    changeRows(table, (rows) => rows.map((row) => row.id === rowId ? { ...row, [field]: value } : row), "measurement.updated", `Annex Q.1：更新 ${field}`);
  }

  function resultInput(table: Q1ResultTable, row: MeasurementRow, field: Q1InputField, label: string) {
    const value = row[field] ?? "";
    return <Input className="annex-q1-result-input" aria-label={label} aria-invalid={Boolean(value.trim() && !isDecimalInputValue(value))} inputMode="decimal" value={value} onChange={(event) => updateRowField(table, row.id, field, event.target.value)} />;
  }

  function rowCells(table: Q1ResultTable, row: MeasurementRow, rowIndex: number, tableIndex: number, withTime: boolean) {
    const calculation = calculateApparentPower(row.voltsV ?? "", row.loadA ?? "");
    const editionLabel = withTime ? "E3／E4" : "E2";
    const labelPrefix = `${editionLabel} 第 ${tableIndex + 1} 組第 ${rowIndex + 1} 列`;
    return <tr key={row.id}>
      <td>{rowIndex === 0 ? table.source.trim() || "--" : "--"}</td>
      <td>{rowIndex === 0 ? table.description.trim() || "—" : "—"}</td>
      <td className="power-source-output-value">{row.voltsV?.trim() || "—"}</td>
      {withTime && <td className="annex-q1-edit-cell">{resultInput(table, row, "q1E34TimeS", `${labelPrefix} Time (s)`)}</td>}
      <td className="power-source-output-value">{row.loadA?.trim() || "—"}</td>
      <td className="annex-q1-edit-cell">{resultInput(table, row, withTime ? "q1E34CurrentLimitA" : "q1E2CurrentLimitA", `${labelPrefix} Isc Limit (A)`)}</td>
      <td className="power-source-output-value">{calculation.displayVa || "—"}</td>
      <td className="annex-q1-edit-cell">{resultInput(table, row, withTime ? "q1E34PowerLimitVa" : "q1E2PowerLimitVa", `${labelPrefix} S Limit (VA)`)}</td>
      <td className="annex-q1-row-action"><Button className="icon-button danger power-source-row-delete" type="button" title="刪除列" aria-label={`刪除第 ${tableIndex + 1} 組第 ${rowIndex + 1} 列`} disabled={table.rows.length <= 1} onClick={() => deleteRow(table, row.id)}><Trash2 size={14} /></Button></td>
    </tr>;
  }

  function rowActions() {
    return <div className="annex-q1-table-actions">{tables.map((table, index) => <Button key={`${table.runId}-${table.id}`} className="button-ghost" type="button" onClick={() => addRow(table)}><Plus size={15} />{tables.length === 1 ? "新增一列" : `新增第 ${index + 1} 組一列`}</Button>)}</div>;
  }

  return <div className="power-source-results">
    <div className="table-title">
      <div><h2>{displayName}</h2><p>{item.code} {item.name}</p></div>
      <Badge tone="warning">demo・不可用於合規判定</Badge>
    </div>
    <div className="power-source-layout-grid">
      {selectedEditions.includes("2") && <PowerSourceOutputCard title="E2 輸出格式" editions={["2"]}>
        <table className="power-source-output-table annex-q1-output annex-q1-e2-output">
          <thead><tr><th rowSpan={2} scope="col">Output Circuit</th><th rowSpan={2} scope="col">Components</th><th rowSpan={2} scope="col">U<sub>oc</sub> (V)</th><th colSpan={2} scope="colgroup">I<sub>sc</sub> (A)</th><th colSpan={2} scope="colgroup">S (VA)</th><th rowSpan={2} scope="col" aria-label="操作" /></tr>
            <tr><th scope="col">Meas.</th><th scope="col">Limit</th><th scope="col">Meas.</th><th scope="col">Limit</th></tr></thead>
          {tables.map((table, tableIndex) => <tbody key={`${table.runId}-${table.id}`}>{table.rows.map((row, rowIndex) => rowCells(table, row, rowIndex, tableIndex, false))}</tbody>)}
        </table>
        {rowActions()}
      </PowerSourceOutputCard>}
      {sharedEditions.length > 0 && <PowerSourceOutputCard title="E3／E4 共用輸出格式" editions={sharedEditions}>
        <table className="power-source-output-table annex-q1-output annex-q1-e34-output">
          <thead><tr><th rowSpan={2} scope="col">Output Circuit</th><th rowSpan={2} scope="col">Condition</th><th rowSpan={2} scope="col">U<sub>oc</sub> (V)</th><th rowSpan={2} scope="col">Time (s)</th><th colSpan={2} scope="colgroup">I<sub>sc</sub> (A)</th><th colSpan={2} scope="colgroup">S (VA)</th><th rowSpan={2} scope="col" aria-label="操作" /></tr>
            <tr><th scope="col">Meas.</th><th scope="col">Limit</th><th scope="col">Meas.</th><th scope="col">Limit</th></tr></thead>
          {tables.map((table, tableIndex) => <tbody key={`${table.runId}-${table.id}`}>{table.rows.map((row, rowIndex) => rowCells(table, row, rowIndex, tableIndex, true))}</tbody>)}
        </table>
        {rowActions()}
      </PowerSourceOutputCard>}
    </div>
    <p className="precision-note">Output Circuit／Components、Volts／Load 與 VA 沿用量測資料；Time 與 Limit 由使用者輸入，不自動判定。VA 保存完整精度並以無條件進位顯示至小數第二位。不可用於合規判定。</p>
  </div>;
}
