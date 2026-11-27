import { Badge } from "../../components/ui";
import { SequentialInput, SequentialInputGroup } from "../../components/SequentialInput";
import { audit, type Edition } from "../../domain/model";
import { calculateRackMounting, emptyRackMountingData, formatRackKg, isValidRackActualForce, isValidRackWeight, updateRackMountingData, type RackMountingField } from "../../domain/rack-mounting";
import type { TemplateEditorProps } from "../types";

function EditionSwitcher({ selectedEditions, edition, onEditionChange }: { selectedEditions: Edition[]; edition: Edition; onEditionChange?: (edition: Edition) => void }) {
  return <div className="rack-editions" role="group" aria-label="IEC 版本">
    {selectedEditions.map((candidate) => <button key={candidate} type="button" className={edition === candidate ? "active" : ""} aria-pressed={edition === candidate} onClick={() => onEditionChange?.(candidate)}>E{candidate}</button>)}
  </div>;
}

function useEdition(props: TemplateEditorProps): Edition {
  return props.selectedEditions.includes(props.activeEdition ?? "2") ? props.activeEdition ?? "2" : props.selectedEditions[0] ?? "2";
}

export function RackMountingEditor(props: TemplateEditorProps) {
  const { group, activeItemId, selectedEditions, update, onEditionChange } = props;
  const edition = useEdition(props);
  const data = group.rackMounting ?? emptyRackMountingData();
  const weight = edition === "2" ? data.weightKgE2 : data.weightKgE34;
  const actual = edition === "2" ? data.actualAdditionalForceKgE2 : data.actualAdditionalForceKgE34;
  const weightLinkedFromE2 = edition !== "2" && selectedEditions.includes("2") && isValidRackWeight(data.weightKgE2);
  const calculated = calculateRackMounting(weight, edition, actual);

  function change(field: RackMountingField, value: string) {
    update((state) => {
      const next = updateRackMountingData(group.rackMounting ?? emptyRackMountingData(), field, edition, value, state.selectedEditions);
      return audit({
        ...state,
        groupsByTestItem: {
          ...state.groupsByTestItem,
          [activeItemId]: (state.groupsByTestItem[activeItemId] ?? []).map((candidate) => candidate.id === group.id ? { ...candidate, rackMounting: next } : candidate),
        },
      }, "measurement.updated", group.id, `8.11 E${edition} ${field}`);
    });
  }

  return <div className="rack-editor">
    <div className="table-title"><div><h2>{group.name}</h2><p>8.11 Downward force test</p></div><EditionSwitcher selectedEditions={selectedEditions} edition={edition} onEditionChange={onEditionChange} /></div>
    <SequentialInputGroup className="rack-inputs">
      <label><span>Weight of equipment (Kg):</span><SequentialInput aria-label="Weight of equipment (Kg)" aria-invalid={Boolean(weight.trim() && !isValidRackWeight(weight))} inputMode="decimal" value={weight} readOnly={weightLinkedFromE2} isValidForAutoAdvance={isValidRackWeight} onChange={(event) => change("weightKg", event.target.value)} /><small>{weightLinkedFromE2 ? "kg・由 E2 連動" : "kg"}</small></label>
      <CalculatedRow label="第1選項 - 50% weight of SRME plus 330 N:" value={calculated?.option1Kg} />
      <CalculatedRow label="第2選項 - 150% weight of SRME or 530N (whichever is less):" value={calculated?.option2Kg} />
      {edition !== "2" && <CalculatedRow label="第3選項 - 800 N (81.7 kg):" value="81.7" />}
      <CalculatedRow label={edition === "2" ? "判定後選定值（第1、2選項取較大者）:" : "判定後選定值（第1、2選項取較大者，封頂第3選項）:"} value={calculated?.selectedKg} emphasized />
      <CalculatedRow label="建議額外施力:" value={calculated?.suggestedAdditionalForceKg} emphasized />
      <label><span>Actual additional force applied downwards through the center of gravity for 1 min (Kg):</span><SequentialInput aria-label="Actual additional force (Kg)" aria-invalid={Boolean(actual.trim() && !isValidRackActualForce(actual))} inputMode="decimal" value={actual} isValidForAutoAdvance={isValidRackActualForce} onChange={(event) => change("actualAdditionalForceKg", event.target.value)} /><small>kg</small></label>
    </SequentialInputGroup>
    <p className="precision-note">E2 設備重量輸入後連動至 E3／E4；E2 實際施力獨立，E3／E4 共用。結果使用完整精度計算，畫面顯示至小數第一位。demo・不可用於合規判定。</p>
  </div>;
}

