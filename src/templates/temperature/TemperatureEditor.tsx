import { useEffect, useRef, useState, type ClipboardEvent } from "react";
import { FileUp, Plus, Trash2 } from "lucide-react";
import { SequentialInput, SequentialInputGroup, isDecimalInputValue } from "../../components/SequentialInput";
import { Button } from "../../components/ui";
import { audit, newProject, uid, type TemperatureCondition, type TemperatureData, type TemperaturePoint, type TemperatureSettings } from "../../domain/model";
import type { TemplateEditorProps } from "../types";
import { ACCESSIBLE_TARGET_C, ambientRule, createTemperatureCondition, createTemperatureData, DEFAULT_TEMPERATURE_SETTINGS, editableTemperatureConditionName, isDecimal, MAX_TEMPERATURE_CONDITIONS, parseWordCells, pastePointColumn, processTemperatureValue, recalculateTemperatureData, reserveAdvantechConditions, shiftTemperature, TEMPERATURE_RUN_OPTIONS, temperatureConditionLabel, temperatureRunInputValue, temperatureRunLabel, temperatureSettingsForGroup } from "./calculations";
import { fillSequentialChannels } from "./channel-mapping";
import { readTemperaturePdf } from "./pdf-import";
import type { TemperaturePdfValues } from "./pdf-values";

type RecentImport = { conditionId: string; fileName: string; parsed: TemperaturePdfValues & { sha256: string; byteLength: number }; manualMapping: Record<string, string> };
type Feedback = { tone: "error" | "success" | "info"; message: string };
const ITEM_ID = "family-temperature-rise";

function orderedPoints(points: TemperaturePoint[]) {
  return [
    ...points.filter((point) => point.kind === "component"),
    ...points.filter((point) => point.kind === "ambient" && point.ambientTarget === "tma"),
    ...points.filter((point) => point.kind === "accessible"),
    ...points.filter((point) => point.kind === "ambient" && point.ambientTarget === "accessible"),
  ];
}

function displayMeasurement(point: TemperaturePoint, condition: TemperatureCondition, settings: TemperatureSettings) {
  if (point.kind !== "ambient") {
    const measurement = condition.measurements[point.id];
    return { rawC: measurement?.rawC, shiftedC: measurement?.result?.shiftedC, verdict: measurement?.result?.verdict };
  }
  const rawC = condition.actualAmbientC;
  const target = point.ambientTarget === "accessible" ? ACCESSIBLE_TARGET_C : condition.tmaOverrideC?.trim() || settings.tmaC;
  return { rawC, shiftedC: rawC && isDecimal(rawC) && isDecimal(target) ? shiftTemperature(rawC, rawC, target) : undefined, verdict: undefined };
}

function importedConditionName(condition: TemperatureCondition, fileName: string, adjustment: boolean): string {
  if (adjustment) return condition.name;
  const fromFile = fileName.replace(/\.pdf$/i, "").trim() || fileName;
  const previousFile = condition.source?.fileName.replace(/\.pdf$/i, "").trim();
  const current = editableTemperatureConditionName(condition.name).trim();
  return !current || (previousFile && current === previousFile) ? fromFile : condition.name;
}

