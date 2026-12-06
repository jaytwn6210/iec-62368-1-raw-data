import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent, type MouseEvent } from "react";
import { SequentialInput, SequentialInputGroup } from "../../components/SequentialInput";
import { audit, type AtxConditionId, type AtxCurrentOverrides, type AtxFormulaInputs, type AtxFormulaResult, type AtxRail } from "../../domain/model";
import type { TemplateEditorProps } from "../types";
import { ATX_RAIL_LABELS, ATX_RAILS, atxCurrentError, atxInputError, calculateAtx, emptyAtxInputs, type AtxInputKey } from "./calculations";

const currentKeys: AtxInputKey[] = ["current33A", "current5A", "current12A", "currentNeg12A", "current5VsbA"];
type Cell = { row: number; column: number };

function replaceInputs({ group, activeItemId, update }: TemplateEditorProps, key: AtxInputKey, value: string) {
  const inputs: AtxFormulaInputs = { ...emptyAtxInputs(), ...group.atxFormula?.inputs, [key]: value };
  const currentOverrides = group.atxFormula?.currentOverrides ?? {};
  const result = calculateAtx(inputs, new Date().toISOString(), currentOverrides);
  update((state) => audit({ ...state, groupsByTestItem: {
    ...state.groupsByTestItem,
    [activeItemId]: (state.groupsByTestItem[activeItemId] ?? []).map((item) => item.id === group.id ? { ...item, atxFormula: { inputs, currentOverrides, result } } : item),
  } }, "atx.input-updated", group.id, `ATX ${key} 已修改`));
}

function replaceCurrent({ group, activeItemId, update }: TemplateEditorProps, conditionId: AtxConditionId, rail: AtxRail, value: string | undefined) {
  const inputs = { ...emptyAtxInputs(), ...group.atxFormula?.inputs };
  const currentOverrides: AtxCurrentOverrides = structuredClone(group.atxFormula?.currentOverrides ?? {});
  const conditionOverrides = { ...currentOverrides[conditionId] };
  if (value === undefined) delete conditionOverrides[rail];
  else conditionOverrides[rail] = value;
  currentOverrides[conditionId] = conditionOverrides;
  const result = calculateAtx(inputs, new Date().toISOString(), currentOverrides);
  update((state) => audit({ ...state, groupsByTestItem: {
    ...state.groupsByTestItem,
    [activeItemId]: (state.groupsByTestItem[activeItemId] ?? []).map((item) => item.id === group.id ? { ...item, atxFormula: { inputs, currentOverrides, result } } : item),
  } }, "atx.current-adjusted", group.id, `Condition ${conditionId} ${ATX_RAIL_LABELS[rail]} 電流${value === undefined ? "恢復公式" : "已修改"}`));
}

export function AtxFormulaEditor(props: TemplateEditorProps) {
  const inputs = { ...emptyAtxInputs(), ...props.group.atxFormula?.inputs };
  const result = props.group.atxFormula?.result;
  const invalidFields = Object.entries(inputs).flatMap(([key, value]) => {
    const error = value.trim() && atxInputError(key as AtxInputKey, value);
    return error ? [`${key === "totalPowerW" ? "總瓦特數" : key === "combinedPowerW" ? "共用瓦數" : ATX_RAIL_LABELS[ATX_RAILS[currentKeys.indexOf(key as AtxInputKey)]]}：${error}`] : [];
  });
  function field(key: AtxInputKey, label: string) {
    const error = atxInputError(key, inputs[key]);
    return <SequentialInput key={key} aria-label={label} aria-invalid={Boolean(inputs[key].trim() && error)}
      className="atx-input" inputMode="decimal" value={inputs[key]}
      isValidForAutoAdvance={(value) => !atxInputError(key, value)}
      onChange={(event) => replaceInputs(props, key, event.target.value)} />;
  }
  return <div className="atx-editor">
    <div className="table-title"><div><h2>ATX Formula</h2><p>固定五路輸出與 3.3 Vdc／5 Vdc 共用瓦數示範計算</p></div></div>
    <p className="precision-note">demo／不可用於 IEC 合規判定。白色欄位全部填妥後才產生計算結果；結果電流欄可手動調整。</p>
    <AtxRunModelField {...props} />
    <SequentialInputGroup className="atx-scroll">
      <table className="atx-table atx-spec-table"><thead><tr><th scope="col">輸出額定電壓</th>{ATX_RAILS.map((rail) => <th key={rail} scope="col">{ATX_RAIL_LABELS[rail]}</th>)}<th scope="col">總瓦特數</th></tr></thead>
        <tbody><tr><th scope="row">輸出額定電流 (A)</th>{currentKeys.map((key, index) => <td key={key}>{field(key, `${ATX_RAIL_LABELS[ATX_RAILS[index]]} 額定電流 (A)`)}</td>)}<td>{field("totalPowerW", "產品總輸出瓦數 (W)")}</td></tr>
          <tr><th scope="row">3.3 Vdc &amp; 5 Vdc 共用瓦數 (W)</th><td>{field("combinedPowerW", "3.3 Vdc 與 5 Vdc 共用瓦數上限 (W)")}</td><td colSpan={5} className="atx-empty-cell" /></tr>
        </tbody></table>
    </SequentialInputGroup>
    {result ? <AtxResultTables result={result} editorProps={props} /> : <div className="atx-awaiting" role={invalidFields.length ? "alert" : undefined}>
      <p>請填完上方七個白色欄位；資料完整且有效後，計算結果才會顯示。</p>
      {invalidFields.map((message) => <p key={message}>{message}</p>)}
    </div>}
  </div>;
}

