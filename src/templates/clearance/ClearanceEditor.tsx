import { useEffect, type ClipboardEvent } from "react";
import { Plus } from "lucide-react";
import { Button } from "../../components/ui";
import { SequentialInput, SequentialInputGroup } from "../../components/SequentialInput";
import { audit, type MeasurementGroup, type MeasurementRow } from "../../domain/model";
import { getTestItemDefinition } from "../../domain/catalog";
import type { TemplateEditorProps } from "../types";
import { CLEARANCE_COLUMNS, createClearanceRow, createInitialClearanceRows, pasteClearanceCells, readClearanceClipboard, type ClearanceField } from "./table-data";

export function ClearanceEditor({ group, activeItemId, update }: TemplateEditorProps) {
  const itemName = getTestItemDefinition(activeItemId)?.name ?? "Clearance 表格";
  function replaceGroup(next: MeasurementGroup, action: string, detail: string) {
    update((state) => audit({ ...state, groupsByTestItem: {
      ...state.groupsByTestItem,
      [activeItemId]: (state.groupsByTestItem[activeItemId] ?? []).map((item) => item.id === group.id ? next : item),
    } }, action, group.id, detail));
  }

  useEffect(() => {
    if (group.rows.length) return;
    replaceGroup({ ...group, rows: createInitialClearanceRows() }, "measurement.rows-initialized", `${itemName}：建立 28 列量測表格`);
  }, [group.id, group.rows.length]);

  function updateCell(row: MeasurementRow, field: ClearanceField, value: string) {
    replaceGroup({ ...group, rows: group.rows.map((item) => item.id === row.id ? { ...item, [field]: value } : item) }, "measurement.updated", `Clearance 表格：第 ${row.sequence} 列 ${field}`);
  }

  function pasteBlock(event: ClipboardEvent<HTMLInputElement>, rowIndex: number, columnIndex: number) {
    const grid = readClearanceClipboard(event.clipboardData.getData("text/plain"), event.clipboardData.getData("text/html"), columnIndex);
    if (!grid) return;
    event.preventDefault();
    replaceGroup({ ...group, rows: pasteClearanceCells(group.rows, rowIndex, columnIndex, grid) }, "measurement.rows-pasted", `Clearance 表格：從第 ${rowIndex + 1} 列第 ${columnIndex + 1} 欄貼上 ${grid.length} 列`);
  }

  return <div className="clearance-editor">
    <div className="table-title"><div><h2>{group.name}</h2><p>{itemName}</p></div></div>
    <p className="clearance-paste-hint">可從 Word 複製單欄或表格區塊，點選起始儲存格後貼上。</p>
    <div className="clearance-table-wrap"><SequentialInputGroup>
      <table className="clearance-table"><colgroup>{CLEARANCE_COLUMNS.map((column) => <col key={column.key} className={`clearance-col-${column.key}`} />)}</colgroup>
        <thead><tr>{CLEARANCE_COLUMNS.map((column) => <th key={column.key} scope="col">{column.label}</th>)}</tr></thead>
        <tbody>{group.rows.map((row, rowIndex) => <tr key={row.id}>{CLEARANCE_COLUMNS.map((column, columnIndex) => <td key={column.key}>
          <SequentialInput aria-label={`第 ${row.sequence} 列 ${column.label}`} value={row[column.key] ?? ""}
            isValidForAutoAdvance={(value) => Boolean(value.trim())}
            onChange={(event) => updateCell(row, column.key, event.target.value)}
            onPaste={(event) => pasteBlock(event, rowIndex, columnIndex)} />
        </td>)}</tr>)}</tbody>
      </table>
    </SequentialInputGroup></div>
    <div className="clearance-add-row"><Button type="button" className="button-ghost" onClick={() => replaceGroup({ ...group, rows: [...group.rows, ...Array.from({ length: 10 }, (_, index) => createClearanceRow(group.rows.length + index + 1))] }, "measurement.row-created", "Clearance 表格：新增十列")}><Plus size={15} />增加行</Button></div>
  </div>;
}