export function TemperatureEditor({ project = newProject(), group, activeItemId, update }: TemplateEditorProps) {
  const data = group.temperature ?? { points: [], conditions: [] };
  const measuredPoints = orderedPoints(data.points).filter((point) => point.kind !== "ambient");
  const sharedSettings = project.temperatureSettings ?? DEFAULT_TEMPERATURE_SETTINGS;
  const settings = temperatureSettingsForGroup(project, group);
  const fileRef = useRef<HTMLInputElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const importConditionId = useRef<string>("");
  const [recentImport, setRecentImport] = useState<RecentImport | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [pasteFeedback, setPasteFeedback] = useState<Feedback | null>(null);
  const [focusPointId, setFocusPointId] = useState<string | null>(null);
  const [choosingCustomer, setChoosingCustomer] = useState(false);
  const [customerChoice, setCustomerChoice] = useState<TemperatureSettings["customer"]>(settings.customer);

  useEffect(() => {
    if (group.temperature) return;
    update((state) => audit({ ...state, groupsByTestItem: {
      ...state.groupsByTestItem,
      [activeItemId]: (state.groupsByTestItem[activeItemId] ?? []).map((item) => item.id === group.id ? { ...item, temperature: { ...createTemperatureData(state.temperatureSettings?.customer), tmaC: state.temperatureSettings?.tmaC ?? "" } } : item),
    } }, "temperature.initialized", group.id, "建立溫升點位與 condition"));
  }, [activeItemId, group.id, group.temperature, update]);

  useEffect(() => {
    if (!focusPointId) return;
    const field = gridRef.current?.querySelector<HTMLInputElement>(`[data-point-id="${focusPointId}"] input[aria-label$="點位名稱"]`);
    if (field) { field.focus(); setFocusPointId(null); }
  }, [focusPointId, data.points]);

  function replaceData(next: TemperatureData, action: string, detail: string) {
    update((state) => audit({ ...state, groupsByTestItem: {
      ...state.groupsByTestItem,
      [activeItemId]: (state.groupsByTestItem[activeItemId] ?? []).map((item) => {
        if (item.id !== group.id) return item;
        const merged = { ...item.temperature, ...next };
        return { ...item, temperature: recalculateTemperatureData(merged, temperatureSettingsForGroup(state, { ...item, temperature: merged }), undefined, state.selectedEditions) };
      }),
    } }, action, group.id, detail));
  }

  function changeSettings(next: TemperatureSettings, detail = "更新 Tma") {
    update((state) => {
      const choosingAdvantech = next.customer === "advantech" && state.temperatureSettings?.customer !== "advantech";
      return audit({ ...state, temperatureSettings: next, groupsByTestItem: {
        ...state.groupsByTestItem,
        [ITEM_ID]: (state.groupsByTestItem[ITEM_ID] ?? []).map((item) => item.temperature ? { ...item, temperature: recalculateTemperatureData(choosingAdvantech ? reserveAdvantechConditions(item.temperature) : item.temperature, { ...next, tmaC: item.temperature.tmaC ?? next.tmaC }, undefined, state.selectedEditions) } : item),
      } }, "temperature.settings-updated", state.id, detail);
    });
  }

  function changeRunTma(tmaC: string) {
    update((state) => {
      const runs = (state.groupsByTestItem[activeItemId] ?? []).filter((item) => !item.voidedAt).sort((a, b) => a.sortOrder - b.sortOrder);
      const firstRunId = runs[0]?.id;
      return audit({ ...state, groupsByTestItem: {
        ...state.groupsByTestItem,
        [activeItemId]: (state.groupsByTestItem[activeItemId] ?? []).map((item) => {
          if (!item.temperature || (item.id !== group.id && !(group.id === firstRunId && item.temperature.tmaInheritedFromFirstRun && !item.voidedAt))) return item;
          const next = { ...item.temperature, tmaC, tmaInheritedFromFirstRun: item.id !== group.id };
          return { ...item, temperature: recalculateTemperatureData(next, { ...(state.temperatureSettings ?? DEFAULT_TEMPERATURE_SETTINGS), tmaC }, undefined, state.selectedEditions) };
        }),
      } }, "temperature.run-tma-updated", group.id, `更新 Test Run Tma：${tmaC}`);
    });
  }

  function changeRunName(name: string) {
    update((state) => audit({ ...state, groupsByTestItem: {
      ...state.groupsByTestItem,
      [activeItemId]: (state.groupsByTestItem[activeItemId] ?? []).map((item) => item.id === group.id ? { ...item, name } : item),
    } }, "group.renamed", group.id, `${group.name} → ${name}`));
  }

  function chooseCustomer() {
    setCustomerChoice(settings.customer);
    setChoosingCustomer(true);
  }

  function confirmCustomer() {
    if (customerChoice !== sharedSettings.customer) changeSettings({ ...sharedSettings, customer: customerChoice }, `客戶類型改為${customerChoice === "advantech" ? "研華" : "其它客戶"}`);
    setChoosingCustomer(false);
  }

  function changePoint(id: string, patch: Partial<TemperaturePoint>) {
    const clearRaw = patch.channel !== undefined && patch.channel !== data.points.find((point) => point.id === id)?.channel;
    const next: TemperatureData = { ...data, points: data.points.map((point) => point.id === id ? { ...point, ...patch } : point),
      conditions: clearRaw ? data.conditions.map((condition) => {
        const measurements = { ...condition.measurements };
        delete measurements[id];
        return { ...condition, measurements };
      }) : data.conditions };
    replaceData(next, "temperature.point-updated", `更新點位 ${id}`);
  }

  function changePointKind(id: string, kind: "component" | "accessible") {
    const ordered = orderedPoints(data.points).filter((point) => point.kind !== "ambient");
    const boundary = ordered.findIndex((point) => point.id === id);
    if (boundary < 0) return;
    const affected = new Set(ordered.filter((_, index) => kind === "accessible" ? index >= boundary : index <= boundary).map((point) => point.id));
    replaceData({ ...data, points: data.points.map((point) => affected.has(point.id) ? { ...point, kind } : point) }, "temperature.point-kind-updated", `從點位 ${id} 調整元件／可碰觸分界`);
  }

  function changeCondition(id: string, patch: Partial<TemperatureCondition>) {
    replaceData({ ...data, conditions: data.conditions.map((condition) => condition.id === id ? { ...condition, ...patch } : condition) }, "temperature.condition-updated", `更新 condition ${id}`);
  }

  function insertPointBefore(target: TemperaturePoint) {
    const kind = target.kind === "ambient" ? target.ambientTarget === "accessible" ? "accessible" : "component" : target.kind;
    const index = data.points.findIndex((point) => point.id === target.id);
    if (index < 0) return;
    const point: TemperaturePoint = { id: uid(), name: "", kind, channel: "", limitC: "" };
    const points = [...data.points];
    points.splice(index, 0, point);
    setFocusPointId(point.id);
    replaceData({ ...data, points }, "temperature.point-created", `在 ${target.name || "未命名點位"} 上方插入${kind === "component" ? "元件" : "可碰觸"}點位`);
  }

  function removePoint(id: string) {
    const point = data.points.find((item) => item.id === id);
    if (!point || point.kind === "ambient" || !confirm(`刪除點位「${point.name || "未命名"}」？`)) return;
    replaceData({ points: data.points.filter((item) => item.id !== id), conditions: data.conditions.map((condition) => {
      const measurements = { ...condition.measurements }; delete measurements[id];
      const channels = { ...condition.channels }; delete channels[id]; return { ...condition, measurements, channels };
    }) }, "temperature.point-removed", point.name);
  }

  function onGridPaste(event: ClipboardEvent<HTMLDivElement>) {
    const text = event.clipboardData.getData("text/plain");
    if (!/[\t\r\n]/.test(text)) return;
    const target = event.target as HTMLElement;
    const column = target.dataset.pointColumn;
    const row = target.closest<HTMLElement>("[data-point-id]");
    const kind = row?.dataset.pasteKind;
    if ((column !== "name" && column !== "limitC") || (kind !== "component" && kind !== "accessible") || !row) return;
    event.preventDefault();
    const values = parseWordCells(text);
    if (!values.length) { setPasteFeedback({ tone: "error", message: "貼上的表格沒有有效資料；原有欄位未變更。" }); return; }
    if (column === "name" && values.some((value) => /^(?:Tamb\b|室溫)/i.test(value))) {
      setPasteFeedback({ tone: "error", message: "Tamb 與室溫由 PDF 自動建立；請只貼上測點名稱。原有欄位未變更。" }); return;
    }
    replaceData(pastePointColumn(data, kind, row.dataset.pointId!, column, values), "temperature.column-pasted", `從 ${row.dataset.pointId} 起貼上 ${values.length} 個${kind === "component" ? "元件" : "可碰觸"}${column === "name" ? "點位名稱" : "限制值"}`);
    setPasteFeedback({ tone: "success", message: `已由選定欄位往下貼上 ${values.length} 筆${column === "name" ? "點位名稱" : "限制值"}。` });
  }

  function choosePdf(conditionId: string) {
    importConditionId.current = conditionId;
    if (fileRef.current) { fileRef.current.value = ""; fileRef.current.click(); }
  }

  async function stagePdf(file?: File) {
    if (!file) return;
    const conditionId = importConditionId.current;
    setBusy(true); setFeedback(null);
    try {
      const parsed = await readTemperaturePdf(file);
      const ambientChannel = parsed.channels.at(-1);
      if (!ambientChannel || parsed.channels.length < 2) throw new Error("PDF 缺少量測點或最後的室溫通道。");
      const unusedStarter = measuredPoints.length === 1 && !measuredPoints[0].name.trim() && !measuredPoints[0].limitC.trim() && !measuredPoints[0].channel && data.conditions.every((condition) => !condition.measurements[measuredPoints[0].id]);
      if (!measuredPoints.length || unusedStarter) {
        const autoPoints: TemperaturePoint[] = parsed.channels.slice(0, -1).map((channel) => ({ id: uid(), name: "", kind: "component", channel, limitC: "" }));
        const mapping = Object.fromEntries(autoPoints.map((point) => [point.id, point.channel]));
        if (applyImportedValues(parsed, file.name, conditionId, autoPoints, mapping, autoPoints)) setRecentImport({ conditionId, fileName: file.name, parsed, manualMapping: { [autoPoints[0].id]: autoPoints[0].channel } });
        return;
      }
      const previous = data.conditions.find((condition) => condition.id === conditionId);
      const previousMapping = Object.fromEntries(measuredPoints.map((point) => [point.id, previous?.channels?.[point.id] || point.channel]));
      const available = parsed.channels.slice(0, -1);
      const ids = measuredPoints.map((point) => point.id);
      const firstChannel = available.includes(previousMapping[ids[0]]) ? previousMapping[ids[0]] : available[0];
      const mapping = fillSequentialChannels(ids, available, previousMapping, { [ids[0]]: firstChannel });
      if (applyImportedValues(parsed, file.name, conditionId, measuredPoints, mapping)) {
        const sequential = fillSequentialChannels(ids, available, {}, { [ids[0]]: mapping[ids[0]] });
        const manualMapping = Object.fromEntries(ids.filter((id) => id === ids[0] || mapping[id] !== sequential[id]).map((id) => [id, mapping[id]]));
        setRecentImport({ conditionId, fileName: file.name, parsed, manualMapping });
      }
    } catch (error) { setFeedback({ tone: "error", message: `${error instanceof Error ? error.message : "PDF 匯入失敗"}；既有有效資料未變更。` }); }
    finally { if (fileRef.current) fileRef.current.value = ""; setBusy(false); }
  }

  function applyImportedValues(parsed: RecentImport["parsed"], fileName: string, conditionId: string, measured: TemperaturePoint[], mapping: Record<string, string>, autoPoints: TemperaturePoint[] = [], adjustment = false): boolean {
    const ambientChannel = parsed.channels.at(-1)!;
    const channels = measured.map((point) => mapping[point.id]);
    if (channels.some((channel) => !channel || channel === ambientChannel || !parsed.values[channel])) { setFeedback({ tone: "error", message: "PDF 通道數量不足，無法配對所有點位；原有資料未變更。" }); return false; }
    if (new Set(channels).size !== channels.length) { setFeedback({ tone: "error", message: "同一個 PDF 通道不能對應多個量測點；原有資料未變更。" }); return false; }
    const importedAt = adjustment ? data.conditions.find((condition) => condition.id === conditionId)?.source?.importedAt ?? new Date().toISOString() : new Date().toISOString();
    const unusedStarter = autoPoints.length > 0 && data.points.length === 1 && data.points[0].kind !== "ambient" && !data.points[0].name.trim() && !data.points[0].limitC.trim() && !data.points[0].channel;
    const points = [...autoPoints, ...data.points.filter((point) => !unusedStarter || point.kind === "ambient")].map((point) => ({ ...point, channel: point.kind === "ambient" ? ambientChannel : mapping[point.id] }));
    const measurements = Object.fromEntries(points.filter((point) => point.kind !== "ambient").map((point) => [point.id, { rawC: parsed.values[mapping[point.id]] }]));
    const conditions = data.conditions.map((condition) => condition.id === conditionId ? { ...condition, name: importedConditionName(condition, fileName, adjustment), ambientChannel, channels: mapping, actualAmbientC: parsed.values[ambientChannel], measurements,
      source: { fileName, byteLength: parsed.byteLength, sha256: parsed.sha256, pageNumber: parsed.pageNumber, importedAt } } : condition);
    replaceData({ points, conditions }, adjustment ? "temperature.channel-updated" : "temperature.pdf-imported", adjustment ? `調整 condition ${conditionId} 通道` : `更新 condition ${conditionId}：${fileName}，保留 ${points.length} 個必要數值`);
    setFeedback({ tone: "success", message: adjustment ? "通道已更新；後續點位依序帶入。" : `匯入完成；${autoPoints.length ? `已建立 ${autoPoints.length} 筆數值列，請填入點位資料。` : "已更新配對數值。"} 未保存 PDF 原檔。` });
    return true;
  }

  function changeImportedChannel(pointId: string, channel: string) {
    if (!recentImport) return;
    const ids = measuredPoints.map((point) => point.id);
    const manualMapping = { ...recentImport.manualMapping, [pointId]: channel };
    const mapping = fillSequentialChannels(ids, recentImport.parsed.channels.slice(0, -1), {}, manualMapping);
    if (applyImportedValues(recentImport.parsed, recentImport.fileName, recentImport.conditionId, measuredPoints, mapping, [], true)) setRecentImport({ ...recentImport, manualMapping });
  }

  const displayPoints = orderedPoints(data.points).filter((point) => point.kind !== "ambient");
  const showRaw = settings.customer === "advantech";
  return <SequentialInputGroup className="temp-editor">
    <div className="table-title"><div><h2>Temperature measurements</h2><p>每個 condition 匯入一份 PDF，依表格格式取「值 B」或「最大」；最後一個通道自動作為室溫 Tamb。</p></div></div>
    <section className="temp-panel temp-settings" aria-label="客戶與溫度設定">
      <div className="temp-choice"><strong>客戶類型</strong><output>{showRaw ? "研華" : "其它客戶"}</output><Button className="button-ghost" onClick={chooseCustomer}>重新選擇</Button></div>
      <label className="temp-line temp-editable temp-run-name"><span>測試名稱</span><SequentialInput autoAdvance={false} list={`temperature-run-options-${group.id}`} value={temperatureRunInputValue(group.name)} aria-label="測試名稱" placeholder="選擇或輸入測試名稱" onChange={(event) => changeRunName(event.target.value)} /><datalist id={`temperature-run-options-${group.id}`}>{TEMPERATURE_RUN_OPTIONS.map((option) => <option value={option} key={option} />)}</datalist></label>
      <label className="temp-line temp-editable temp-settings-value"><span>客戶定義 Tma</span><SequentialInput inputMode="decimal" value={settings.tmaC} aria-label="客戶定義 Tma" aria-invalid={Boolean(settings.tmaC && !isDecimal(settings.tmaC))} isValidForAutoAdvance={isDecimalInputValue} onChange={(event) => changeRunTma(event.target.value)} /><em>°C</em></label>
      <div className="temp-line temp-settings-value"><span>可碰觸點目標溫度</span><output>{ACCESSIBLE_TARGET_C}</output><em>°C</em></div>
    </section>
    {choosingCustomer && <div className="temp-customer-overlay" onKeyDown={(event) => { if (event.key === "Escape") setChoosingCustomer(false); }}><div className="temp-customer-dialog" role="dialog" aria-modal="true" aria-label="重新選擇客戶類型"><h2>重新選擇客戶類型</h2><p>新選擇會套用到此測項的所有 Test Run 及之後新增的 Test Run。已輸入的點位、限制值、condition 與 PDF 數值會保留；選研華時只收回未使用的預留 condition，預設顯示 2 組。</p><div className="temp-customer-options" role="radiogroup" aria-label="客戶類型"><label><input autoFocus type="radio" name="change-temperature-customer" checked={customerChoice === "other"} onChange={() => setCustomerChoice("other")} />其它客戶</label><label><input type="radio" name="change-temperature-customer" checked={customerChoice === "advantech"} onChange={() => setCustomerChoice("advantech")} />研華</label></div><div className="temp-customer-actions"><Button className="button-ghost" onClick={() => setChoosingCustomer(false)}>取消</Button><Button onClick={confirmCustomer}>確認變更</Button></div></div></div>}
    <section className="temp-panel" aria-label="測試 condition">
      <div className="temp-section-head"><div><h3>測試 condition</h3><p>每組各匯入一份 PDF；重新匯入僅取代該組成功驗證的資料。最多 {MAX_TEMPERATURE_CONDITIONS} 組。</p></div><Button className="button-ghost" disabled={data.conditions.length >= MAX_TEMPERATURE_CONDITIONS} title={data.conditions.length >= MAX_TEMPERATURE_CONDITIONS ? `最多 ${MAX_TEMPERATURE_CONDITIONS} 組 condition` : undefined} onClick={() => { if (data.conditions.length < MAX_TEMPERATURE_CONDITIONS) replaceData({ ...data, conditions: [...data.conditions, createTemperatureCondition(data.conditions.length + 1)] }, "temperature.condition-created", "新增 condition"); }}><Plus size={14} />新增 condition</Button></div>
      <div className="temp-conditions-scroll"><div className={`temp-conditions${data.conditions.length >= 5 ? " temp-conditions-dense" : ""}`} style={{ gridTemplateColumns: `repeat(${data.conditions.length}, minmax(${data.conditions.length > MAX_TEMPERATURE_CONDITIONS ? "115px" : "0"}, 1fr))`, minWidth: data.conditions.length > MAX_TEMPERATURE_CONDITIONS ? `${data.conditions.length * 122}px` : undefined }}>{data.conditions.map((condition, index) => <article className="temp-condition" key={condition.id}>
        <label className="temp-line temp-editable"><span>供電／測試條件</span><SequentialInput value={editableTemperatureConditionName(condition.name)} placeholder="未命名條件" aria-label={`第 ${index + 1} 組測試條件名稱`} isValidForAutoAdvance={(value) => Boolean(value.trim())} onChange={(event) => changeCondition(condition.id, { name: event.target.value })} /></label>
        <div className="temp-line"><span>實測 Tamb</span><output>{condition.actualAmbientC ?? "—"}</output><em>°C</em></div>
        {ambientRule(condition.actualAmbientC, project.selectedEditions) === "invalid" && <div className="temp-ambient-error" role="alert">實測 Tamb 超過允許上限 30°C；此 condition 不計算或判定，請重新匯入有效資料。</div>}
        <div className="temp-condition-actions"><Button disabled={busy} title={condition.source ? "重新匯入 PDF" : "匯入 PDF"} aria-label={`${condition.source ? "重新匯入" : "匯入"} PDF：第 ${index + 1} 組`} onClick={() => choosePdf(condition.id)}><FileUp size={14} /><span>PDF</span></Button>
        {data.conditions.length > 1 && <Button className="icon-button danger" title="移除測試條件" aria-label={`移除第 ${index + 1} 組測試條件`} onClick={() => { if (confirm(`移除「${temperatureConditionLabel(condition.name)}」及其已匯入數值？`)) replaceData({ ...data, conditions: data.conditions.filter((item) => item.id !== condition.id) }, "temperature.condition-removed", condition.name); }}><Trash2 size={14} /></Button>}</div>
        <details className="temp-condition-detail"><summary>進階</summary><label className="temp-line"><span>此組 Tma 覆寫值（空白＝使用此 Test Run Tma）</span><SequentialInput autoAdvance={false} inputMode="decimal" value={condition.tmaOverrideC ?? ""} aria-label={`第 ${index + 1} 組 Tma 覆寫值`} onChange={(event) => changeCondition(condition.id, { tmaOverrideC: event.target.value })} /></label><small>{condition.source ? `${condition.source.fileName} · PDF 第 ${condition.source.pageNumber} 頁 · ${condition.source.importedAt}` : "尚未匯入"}</small>{condition.source && <small>室溫：{condition.ambientChannel} · 點位：{data.points.filter((point) => point.kind !== "ambient").map((point) => `${point.name || "未命名"} ${condition.channels?.[point.id] ?? "—"}`).join("、")}</small>}{recentImport?.conditionId === condition.id ? <div className="temp-channel-adjust"><small>可直接調整通道；後續點位依序帶入。僅暫時保留本次擷取值，離開頁面後須重新匯入才能調整。</small>{measuredPoints.map((point, pointIndex) => <label key={point.id}><span>{point.name || `測點 ${pointIndex + 1}`}</span><select aria-label={`第 ${index + 1} 組第 ${pointIndex + 1} 列通道`} value={condition.channels?.[point.id] || point.channel} onChange={(event) => changeImportedChannel(point.id, event.target.value)}>{recentImport.parsed.channels.slice(0, -1).map((channel) => <option key={channel} value={channel}>{channel} · {recentImport.parsed.values[channel]} °C</option>)}</select></label>)}</div> : condition.source && <small>若需調整通道，請重新匯入該組 PDF。</small>}</details>
      </article>)}</div></div>
      <input ref={fileRef} type="file" accept=".pdf,application/pdf" hidden onChange={(event) => void stagePdf(event.target.files?.[0])} />
      {feedback && <p className={`temp-feedback ${feedback.tone}`} role={feedback.tone === "error" ? "alert" : "status"}>{feedback.message}</p>}
    </section>
    <section className="temp-panel" aria-label="溫升點位與數值"><div className="temp-section-head"><div><h3>溫升點位與數值</h3><p>從 Word 複製多欄點位名稱或限制值，在起始欄按 Ctrl+V，即依序往下填入；元件與可碰觸分開貼上。類別改為可碰觸時，該列及下方點位一同改變。限制值可填數字或文字；文字不自動判定。每列的＋可在該列上方插入點位。</p></div></div>
      {pasteFeedback && <p className={`temp-feedback ${pasteFeedback.tone}`} role={pasteFeedback.tone === "error" ? "alert" : "status"}>{pasteFeedback.message}</p>}
      {!displayPoints.length && <Button className="button-ghost" onClick={() => { const point: TemperaturePoint = { id: uid(), name: "", kind: "component", channel: "", limitC: "" }; setFocusPointId(point.id); replaceData({ ...data, points: [...data.points, point] }, "temperature.point-created", "新增第一個溫升點位"); }}>新增第一個點位</Button>}
      <div ref={gridRef} className="temp-table-wrap" onPaste={onGridPaste}><div className="temp-grid" style={{ minWidth: `${685 + data.conditions.length * (showRaw ? 160 : 125)}px` }}>
        <div className="temp-grid-row temp-grid-head" style={{ gridTemplateColumns: `35px minmax(175px,2fr) 105px 95px 90px repeat(${data.conditions.length},minmax(${showRaw ? 145 : 110}px,1fr)) 70px` }}><span>#</span><span>溫升點位</span><span>類別</span><span>預設通道</span><span>限制值／文字</span>{data.conditions.map((condition) => <span key={condition.id}>{temperatureConditionLabel(condition.name)}<small>{showRaw ? "原始 A / shift B" : "PDF 原值 / shift"}</small></span>)}<span /></div>
        {displayPoints.map((point, index) => <div className="temp-grid-row" data-point-id={point.id} data-paste-kind={point.kind === "ambient" ? (point.ambientTarget === "accessible" ? "accessible" : "component") : point.kind} key={point.id} style={{ gridTemplateColumns: `35px minmax(175px,2fr) 105px 95px 90px repeat(${data.conditions.length},minmax(${showRaw ? 145 : 110}px,1fr)) 70px` }}><span className="temp-index">{index + 1}</span>
          <label className="temp-line temp-editable"><SequentialInput data-point-column="name" value={point.name} aria-label={`第 ${index + 1} 列點位名稱`} isValidForAutoAdvance={(value) => Boolean(value.trim())} onChange={(event) => changePoint(point.id, { name: event.target.value })} /></label>
          <select className="temp-select" value={point.kind} aria-label={`第 ${index + 1} 列類別`} onChange={(event) => changePointKind(point.id, event.target.value as "component" | "accessible")}><option value="component">元件</option><option value="accessible">可碰觸</option></select>
          <span className="temp-readonly">{point.kind === "ambient" ? (data.conditions[0]?.ambientChannel || "最後通道") : point.channel || "待配對"}</span>
          {point.kind === "ambient" ? <span className="temp-readonly">—</span> : <label className="temp-line temp-editable"><SequentialInput data-point-column="limitC" value={point.limitC} aria-label={`第 ${index + 1} 列限制值`} isValidForAutoAdvance={(value) => Boolean(value.trim())} onChange={(event) => changePoint(point.id, { limitC: event.target.value })} /></label>}
          {data.conditions.map((condition) => { const measurement = displayMeasurement(point, condition, settings); return <span className="temp-value" key={condition.id}><output>{measurement.rawC ?? "—"}</output>{measurement.shiftedC && <small>shift {measurement.shiftedC}</small>}</span>; })}
          <span className="temp-row-actions"><Button className="icon-button" title={`在第 ${index + 1} 列上方插入點位`} aria-label={`在第 ${index + 1} 列上方插入點位`} onClick={() => insertPointBefore(point)}><Plus size={13} /></Button>{point.kind !== "ambient" && <Button className="icon-button danger" title="刪除點位" aria-label={`刪除 ${point.name || "未命名點位"}`} onClick={() => removePoint(point.id)}><Trash2 size={13} /></Button>}</span>
        </div>)}</div></div>
    </section>
  </SequentialInputGroup>;
}

