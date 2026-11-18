import { Plus, Trash2 } from "lucide-react";
import { Button, Input } from "../../components/ui";
import { audit, uid } from "../../domain/model";
import type { TemplateEditorProps } from "../types";

export function PlugTorqueEditor({ group, activeItemId, update }: TemplateEditorProps) {
  function replace(rows: typeof group.rows, action = "measurement.updated") {
    update((state) => audit({
      ...state,
      groupsByTestItem: {
        ...state.groupsByTestItem,
        [activeItemId]: state.groupsByTestItem[activeItemId].map((candidate) => candidate.id === group.id ? { ...candidate, rows } : candidate),
      },
    }, action, group.id, `${group.name}：${rows.length} 列`));
  }

  return <div>
    <div className="table-title">
      <div><h2>{group.name}</h2><p>4.7 插頭扭力示範輸入；保存原始值，未套用正式限值。</p></div>
      <Button className="button-ghost" onClick={() => replace([...group.rows, { id: uid(), sequence: group.rows.length + 1, torqueNm: "", note: "" }], "measurement.row-created")}><Plus size={15} />新增測量列</Button>
    </div>
    <div className="data-table">
      <div className="data-row data-head"><span>#</span><span>Torque</span><span>Unit</span><span>備註</span><span /></div>
      {group.rows.map((row, index) => <div className="data-row" key={row.id}>
        <span className="row-number">{index + 1}</span>
        <Input inputMode="decimal" value={row.torqueNm} placeholder="原始值" onChange={(event) => replace(group.rows.map((candidate) => candidate.id === row.id ? { ...candidate, torqueNm: event.target.value } : candidate))} />
        <span>N·m</span>
        <Input value={row.note} placeholder="選填" onChange={(event) => replace(group.rows.map((candidate) => candidate.id === row.id ? { ...candidate, note: event.target.value } : candidate))} />
        <Button className="icon-button danger" title="刪除列" disabled={group.rows.length === 1} onClick={() => replace(group.rows.filter((candidate) => candidate.id !== row.id).map((candidate, rowIndex) => ({ ...candidate, sequence: rowIndex + 1 })), "measurement.row-voided")}><Trash2 size={14} /></Button>
      </div>)}
    </div>
    <div className="precision-note">輸入值會以原始字串保存；解析後數值與日後計算結果將分層保存。</div>
  </div>;
}
