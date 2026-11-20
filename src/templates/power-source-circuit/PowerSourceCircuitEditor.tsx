import { useEffect } from "react";
import { Plus } from "lucide-react";
import { SequentialInput, SequentialInputGroup, isDecimalInputValue } from "../../components/SequentialInput";
import { Badge, Button } from "../../components/ui";
import { getTestItemDefinition } from "../../domain/catalog";
import { audit } from "../../domain/model";
import type { PowerSourceTable } from "../../domain/model";
import type { TemplateEditorProps } from "../types";
import { calculateApparentPower, createPowerSourceRow, createPowerSourceTable, recalculatePowerSourceRow } from "./calculations";

export function PowerSourceCircuitEditor({ group, activeItemId, update }: TemplateEditorProps) {
  const item = getTestItemDefinition(activeItemId);
  if (!item) return null;

  const tables = group.powerSourceTables ?? [];
  const displayName = tables[0]?.source.trim() || group.eutDescription?.trim() || group.name;

  function updateGroup(patch: Partial<typeof group>, action: string, detail: string) {
    update((state) => audit({
      ...state,
      groupsByTestItem: {
        ...state.groupsByTestItem,
        [activeItemId]: (state.groupsByTestItem[activeItemId] ?? []).map((candidate) => candidate.id === group.id ? { ...candidate, ...patch } : candidate),
      },
    }, action, group.id, detail));
  }

  function updateTables(nextTables: PowerSourceTable[], action: string, detail: string) {
    updateGroup({ powerSourceTables: nextTables, rows: [], eutDescription: nextTables[0]?.source ?? "", description: undefined }, action, detail);
  }

  function updateTable(tableId: string, patch: Partial<PowerSourceTable>, action: string, detail: string) {
    updateTables(tables.map((table) => table.id === tableId ? { ...table, ...patch } : table), action, detail);
  }

  function updateRow(tableId: string, rowId: string, patch: Partial<PowerSourceTable["rows"][number]>) {
    const next = tables.map((table) => table.id === tableId
      ? { ...table, rows: table.rows.map((row) => row.id === rowId ? recalculatePowerSourceRow({ ...row, ...patch }) : row) }
      : table);
    updateTables(next, "measurement.updated", `${displayName}：更新量測資料`);
  }

  function addRow(tableId: string) {
    const table = tables.find((candidate) => candidate.id === tableId);
    if (!table) return;
    updateTable(tableId, { rows: [...table.rows, createPowerSourceRow(table.rows.length + 1)] }, "measurement.row-created", `${displayName}：新增第 ${table.rows.length + 1} 列量測資料`);
  }

  function addTable() {
    updateTables([...tables, createPowerSourceTable()], "measurement.table-created", `${displayName}：新增 Source 表格 ${tables.length + 1}`);
  }

  useEffect(() => {
    if (group.powerSourceTables === undefined) {
      const table = createPowerSourceTable(group.eutDescription ?? "", group.description ?? undefined, group.rows.length > 0 ? group.rows : undefined);
      updateGroup({ powerSourceTables: [table], rows: [], eutDescription: table.source, description: undefined }, "measurement.schema-normalized", `${displayName}：轉換為多組 Source 表格`);
    }
  }, [group.id, group.powerSourceTables]);

  return <div className="power-source-editor">
    <div className="table-title">
      <div><h2>{displayName}</h2><p>{item.code} {item.name}</p></div>
      <div className="power-source-title-actions"><Badge tone="warning">VA 公式已建立</Badge><Button className="button-ghost" type="button" onClick={addTable}><Plus size={15} />新增 Source 表格</Button></div>
    </div>

    <SequentialInputGroup className="power-source-table-list">
      {tables.map((table, tableIndex) => <section aria-label={`Source 表格 ${tableIndex + 1}`} className="power-source-measurement-table" key={table.id}>
        <div className="power-source-table-number">Source 表格 {tableIndex + 1}</div>
        {tableIndex === 0 && <div className="power-source-meta-row power-source-source-row">
          <label htmlFor={`power-source-source-${table.id}`}>Source</label>
          <SequentialInput id={`power-source-source-${table.id}`} aria-label="第 1 組 Source" value={table.source} placeholder={group.name} onChange={(event) => updateTable(table.id, { source: event.target.value }, "test-run.description-updated", event.target.value.trim() || group.name)} />
        </div>}
        <div className="power-source-meta-row">
          <label htmlFor={`power-source-description-${table.id}`}>Description</label>
          <SequentialInput id={`power-source-description-${table.id}`} aria-label={`第 ${tableIndex + 1} 組 Description`} value={table.description} placeholder="Normal / ??? short" onChange={(event) => updateTable(table.id, { description: event.target.value }, "test-run.description-detail-updated", event.target.value.trim() || "清空 Description")} />
        </div>
        <div className="power-source-measurement-row power-source-measurement-head">
          <span>Volts (V)<small className="voltage-label">電壓</small></span>
          <span>Load (A)<small className="current-label">電流</small></span>
          <span>VA<small>（電壓 × 電流）</small></span>
        </div>
        {table.rows.map((row, rowIndex) => {
          const voltsV = row.voltsV ?? "";
          const loadA = row.loadA ?? "";
          const calculation = calculateApparentPower(voltsV, loadA);
          const invalidVolts = Boolean(voltsV.trim() && !isDecimalInputValue(voltsV));
          const invalidLoad = Boolean(loadA.trim() && !isDecimalInputValue(loadA));
          return <div className="power-source-measurement-row" key={row.id}>
            <SequentialInput aria-label={`第 ${tableIndex + 1} 組第 ${rowIndex + 1} 列 Volts (V)`} className="numeric-input" aria-invalid={invalidVolts} inputMode="decimal" isValidForAutoAdvance={isDecimalInputValue} value={voltsV} onChange={(event) => updateRow(table.id, row.id, { voltsV: event.target.value })} />
            <SequentialInput aria-label={`第 ${tableIndex + 1} 組第 ${rowIndex + 1} 列 Load (A)`} className="numeric-input" aria-invalid={invalidLoad} inputMode="decimal" isValidForAutoAdvance={isDecimalInputValue} value={loadA} onChange={(event) => updateRow(table.id, row.id, { loadA: event.target.value })} />
            <span className="power-source-va" title={row.apparentPowerVa ? `完整精度：${row.apparentPowerVa}` : undefined}>{calculation.displayVa || "—"}</span>
          </div>;
        })}
        <div className="power-source-table-actions">
          <Button className="button-ghost" type="button" onClick={() => addRow(table.id)}><Plus size={15} />新增一列</Button>
        </div>
        <div className="power-source-remark">Remark: VA = V*A，無條件進位至小數第二位</div>
      </section>)}
    </SequentialInputGroup>
  </div>;
}

