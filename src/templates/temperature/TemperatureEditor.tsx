import { useEffect, useRef, useState, type ClipboardEvent } from "react";
import { FileUp, Plus, Trash2 } from "lucide-react";
import { SequentialInput, SequentialInputGroup, isDecimalInputValue } from "../../components/SequentialInput";
import { Button } from "../../components/ui";
import { audit, uid, type TemperatureCondition, type TemperatureData, type TemperaturePoint, type TemperatureSettings } from "../../domain/model";
import type { TemplateEditorProps } from "../types";
import { ACCESSIBLE_TARGET_C, createTemperatureCondition, createTemperatureData, DEFAULT_TEMPERATURE_SETTINGS, isDecimal, parsePointPaste, recalculateTemperatureData, replacePointCategory, shiftTemperature } from "./calculations";
import { fillSequentialChannels } from "./channel-mapping";
import { readTemperaturePdf } from "./pdf-import";
import type { TemperaturePdfValues } from "./pdf-values";

type Stage = { conditionId: string; fileName: string; parsed: TemperaturePdfValues & { sha256: string; byteLength: number }; previousMapping: Record<string, string>; manualMapping: Record<string, string> };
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

export function TemperatureEditor({ project, group, activeItemId, update }: TemplateEditorProps) {
  const data = group.temperature ?? { points: [], conditions: [] };
  const measuredPoints = orderedPoints(data.points).filter((point) => point.kind !== "ambient");
  const settings = project.temperatureSettings ?? DEFAULT_TEMPERATURE_SETTINGS;
  const fileRef = useRef<HTMLInputElement>(null);
  const importConditionId = useRef<string>("");
  const [stage, setStage] = useState<Stage | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [pasteKind, setPasteKind] = useState<"component" | "accessible" | null>(null);
  const [pasteText, setPasteText] = useState("");
  const [pasteFeedback, setPasteFeedback] = useState<Feedback | null>(null);

  useEffect(() => {
    if (group.temperature) return;
    update((state) => audit({ ...state, groupsByTestItem: {
      ...state.groupsByTestItem,
      [activeItemId]: (state.groupsByTestItem[activeItemId] ?? []).map((item) => item.id === group.id ? { ...item, temperature: createTemperatureData() } : item),
    } }, "temperature.initialized", group.id, "建立溫升點位與 condition"));
  }, [activeItemId, group.id, group.temperature, update]);

  function replaceData(next: TemperatureData, action: string, detail: string) {
    const calculated = recalculateTemperatureData(next, settings);
    update((state) => audit({ ...state, groupsByTestItem: {
      ...state.groupsByTestItem,
      [activeItemId]: (state.groupsByTestItem[activeItemId] ?? []).map((item) => item.id === group.id ? { ...item, temperature: calculated } : item),
    } }, action, group.id, detail));
  }

  function changeSettings(next: TemperatureSettings) {
    update((state) => audit({ ...state, temperatureSettings: next, groupsByTestItem: {
      ...state.groupsByTestItem,
      [ITEM_ID]: (state.groupsByTestItem[ITEM_ID] ?? []).map((item) => item.temperature ? { ...item, temperature: recalculateTemperatureData(item.temperature, next) } : item),
    } }, "temperature.settings-updated", state.id, "更新客戶類型或 Tma"));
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

  function changeCondition(id: string, patch: Partial<TemperatureCondition>) {
    replaceData({ ...data, conditions: data.conditions.map((condition) => condition.id === id ? { ...condition, ...patch } : condition) }, "temperature.condition-updated", `更新 condition ${id}`);
  }

  function addPoint() {
    replaceData({ ...data, points: [...data.points, { id: uid(), name: "", kind: "component", channel: "", limitC: "" }] }, "temperature.point-created", "新增溫升點位");
  }

  function removePoint(id: string) {
    const point = data.points.find((item) => item.id === id);
    if (!point || point.kind === "ambient" || !confirm(`刪除點位「${point.name || "未命名"}」？`)) return;
    replaceData({ points: data.points.filter((item) => item.id !== id), conditions: data.conditions.map((condition) => {
      const measurements = { ...condition.measurements }; delete measurements[id];
      const channels = { ...condition.channels }; delete channels[id]; return { ...condition, measurements, channels };
    }) }, "temperature.point-removed", point.name);
  }

  function applyPaste(text: string, kind: "component" | "accessible"): boolean {
    const label = kind === "component" ? "元件" : "可碰觸";
    const pasted = parsePointPaste(text).filter((item) => !/^(?:Tamb\b|室溫)/i.test(item.name));
    if (!pasted.length) { setPasteFeedback({ tone: "error", message: `貼上的內容沒有${label}測點。` }); return false; }
    if (pasted.some((item) => !item.name || !isDecimal(item.limitC))) {
      setPasteFeedback({ tone: "error", message: `請只貼上${label}測點的「名稱、數字限制值」兩欄；資料未變更。` }); return false;
    }
    const existingCount = data.points.filter((point) => point.kind === kind).length;
    if (existingCount && !confirm(`將以貼上的 ${pasted.length} 筆資料更新現有 ${existingCount} 筆${label}測點；另一類點位及同名點位的既有配對會保留。確定繼續？`)) return false;
    replaceData(replacePointCategory(data, kind, pasted), "temperature.points-pasted", `更新 ${pasted.length} 個${label}點位`);
    setPasteFeedback({ tone: "success", message: `已更新 ${pasted.length} 個${label}點位；另一類點位保留。` });
    return true;
  }

  function openPaste(kind: "component" | "accessible") {
    setPasteKind(kind);
    setPasteText("");
    setPasteFeedback(null);
  }

  function closePaste() {
    setPasteKind(null);
    setPasteText("");
  }

  function applyPasteDraft() {
    if (pasteKind && applyPaste(pasteText, pasteKind)) closePaste();
  }

  function onGridPaste(event: ClipboardEvent<HTMLDivElement>) {
    const text = event.clipboardData.getData("text/plain");
    if (!/[\t\r\n]/.test(text)) return;
    const kind = (event.target as HTMLElement).closest<HTMLElement>("[data-point-kind]")?.dataset.pointKind;
    if (!kind) return;
    event.preventDefault();
    if (kind === "ambient") { setPasteFeedback({ tone: "error", message: "室溫列由 PDF 自動建立；請在元件或可碰觸測點欄貼上。" }); return; }
    applyPaste(text, kind as "component" | "accessible");
  }

  function choosePdf(conditionId: string) {
    importConditionId.current = conditionId;
    if (fileRef.current) { fileRef.current.value = ""; fileRef.current.click(); }
  }

  async function stagePdf(file?: File) {
    if (!file) return;
    const conditionId = importConditionId.current;
    setBusy(true); setFeedback(null); setStage(null);
    try {
      const parsed = await readTemperaturePdf(file);
      const ambientChannel = parsed.channels.at(-1);
      if (!ambientChannel || parsed.channels.length < 2) throw new Error("PDF 缺少量測點或最後的室溫通道。");
      const previous = data.conditions.find((condition) => condition.id === conditionId);
      const previousMapping = Object.fromEntries(measuredPoints.map((point) => [point.id, previous?.channels?.[point.id] || point.channel]));
      setStage({ conditionId, fileName: file.name, parsed, previousMapping, manualMapping: {} });
      setFeedback({ tone: "info", message: `已讀取 ${parsed.channels.length} 個通道；最後的 ${ambientChannel} 作為室溫。請確認點位配對後匯入。` });
    } catch (error) { setFeedback({ tone: "error", message: `${error instanceof Error ? error.message : "PDF 匯入失敗"}；既有有效資料未變更。` }); }
    finally { if (fileRef.current) fileRef.current.value = ""; setBusy(false); }
  }

  function commitImport() {
    if (!stage) return;
    const { parsed, conditionId } = stage;
    const mapping = fillSequentialChannels(measuredPoints.map((point) => point.id), parsed.channels.slice(0, -1), stage.previousMapping, stage.manualMapping);
    const ambientChannel = parsed.channels.at(-1)!;
    const measured = measuredPoints;
    if (!measured.length) { setFeedback({ tone: "error", message: "請先建立測點名稱與限制值。" }); return; }
    if (measured.some((point) => !point.name.trim() || !isDecimal(point.limitC))) { setFeedback({ tone: "error", message: "每個量測點都需要名稱與有效限制值。" }); return; }
    const selectedCondition = data.conditions.find((condition) => condition.id === conditionId);
    const effectiveTma = selectedCondition?.tmaOverrideC?.trim() || settings.tmaC;
    if (measured.some((point) => point.kind === "component") && !isDecimal(effectiveTma)) { setFeedback({ tone: "error", message: "請先輸入有效的客戶定義 Tma。" }); return; }
    const channels = measured.map((point) => mapping[point.id]);
    if (channels.some((channel) => !channel || channel === ambientChannel || !parsed.values[channel])) { setFeedback({ tone: "error", message: "請為每個點位配對一個非室溫通道。" }); return; }
    if (new Set(channels).size !== channels.length) { setFeedback({ tone: "error", message: "同一個 PDF 通道不能對應多個量測點。" }); return; }
    const importedAt = new Date().toISOString();
    const points = data.points.map((point) => ({ ...point, channel: point.kind === "ambient" ? ambientChannel : mapping[point.id] }));
    const measurements = Object.fromEntries(points.filter((point) => point.kind !== "ambient").map((point) => [point.id, { rawC: parsed.values[mapping[point.id]] }]));
    const conditions = data.conditions.map((condition) => condition.id === conditionId ? { ...condition, ambientChannel, channels: mapping, actualAmbientC: parsed.values[ambientChannel], measurements,
      source: { fileName: stage.fileName, byteLength: parsed.byteLength, sha256: parsed.sha256, pageNumber: parsed.pageNumber, importedAt } } : condition);
    replaceData({ points, conditions }, "temperature.pdf-imported", `更新 condition ${conditionId}：${stage.fileName}，保留 ${points.length} 個必要數值`);
    setStage(null);
    setFeedback({ tone: "success", message: "匯入完成；已更新此 condition 的必要數值與判定，未保存 PDF 或完整 RAW DATA。" });
  }

  const displayPoints = orderedPoints(data.points);
  const showRaw = settings.customer === "advantech";
  const stagedMapping = stage ? fillSequentialChannels(measuredPoints.map((point) => point.id), stage.parsed.channels.slice(0, -1), stage.previousMapping, stage.manualMapping) : {};
  return <SequentialInputGroup className="temp-editor">
    <div className="table-title"><div><h2>{group.name} · Temperature measurements</h2><p>每個 condition 匯入一份 PDF，取 B 欄；最後一個通道自動作為室溫 Tamb。</p></div></div>
    <section className="temp-panel temp-settings" aria-label="客戶與溫度設定">
      <div className="temp-choice"><strong>客戶類型</strong><output>{showRaw ? "研華" : "其它客戶"}</output></div>
      <label className="temp-line"><span>客戶定義 Tma</span><SequentialInput inputMode="decimal" value={settings.tmaC} aria-label="客戶定義 Tma" aria-invalid={Boolean(settings.tmaC && !isDecimal(settings.tmaC))} isValidForAutoAdvance={isDecimalInputValue} onChange={(event) => changeSettings({ ...settings, tmaC: event.target.value })} /><em>°C</em></label>
      <div className="temp-line"><span>可碰觸點目標溫度</span><output>{ACCESSIBLE_TARGET_C}</output><em>°C</em></div>
    </section>
    <section className="temp-panel" aria-label="測試 condition">
      <div className="temp-section-head"><div><h3>測試 condition</h3><p>每組各匯入一份 PDF；重新匯入僅取代該組成功驗證的資料。</p></div><Button className="button-ghost" onClick={() => replaceData({ ...data, conditions: [...data.conditions, createTemperatureCondition(data.conditions.length + 1)] }, "temperature.condition-created", "新增 condition")}><Plus size={14} />新增 condition</Button></div>
      <div className="temp-conditions">{data.conditions.map((condition, index) => <article className="temp-condition" key={condition.id}>
        <strong>Condition {index + 1}</strong><label className="temp-line"><span>供電／測試條件</span><SequentialInput value={condition.name} aria-label={`Condition ${index + 1} 名稱`} isValidForAutoAdvance={(value) => Boolean(value.trim())} onChange={(event) => changeCondition(condition.id, { name: event.target.value })} /></label>
        <div className="temp-line"><span>實測 Tamb</span><output>{condition.actualAmbientC ?? "—"}</output><em>°C</em></div>
        <Button disabled={busy} onClick={() => choosePdf(condition.id)}><FileUp size={14} />{condition.source ? "重新匯入" : "匯入 PDF"}</Button>
        {data.conditions.length > 1 && <Button className="icon-button danger" title={`移除 Condition ${index + 1}`} aria-label={`移除 Condition ${index + 1}`} onClick={() => { if (confirm(`移除 Condition ${index + 1} 及其已匯入數值？`)) replaceData({ ...data, conditions: data.conditions.filter((item) => item.id !== condition.id) }, "temperature.condition-removed", condition.name); }}><Trash2 size={14} /></Button>}
        <details className="temp-condition-detail"><summary>進階設定與來源</summary><label className="temp-line"><span>此 condition 的 Tma 覆寫值（空白＝使用案件 Tma）</span><SequentialInput autoAdvance={false} inputMode="decimal" value={condition.tmaOverrideC ?? ""} aria-label={`Condition ${index + 1} Tma 覆寫值`} onChange={(event) => changeCondition(condition.id, { tmaOverrideC: event.target.value })} /></label><small>{condition.source ? `${condition.source.fileName} · PDF 第 ${condition.source.pageNumber} 頁 · ${condition.source.importedAt}` : "尚未匯入"}</small>{condition.source && <small>室溫：{condition.ambientChannel} · 點位：{data.points.filter((point) => point.kind !== "ambient").map((point) => `${point.name || "未命名"} ${condition.channels?.[point.id] ?? "—"}`).join("、")}</small>}</details>
      </article>)}</div>
      <input ref={fileRef} type="file" accept=".pdf,application/pdf" hidden onChange={(event) => void stagePdf(event.target.files?.[0])} />
      {feedback && <p className={`temp-feedback ${feedback.tone}`} role={feedback.tone === "error" ? "alert" : "status"}>{feedback.message}</p>}
    </section>
    {stage && <section className="temp-panel temp-mapping" aria-label="PDF 通道配對"><div className="temp-section-head"><div><h3>確認 PDF 通道配對</h3><p>{stage.fileName} · 室溫固定取最後通道 {stage.parsed.channels.at(-1)}（{stage.parsed.values[stage.parsed.channels.at(-1)!]} °C）。選定通道後依序帶入，仍可逐點調整。</p></div><Button className="button-ghost" onClick={() => setStage(null)}>取消</Button></div>
      <div className="temp-map-list">{measuredPoints.map((point) => <label key={point.id}><span>{point.name || "未命名點位"}</span><select value={stagedMapping[point.id] ?? ""} onChange={(event) => setStage((current) => current ? { ...current, manualMapping: { ...current.manualMapping, [point.id]: event.target.value } } : current)}><option value="">選擇通道</option>{stage.parsed.channels.slice(0, -1).map((channel) => <option key={channel} value={channel}>{channel} · {stage.parsed.values[channel]} °C</option>)}</select></label>)}</div>
      <Button onClick={commitImport}>確認配對並更新此 condition</Button>
    </section>}
    <section className="temp-panel" aria-label="溫升點位與數值"><div className="temp-section-head"><div><h3>溫升點位與數值</h3><p>元件與可碰觸測點分開貼上「名稱、限制值」兩欄；兩列 Tamb 自動使用 PDF 最後通道。</p></div><div className="temp-actions"><Button className="button-ghost" onClick={() => openPaste("component")}>貼上元件點位與限制值</Button><Button className="button-ghost" onClick={() => openPaste("accessible")}>貼上可碰觸點位與限制值</Button><Button className="button-ghost" onClick={addPoint}><Plus size={14} />新增點位</Button></div></div>
      {pasteKind && <div className="temp-paste-panel" role="dialog" aria-label={`${pasteKind === "component" ? "元件" : "可碰觸"}點位與限制值貼上`}>
        <div className="temp-paste-head"><strong>貼上{pasteKind === "component" ? "元件" : "可碰觸"}點位與限制值</strong><Button className="button-ghost" onClick={closePaste}>取消</Button></div>
        <p>從 Word 複製兩欄資料後貼在下方：每行依序為點位名稱、限制值。套用後只更新此類別。</p>
        <textarea autoFocus aria-label={`${pasteKind === "component" ? "元件" : "可碰觸"}點位與限制值資料`} value={pasteText} onChange={(event) => setPasteText(event.target.value)} placeholder={"點位名稱\t限制值\n點位名稱\t限制值"} rows={5} />
        <div className="temp-paste-foot"><Button disabled={!pasteText.trim()} onClick={applyPasteDraft}>套用{pasteKind === "component" ? "元件" : "可碰觸"}點位</Button></div>
      </div>}
      {pasteFeedback && <p className={`temp-feedback ${pasteFeedback.tone}`} role={pasteFeedback.tone === "error" ? "alert" : "status"}>{pasteFeedback.message}</p>}
      <div className="temp-table-wrap" onPaste={onGridPaste}><div className="temp-grid" style={{ minWidth: `${650 + data.conditions.length * (showRaw ? 160 : 125)}px` }}>
        <div className="temp-grid-row temp-grid-head" style={{ gridTemplateColumns: `35px minmax(175px,2fr) 105px 95px 90px repeat(${data.conditions.length},minmax(${showRaw ? 145 : 110}px,1fr)) 36px` }}><span>#</span><span>溫升點位</span><span>類別</span><span>預設通道</span><span>限制值 °C</span>{data.conditions.map((condition, index) => <span key={condition.id}>Condition {index + 1}<small>{showRaw ? "原始 A / shift B" : "shift 後"}</small></span>)}<span /></div>
        {displayPoints.map((point, index) => <div className="temp-grid-row" data-point-kind={point.kind} key={point.id} style={{ gridTemplateColumns: `35px minmax(175px,2fr) 105px 95px 90px repeat(${data.conditions.length},minmax(${showRaw ? 145 : 110}px,1fr)) 36px` }}><span className="temp-index">{index + 1}</span>
          <label className="temp-line"><SequentialInput value={point.name} aria-label={`第 ${index + 1} 列點位名稱`} isValidForAutoAdvance={(value) => Boolean(value.trim())} onChange={(event) => changePoint(point.id, { name: event.target.value })} /></label>
          {point.kind === "ambient" ? <span className="temp-readonly">室溫</span> : <select className="temp-select" value={point.kind} aria-label={`第 ${index + 1} 列類別`} onChange={(event) => changePoint(point.id, { kind: event.target.value as "component" | "accessible" })}><option value="component">元件</option><option value="accessible">可碰觸</option></select>}
          <span className="temp-readonly">{point.kind === "ambient" ? (data.conditions[0]?.ambientChannel || "最後通道") : point.channel || "待配對"}</span>
          {point.kind === "ambient" ? <span className="temp-readonly">—</span> : <label className="temp-line"><SequentialInput inputMode="decimal" value={point.limitC} aria-label={`第 ${index + 1} 列限制值`} aria-invalid={Boolean(point.limitC && !isDecimal(point.limitC))} isValidForAutoAdvance={isDecimalInputValue} onChange={(event) => changePoint(point.id, { limitC: event.target.value })} /></label>}
          {data.conditions.map((condition) => { const measurement = displayMeasurement(point, condition, settings); return <span className="temp-value" key={condition.id}>{showRaw && <small>{measurement.rawC ?? "—"}</small>}<strong>{measurement.shiftedC ?? "—"}</strong></span>; })}
          {point.kind === "ambient" ? <span /> : <Button className="icon-button danger" title="刪除點位" aria-label={`刪除 ${point.name || "未命名點位"}`} onClick={() => removePoint(point.id)}><Trash2 size={13} /></Button>}
        </div>)}</div></div>
    </section>
  </SequentialInputGroup>;
}

export function TemperatureResults({ project, group }: TemplateEditorProps) {
  const data = group.temperature;
  const showRaw = (project.temperatureSettings ?? DEFAULT_TEMPERATURE_SETTINGS).customer === "advantech";
  if (!data) return <div className="temp-panel temp-empty">尚無溫升資料。請至「測試資料」新增點位並匯入 PDF。</div>;
  const points = orderedPoints(data.points);
  return <div className="temp-results"><div className="table-title"><div><h2>{group.name} · Temperature measurements</h2><p>計算結果使用完整精度；畫面顯示精度待後續定義。</p></div></div><div className="temp-results-wrap"><table style={{ minWidth: `${Math.max(620, 300 + data.conditions.length * (showRaw ? 180 : 110))}px` }}><thead><tr><th rowSpan={2}>Maximum measured temperature T of part/at</th>{data.conditions.map((condition, index) => <th key={condition.id} colSpan={showRaw ? 2 : 1}>Condition {index + 1}<small>{condition.name}</small></th>)}<th rowSpan={2}>Allowed Tmax (°C)</th></tr><tr>{data.conditions.flatMap((condition) => showRaw ? [<th key={`${condition.id}-raw`}>原始 A (°C)</th>, <th key={`${condition.id}-shift`}>shift B (°C)</th>] : [<th key={condition.id}>shift 後 (°C)</th>])}</tr></thead><tbody>
    <tr className="temp-meta"><th>實測 Tamb (°C)</th>{data.conditions.flatMap((condition) => showRaw ? [<td key={`${condition.id}-ambient`}>{condition.actualAmbientC ?? "—"}</td>, <td key={`${condition.id}-ambient-shift`}>—</td>] : [<td key={condition.id}>{condition.actualAmbientC ?? "—"}</td>])}<td>—</td></tr>
    {points.map((point) => <tr key={point.id}><th>{point.name || "未命名點位"}</th>{data.conditions.flatMap((condition) => { const measurement = displayMeasurement(point, condition, project.temperatureSettings ?? DEFAULT_TEMPERATURE_SETTINGS); const shifted = <>{measurement.shiftedC ?? "—"}{measurement.verdict && <small className={measurement.verdict === "FAIL" ? "temp-fail" : "temp-pass"}>{measurement.verdict}</small>}</>; return showRaw ? [<td key={`${condition.id}-raw`}>{measurement.rawC ?? "—"}</td>, <td key={`${condition.id}-shift`}>{shifted}</td>] : [<td key={condition.id}>{shifted}</td>]; })}<td>{point.kind === "ambient" ? "—" : point.limitC || "—"}</td></tr>)}
  </tbody></table></div><p className="precision-note">元件：原始值＋(Tma－Tamb)；可碰觸：原始值＋(25°C－Tamb)。僅對 shift 後值與使用者輸入的限制值判定 PASS／FAIL。兩列 Tamb 取自同一個 PDF 最後通道，不做判定。</p></div>;
}
