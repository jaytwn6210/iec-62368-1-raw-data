import { Badge } from "../../components/ui";
import { SequentialInput, SequentialInputGroup } from "../../components/SequentialInput";
import { audit, type Edition, type MeasurementGroup } from "../../domain/model";
import { calculateRackMounting, emptyRackMountingData, formatRackKg, formatRackSuggestedForceKg, isValidRackWeight, updateRackMountingData } from "../../domain/rack-mounting";
import type { TemplateEditorProps } from "../types";

function EditionSwitcher({ selectedEditions, edition, onEditionChange }: { selectedEditions: Edition[]; edition: Edition; onEditionChange?: (edition: Edition) => void }) {
  return <div className="rack-edition-switcher">
    <span className="rack-edition-hint"><span aria-hidden="true">⇄</span> {selectedEditions.length > 1 ? "點選切換版本" : "目前版本"}</span>
    <div className="rack-editions" role="group" aria-label="切換測試版本">
      {selectedEditions.map((candidate) => <button key={candidate} type="button" className={edition === candidate ? "active" : ""} aria-label={`切換至 E${candidate}`} aria-pressed={edition === candidate} onClick={() => onEditionChange?.(candidate)}>E{candidate}</button>)}
    </div>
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
  const calculated = calculateRackMounting(weight, edition, actual);

  function change(value: string) {
    update((state) => {
      return audit({
        ...state,
        groupsByTestItem: {
          ...state.groupsByTestItem,
          [activeItemId]: (state.groupsByTestItem[activeItemId] ?? []).map((candidate) => candidate.id === group.id
            ? { ...candidate, rackMounting: updateRackMountingData(candidate.rackMounting ?? emptyRackMountingData(), "weightKg", edition, value, state.selectedEditions) }
            : candidate),
        },
      }, "measurement.updated", group.id, `8.11 E${edition} weightKg`);
    });
  }

  return <div className="rack-editor">
    <div className="table-title rack-editor-title"><div><h2>{group.name}</h2><p>8.11 Downward force test</p></div><EditionSwitcher selectedEditions={selectedEditions} edition={edition} onEditionChange={onEditionChange} /></div>
    <SequentialInputGroup className="rack-data-layout">
      <section className="rack-data-card rack-weight-card" aria-labelledby="rack-weight-heading">
        <div className="rack-card-heading"><span className="rack-step">01</span><div><h3 id="rack-weight-heading">設備重量</h3><p>任一版本修改，E2／E3／E4 同步更新。</p></div></div>
        <label className="rack-weight-field"><span>Weight of equipment (kg):</span><div className="rack-input-with-unit"><SequentialInput aria-label="Weight of equipment (kg)" aria-invalid={Boolean(weight.trim() && !isValidRackWeight(weight))} inputMode="decimal" value={weight} isValidForAutoAdvance={isValidRackWeight} onChange={(event) => change(event.target.value)} /><span>kg</span></div></label>
        {weight.trim() && !isValidRackWeight(weight) && <p className="rack-field-error" role="alert">請輸入大於 0 的有效重量。</p>}
      </section>
      <section className="rack-data-card" aria-labelledby="rack-options-heading">
        <div className="rack-card-heading"><span className="rack-step">02</span><div><h3 id="rack-options-heading">施力選項</h3><p>依設備重量計算，採用第 1、2 選項中較大的數值{edition === "2" ? "。" : "，最高 81.7 kg。"}</p></div></div>
        <div className={`rack-options-grid${edition === "2" ? "" : " three-options"}`}>
          <CalculatedRow number="01" label="第1選項 - 50% weight of SRME plus 330 N:" value={calculated?.option1Kg} selected={calculated?.selectedOption === 1} />
          <CalculatedRow number="02" label="第2選項 - 50% weight of SRME plus the lesser of SRME weight or 530 N:" value={calculated?.option2Kg} selected={calculated?.selectedOption === 2} />
          {edition !== "2" && <CalculatedRow number="03" label="第3選項 - 800 N (81.7 kg):" value="81.7" selected={calculated?.selectedOption === 3} />}
        </div>
        <p className="rack-formula-reference"><strong>Formula:</strong> 330 N = 33.7 kg; 530 N = 54.1 kg{edition !== "2" && "; 800 N = 81.7 kg"}</p>
      </section>
      <section className="rack-data-card rack-decision-card" aria-labelledby="rack-decision-heading">
        <div className="rack-card-heading"><span className="rack-step">03</span><div><h3 id="rack-decision-heading">計算建議</h3><p>額外施力等於第 1、2 選項中的較大值{edition === "2" ? "。" : "，最高 81.7 kg。"}</p></div></div>
        <div className="rack-decision-grid">
          <CalculatedRow label={edition === "2" ? "判定後選定值（第1、2選項取較大者）:" : "判定後選定值（第1、2選項取較大者，封頂第3選項）:"} value={calculated?.selectedKg} emphasized />
          <CalculatedRow label="建議額外施力:" value={calculated?.suggestedAdditionalForceKg} emphasized roundUpToInteger />
        </div>
      </section>
      <aside className="rack-criteria" aria-label="判定條件">
        <strong>判定條件</strong>
        <span>{edition === "2"
          ? "E2：滑軌額外施力 = max(0.5 × W + 33.7 kg，0.5 × W + min(W，54.1 kg))。"
          : "E3／E4：建議額外施力 = min(max(0.5 × W + 33.7 kg，0.5 × W + min(W，54.1 kg))，81.7 kg)。"} W 為設備重量。</span>
      </aside>
    </SequentialInputGroup>
    <p className="rack-data-footnote">設備重量跨 E2／E3／E4 同步。計算保留完整精度；建議額外施力顯示時無條件進位至整數，其餘數值顯示至小數第一位。<strong>demo・不可用於合規判定</strong></p>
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
  const { group, groups, selectedEditions } = props;
  const runs = (groups ?? [group]).filter((candidate) => !candidate.voidedAt).sort((a, b) => a.sortOrder - b.sortOrder);
  const editions: { label: string; calculationEdition: Edition }[] = [];
  if (selectedEditions.includes("2")) editions.push({ label: "E2", calculationEdition: "2" });
  const laterEditions = (["3", "4"] as Edition[]).filter((edition) => selectedEditions.includes(edition));
  if (laterEditions.length) editions.push({ label: laterEditions.map((edition) => `E${edition}`).join(" / "), calculationEdition: "3" });

  return <div className="rack-results">
    <div className="table-title"><div><h2>{runs.length > 1 ? `TEST RUN 計算結果（${runs.length} 筆）` : group.name}</h2><p>8.11 Mounting means for rack mounted equipment</p></div><Badge tone="warning">demo・不可用於合規判定</Badge></div>
    {editions.map(({ label, calculationEdition }) => <section className="rack-result-edition" aria-label={`${label} 計算結果`} key={label}>
      <h3>{label}</h3>
      <div className="rack-table-scroll"><table data-result-export className={`rack-result-table ${calculationEdition === "2" ? "rack-result-e2" : "rack-result-e34"}`} aria-label={`8.11 ${label} Downward force test`}>
        <colgroup><col /><col /><col /><col /></colgroup>
        <tbody>
          <tr><th colSpan={4} className="rack-heading">Downward force test</th></tr>
          {runs.map((run) => <RackMountingResultRows key={run.id} run={run} edition={calculationEdition} />)}
        </tbody>
      </table></div>
    </section>)}
  </div>;
}