export function AtxFormulaResults(props: TemplateEditorProps) {
  const runs = [...(props.groups ?? [props.group])].filter((run) => !run.voidedAt).sort((left, right) => left.sortOrder - right.sortOrder);
  return <div className="atx-editor"><div className="table-title"><div><h2>ATX Formula 計算結果</h2><p>所有 Test Run 在此頁依序顯示。</p></div></div>
    {runs.map((run) => <section className="atx-run-result" key={run.id} aria-label={run.name}>
      {run.atxFormula?.result ? <AtxResultTables result={run.atxFormula.result} editorProps={{ ...props, group: run }} tableLabel={`ATX 輸出配置規格 ${run.name}`} /> : <p className="atx-awaiting">請先在「測試資料」填完 {run.name} 的七個輸入欄位。</p>}
    </section>)}
  </div>;
}

function AtxRunModelField({ group, activeItemId, update }: TemplateEditorProps) {
  return <label className="atx-run-model">型號：
    <SequentialInput autoAdvance={false} aria-label={`型號 ${group.sortOrder + 1}`} value={group.name}
      onChange={(event) => {
        const name = event.target.value;
        update((state) => audit({ ...state, groupsByTestItem: {
          ...state.groupsByTestItem,
          [activeItemId]: (state.groupsByTestItem[activeItemId] ?? []).map((run) => run.id === group.id ? { ...run, name } : run),
        } }, "group.renamed", group.id, `ATX 型號：${name}`));
      }} />
  </label>;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
}

