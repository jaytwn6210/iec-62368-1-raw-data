import { Badge } from "../../components/ui";
import { SequentialInput, SequentialInputGroup } from "../../components/SequentialInput";
import { audit, type Edition } from "../../domain/model";
import { calculateRackMounting, emptyRackMountingData, formatRackKg, formatRackSuggestedForceKg, isValidRackWeight, updateRackMountingData } from "../../domain/rack-mounting";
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

  function change(value: string) {
    update((state) => {
      const next = updateRackMountingData(group.rackMounting ?? emptyRackMountingData(), "weightKg", edition, value, state.selectedEditions);
      return audit({
        ...state,
        groupsByTestItem: {
          ...state.groupsByTestItem,
          [activeItemId]: (state.groupsByTestItem[activeItemId] ?? []).map((candidate) => candidate.id === group.id ? { ...candidate, rackMounting: next } : candidate),
        },
      }, "measurement.updated", group.id, `8.11 E${edition} weightKg`);
    });
  }

  return <div className="rack-editor">
    <div className="table-title rack-editor-title"><div><h2>{group.name}</h2><p>8.11 Downward force test</p></div><EditionSwitcher selectedEditions={selectedEditions} edition={edition} onEditionChange={onEditionChange} /></div>
    <SequentialInputGroup className="rack-data-layout">
      <section className="rack-data-card rack-weight-card" aria-labelledby="rack-weight-heading">
        <div className="rack-card-heading"><span className="rack-step">01</span><div><h3 id="rack-weight-heading">設備重量</h3><p>輸入設備重量，計算值會立即更新。</p></div></div>
        <label className="rack-weight-field"><span>Weight of equipment (Kg):</span><div className="rack-input-with-unit"><SequentialInput aria-label="Weight of equipment (Kg)" aria-invalid={Boolean(weight.trim() && !isValidRackWeight(weight))} inputMode="decimal" value={weight} readOnly={weightLinkedFromE2} isValidForAutoAdvance={isValidRackWeight} onChange={(event) => change(event.target.value)} /><span>kg</span></div></label>
        {weightLinkedFromE2 && <p className="rack-field-message">由 E2 設備重量連動</p>}
        {weight.trim() && !isValidRackWeight(weight) && <p className="rack-field-error" role="alert">請輸入大於 0 的有效重量。</p>}
      </section>
      <section className="rack-data-card" aria-labelledby="rack-options-heading">
        <div className="rack-card-heading"><span className="rack-step">02</span><div><h3 id="rack-options-heading">施力選項</h3><p>依設備重量計算，採用第 1、2 選項中較大的數值{edition === "2" ? "。" : "，最高 81.7 kg。"}</p></div></div>
        <div className={`rack-options-grid${edition === "2" ? "" : " three-options"}`}>
          <CalculatedRow number="01" label="第1選項 - 50% weight of SRME plus 330 N:" value={calculated?.option1Kg} selected={calculated?.selectedOption === 1} />
          <CalculatedRow number="02" label={edition === "2" ? "第2選項 - 50% weight of SRME plus the lesser of SRME weight or 530 N:" : "第2選項 - 150% weight of SRME or 530N (whichever is less):"} value={calculated?.option2Kg} selected={calculated?.selectedOption === 2} />
          {edition !== "2" && <CalculatedRow number="03" label="第3選項 - 800 N (81.7 kg):" value="81.7" selected={calculated?.selectedOption === 3} />}
        </div>
        <p className="rack-formula-reference"><strong>Formula:</strong> 330 N = 33.7 Kg; 530 N = 54.1 Kg</p>
      </section>
      <section className="rack-data-card rack-decision-card" aria-labelledby="rack-decision-heading">
        <div className="rack-card-heading"><span className="rack-step">03</span><div><h3 id="rack-decision-heading">計算建議</h3><p>{edition === "2" ? "額外施力等於第 1、2 選項中的較大值。" : "依選定值扣除設備重量。"}</p></div></div>
        <div className="rack-decision-grid">
          <CalculatedRow label={edition === "2" ? "判定後選定值（第1、2選項取較大者）:" : "判定後選定值（第1、2選項取較大者，封頂第3選項）:"} value={calculated?.selectedKg} emphasized />
          <CalculatedRow label="建議額外施力:" value={calculated?.suggestedAdditionalForceKg} emphasized roundUpToInteger />
        </div>
      </section>
      <aside className="rack-criteria" aria-label="判定條件">
        <strong>判定條件</strong>
        <span>{edition === "2"
          ? "E2：滑軌額外施力 = max(0.5 × W + 33.7 kg，0.5 × W + min(W，54.1 kg))。"
          : "E3／E4：選定值 = min(max(0.5 × W + 33.7 kg，min(1.5 × W，54.1 kg))，81.7 kg)；建議額外施力 = 選定值 − W。"} W 為設備重量。</span>
      </aside>
    </SequentialInputGroup>
    <p className="rack-data-footnote">E2 設備重量輸入後連動至 E3／E4。計算保留完整精度；建議額外施力顯示時無條件進位至整數，其餘數值顯示至小數第一位。<strong>demo・不可用於合規判定</strong></p>
  </div>;
}

function CalculatedRow({ number, label, value, emphasized = false, selected = false, roundUpToInteger = false }: { number?: string; label: string; value: string | undefined; emphasized?: boolean; selected?: boolean; roundUpToInteger?: boolean }) {
  return <div className={`rack-value-card${emphasized ? " emphasized" : ""}${selected ? " selected" : ""}`} data-selected={selected ? "true" : undefined}>
    <div className="rack-value-card-top">{number && <span className="rack-option-number">選項 {number}</span>}<span className={selected ? "rack-selected-tag" : "rack-calculated-tag"}>{selected ? "✓ 已選定" : "計算值"}</span></div>
    <span className="rack-value-label">{label}</span>
    <output aria-label={label}><DisplayKg value={value} roundUpToInteger={roundUpToInteger} /></output>
  </div>;
}

function DisplayKg({ value, roundUpToInteger = false }: { value: string | undefined; roundUpToInteger?: boolean }) {
  const display = roundUpToInteger ? formatRackSuggestedForceKg(value) : formatRackKg(value);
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
          <div className="rack-option"><span>{edition === "2" ? "50% weight of SRME plus the lesser of SRME weight or 530 N:" : "150% weight of SRME or 530N (whichever is less):"}</span><DisplayKg value={calculated?.option2Kg} /></div>
          {edition !== "2" && <div className="rack-option"><span>800N</span><DisplayKg value="81.7" /></div>}
        </td></tr>
        <tr><th colSpan={2}>建議額外施力:</th><td><DisplayKg value={calculated?.suggestedAdditionalForceKg} roundUpToInteger /></td></tr>
      </tbody>
    </table></div>
  </div>;
}
