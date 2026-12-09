import { useEffect } from "react";
import { Plus, Trash2 } from "lucide-react";
import caliperDiagram from "../../assets/caliper-charger-pin-measurement.png";
import flowDiagram from "../../assets/weight-displacement-measurement.png";
import { Button, Input } from "../../components/ui";
import { SequentialInput, SequentialInputGroup, isDecimalInputValue } from "../../components/SequentialInput";
import { getTestItemDefinition } from "../../domain/catalog";
import { audit, type MeasurementRow } from "../../domain/model";
import type { TemplateEditorProps } from "../types";
import { calculatePlugTorque, calculateUlPlugPinDisplacement, createPlugTorqueRow, displayPlugTorqueMoment, getUlPlugPinGroup, getUlPlugPinLabel, getUlPlugPinSequence, normalizeUlPlugPinRows, recalculatePlugTorqueRow, recalculateUlPlugPinRow, removeUlEarthingPinRows, UL_PLUG_PIN_SEQUENCE } from "./calculations";

type DirectPlugInEditorMode = "moment" | "ul_plug_pin";
const BLADE_SECUREMENT_ID = "family-blade-securement";
const INPUT_CONTACT_SECURITY_ID = "family-input-contact-security";

function DirectPlugInEditor({ group, project, activeItemId, update, mode }: TemplateEditorProps & { mode: DirectPlugInEditorMode }) {
  const item = getTestItemDefinition(activeItemId);
  const itemName = item?.name ?? activeItemId;
  const hasMomentRules = mode === "moment";
  const hasUlEvaluation = activeItemId === BLADE_SECUREMENT_ID;
  const linkedSource = activeItemId === INPUT_CONTACT_SECURITY_ID
    ? project?.groupsByTestItem[BLADE_SECUREMENT_ID]?.find((candidate) => !candidate.voidedAt && candidate.sortOrder === group.sortOrder)
    : undefined;

  function replaceGroup(nextGroup: typeof group, action = "measurement.updated", detail = `${nextGroup.rows.length} 列`) {
    update((state) => audit({
      ...state,
      groupsByTestItem: {
        ...state.groupsByTestItem,
        [activeItemId]: (state.groupsByTestItem[activeItemId] ?? []).map((candidate) => candidate.id === group.id ? nextGroup : candidate),
        ...(hasUlEvaluation && nextGroup.eutDescription !== group.eutDescription ? {
          [INPUT_CONTACT_SECURITY_ID]: (state.groupsByTestItem[INPUT_CONTACT_SECURITY_ID] ?? []).map((candidate) =>
            !candidate.voidedAt && candidate.sortOrder === group.sortOrder ? { ...candidate, eutDescription: nextGroup.eutDescription } : candidate),
        } : {}),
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
      if (hasMomentRules) return recalculatePlugTorqueRow(nextRow);
      const recalculated = recalculateUlPlugPinRow({
        ...nextRow,
        plugPin: nextRow.plugPin ?? getUlPlugPinLabel(nextRow.sequence),
        plugPinGroup: nextRow.plugPinGroup ?? getUlPlugPinGroup(nextRow.sequence),
        beforeLengthMm: nextRow.beforeLengthMm ?? nextRow.startPositionCm ?? "",
        afterLengthMm: nextRow.afterLengthMm ?? nextRow.endPositionCm ?? "",
      });
      return hasUlEvaluation ? recalculated : { ...recalculated, limitMm: undefined, verdict: undefined };
    }));
  }

  const displayName = group.eutDescription?.trim() || group.name;

  function removeLinkedEarthingPins() {
    update((state) => {
      const groupsByTestItem = { ...state.groupsByTestItem };
      for (const familyId of [BLADE_SECUREMENT_ID, INPUT_CONTACT_SECURITY_ID]) {
        groupsByTestItem[familyId] = (groupsByTestItem[familyId] ?? []).map((candidate) =>
          !candidate.voidedAt && candidate.sortOrder === group.sortOrder
            ? { ...candidate, rows: removeUlEarthingPinRows(candidate.rows) }
            : candidate);
      }
      return audit({ ...state, groupsByTestItem }, "measurement.row-voided", group.id, `${group.name}：連動刪除第 4、8、12 列 Earthing Pin`);
    });
  }

  useEffect(() => {
    if (hasMomentRules) return;
    const needsNormalization = group.rows.length === 0 || group.rows.length > 12 || group.rows.some((row, index) => row.sequence !== (getUlPlugPinSequence(row.plugPinGroup, row.plugPin) ?? index + 1) || row.plugPinGroup === undefined || !UL_PLUG_PIN_SEQUENCE.includes(row.plugPin as (typeof UL_PLUG_PIN_SEQUENCE)[number]) || (!hasUlEvaluation && (row.limitMm !== undefined || row.verdict !== undefined)));
    if (needsNormalization) {
      const normalized = normalizeUlPlugPinRows(group.rows);
      replaceRows(hasUlEvaluation ? normalized : normalized.map((row) => ({ ...row, limitMm: undefined, verdict: undefined })), "measurement.schema-normalized");
    }
  }, [group.id, hasMomentRules, hasUlEvaluation]);

  useEffect(() => {
    if (!linkedSource) return;
    const sourceHasEarthingPin = linkedSource.rows.some((row) => row.plugPin === "Earthing Pin");
    const targetHasEarthingPin = group.rows.some((row) => row.plugPin === "Earthing Pin");
    if (group.eutDescription === linkedSource.eutDescription && (sourceHasEarthingPin || !targetHasEarthingPin)) return;
    update((state) => audit({ ...state, groupsByTestItem: {
      ...state.groupsByTestItem,
      [INPUT_CONTACT_SECURITY_ID]: (state.groupsByTestItem[INPUT_CONTACT_SECURITY_ID] ?? []).map((candidate) =>
        candidate.id === group.id ? {
          ...candidate,
          eutDescription: linkedSource.eutDescription,
          rows: sourceHasEarthingPin ? candidate.rows : removeUlEarthingPinRows(candidate.rows),
        } : candidate),
    } }, "measurement.link-synced", group.id, "4.7 UL 同序 Test Run 型號與 Earthing Pin 列已同步"));
  }, [group.id, group.eutDescription, group.rows, linkedSource?.eutDescription, linkedSource?.rows]);

  return <div className="plug-torque-editor">
    <div className="table-title">
      <div><h2>{displayName}</h2><p>{item?.code ?? "4.7"} {itemName}</p></div>
      {hasMomentRules && <Button className="button-ghost" onClick={() => replaceRows([...group.rows, createPlugTorqueRow(group.rows.length + 1)], "measurement.row-created")}><Plus size={15} />新增測量列</Button>}
    </div>

    <label className="eut-description-field">
      <span>{hasMomentRules ? "EUT Description（待測物描述）" : "Model"}</span>
      <Input value={linkedSource ? linkedSource.eutDescription ?? "" : group.eutDescription ?? ""} readOnly={Boolean(linkedSource)} placeholder={group.name} onChange={(event) => replaceGroup({ ...group, eutDescription: event.target.value }, "test-run.description-updated", event.target.value.trim() || group.name)} />
      <small>{linkedSource ? "與 4.7 UL Blade securement 相同 Test Run 的 Model 連動。" : "輸入後會即時同步至左側 TEST RUN 清單；清空時恢復原本編號。"}</small>
    </label>

    {hasMomentRules ? <div className="plug-torque-table-wrap">
      <SequentialInputGroup className="plug-torque-table">
        <div className="plug-torque-row plug-torque-head">
          <span>#</span><span>EUT position</span><span>法碼重量<br />(N)</span><span>法碼的起始點位置 A<br />(cm)</span><span>法碼的位移終點位置 B<br />(cm)</span><span>法碼位移 (B-A)<br />(m)</span><span>The calculated moment<br />(Nm)</span><span>Limited<br />(Nm)</span><span>判定</span><span />
        </div>
        {group.rows.map((row, index) => {
          const calculation = hasMomentRules ? calculatePlugTorque(row.startPositionCm ?? "", row.endPositionCm ?? "") : undefined;
          const hasCompleteInput = Boolean(row.startPositionCm?.trim() && row.endPositionCm?.trim());
          const invalid = hasCompleteInput && calculation !== undefined && !calculation.valid;
          return <div className="plug-torque-row" key={row.id}>
            <span className="row-number">{index + 1}</span>
            <SequentialInput className="eut-position-input" value={row.eutPosition ?? ""} placeholder="輸入位置" onChange={(event) => updateRow(row.id, { eutPosition: event.target.value })} />
            <span className="calculated-cell">{hasMomentRules ? "1.75" : "待提供"}</span>
            <SequentialInput className="numeric-input" aria-invalid={invalid} inputMode="decimal" isValidForAutoAdvance={isDecimalInputValue} value={row.startPositionCm ?? ""} placeholder="A" onChange={(event) => updateRow(row.id, { startPositionCm: event.target.value })} />
            <SequentialInput className="numeric-input" aria-invalid={invalid} inputMode="decimal" isValidForAutoAdvance={isDecimalInputValue} value={row.endPositionCm ?? ""} placeholder="B" onChange={(event) => updateRow(row.id, { endPositionCm: event.target.value })} />
            <span className="calculated-cell">{hasMomentRules ? row.displacementM || "—" : "待提供"}</span>
            <span className="calculated-cell moment-cell">{hasMomentRules ? displayPlugTorqueMoment(row.calculatedMomentNm ?? "") || "—" : "待提供"}</span>
            <span className="calculated-cell">{hasMomentRules ? "0.25" : "待提供"}</span>
            <span className={`verdict-cell ${hasMomentRules ? row.verdict?.toLowerCase() ?? "pending" : "pending"}`}>{hasMomentRules ? row.verdict ?? (invalid ? "輸入無效" : "—") : "待提供"}</span>
            <Button className="icon-button danger" title="刪除列" disabled={group.rows.length === 1} onClick={() => replaceRows(group.rows.filter((candidate) => candidate.id !== row.id).map((candidate, rowIndex) => ({ ...candidate, sequence: rowIndex + 1 })), "measurement.row-voided")}><Trash2 size={14} /></Button>
          </div>;
        })}
      </SequentialInputGroup>
    </div> : <div className="plug-torque-table-wrap">
      <SequentialInputGroup className="plug-torque-table ul-plug-pin-table">
        <div className={`plug-torque-row plug-torque-head ul-plug-pin-row ${hasUlEvaluation ? "" : "without-evaluation"}`}>
          <span>#</span><span>Plug pin</span><span>測試前量測插頭長度 A<br />(mm)</span><span>測試後量測插頭長度 B<br />(mm)</span><span>位移 B-A<br />(mm)</span>
          {hasUlEvaluation && <><span>限制值<br />(mm)</span><span>判定</span></>}
          <span />
        </div>
        {group.rows.map((row, index) => {
          const beforeLengthMm = row.beforeLengthMm ?? row.startPositionCm ?? "";
          const afterLengthMm = row.afterLengthMm ?? row.endPositionCm ?? "";
          const calculation = calculateUlPlugPinDisplacement(beforeLengthMm, afterLengthMm);
          const hasCompleteInput = Boolean(beforeLengthMm.trim() && afterLengthMm.trim());
          const invalid = hasCompleteInput && !calculation.valid;
          const verdict = row.verdict ?? calculation.verdict;
          return <div className={`plug-torque-row ul-plug-pin-row ${hasUlEvaluation ? "" : "without-evaluation"} ul-plug-pin-group-${row.plugPinGroup ?? getUlPlugPinGroup(index + 1)}`} key={row.id}>
            <span className="row-number">{row.sequence}</span>
            <span className="calculated-cell fixed-text-cell">{row.plugPin ?? getUlPlugPinLabel(index + 1)}</span>
            <SequentialInput className="numeric-input" aria-invalid={invalid} inputMode="decimal" isValidForAutoAdvance={isDecimalInputValue} value={beforeLengthMm} placeholder="A" onChange={(event) => updateRow(row.id, { beforeLengthMm: event.target.value })} />
            <SequentialInput className="numeric-input" aria-invalid={invalid} inputMode="decimal" isValidForAutoAdvance={isDecimalInputValue} value={afterLengthMm} placeholder="B" onChange={(event) => updateRow(row.id, { afterLengthMm: event.target.value })} />
            <span className="calculated-cell">{row.displacementMm || calculation.displacementMm || "—"}</span>
            {hasUlEvaluation && <><span className="calculated-cell">2.4</span><span className={`verdict-cell ${verdict?.toLowerCase() ?? "pending"}`}>{verdict ?? (invalid ? "輸入無效" : "—")}</span></>}
            <span className="ul-plug-pin-delete-cell">{getUlPlugPinSequence(row.plugPinGroup, row.plugPin) === row.sequence && row.plugPin === "Earthing Pin" && <Button className="icon-button danger" title={`刪除第 ${row.sequence} 列 Earthing Pin`} onClick={removeLinkedEarthingPins}><Trash2 size={14} /></Button>}</span>
          </div>;
        })}
      </SequentialInputGroup>
    </div>}
    <div className="precision-note">{hasMomentRules ? "判定使用未經顯示位數處理的完整計算值；A、B 未完成、格式無效或 B 小於 A 時暫不判定。" : hasUlEvaluation ? "位移依 B-A 自動計算；完整精度位移大於 2.4 mm 時判定 FAIL，否則判定 PASS。A、B 未完成或格式無效時暫不判定。" : "位移依 B-A 自動計算；A、B 未完成或格式無效時暫不顯示位移。"}</div>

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
  return <DirectPlugInEditor {...props} mode="ul_plug_pin" />;
}
