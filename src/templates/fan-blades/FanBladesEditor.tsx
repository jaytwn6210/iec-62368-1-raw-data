import { Fragment, useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button, Input } from "../../components/ui";
import { SequentialInput, SequentialInputGroup, isDecimalInputValue } from "../../components/SequentialInput";
import { audit, type MeasurementGroup, type MeasurementRow } from "../../domain/model";
import type { TemplateEditorProps } from "../types";
import { createFanBladeRow, currentFanBladeRow, displayExact, FAN_DEMO_RULE_VERSION, fanScore2Display, formatFanK, formatFanSpeed, recalculateFanBladeRow } from "./calculations";

function calculated(value?: string) {
  return value ? displayExact(value) : "—";
}

function isFanDecimalInput(value: string) {
  return isDecimalInputValue(value) && !/^[+-]/.test(value.trim());
}

function FanBladeColumns({ withAction = false }: { withAction?: boolean }) {
  return <tr className="fan-column-head">
    <th>Operating Condition<br />(N, S)</th><th>m (g):</th><th>r (mm):</th><th>N (r/min):</th>
    <th>K<br /><span>6 × 10<sup>−7</sup> (mr²N²)</span></th><th>[ N / 15000 ]<br />+ [ K / 2400 ]</th>
    <th>[ N / 44000 ]<br />+ [ K / 7200 ]</th><th>MS<br />Classification</th>
    {withAction && <th aria-label="操作" />}
  </tr>;
}

function FanBladeValues({ row }: { row: MeasurementRow }) {
  const current = currentFanBladeRow(row);
  return <>
    <td className="fan-calculated">{current.fanKExact ? formatFanK(current.fanKExact) : "—"}</td>
    <td className="fan-calculated">{calculated(current.fanScore1Exact)}</td>
    <td className="fan-calculated">{fanScore2Display(current)}</td>
    <td className="fan-calculated">{current.fanMsClassification ?? "—"}</td>
  </>;
}

function DemoNote() {
  return <p className="precision-note">附件提供的公式與分類條件標示為 demo／不可用於合規判定。K = 6 × 10⁻⁷ × mr²N²；千以上顯示三位有效數並無條件進位，計算與分類仍使用完整精度。</p>;
}

function FanSpeedInput({ row, groupName, onChange }: { row: MeasurementRow; groupName: string; onChange: (value: string) => void }) {
  const [focused, setFocused] = useState(false);
  const raw = row.fanSpeedRpm ?? "";
  const formatted = formatFanSpeed(raw);
  const compact = !focused && formatted !== raw;
  return <span className={`fan-speed-input ${compact ? "is-compact" : ""}`}>
    <SequentialInput aria-label={`${groupName} 第 ${row.sequence} 列 N (r/min)`} className="numeric-input" inputMode="decimal"
      aria-invalid={Boolean(raw.trim() && !isFanDecimalInput(raw))} isValidForAutoAdvance={isFanDecimalInput}
      value={raw} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} onChange={(event) => onChange(event.target.value)} />
    {compact && <span className="fan-speed-overlay" aria-hidden="true">{formatted}</span>}
  </span>;
}