export function TemperatureResults({ project = newProject(), group, activeItemId, update }: TemplateEditorProps) {
  const data = group.temperature;
  const settings = temperatureSettingsForGroup(project, group);
  const showRaw = settings.customer === "advantech";
  if (!data) return <div className="temp-panel temp-empty">尚無溫升資料。請至「測試資料」新增點位並匯入 PDF。</div>;
  const resultFormat = data.resultFormat ?? "default";
  const hideAccessibleResults = /^G\.5\.3\.3(?:\s|$)/.test(group.name.trim());
  function changeResultFormat(format: "default" | "tuv-rh") {
    if (format === resultFormat) return;
    update((state) => audit({ ...state, groupsByTestItem: {
      ...state.groupsByTestItem,
      [activeItemId]: (state.groupsByTestItem[activeItemId] ?? []).map((item) => item.id === group.id && item.temperature ? { ...item, temperature: recalculateTemperatureData({ ...item.temperature, resultFormat: format }, temperatureSettingsForGroup(state, item), undefined, state.selectedEditions) } : item),
    } }, "temperature.result-format-updated", group.id, `計算結果版本：${format === "default" ? "默認" : "TUV/RH 專用"}`));
  }
  const points = orderedPoints(data.points).filter((point) => point.kind !== "ambient");
  function measuredRows(kind: "component" | "accessible") {
    return points.filter((point) => point.kind === kind).map((point) => <tr key={point.id}>
      <th>{point.name || "未命名點位"}</th>
      {data!.conditions.flatMap((condition) => {
        const measurement = displayMeasurement(point, condition, settings);
        const shifted = <td key={`${condition.id}-shift`} className={measurement.verdict === "FAIL" ? "temp-fail-cell" : undefined}>{measurement.shiftedC ?? "—"}</td>;
        return showRaw ? [<td key={`${condition.id}-raw`}>{measurement.rawC ? processTemperatureValue(measurement.rawC, resultFormat) : "—"}</td>, shifted] : [shifted];
      })}
      <td>{point.limitC || "—"}</td>
    </tr>);
  }
  function referenceRow(label: string, rawValue?: (condition: TemperatureCondition) => string | undefined, shiftedValue?: (condition: TemperatureCondition) => string | undefined) {
    return <tr className="temp-meta"><th>{label}</th>{data!.conditions.flatMap((condition) => {
      const formatValue = (value?: string) => { const raw = value?.trim(); return raw && isDecimal(raw) ? processTemperatureValue(raw, resultFormat) : raw || "—"; };
      return showRaw ? [<td key={`${condition.id}-raw`}>{formatValue(rawValue?.(condition))}</td>, <td key={`${condition.id}-shift`}>{formatValue(shiftedValue?.(condition))}</td>] : [<td key={condition.id}>{formatValue(shiftedValue?.(condition) ?? rawValue?.(condition))}</td>];
    })}<td>—</td></tr>;
  }
  function hasValueAbove(kind: "component" | "accessible", condition: TemperatureCondition) {
    const preceding = points.filter((point) => point.kind === kind).at(-1);
    return preceding ? Boolean(displayMeasurement(preceding, condition, settings).shiftedC) : false;
  }
  const ambient = (condition: TemperatureCondition) => condition.actualAmbientC;
  const tma = (condition: TemperatureCondition) => hasValueAbove("component", condition) ? condition.tmaOverrideC?.trim() || settings.tmaC : undefined;
  const accessibleTarget = (condition: TemperatureCondition) => hasValueAbove("accessible", condition) ? ambientRule(condition.actualAmbientC, project.selectedEditions) === "measured" ? "--" : ACCESSIBLE_TARGET_C : undefined;
  return <div className="temp-results"><div className="table-title"><div><h2>{temperatureRunLabel(group.name)} · Temperature measurements</h2><p>依所選版本處理顯示數值，並以處理後數值計算及判定。</p></div></div><div className="temp-results-format" role="radiogroup" aria-label="計算結果版本"><strong>計算結果版本</strong><label><input type="radio" name={`temperature-result-format-${group.id}`} checked={resultFormat === "default"} onChange={() => changeResultFormat("default")} />默認</label><label><input type="radio" name={`temperature-result-format-${group.id}`} checked={resultFormat === "tuv-rh"} onChange={() => changeResultFormat("tuv-rh")} />TUV/RH 專用</label></div>{data.conditions.map((condition) => ambientRule(condition.actualAmbientC, project.selectedEditions) === "invalid" && <p className="temp-ambient-error" role="alert" key={condition.id}>{temperatureConditionLabel(condition.name)}：實測 Tamb 超過允許上限 30°C；此 condition 不計算或判定。</p>)}<div className="temp-results-wrap"><table data-result-export className={showRaw && data.conditions.length <= 2 ? "temp-results-two-conditions" : undefined} style={{ minWidth: `${Math.max(620, 300 + data.conditions.length * (showRaw ? 180 : 110))}px` }}><thead>{showRaw ? <>
    <tr className="temp-advantech-top"><th>Maximum measured temperature T of part/at</th><th colSpan={Math.max(1, data.conditions.length * 2)}>T (°C)</th><th>Allowed Tmax (°C)</th></tr>
    <tr className="temp-advantech-conditions"><th>供電／測試條件</th>{data.conditions.map((condition) => <th key={condition.id} colSpan={2} className={Object.keys(condition.measurements).length === 0 ? "temp-empty-condition" : undefined}>{Object.keys(condition.measurements).length === 0 && !editableTemperatureConditionName(condition.name).trim() ? "" : temperatureConditionLabel(condition.name)}</th>)}<th>—</th></tr>
    <tr className="temp-advantech-subheads"><th>—</th>{data.conditions.flatMap((condition) => [<th key={`${condition.id}-measured`}>Measured</th>, <th key={`${condition.id}-shifted`}>Shifted</th>])}<th>—</th></tr>
  </> : <tr><th>Maximum measured temperature T of part/at</th>{data.conditions.map((condition) => <th key={condition.id} className={Object.keys(condition.measurements).length === 0 ? "temp-empty-condition" : undefined}>{Object.keys(condition.measurements).length === 0 && !editableTemperatureConditionName(condition.name).trim() ? "" : temperatureConditionLabel(condition.name)}</th>)}<th>Allowed Tmax (°C)</th></tr>}</thead><tbody>
    {measuredRows("component")}
    {!showRaw && referenceRow("Tma", undefined, tma)}
    {referenceRow("Tamb", ambient, showRaw ? tma : undefined)}
    {!hideAccessibleResults && measuredRows("accessible")}
    {!hideAccessibleResults && !showRaw && referenceRow("Tamb (shift to 25°C)", undefined, accessibleTarget)}
    {!hideAccessibleResults && referenceRow("Tamb", ambient, showRaw ? accessibleTarget : undefined)}
  </tbody></table></div></div>;
}
