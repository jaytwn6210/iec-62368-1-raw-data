import { Badge } from "../../components/ui";
import { getTestItemDefinition } from "../../domain/catalog";
import type { TemplateEditorProps } from "../types";
import { calculateApparentPower } from "../power-source-circuit/calculations";
import { PowerSourceOutputCard } from "../power-source-circuit/PowerSourceCircuitEditor";

export function AnnexQ1Results({ group, groups, activeItemId, selectedEditions }: TemplateEditorProps) {
  const item = getTestItemDefinition(activeItemId);
  if (!item) return null;
  const orderedRuns = [...(groups ?? [group])].filter((run) => !run.voidedAt).sort((a, b) => a.sortOrder - b.sortOrder);
  const tables = orderedRuns.flatMap((run) => (run.powerSourceTables ?? [
    { id: run.id, source: run.eutDescription ?? "", description: run.description ?? "", rows: run.rows },
  ]).map((table, index) => ({ ...table, source: index === 0 ? table.source : "" })));
  const displayName = group.powerSourceTables?.[0]?.source.trim() || group.eutDescription?.trim() || group.name;

  return <div className="power-source-results">
    <div className="table-title">
      <div><h2>{displayName}</h2><p>{item.code} {item.name}</p></div>
      <Badge tone="warning">demo・不可用於合規判定</Badge>
    </div>
    <div className="power-source-layout-grid">
      <PowerSourceOutputCard title="Annex Q.1 量測結果" editions={selectedEditions}>
        <table className="power-source-output-table annex-q1-output">
          <thead><tr>
            <th scope="col">Source</th><th scope="col">Description</th><th scope="col">Volts (V)</th>
            <th scope="col">Load (A)</th><th scope="col">VA</th>
          </tr></thead>
          {tables.map((table) => <tbody key={table.id}>
            {table.rows.map((row, rowIndex) => {
              const calculation = calculateApparentPower(row.voltsV ?? "", row.loadA ?? "");
              return <tr key={row.id}>
                {rowIndex === 0 && <><td rowSpan={table.rows.length}>{table.source.trim() || "--"}</td><td rowSpan={table.rows.length}>{table.description.trim() || "—"}</td></>}
                <td className="power-source-output-value">{row.voltsV?.trim() || "—"}</td>
                <td className="power-source-output-value">{row.loadA?.trim() || "—"}</td>
                <td className="power-source-output-value">{calculation.displayVa || "—"}</td>
              </tr>;
            })}
          </tbody>)}
        </table>
      </PowerSourceOutputCard>
    </div>
    <p className="precision-note">VA = V × A，保存完整精度並以無條件進位顯示至小數第二位。Annex Q.1 的正式判定規則與輸出格式待提供，此頁不可用於合規判定。</p>
  </div>;
}