export function PowerSourceCircuitResults({ group, activeItemId, selectedEditions }: TemplateEditorProps) {
  const item = getTestItemDefinition(activeItemId);
  if (!item) return null;
  const tables = group.powerSourceTables ?? [{ id: group.id, source: group.eutDescription ?? "", description: group.description ?? "", rows: group.rows }];
  const displayName = tables[0]?.source.trim() || group.eutDescription?.trim() || group.name;
  const showE2 = selectedEditions.includes("2");
  const sharedEditions = selectedEditions.filter((edition) => edition === "3" || edition === "4");

  return <div className="power-source-results">
    <div className="table-title">
      <div><h2>{displayName}</h2><p>{item.code} {item.name}</p></div>
      <Badge tone="warning">輸出格式示範</Badge>
    </div>
    <div className="power-source-layout-grid">
      {showE2 && <PowerSourceOutputCard title="E2 輸出格式" editions={["2"]}>
        <table className="power-source-output-table power-source-e2-output">
          <thead><tr>
            <th scope="col">Source</th><th scope="col">Description</th><th scope="col">Measurement</th>
            <th scope="col">Max Power after 3 s</th><th scope="col">Max Power after 5 s<sup>*)</sup></th><th scope="col">PS Classification</th>
          </tr></thead>
          {tables.map((table) => <tbody key={table.id}>
            <tr>
              <td rowSpan={3}>{table.source.trim() || "—"}</td><td rowSpan={3}>{table.description.trim() || "—"}</td>
              <th scope="row">Power (W)</th><td>—</td><td>—</td><td rowSpan={3}>—</td>
            </tr>
            <tr><th scope="row">V<sub>A</sub> (V)</th><td>—</td><td>—</td></tr>
            <tr><th scope="row">I<sub>A</sub> (A)</th><td>—</td><td>—</td></tr>
          </tbody>)}
        </table>
      </PowerSourceOutputCard>}
      {sharedEditions.length > 0 && <PowerSourceOutputCard title="E3／E4 共用輸出格式" editions={sharedEditions}>
        <table className="power-source-output-table power-source-e34-output">
          <thead><tr>
            <th scope="col">Location</th><th scope="col">Operating and fault condition</th><th scope="col">Voltage (V)</th>
            <th scope="col">Current (A)</th><th scope="col">Max. Power<sup>1)</sup> (W)</th><th scope="col">Time (s)</th><th scope="col">PS class</th>
          </tr></thead>
          <tbody>{tables.flatMap((table) => {
            const filledRows = table.rows.filter((row) => row.voltsV?.trim() || row.loadA?.trim());
            return (filledRows.length ? filledRows : [{ id: `${table.id}-empty`, sequence: 1, voltsV: "", loadA: "" }]).map((row) => <tr key={row.id}>
              <td>—</td><td>—</td>
              <td>{row.voltsV?.trim() && isDecimalInputValue(row.voltsV) ? row.voltsV : "—"}</td>
              <td>{row.loadA?.trim() && isDecimalInputValue(row.loadA) ? row.loadA : "—"}</td>
              <td>—</td><td>—</td><td>—</td>
            </tr>);
          })}</tbody>
        </table>
      </PowerSourceOutputCard>}
    </div>
    <p className="precision-note">表格依使用者提供的 E2 與 E3／E4 範例設計。E3／E4 僅顯示已輸入的電壓與電流；其餘結果欄位、註腳、限制值及判定規則待正式資料確認，不可用於合規判定。</p>
  </div>;
}

function PowerSourceOutputCard({ title, editions, children }: { title: string; editions: Array<"2" | "3" | "4">; children: React.ReactNode }) {
  return <section className="power-source-layout-card" aria-label={title}>
    <div className="power-source-layout-heading">
      <div>{editions.map((edition) => <Badge key={edition}>E{edition}</Badge>)}</div>
      <h3>{title}</h3>
    </div>
    <div className="power-source-output-scroll">{children}</div>
  </section>;
}
