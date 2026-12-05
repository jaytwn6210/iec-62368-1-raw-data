import { getTestItemDefinition } from "../../domain/catalog";
import type { MeasurementGroup } from "../../domain/model";
import type { TemplateEditorProps } from "../types";
import { calculatePlugTorque, displayPlugTorqueMoment, PLUG_TORQUE_LIMIT_NM, PLUG_TORQUE_WEIGHT_N } from "./calculations";

export function PlugTorqueResults({ group, groups, activeItemId }: TemplateEditorProps) {
  const runs = [...(groups ?? [group])].filter((run) => !run.voidedAt).sort((left, right) => left.sortOrder - right.sortOrder);
  const item = getTestItemDefinition(activeItemId);

  return <div className="plug-torque-results">
    <div className="table-title"><div>
      <h2>{runs.length === 1 ? runs[0].eutDescription?.trim() || runs[0].name : "全部 Test Run 計算結果"}</h2>
      <p>{item?.code ?? "4.7"} {item?.name ?? "Direct plug-in equipment-moment test"}</p>
    </div></div>
    <div className="plug-torque-result-scroll">
      <table className="plug-torque-result-table" aria-label="4.7 計算結果" data-result-export="true">
        <colgroup><col className="plug-torque-result-position" /><col className="plug-torque-result-force" /><col className="plug-torque-result-moment" /><col className="plug-torque-result-limit" /></colgroup>
        <thead><tr>
          <th scope="col">EUT position</th>
          <th scope="col">The force required to<br />balance the test socket<br />(N)</th>
          <th scope="col">The calculated moment<br />(Nm)</th>
          <th scope="col">Limited<br />(Nm)</th>
        </tr></thead>
        {runs.map((run) => <tbody key={run.id}>
          <tr className="plug-torque-result-divider"><td colSpan={4}>{runLabel(run, runs.length)}</td></tr>
          {[...run.rows].sort((left, right) => left.sequence - right.sequence).map((row) => {
            const calculation = calculatePlugTorque(row.startPositionCm ?? "", row.endPositionCm ?? "");
            return <tr key={row.id}>
              <td>{row.eutPosition ?? ""}</td>
              <td>{row.weightN || PLUG_TORQUE_WEIGHT_N}</td>
              <td>{calculation.valid ? displayPlugTorqueMoment(calculation.calculatedMomentNm) : ""}</td>
              <td>{row.limitNm || PLUG_TORQUE_LIMIT_NM}</td>
            </tr>;
          })}
        </tbody>)}
      </table>
    </div>
  </div>;
}

function runLabel(run: MeasurementGroup, count: number): string {
  const description = run.eutDescription?.trim();
  return count > 1 ? [run.name, description && description !== run.name ? description : ""].filter(Boolean).join(" · ") : description ?? "";
}
