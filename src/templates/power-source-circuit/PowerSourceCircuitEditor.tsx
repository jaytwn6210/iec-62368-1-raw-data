import { useEffect } from "react";
import { Plus, Trash2 } from "lucide-react";
import { SequentialInput, SequentialInputGroup, isDecimalInputValue } from "../../components/SequentialInput";
import { Badge, Button } from "../../components/ui";
import { getTestItemDefinition } from "../../domain/catalog";
import { formatPowerOutputNumber, formatPowerOutputWatts } from "../../domain/number-display";
import { audit } from "../../domain/model";
import type { MeasurementRow, PowerSourceTable } from "../../domain/model";
import type { TemplateEditorProps } from "../types";
import { POWER_SOURCE_DEFAULT_DESCRIPTION, calculateApparentPower, classifyPowerSourceVa, createPowerSourceRow, createPowerSourceTable, findMaximumPowerSourceRow, powerSourceTimeSeconds, recalculatePowerSourceRow, trimOldBlankPowerSourceRows } from "./calculations";

export function PowerSourceCircuitEditor({ group, activeItemId, update }: TemplateEditorProps) {
  const item = getTestItemDefinition(activeItemId);
  if (!item) return null;
  const isAnnexQ1 = activeItemId === "family-annex-q1";
  const sourceLabel = isAnnexQ1 ? "Output Circuit" : "Source";
  const descriptionLabel = isAnnexQ1 ? "Components" : "Description";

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

  function deleteRow(tableId: string, rowId: string) {
    const table = tables.find((candidate) => candidate.id === tableId);
    if (!table || table.rows.length <= 1) return;
    const rowIndex = table.rows.findIndex((candidate) => candidate.id === rowId);
    if (rowIndex < 0) return;
    const rows = table.rows.filter((candidate) => candidate.id !== rowId).map((candidate, index) => ({ ...candidate, sequence: index + 1 }));
    updateTable(tableId, { rows }, "measurement.row-deleted", displayName + "：刪除第 " + (rowIndex + 1) + " 列量測資料");
  }

  function addTable() {
    updateTables([...tables, createPowerSourceTable()], "measurement.table-created", `${displayName}：新增 ${sourceLabel} 表格 ${tables.length + 1}`);
  }

  useEffect(() => {
    if (group.powerSourceTables === undefined) {
      const description = group.description && group.description !== "Normal / ??? short" ? group.description : undefined;
      const table = createPowerSourceTable(group.eutDescription ?? "", description, group.rows.length > 0 ? group.rows : undefined);
      updateGroup({ powerSourceTables: [table], rows: [], eutDescription: table.source, description: undefined }, "measurement.schema-normalized", `${displayName}：轉換為多組 Source 表格`);
    } else if (tables.some((table) => !table.rowTemplateV2 || (!table.descriptionEdited && (table.description === "Normal / ??? short" || (isAnnexQ1 && !table.description))))) {
      updateTables(tables.map((table) => ({
        ...table,
        description: !table.descriptionEdited && (table.description === "Normal / ??? short" || (isAnnexQ1 && !table.description)) ? POWER_SOURCE_DEFAULT_DESCRIPTION : table.description,
        rows: table.rowTemplateV2 ? table.rows : trimOldBlankPowerSourceRows(table.rows),
        rowTemplateV2: true,
      })), "measurement.schema-normalized", `${displayName}：更新預設量測列與說明`);
    }
  }, [group.id, group.powerSourceTables]);

  return <div className="power-source-editor">
    <div className="table-title">
      <div><h2>{displayName}</h2><p>{item.code} {item.name}</p></div>
      <div className="power-source-title-actions"><Badge tone="warning">VA 公式已建立</Badge><Button className="button-ghost" type="button" onClick={addTable}><Plus size={15} />新增 {sourceLabel} 表格</Button></div>
    </div>

    <SequentialInputGroup className="power-source-table-list">
      {tables.map((table, tableIndex) => <section aria-label={`${sourceLabel} 表格 ${tableIndex + 1}`} className="power-source-measurement-table" key={table.id}>
        <div className="power-source-table-number">{sourceLabel} 表格 {tableIndex + 1}</div>
        {tableIndex === 0 && <div className="power-source-meta-row power-source-source-row">
          <label htmlFor={`power-source-source-${table.id}`}>{sourceLabel}</label>
          <SequentialInput id={`power-source-source-${table.id}`} aria-label={`第 1 組 ${sourceLabel}`} autoAdvance={false} value={table.source} placeholder={group.name} onChange={(event) => updateTable(table.id, { source: event.target.value }, "test-run.description-updated", event.target.value.trim() || group.name)} />
        </div>}
        <div className="power-source-meta-row">
          <label htmlFor={`power-source-description-${table.id}`}>{descriptionLabel}</label>
          <SequentialInput id={`power-source-description-${table.id}`} className="power-source-description-input" aria-label={`第 ${tableIndex + 1} 組 ${descriptionLabel}`} autoAdvance={false} value={table.description ?? ""} data-entry-pending={!table.descriptionEdited && table.description === POWER_SOURCE_DEFAULT_DESCRIPTION} data-entry-edited={table.descriptionEdited === true} placeholder={POWER_SOURCE_DEFAULT_DESCRIPTION} onChange={(event) => updateTable(table.id, { description: event.target.value, descriptionEdited: true }, "test-run.description-detail-updated", event.target.value.trim() || `清空 ${descriptionLabel}`)} />
        </div>
        <div className="power-source-measurement-row power-source-measurement-head">
          <span>Volts (V)<small className="voltage-label">電壓</small></span>
          <span>Load (A)<small className="current-label">電流</small></span>
          <span>VA<small>（電壓 × 電流）</small></span>
          <span className="power-source-action-head" aria-hidden="true" />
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
            <span className="power-source-va" title={calculation.valid ? `完整精度：${calculation.exactVa}` : undefined}>{calculation.valid ? formatPowerOutputNumber(calculation.exactVa) : "—"}</span>
            <Button className="icon-button danger power-source-row-delete" type="button" title="刪除列" aria-label={`刪除第 ${tableIndex + 1} 組第 ${rowIndex + 1} 列`} disabled={table.rows.length === 1} onClick={() => deleteRow(table.id, row.id)}><Trash2 size={14} /></Button>
          </div>;
        })}
        <div className="power-source-table-actions">
          <Button className="button-ghost" type="button" onClick={() => addRow(table.id)}><Plus size={15} />新增一列</Button>
        </div>
        <div className="power-source-remark">Remark: VA = V*A；依數值區間無條件進位顯示，原始值保留完整精度</div>
      </section>)}
    </SequentialInputGroup>
  </div>;
}