function RackMountingResultRows({ run, edition }: { run: MeasurementGroup; edition: Edition }) {
  const data = run.rackMounting ?? emptyRackMountingData();
  const weight = edition === "2" ? data.weightKgE2 : data.weightKgE34;
  const actual = edition === "2" ? data.actualAdditionalForceKgE2 : data.actualAdditionalForceKgE34;
  const calculated = calculateRackMounting(weight, edition, actual);
  return <>
    <tr aria-label={`${run.name}: Weight of equipment`}><th className="rack-shaded">Weight of equipment (kg):</th><td colSpan={3} className="rack-result-value">{weight}</td></tr>
    <tr><th colSpan={4} className="rack-shaded rack-calculation-heading"><p>Calculate additional force applied downwards through the center of gravity for 1 min.</p><p>(Whichever is greater{edition === "2" ? "" : ", but not more than 800 N"})</p></th></tr>
    <tr><th colSpan={2} className="rack-shaded rack-option-label">50% weight of SRME plus 330 N: (kg)</th><td colSpan={2} className={`rack-result-value${calculated?.selectedOption === 1 ? " rack-selected-force" : ""}`}>{calculated ? formatRackKg(calculated.option1Kg) : ""}</td></tr>
    <tr><th colSpan={2} className="rack-shaded rack-option-label">50% weight of SRME plus the lesser of SRME weight or 530 N: (kg)</th><td colSpan={2} className={`rack-result-value${calculated?.selectedOption === 2 ? " rack-selected-force" : ""}`}>{calculated ? formatRackKg(calculated.option2Kg) : ""}</td></tr>
    {edition !== "2" && <tr><th colSpan={2} className="rack-shaded rack-option-label">800 N: (kg)</th><td colSpan={2} className={`rack-result-value${calculated?.selectedOption === 3 ? " rack-selected-force" : ""}`}>81.7</td></tr>}
    <tr><th colSpan={3} className="rack-shaded">Actual additional force applied downwards through the center of gravity for 1 min (kg):</th><td className="rack-actual-force-value" /></tr>
  </>;
}