export function FanBladesEditor({ group, activeItemId, update }: TemplateEditorProps) {
  function replaceGroup(next: MeasurementGroup, action: string, detail: string) {
    update((state) => audit({ ...state, groupsByTestItem: {
      ...state.groupsByTestItem,
      [activeItemId]: (state.groupsByTestItem[activeItemId] ?? []).map((item) => item.id === group.id ? next : item),
    } }, action, group.id, detail));
  }

  useEffect(() => {
    if (!group.rows.some((row) => row.fanCalculationVersion !== FAN_DEMO_RULE_VERSION)) return;
    replaceGroup({ ...group, rows: group.rows.map(currentFanBladeRow) }, "measurement.rule-migrated", "8.5.1：依新版示範公式重算舊快照");
  }, [group.id, group.rows]);

  function updateRow(rowId: string, patch: Partial<MeasurementRow>) {
    const rows = group.rows.map((row) => row.id === rowId ? recalculateFanBladeRow({ ...row, ...patch }) : row);
    replaceGroup({ ...group, rows }, "measurement.updated", `8.5.1：更新量測列 ${rowId}`);
  }

  function numericInput(row: MeasurementRow, key: "fanMassG" | "fanRadiusMm" | "fanSpeedRpm", label: string) {
    const value = row[key] ?? "";
    const valid = !value.trim() || isFanDecimalInput(value);
    return <SequentialInput aria-label={`${group.name} 第 ${row.sequence} 列 ${label}`} className="numeric-input" inputMode="decimal"
      aria-invalid={!valid} isValidForAutoAdvance={isFanDecimalInput}
      value={value} onChange={(event) => updateRow(row.id, { [key]: event.target.value })} />;
  }

  return <div className="fan-blades-editor">
    <div className="table-title"><div><h2>{group.name}</h2><p>8.5.1 Mechanical energy source classifications (Fan blades)</p></div></div>
    <div className="fan-table-wrap"><SequentialInputGroup>
      <table className="fan-table fan-data-table"><colgroup><col className="fan-col-condition" /><col className="fan-col-mass" /><col className="fan-col-radius" /><col className="fan-col-speed" /><col className="fan-col-k" /><col className="fan-col-score" /><col className="fan-col-score" /><col className="fan-col-classification" /><col className="fan-col-action" /></colgroup><tbody>
        <tr className="fan-meta-row"><th>Manufacturer of Fan:</th><td colSpan={8}><Input aria-label="Manufacturer of Fan" value={group.fanManufacturer ?? ""} onChange={(event) => replaceGroup({ ...group, fanManufacturer: event.target.value }, "test-run.manufacturer-updated", "8.5.1：更新風扇製造商" )} /></td></tr>
        <tr className="fan-meta-row"><th>Model:</th><td colSpan={8}><Input aria-label="Model" value={group.eutDescription ?? ""} onChange={(event) => replaceGroup({ ...group, eutDescription: event.target.value }, "test-run.description-updated", "8.5.1：更新型號" )} /></td></tr>
        <FanBladeColumns withAction />
        {group.rows.map((row, index) => <tr key={row.id}>
          <td><SequentialInput aria-label={`${group.name} 第 ${index + 1} 列 Operating Condition`} aria-invalid={Boolean(row.fanOperatingCondition?.trim() && !/^(N|S)$/i.test(row.fanOperatingCondition.trim()))} isValidForAutoAdvance={(value) => /^(N|S)$/i.test(value.trim())} value={row.fanOperatingCondition ?? ""} onChange={(event) => updateRow(row.id, { fanOperatingCondition: event.target.value })} /></td>
          <td>{numericInput(row, "fanMassG", "m (g)")}</td>
          <td>{numericInput(row, "fanRadiusMm", "r (mm)")}</td>
          <td><FanSpeedInput row={row} groupName={group.name} onChange={(value) => updateRow(row.id, { fanSpeedRpm: value })} /></td>
          <FanBladeValues row={row} />
          <td className="fan-action"><Button type="button" className="icon-button danger" aria-label={`刪除第 ${index + 1} 列`} title="刪除列" disabled={group.rows.length === 1}
            onClick={() => replaceGroup({ ...group, rows: group.rows.filter((candidate) => candidate.id !== row.id).map((candidate, sequence) => ({ ...candidate, sequence: sequence + 1 })) }, "measurement.row-voided", `8.5.1：刪除第 ${index + 1} 列`)}><Trash2 size={14} /></Button></td>
        </tr>)}
      </tbody></table>
    </SequentialInputGroup></div>
    <div className="fan-add-row"><Button type="button" className="button-ghost" onClick={() => replaceGroup({ ...group, rows: [...group.rows, createFanBladeRow(group.rows.length + 1)] }, "measurement.row-created", "8.5.1：新增量測列")}><Plus size={15} />增加行</Button></div>
    <DemoNote />
  </div>;
}

export function FanBladesResults({ groups = [], activeItemId, update }: TemplateEditorProps) {
  useEffect(() => {
    if (!groups.some((group) => group.rows.some((row) => row.fanCalculationVersion !== FAN_DEMO_RULE_VERSION))) return;
    update((state) => audit({ ...state, groupsByTestItem: {
      ...state.groupsByTestItem,
      [activeItemId]: (state.groupsByTestItem[activeItemId] ?? []).map((group) => ({ ...group, rows: group.rows.map(currentFanBladeRow) })),
    } }, "measurement.rule-migrated", activeItemId, "8.5.1：依新版示範公式重算舊快照"));
  }, [groups, activeItemId, update]);
  const active = groups.filter((group) => !group.voidedAt).sort((a, b) => a.sortOrder - b.sortOrder);
  const entries = active.flatMap((group) => group.rows.map((row) => ({ group, row })));
  return <div className="fan-blades-results">
    <div className="table-title"><div><h2>8.5.1 計算結果</h2><p>彙整全部 Test Run，共 {entries.length} 列。</p></div></div>
    <div className="fan-table-wrap"><table className="fan-table fan-result-table"><colgroup><col className="fan-col-condition" /><col className="fan-col-mass" /><col className="fan-col-radius" /><col className="fan-col-speed" /><col className="fan-col-k" /><col className="fan-col-score" /><col className="fan-col-score" /><col className="fan-col-classification" /></colgroup><tbody>
      {active.map((group) => <Fragment key={group.id}>
        <tr className="fan-meta-row"><th>Manufacturer of Fan:</th><td colSpan={7}>{group.fanManufacturer ?? ""}</td></tr>
        <tr className="fan-meta-row"><th>Model:</th><td colSpan={7}>{group.eutDescription ?? ""}</td></tr>
        <FanBladeColumns />
        {group.rows.map((row) => <tr key={row.id} title={`${group.name} · ${group.fanManufacturer ?? ""} · ${group.eutDescription ?? ""}`}>
          <td>{row.fanOperatingCondition ?? ""}</td><td>{row.fanMassG ?? ""}</td><td>{row.fanRadiusMm ?? ""}</td><td>{formatFanSpeed(row.fanSpeedRpm ?? "")}</td>
          <FanBladeValues row={row} />
        </tr>)}
      </Fragment>)}
      {!active.length && <tr><td colSpan={8}>尚無 Test Run。</td></tr>}
    </tbody></table></div>
    <DemoNote />
  </div>;
}
