import { Plus, Trash2 } from "lucide-react";
import caliperDiagram from "../../assets/caliper-charger-pin-measurement.png";
import flowDiagram from "../../assets/weight-displacement-measurement.png";
import { Button, Input } from "../../components/ui";
import { getTestItemDefinition } from "../../domain/catalog";
import { audit, type MeasurementRow } from "../../domain/model";
import type { TemplateEditorProps } from "../types";
import { calculatePlugTorque, createDirectPlugInLayoutRow, createPlugTorqueRow, recalculatePlugTorqueRow } from "./calculations";

type DirectPlugInEditorMode = "moment" | "layout_only";

function DirectPlugInEditor({ group, activeItemId, update, mode }: TemplateEditorProps & { mode: DirectPlugInEditorMode }) {
  const item = getTestItemDefinition(activeItemId);
  const itemName = item?.name ?? activeItemId;
  const hasMomentRules = mode === "moment";

  function replaceGroup(nextGroup: typeof group, action = "measurement.updated", detail = `${nextGroup.rows.length} 列`) {
    update((state) => audit({
      ...state,
      groupsByTestItem: {
        ...state.groupsByTestItem,
        [activeItemId]: (state.groupsByTestItem[activeItemId] ?? []).map((candidate) => candidate.id === group.id ? nextGroup : candidate),
      },
    }, action, group.id, detail));
  }

  function replaceRows(rows: MeasurementRow[], action = "measurement.updated") {
    replaceGroup({ ...group, rows }, action, `${group.eutDescription?.trim() || group.name}：${rows.length} 列`);
  }

  function updateRow(rowId: string, patch: Partial<MeasurementRow>) {
    replaceRows(group.rows.map((row) => {
      if (row.id !== rowId) return row;
      const nextRow = { ...row, ...patch };
      return hasMomentRules ? recalculatePlugTorqueRow(nextRow) : {
        ...nextRow,
        weightN: "",
        displacementM: "",
        calculatedMomentNm: "",
        limitNm: "",
        verdict: undefined,
      };
    }));
  }

  const displayName = group.eutDescription?.trim() || group.name;

  return <div className="plug-torque-editor">
    <div className="table-title">
      <div><h2>{displayName}</h2><p>{item?.code ?? "4.7"} {itemName}</p></div>
      <Button className="button-ghost" onClick={() => replaceRows([...group.rows, hasMomentRules ? createPlugTorqueRow(group.rows.length + 1) : createDirectPlugInLayoutRow(group.rows.length + 1)], "measurement.row-created")}><Plus size={15} />新增測量列</Button>
    </div>

    <label className="eut-description-field">
      <span>{hasMomentRules ? "EUT Description（待測物描述）" : "Model"}</span>
      <Input value={group.eutDescription ?? ""} placeholder={group.name} onChange={(event) => replaceGroup({ ...group, eutDescription: event.target.value }, "test-run.description-updated", event.target.value.trim() || group.name)} />
      <small>輸入後會即時同步至左側 TEST RUN 清單；清空時恢復原本編號。</small>
    </label>

    <div className="plug-torque-table-wrap">
      <div className="plug-torque-table">
        <div className="plug-torque-row plug-torque-head">
          <span>#</span><span>EUT position</span><span>法碼重量<br />(N)</span><span>法碼的起始點位置 A<br />(cm)</span><span>法碼的位移終點位置 B<br />(cm)</span><span>法碼位移 (B-A)<br />(m)</span><span>The calculated moment<br />(Nm)</span><span>Limited<br />(Nm)</span><span>判定</span><span />
        </div>
        {group.rows.map((row, index) => {
          const calculation = hasMomentRules ? calculatePlugTorque(row.startPositionCm ?? "", row.endPositionCm ?? "") : undefined;
          const hasCompleteInput = Boolean(row.startPositionCm?.trim() && row.endPositionCm?.trim());
          const invalid = hasCompleteInput && calculation !== undefined && !calculation.valid;
          return <div className="plug-torque-row" key={row.id}>
            <span className="row-number">{index + 1}</span>
            <Input className="eut-position-input" value={row.eutPosition ?? ""} placeholder="輸入位置" onChange={(event) => updateRow(row.id, { eutPosition: event.target.value })} />
            <span className="calculated-cell">{hasMomentRules ? "1.75" : "待提供"}</span>
            <Input className="numeric-input" aria-invalid={invalid} inputMode="decimal" value={row.startPositionCm ?? ""} placeholder="A" onChange={(event) => updateRow(row.id, { startPositionCm: event.target.value })} />
            <Input className="numeric-input" aria-invalid={invalid} inputMode="decimal" value={row.endPositionCm ?? ""} placeholder="B" onChange={(event) => updateRow(row.id, { endPositionCm: event.target.value })} />
            <span className="calculated-cell">{hasMomentRules ? row.displacementM || "—" : "待提供"}</span>
            <span className="calculated-cell moment-cell">{hasMomentRules ? row.calculatedMomentNm || "—" : "待提供"}</span>
            <span className="calculated-cell">{hasMomentRules ? "0.25" : "待提供"}</span>
            <span className={`verdict-cell ${hasMomentRules ? row.verdict?.toLowerCase() ?? "pending" : "pending"}`}>{hasMomentRules ? row.verdict ?? (invalid ? "輸入無效" : "—") : "待提供"}</span>
            <Button className="icon-button danger" title="刪除列" disabled={group.rows.length === 1} onClick={() => replaceRows(group.rows.filter((candidate) => candidate.id !== row.id).map((candidate, rowIndex) => ({ ...candidate, sequence: rowIndex + 1 })), "measurement.row-voided")}><Trash2 size={14} /></Button>
          </div>;
        })}
      </div>
    </div>
    <div className="precision-note">{hasMomentRules ? "判定使用未經顯示位數處理的完整計算值；A、B 未完成、格式無效或 B 小於 A 時暫不判定。" : "目前僅建立操作與表格格式；固定值、計算公式、限制值及判定規則待提供，不可用於合規判定。"}</div>

    {hasMomentRules && <figure className="measurement-flow">
      <img src={flowDiagram} alt="法碼從 A 起始位置移至 B 最終位置的位移測量流程圖" />
      <figcaption>法碼位移測量流程</figcaption>
    </figure>}
    {!hasMomentRules && <figure className="measurement-flow">
      <img src={caliperDiagram} alt="使用卡尺精密測量充電器插腳的示意圖" />
      <figcaption>卡尺精密測量充電器插腳示意圖</figcaption>
    </figure>}
  </div>;
}

export function PlugTorqueEditor(props: TemplateEditorProps) {
  return <DirectPlugInEditor {...props} mode="moment" />;
}

export function UlDirectPlugInEditor(props: TemplateEditorProps) {
  return <DirectPlugInEditor {...props} mode="layout_only" />;
}
