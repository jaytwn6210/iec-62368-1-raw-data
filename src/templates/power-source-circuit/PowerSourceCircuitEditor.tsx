import { useEffect } from "react";
import { LayoutPanelTop, Plus } from "lucide-react";
import { SequentialInput, SequentialInputGroup, isDecimalInputValue } from "../../components/SequentialInput";
import { Badge, Button } from "../../components/ui";
import { getTestItemDefinition } from "../../domain/catalog";
import { audit } from "../../domain/model";
import type { TemplateEditorProps } from "../types";
import { calculateApparentPower, createInitialPowerSourceRows, createPowerSourceRow, recalculatePowerSourceRow } from "./calculations";

export function PowerSourceCircuitEditor({ group, activeItemId, update }: TemplateEditorProps) {
  const item = getTestItemDefinition(activeItemId);
  if (!item) return null;

  const displayName = group.eutDescription?.trim() || group.name;

  function updateGroup(patch: Partial<typeof group>, action: string, detail: string) {
    update((state) => audit({
      ...state,
      groupsByTestItem: {
        ...state.groupsByTestItem,
        [activeItemId]: (state.groupsByTestItem[activeItemId] ?? []).map((candidate) => candidate.id === group.id ? { ...candidate, ...patch } : candidate),
      },
    }, action, group.id, detail));
  }

  function updateRow(rowId: string, patch: Partial<(typeof group.rows)[number]>) {
    updateGroup({ rows: group.rows.map((row) => row.id === rowId ? recalculatePowerSourceRow({ ...row, ...patch }) : row) }, "measurement.updated", `${displayName}：更新量測資料`);
  }

  function addRow() {
    updateGroup({ rows: [...group.rows, createPowerSourceRow(group.rows.length + 1)] }, "measurement.row-created", `${displayName}：新增第 ${group.rows.length + 1} 列量測資料`);
  }

  useEffect(() => {
    if (group.rows.length === 0 || group.description === undefined) {
      updateGroup({
        ...(group.rows.length === 0 ? { rows: createInitialPowerSourceRows() } : {}),
        ...(group.description === undefined ? { description: "Normal / ??? short" } : {}),
      }, "measurement.schema-normalized", `${displayName}：建立預設測試資料`);
    }
  }, [group.id, group.rows.length, group.description]);

  return <div className="power-source-editor">
    <div className="table-title">
      <div><h2>{displayName}</h2><p>{item.code} {item.name}</p></div>
      <Badge tone="warning">VA 公式已建立</Badge>
    </div>

    <SequentialInputGroup className="power-source-measurement-table">
      <div className="power-source-meta-row power-source-source-row">
        <label htmlFor={`power-source-source-${group.id}`}>Source</label>
        <SequentialInput id={`power-source-source-${group.id}`} value={group.eutDescription ?? ""} placeholder={group.name} onChange={(event) => updateGroup({ eutDescription: event.target.value }, "test-run.description-updated", event.target.value.trim() || group.name)} />
      </div>
      <div className="power-source-meta-row">
        <label htmlFor={`power-source-description-${group.id}`}>Description</label>
        <SequentialInput id={`power-source-description-${group.id}`} value={group.description ?? ""} placeholder="Normal / ??? short" onChange={(event) => updateGroup({ description: event.target.value }, "test-run.description-detail-updated", event.target.value.trim() || "清空 Description")} />
      </div>
      <div className="power-source-measurement-row power-source-measurement-head">
        <span>Volts (V)<small className="voltage-label">電壓</small></span>
        <span>Load (A)<small className="current-label">電流</small></span>
        <span>VA<small>（電壓 × 電流）</small></span>
      </div>
      {group.rows.map((row, index) => {
        const voltsV = row.voltsV ?? "";
        const loadA = row.loadA ?? "";
        const calculation = calculateApparentPower(voltsV, loadA);
        const invalidVolts = Boolean(voltsV.trim() && !isDecimalInputValue(voltsV));
        const invalidLoad = Boolean(loadA.trim() && !isDecimalInputValue(loadA));
        return <div className="power-source-measurement-row" key={row.id}>
          <SequentialInput aria-label={`第 ${index + 1} 列 Volts (V)`} className="numeric-input" aria-invalid={invalidVolts} inputMode="decimal" isValidForAutoAdvance={isDecimalInputValue} value={voltsV} onChange={(event) => updateRow(row.id, { voltsV: event.target.value })} />
          <SequentialInput aria-label={`第 ${index + 1} 列 Load (A)`} className="numeric-input" aria-invalid={invalidLoad} inputMode="decimal" isValidForAutoAdvance={isDecimalInputValue} value={loadA} onChange={(event) => updateRow(row.id, { loadA: event.target.value })} />
          <span className="power-source-va" title={row.apparentPowerVa ? `完整精度：${row.apparentPowerVa}` : undefined}>{calculation.displayVa || "—"}</span>
        </div>;
      })}
      <div className="power-source-table-actions">
        <Button className="button-ghost" type="button" onClick={addRow}><Plus size={15} />新增一列</Button>
      </div>
      <div className="power-source-remark">Remark: VA = V*A，無條件進位至小數第二位</div>
    </SequentialInputGroup>
  </div>;
}

export function PowerSourceCircuitResults({ group, activeItemId, selectedEditions }: TemplateEditorProps) {
  const item = getTestItemDefinition(activeItemId);
  if (!item) return null;
  const displayName = group.eutDescription?.trim() || group.name;
  const showE2 = selectedEditions.includes("2");
  const sharedEditions = selectedEditions.filter((edition) => edition === "3" || edition === "4");

  return <div className="power-source-results">
    <div className="table-title">
      <div><h2>{displayName}</h2><p>{item.code} {item.name}</p></div>
      <Badge tone="warning">結果欄位待提供</Badge>
    </div>
    <div className="power-source-layout-grid">
      {showE2 && <OutputLayoutPlaceholder title="E2 輸出格式" editions={["2"]} description="第 2 版使用獨立輸出格式。" />}
      {sharedEditions.length > 0 && <OutputLayoutPlaceholder title="E3／E4 共用輸出格式" editions={sharedEditions} description="第 3、4 版共用相同輸出格式。" />}
    </div>
    <p className="precision-note">目前只建立計算結果輸出格式骨架；結果欄位、限制值、判定規則及 Word mapping 將於資料提供後另行定義。</p>
  </div>;
}

function OutputLayoutPlaceholder({ title, editions, description }: { title: string; editions: Array<"2" | "3" | "4">; description: string }) {
  return <section className="power-source-layout-card">
    <div className="power-source-layout-heading">
      <div>{editions.map((edition) => <Badge key={edition}>E{edition}</Badge>)}</div>
      <h3>{title}</h3>
      <p>{description}</p>
    </div>
    <div className="power-source-layout-empty">
      <LayoutPanelTop size={24} />
      <div><strong>結果欄位待提供</strong><p>不預設合規判定或輸出欄位。</p></div>
    </div>
  </section>;
}