function CalculatedRow({ label, value, emphasized = false }: { label: string; value: string | undefined; emphasized?: boolean }) {
  return <div className={`rack-computed-row${emphasized ? " emphasized" : ""}`}><span>{label}</span><output aria-label={label}><DisplayKg value={value} /></output><small>計算值</small></div>;
}

function DisplayKg({ value }: { value: string | undefined }) {
  const display = formatRackKg(value);
  return <span className="rack-value">{display}{display !== "—" && <span> kg</span>}</span>;
}

export function RackMountingResults(props: TemplateEditorProps) {
  const { group, selectedEditions, onEditionChange } = props;
  const edition = useEdition(props);
  const data = group.rackMounting ?? emptyRackMountingData();
  const weight = edition === "2" ? data.weightKgE2 : data.weightKgE34;
  const actual = edition === "2" ? data.actualAdditionalForceKgE2 : data.actualAdditionalForceKgE34;
  const calculated = calculateRackMounting(weight, edition, actual);

  return <div className="rack-results">
    <div className="table-title"><div><h2>{group.name}</h2><p>8.11 Mounting means for rack mounted equipment</p></div><div className="rack-result-actions"><Badge tone="warning">demo・不可用於合規判定</Badge><EditionSwitcher selectedEditions={selectedEditions} edition={edition} onEditionChange={onEditionChange} /></div></div>
    <div className="rack-table-scroll"><table className="rack-result-table" aria-label={`8.11 E${edition} Downward force test`}>
      <colgroup><col className="rack-col-label" /><col className="rack-col-middle" /><col className="rack-col-value" /><col className="rack-col-verdict" /></colgroup>
      <tbody>
        <tr><th colSpan={4} className="rack-heading">Downward force test</th></tr>
        <tr><th className="rack-shaded">Weight of equipment (Kg):</th><td colSpan={2} className="rack-weight-value"><DisplayKg value={isValidRackWeight(weight) ? weight : undefined} /></td><th rowSpan={3} className="rack-shaded rack-verdict-heading">Verdict*</th></tr>
        <tr><td colSpan={3} className="rack-calculation">
          <p>Calculate additional force applied downwards through the center of gravity for 1 min.</p>
          <p><strong>(Whichever is greater{edition === "2" ? "" : ", but not more than 800N"})</strong></p>
          <div className="rack-option"><span>50% weight of SRME plus 330 N:</span><DisplayKg value={calculated?.option1Kg} /></div>
          <div className="rack-option"><span>150% weight of SRME or 530N (whichever is less):</span><DisplayKg value={calculated?.option2Kg} /></div>
          {edition !== "2" && <div className="rack-option"><span>800N</span><DisplayKg value="81.7" /></div>}
        </td></tr>
        <tr><th colSpan={2}>建議額外施力:</th><td><DisplayKg value={calculated?.suggestedAdditionalForceKg} /></td></tr>
        <tr><th colSpan={2}>Actual additional force applied downwards through the center of gravity for 1 min (Kg):</th><td><DisplayKg value={isValidRackActualForce(actual) ? actual : undefined} /></td><td className="rack-verdict-value" /></tr>
      </tbody>
    </table></div>
  </div>;
}