interface PowerSourceResultTable {
  id: string;
  source: string;
  description: string;
  rows: MeasurementRow[];
}

export function PowerSourceCircuitResults({ group, groups, activeItemId, selectedEditions }: TemplateEditorProps) {
  const item = getTestItemDefinition(activeItemId);
  if (!item) return null;
  const orderedRuns = [...(groups ?? [group])].filter((run) => !run.voidedAt).sort((a, b) => a.sortOrder - b.sortOrder);
  const tables: PowerSourceResultTable[] = orderedRuns.flatMap((run) => {
    const runTables = run.powerSourceTables ?? [{ id: run.id, source: run.eutDescription ?? "", description: run.description ?? "", rows: run.rows }];
    return runTables.map((table, index) => ({ ...table, source: index === 0 ? table.source : "" }));
  });
  const displayName = group.powerSourceTables?.[0]?.source.trim() || group.eutDescription?.trim() || group.name;
  const showE2 = selectedEditions.includes("2");
  const sharedEditions = selectedEditions.filter((edition) => edition === "3" || edition === "4");

  return <div className="power-source-results">
    <div className="table-title">
      <div><h2>{displayName}</h2><p>{item.code} {item.name}</p></div>
      <Badge tone="warning">demo・不可用於合規判定</Badge>
    </div>
    <div className="power-source-layout-grid">
      {showE2 && <PowerSourceOutputCard title="E2 輸出格式" editions={["2"]}>
        <table className="power-source-output-table power-source-e2-output">
          <thead><tr>
            <th scope="col">Source</th><th scope="col">Description</th><th scope="col">Measurement</th>
            <th scope="col">Max Power after 3 s</th><th scope="col">Max Power after 5 s<sup>*)</sup></th><th scope="col">PS Classification</th>
          </tr></thead>
          {tables.map((table) => {
            const maximum = findMaximumPowerSourceRow(table.rows);
            const powerForRules = maximum ? formatPowerOutputNumber(maximum.exactVa) : "";
            const power = maximum ? formatPowerOutputWatts(maximum.exactVa) : "";
            const time = powerForRules ? powerSourceTimeSeconds(powerForRules) : undefined;
            const result = (column: 3 | 5, value: string) => !maximum ? "—" : time === column ? value : "--";
            const volts = maximum?.row.voltsV?.trim() ? formatPowerOutputNumber(maximum.row.voltsV) : "—";
            const load = maximum?.row.loadA?.trim() ? formatPowerOutputNumber(maximum.row.loadA) : "—";
            return <tbody key={table.id}>
              <tr>
                <td rowSpan={3}>{table.source.trim() || "--"}</td><td rowSpan={3}>{table.description.trim() || "—"}</td>
                <th scope="row">Power (W)</th><td className="power-source-output-value">{result(3, power)}</td><td className="power-source-output-value">{result(5, power)}</td>
                <td className="power-source-output-value" rowSpan={3}>{powerForRules ? classifyPowerSourceVa(powerForRules) : "—"}</td>
              </tr>
              <tr><th scope="row">V<sub>A</sub> (V)</th><td className="power-source-output-value">{result(3, volts)}</td><td className="power-source-output-value">{result(5, volts)}</td></tr>
              <tr><th scope="row">I<sub>A</sub> (A)</th><td className="power-source-output-value">{result(3, load)}</td><td className="power-source-output-value">{result(5, load)}</td></tr>
            </tbody>;
          })}
        </table>
      </PowerSourceOutputCard>}
      {sharedEditions.length > 0 && <PowerSourceOutputCard title="E3／E4 共用輸出格式" editions={sharedEditions}>
        <table className="power-source-output-table power-source-e34-output">
          <thead><tr>
            <th scope="col">Location</th><th scope="col">Operating and fault condition</th><th scope="col">Voltage (V)</th>
            <th scope="col">Current (A)</th><th scope="col">Max. Power<sup>1)</sup> (W)</th><th scope="col">Time (s)</th><th scope="col">PS class</th>
          </tr></thead>
          <tbody>{tables.map((table) => {
            const maximum = findMaximumPowerSourceRow(table.rows);
            const powerForRules = maximum ? formatPowerOutputNumber(maximum.exactVa) : "";
            const power = maximum ? formatPowerOutputWatts(maximum.exactVa) : "";
            return <tr key={table.id}>
              <td>{table.source.trim() || "--"}</td><td>{table.description.trim() || "—"}</td>
              <td className="power-source-output-value">{maximum?.row.voltsV?.trim() ? formatPowerOutputNumber(maximum.row.voltsV) : "—"}</td><td className="power-source-output-value">{maximum?.row.loadA?.trim() ? formatPowerOutputNumber(maximum.row.loadA) : "—"}</td>
              <td className="power-source-output-value">{power || "—"}</td><td className="power-source-output-value">{powerForRules ? powerSourceTimeSeconds(powerForRules) : "—"}</td>
              <td className="power-source-output-value">{powerForRules ? classifyPowerSourceVa(powerForRules) : "—"}</td>
            </tr>;
          })}</tbody>
        </table>
      </PowerSourceOutputCard>}
    </div>
    <p className="precision-note">demo：依使用者提供的 VA 門檻顯示結果；判定引用依數值區間無條件進位後的顯示值，原始計算保留完整精度。此欄位尚未有正式 IEC 規則與 Word mapping，不可用於合規判定。</p>
  </div>;
}

export function PowerSourceOutputCard({ title, editions, headingNotice, children }: { title: string; editions: Array<"2" | "3" | "4">; headingNotice?: React.ReactNode; children: React.ReactNode }) {
  return <section className="power-source-layout-card" aria-label={title}>
    <div className="power-source-layout-heading">
      <div>{editions.map((edition) => <Badge key={edition}>E{edition}</Badge>)}</div>
      <h3>{title}</h3>
      {headingNotice}
    </div>
    <div className="power-source-output-scroll">{children}</div>
  </section>;
}
