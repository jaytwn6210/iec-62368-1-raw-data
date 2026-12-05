import { getTestItemDefinition } from "../../domain/catalog";
import type { MeasurementGroup } from "../../domain/model";
import type { TemplateEditorProps } from "../types";
import { getUlPlugPinDisplacement } from "./calculations";

function resultRows(run: MeasurementGroup) {
  return [1, 2, 3].map((groupNumber) => ({
    key: `${run.id}-${groupNumber}`,
    model: run.eutDescription?.trim() || "-",
    blade1: getUlPlugPinDisplacement(run.rows, groupNumber, "Blade 1") ?? "-",
    blade2: getUlPlugPinDisplacement(run.rows, groupNumber, "Blade 2") ?? "-",
    bothBlades: getUlPlugPinDisplacement(run.rows, groupNumber, "Blade 1 and 2") ?? "-",
    earthingPin: getUlPlugPinDisplacement(run.rows, groupNumber, "Earthing Pin") ?? "-",
  }));
}

export function UlInputContactResults({ group, groups, activeItemId }: TemplateEditorProps) {
  const runs = [...(groups ?? [group])].filter((run) => !run.voidedAt).sort((left, right) => left.sortOrder - right.sortOrder);
  const item = getTestItemDefinition(activeItemId);

  return <div className="plug-torque-results">
    <div className="table-title"><div>
      <h2>{runs.length === 1 ? runs[0].eutDescription?.trim() || runs[0].name : "全部 Test Run 計算結果"}</h2>
      <p>{item?.code ?? "4.7 UL"} {item?.name ?? "Direct plug-in security of input contacts (UL ONLY)"}</p>
    </div></div>
    <div className="plug-torque-result-scroll">
      <table className="ul-input-contact-result-table" aria-label="4.7 UL input contacts 計算結果" data-result-export="true">
        <colgroup><col className="ul-input-contact-result-model" /><col className="ul-input-contact-result-pin" /><col className="ul-input-contact-result-pin" /><col className="ul-input-contact-result-pin" /></colgroup>
        <thead>
          <tr><th rowSpan={2} scope="col">Model</th><th colSpan={3} scope="colgroup">Displacement (mm)</th></tr>
          <tr><th scope="col">Blade 1</th><th scope="col">Blade 2</th><th scope="col">Both Blades and<br />Earthing Pin</th></tr>
        </thead>
        <tbody>{runs.flatMap(resultRows).map((row) => <tr key={row.key}>
          <td>{row.model}</td><td>{row.blade1}</td><td>{row.blade2}</td>
          <td className="ul-input-contact-combined">Both Blades: {row.bothBlades} / Earthing Pin: {row.earthingPin}</td>
        </tr>)}</tbody>
      </table>
    </div>
  </div>;
}