function AtxResultTables({ result, editorProps, tableLabel = "ATX 輸出配置規格" }: { result: AtxFormulaResult; editorProps: TemplateEditorProps; tableLabel?: string }) {
  const rows = [
    ["輸出額定電壓", ...ATX_RAILS.map((rail) => ATX_RAIL_LABELS[rail]), "總瓦特數"],
    ...result.conditions.map((condition) => [`Load condition ${condition.id} (A)`, ...ATX_RAILS.map((rail) => condition.currentsA[rail]), condition.totalPowerW]),
  ];
  const [anchor, setAnchor] = useState<Cell | null>(null);
  const [edge, setEdge] = useState<Cell | null>(null);
  const dragging = useRef(false);
  const tableRef = useRef<HTMLTableElement>(null);
  useEffect(() => {
    const stop = () => { dragging.current = false; };
    document.addEventListener("mouseup", stop);
    return () => document.removeEventListener("mouseup", stop);
  }, []);
  function selected(row: number, column: number) {
    if (!anchor || !edge) return false;
    return row >= Math.min(anchor.row, edge.row) && row <= Math.max(anchor.row, edge.row)
      && column >= Math.min(anchor.column, edge.column) && column <= Math.max(anchor.column, edge.column);
  }
  function choose(event: MouseEvent<HTMLTableCellElement>, row: number, column: number) {
    if (!(event.target instanceof HTMLInputElement)) event.preventDefault();
    const cell = { row, column };
    setAnchor(cell); setEdge(cell); dragging.current = true;
    if (!(event.target instanceof HTMLInputElement)) event.currentTarget.focus();
  }
  function move(event: KeyboardEvent<HTMLTableCellElement>, row: number, column: number) {
    if (event.target instanceof HTMLInputElement) return;
    const delta: Record<string, Cell> = { ArrowUp: { row: -1, column: 0 }, ArrowDown: { row: 1, column: 0 }, ArrowLeft: { row: 0, column: -1 }, ArrowRight: { row: 0, column: 1 } };
    if (!(event.key in delta)) return;
    event.preventDefault();
    const next = { row: Math.max(0, Math.min(rows.length - 1, row + delta[event.key].row)), column: Math.max(0, Math.min(rows[0].length - 1, column + delta[event.key].column)) };
    if (!event.shiftKey) setAnchor(next);
    else if (!anchor) setAnchor({ row, column });
    setEdge(next);
    tableRef.current?.querySelector<HTMLElement>(`[data-atx-row='${next.row}'][data-atx-column='${next.column}']`)?.focus();
  }
  function copy(event: ClipboardEvent<HTMLTableElement>) {
    if (!anchor || !edge) return;
    const top = Math.min(anchor.row, edge.row), bottom = Math.max(anchor.row, edge.row);
    const left = Math.min(anchor.column, edge.column), right = Math.max(anchor.column, edge.column);
    const grid = rows.slice(top, bottom + 1).map((row) => row.slice(left, right + 1));
    event.clipboardData.setData("text/plain", grid.map((row) => row.join("\t")).join("\r\n"));
    event.clipboardData.setData("text/html", `<table><tbody>${grid.map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`).join("")}</tbody></table>`);
    event.preventDefault();
  }
  const selectedCondition = anchor && anchor.row > 0 ? result.conditions[anchor.row - 1] : undefined;
  const selectedRail = anchor && anchor.column > 0 && anchor.column < 6 ? ATX_RAILS[anchor.column - 1] : undefined;
  const selectedOverride = selectedCondition && selectedRail ? editorProps.group.atxFormula?.currentOverrides?.[selectedCondition.id]?.[selectedRail] : undefined;
  return <>
    <div className="atx-result-heading"><h3>輸出配置規格</h3><p>電流可手動調整；圈選儲存格後按 Ctrl+C 複製至 Word。方向鍵移動，Shift＋方向鍵延伸選取。</p>
      {selectedOverride !== undefined && selectedCondition && selectedRail && <button type="button" className="atx-restore" onClick={() => replaceCurrent(editorProps, selectedCondition.id, selectedRail, undefined)}>恢復所選電流的公式</button>}
    </div>
    <AtxRunModelField {...editorProps} />
    <SequentialInputGroup className="atx-scroll"><table ref={tableRef} className="atx-table atx-result-table" onCopy={copy} aria-label={tableLabel}>
      <thead><tr>{rows[0].map((value, column) => <th key={column} tabIndex={0} data-atx-row={0} data-atx-column={column}
        className={selected(0, column) ? "atx-selected" : ""} onMouseDown={(event) => choose(event, 0, column)}
        onMouseEnter={() => { if (dragging.current) setEdge({ row: 0, column }); }} onKeyDown={(event) => move(event, 0, column)}>{value}</th>)}</tr></thead>
      <tbody>{result.conditions.map((condition, index) => <tr key={condition.id}>{rows[index + 1].map((value, column) => {
        const row = index + 1;
        const primary = column > 0 && column < 6 && ATX_RAILS[column - 1] === condition.primaryRail;
        const rail = column > 0 && column < 6 ? ATX_RAILS[column - 1] : undefined;
        return <td key={column} tabIndex={0} data-atx-row={row} data-atx-column={column}
          className={`${selected(row, column) ? "atx-selected " : ""}${primary ? "atx-primary " : ""}${rail && editorProps.group.atxFormula?.currentOverrides?.[condition.id]?.[rail] !== undefined ? "atx-overridden" : ""}`}
          onMouseDown={(event) => choose(event, row, column)} onMouseEnter={() => { if (dragging.current) setEdge({ row, column }); }}
          onKeyDown={(event) => move(event, row, column)}>{rail ? <SequentialInput
            className="atx-result-input" aria-label={`Condition ${condition.id} ${ATX_RAIL_LABELS[rail]} 電流 (A)`}
            aria-invalid={Boolean(atxCurrentError(value))} inputMode="decimal" value={value}
            isValidForAutoAdvance={(next) => !atxCurrentError(next)} onFocus={(event) => event.currentTarget.select()}
            onChange={(event) => replaceCurrent(editorProps, condition.id, rail, event.target.value)} /> : column === 0 ? <>{value}{"\u00a0"}</> : value || "—"}</td>;
      })}</tr>)}</tbody>
    </table></SequentialInputGroup>
  </>;
}
