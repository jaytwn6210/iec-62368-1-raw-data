import { getTestItemDefinition } from "../../domain/catalog";
import type { MeasurementGroup, MeasurementRow } from "../../domain/model";
import type { TemplateEditorProps } from "../types";
import { calculateUlPlugPinDisplacement, getUlPlugPinGroup, getUlPlugPinLabel } from "./calculations";

const RESULT_PINS = ["Blade 1", "Blade 2", "Earthing Pin", "Blade 1 and 2"] as const;

function resultForPin(rows: MeasurementRow[], groupNumber: number, pin: string): string {
  const row = rows.find((candidate) =>
    (candidate.plugPinGroup ?? getUlPlugPinGroup(candidate.sequence)) === groupNumber
    && (candidate.plugPin ?? getUlPlugPinLabel(candidate.sequence)) === pin,
  );
  if (!row) return "--";
  const result = calculateUlPlugPinDisplacement(
    row.beforeLengthMm ?? row.startPositionCm ?? "",
    row.afterLengthMm ?? row.endPositionCm ?? "",
  );
  return result.valid ? result.displacementMm : "--";
}

function resultRows(run: MeasurementGroup) {
  return [1, 2, 3].map((groupNumber) => ({
    key: `${run.id}-${groupNumber}`,
    model: run.eutDescription?.trim() || "--",
    values: RESULT_PINS.map((pin) => resultForPin(run.rows, groupNumber, pin)),
  }));
}

export function UlPlugPinResults({ group, groups, activeItemId }: TemplateEditorProps) {
  const runs = [...(groups ?? [group])].filter((run) => !run.voidedAt).sort((left, right) => left.sortOrder - right.sortOrder);
  const item = getTestItemDefinition(activeItemId);

  return <div className="plug-torque-results">
    <div className="table-title"><div>
      <h2>{runs.length === 1 ? runs[0].eutDescription?.trim() || runs[0].name : "全部 Test Run 計算結果"}</h2>
      <p>{item?.code ?? "4.7 UL"} {item?.name ?? "Direct plug-in blade securement test (UL ONLY)"}</p>
    </div></div>
    <div className="plug-torque-result-scroll">
      <table className="ul-plug-pin-result-table" aria-label="4.7 UL blade securement 計算結果" data-result-export="true">
        <colgroup><col className="ul-plug-pin-result-model" />{RESULT_PINS.map((pin) => <col key={pin} className="ul-plug-pin-result-pin" />)}</colgroup>
        <thead><tr><th scope="col">Model</th>{RESULT_PINS.map((pin) => <th scope="col" key={pin}>{pin}</th>)}</tr></thead>
        <tbody>{runs.flatMap(resultRows).map((row) => <tr key={row.key}>
          <td>{row.model}</td>{row.values.map((value, index) => <td key={RESULT_PINS[index]}>{value}</td>)}
        </tr>)}</tbody>
      </table>
    </div>
  </div>;
}
