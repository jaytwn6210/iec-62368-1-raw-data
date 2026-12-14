import { useEffect, useRef, useState, type ClipboardEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import { SequentialInput, SequentialInputGroup } from "../../components/SequentialInput";
import { Badge, Button } from "../../components/ui";
import { getTestItemDefinition } from "../../domain/catalog";
import { audit, type InputTestRowData, type InputTestSettings, type MeasurementGroup, type MeasurementRow } from "../../domain/model";
import { calculateApparentPower } from "../power-source-circuit/calculations";
import type { TemplateEditorProps } from "../types";
import { INPUT_TEST_DEFAULT_ROWS, INPUT_TEST_RULE_VERSION, applyAtxInputTestTemplate, calculateInputTestResult, createInitialInputTestRows, createInputTestRow, defaultInputTestSettings, effectiveInputTestHz, effectiveInputTestRatedCurrent, effectiveInputTestRatedOutput, emptyInputTestData, inheritInputTestFuseDefaults, inputTestCurrentColumnMode, inputTestFuseNo, inputTestIFuse, inputTestResultPowerSource, isValidInputTestNumber, isValidInputTestRatedCurrent, isValidInputTestRatedOutput, parseAtxFrequency, parseAtxRatedCurrent, pasteInputTestCells, pasteInputTestConditions, readInputTestClipboard, recalculateInputTestRows } from "./calculations";

const ENTRY_FIELDS = ["uV", "hz", "iA", "iRatedA", "pW"] as const;

function updateRun(props: TemplateEditorProps, change: (run: MeasurementGroup) => MeasurementGroup, action: string, detail: string, runId = props.group.id) {
  props.update((state) => audit({
    ...state,
    groupsByTestItem: {
      ...state.groupsByTestItem,
      [props.activeItemId]: (state.groupsByTestItem[props.activeItemId] ?? []).map((run) => run.id === runId ? change(run) : run),
    },
  }, action, runId, detail));
}

function runNeedsInputTestRecalculation(run: MeasurementGroup, firstRunId?: string): boolean {
  if (run.voidedAt) return false;
  if (!run.inputTestSettings) return true;
  const settings = run.inputTestSettings;
  if (firstRunId && run.id !== firstRunId && !settings.fuseDefaultsInitialized) return true;
  if (settings.inputCategory === "atx" && (!settings.atxTemplateInitialized || settings.atxTemplateVersion !== 2)) return true;
  return run.rows.some((row, index) => row.inputTest?.result?.ruleVersion !== INPUT_TEST_RULE_VERSION
    || row.inputTest?.result?.inputSnapshot.ratedOutputW !== effectiveInputTestRatedOutput(run.rows, index, settings)
    || row.inputTest?.result?.inputSnapshot.iRatedA !== effectiveInputTestRatedCurrent(run.rows, index, settings));
}

function useInitializeInputTest(props: TemplateEditorProps) {
  useEffect(() => {
    const runs = props.groups ?? [props.group];
    const firstRun = [...runs].filter((run) => !run.voidedAt).sort((a, b) => a.sortOrder - b.sortOrder)[0];
    if (!runs.some((run) => runNeedsInputTestRecalculation(run, firstRun?.id))) return;
    props.update((state) => audit({
      ...state,
      groupsByTestItem: {
        ...state.groupsByTestItem,
        [props.activeItemId]: (state.groupsByTestItem[props.activeItemId] ?? []).map((run) => {
          if (!runNeedsInputTestRecalculation(run, firstRun?.id)) return run;
          const currentSettings = run.inputTestSettings ?? defaultInputTestSettings();
          const needsAtxTemplate = currentSettings.inputCategory === "atx" && (!currentSettings.atxTemplateInitialized || currentSettings.atxTemplateVersion !== 2);
          const fuseSettings = firstRun && run.id !== firstRun.id ? inheritInputTestFuseDefaults(currentSettings, firstRun.inputTestSettings) : currentSettings;
          const settings = needsAtxTemplate ? { ...fuseSettings, atxTemplateInitialized: true, atxTemplateVersion: 2 as const } : fuseSettings;
          const rows = run.rows.length ? run.rows : createInitialInputTestRows();
          return { ...run, inputTestSettings: settings, rows: needsAtxTemplate ? applyAtxInputTestTemplate(rows, currentSettings) : recalculateInputTestRows(rows, settings) };
        }),
      },
    }, "measurement.rows-initialized", props.group.id, "Annex B.2.5：補齊 Test Run 設定與預設量測列"));
  }, [props.activeItemId, props.group, props.groups]);
}

function rowHasData(row: MeasurementRow): boolean {
  const data = row.inputTest;
  if (!data) return false;
  return [data.uV, data.iA, data.iRatedA, data.pAcW, data.pDcOverrideW, data.ratedOutputW, data.hz, data.pRatedW && data.pRatedW !== "--" ? data.pRatedW : "", data.fuseNoOverride, data.iFuseOverrideA, data.conditionStatus].some((value) => Boolean(value?.trim()));
}

function deleteInputRow(props: TemplateEditorProps, row: MeasurementRow, runId = props.group.id) {
  if (rowHasData(row) && !window.confirm(`確定刪除第 ${row.sequence} 行及其輸入與計算結果？`)) return;
  updateRun(props, (run) => {
    const remaining = run.rows.filter((candidate) => candidate.id !== row.id).map((candidate, index) => ({ ...candidate, sequence: index + 1 }));
    if (run.inputTestSettings?.inputCategory !== "atx" && run.rows[0]?.id === row.id && remaining[0]?.inputTest && !remaining[0].inputTest.ratedOutputW) {
      remaining[0] = { ...remaining[0], inputTest: { ...remaining[0].inputTest, ratedOutputW: row.inputTest?.ratedOutputW ?? "" } };
    }
    return { ...run, rows: recalculateInputTestRows(remaining, run.inputTestSettings ?? defaultInputTestSettings()) };
  }, "measurement.row-deleted", `Annex B.2.5：刪除第 ${row.sequence} 行`, runId);
}

function addInputRow(props: TemplateEditorProps) {
  updateRun(props, (run) => ({ ...run, rows: recalculateInputTestRows([...run.rows, createInputTestRow(run.rows.length + 1)], run.inputTestSettings ?? defaultInputTestSettings()) }), "measurement.row-created", "Annex B.2.5：新增一列");
}

function renameInputRun(props: TemplateEditorProps, name: string) {
  if (name === props.group.name) return;
  updateRun(props, (run) => ({ ...run, name }), "group.renamed", `${props.group.name} → ${name}`);
}

function editInputRow(props: TemplateEditorProps, rowId: string, patch: Partial<InputTestRowData>, detail: string, runId = props.group.id) {
  updateRun(props, (run) => {
    const settings = run.inputTestSettings ?? defaultInputTestSettings();
    return { ...run, rows: recalculateInputTestRows(run.rows.map((row) => row.id === rowId ? { ...row, inputTest: { ...(row.inputTest ?? emptyInputTestData()), ...patch } } : row), settings) };
  }, "measurement.updated", detail, runId);
}

function changeSettings(props: TemplateEditorProps, patch: Partial<InputTestSettings>, detail: string) {
  updateRun(props, (run) => {
    const leavingAtx = run.inputTestSettings?.inputCategory === "atx" && patch.inputCategory === "other";
    const mergedSettings = { ...(run.inputTestSettings ?? defaultInputTestSettings()), ...patch, ...(leavingAtx ? { atxTemplateInitialized: false } : {}), ...((patch.considerFuse !== undefined || patch.commonFuseNo !== undefined) ? { fuseDefaultsInitialized: true as const } : {}) };
    const needsAtxTemplate = mergedSettings.inputCategory === "atx" && (!mergedSettings.atxTemplateInitialized || mergedSettings.atxTemplateVersion !== 2);
    const settings = needsAtxTemplate ? { ...mergedSettings, atxTemplateInitialized: true, atxTemplateVersion: 2 as const } : mergedSettings;
    const recalculates = patch.mode !== undefined || patch.inputCategory !== undefined || patch.atxRatedInputCurrentA !== undefined || patch.atxRatedOutputW !== undefined;
    const rows = leavingAtx ? Array.from({ length: INPUT_TEST_DEFAULT_ROWS }, (_, index) => {
      const row = run.rows[index] ?? createInputTestRow(index + 1);
      return { ...row, sequence: index + 1, inputTest: { ...(row.inputTest ?? emptyInputTestData()), uV: "" } };
    }) : run.rows;
    return { ...run, inputTestSettings: settings, rows: needsAtxTemplate ? applyAtxInputTestTemplate(rows, mergedSettings) : recalculates ? recalculateInputTestRows(rows, settings) : rows };
  }, "measurement.settings-updated", detail);
}

function verdict(value: "PASS" | "FAIL" | undefined) {
  return <span className={`input-test-verdict ${value?.toLowerCase() ?? "pending"}`}>{value ?? "—"}</span>;
}

export function InputTestEditor(props: TemplateEditorProps) {
  useInitializeInputTest(props);
  const topScrollRef = useRef<HTMLDivElement>(null);
  const tableScrollRef = useRef<HTMLDivElement>(null);
  const [focusedCurrentRowId, setFocusedCurrentRowId] = useState<string | null>(null);
  const { group, activeItemId } = props;
  const settings = group.inputTestSettings ?? defaultInputTestSettings();
  const currentColumnMode = inputTestCurrentColumnMode(group.rows, settings);
  const inputCategory = settings.inputCategory ?? "other";
  const itemName = getTestItemDefinition(activeItemId)?.name ?? "Input test (驗算)";

  function pasteBlock(event: ClipboardEvent<HTMLInputElement>, rowIndex: number, columnIndex: number) {
    const grid = readInputTestClipboard(event.clipboardData.getData("text/plain"), event.clipboardData.getData("text/html"));
    if (!grid) return;
    event.preventDefault();
    updateRun(props, (run) => ({ ...run, rows: pasteInputTestCells(run.rows, rowIndex, columnIndex, grid, run.inputTestSettings ?? defaultInputTestSettings()) }), "measurement.rows-pasted", `Annex B.2.5：貼上 ${grid.length} 行`);
  }

  const failedRows = group.rows.map((row, index) => ({ row, rated: effectiveInputTestRatedCurrent(group.rows, index, settings) }))
    .filter(({ row, rated }) => (row.inputTest?.result?.ruleVersion === INPUT_TEST_RULE_VERSION ? row.inputTest.result : calculateInputTestResult({ ...(row.inputTest ?? emptyInputTestData()), iRatedA: rated }, settings, undefined, currentColumnMode)).currentVerdict === "FAIL");

  return <div className="input-test-editor">
    <div className="table-title"><div><SequentialInput className="input-test-run-name" autoAdvance={false} aria-label="Test Run 名稱" value={group.name} placeholder={`Test Run ${group.sortOrder + 1}`} onChange={(event) => renameInputRun(props, event.target.value)} onBlur={(event) => renameInputRun(props, event.target.value.trim() || `Test Run ${group.sortOrder + 1}`)} /><p>Annex B.2.5 {itemName}</p></div><Badge tone="warning">demo／不可用於合規判定</Badge></div>
    <div className="input-test-category" role="group" aria-label="設備類型">
      <label><input type="checkbox" checked={inputCategory === "other"} onChange={() => changeSettings(props, { inputCategory: "other" }, "選擇其它設備")} />其它</label>
      <label><input type="checkbox" checked={inputCategory === "atx"} onChange={() => changeSettings(props, { inputCategory: "atx", mode: "ac" }, "選擇 ATX Power")} />ATX Power</label>
    </div>
    {inputCategory === "other" ? <div className="input-test-mode" role="group" aria-label="輸入電源類型">
      <strong>輸入電源</strong>
      <label><input type="checkbox" checked={settings.mode === "ac"} onChange={() => changeSettings(props, { mode: "ac" }, "切換 AC 輸入")} />AC 輸入</label>
      <label><input type="checkbox" checked={settings.mode === "dc"} onChange={() => changeSettings(props, { mode: "dc" }, "切換 DC 輸入")} />DC 輸入</label>
    </div> : <SequentialInputGroup className="input-test-atx-spec" role="group" aria-label="ATX Power 額定資料">
      <label>輸入電壓 Vac<SequentialInput autoAdvance={false} aria-label="輸入電壓 Vac" value="100 - 240" readOnly /></label>
      <label>輸入額定電流 (A)<SequentialInput aria-label="輸入額定電流 (A)" placeholder="例：5 或 5 - 2.5" value={settings.atxRatedInputCurrentA ?? ""} inputMode="text" aria-invalid={Boolean(settings.atxRatedInputCurrentA?.trim() && !parseAtxRatedCurrent(settings.atxRatedInputCurrentA))} isValidForAutoAdvance={(value) => Boolean(parseAtxRatedCurrent(value))} onChange={(event) => changeSettings(props, { atxRatedInputCurrentA: event.target.value }, "更新 ATX 輸入額定電流")} /></label>
      <label>頻率 (Hz)<SequentialInput aria-label="頻率 (Hz)" placeholder="例：50 或 50-60" value={settings.atxFrequencyHz ?? ""} inputMode="text" aria-invalid={Boolean(settings.atxFrequencyHz?.trim() && !parseAtxFrequency(settings.atxFrequencyHz))} isValidForAutoAdvance={(value) => Boolean(parseAtxFrequency(value))} onChange={(event) => changeSettings(props, { atxFrequencyHz: event.target.value }, "更新 ATX 頻率")} /></label>
      <label>輸出額定瓦特數 (W)<SequentialInput aria-label="輸出額定瓦特數 (W)" value={settings.atxRatedOutputW ?? ""} inputMode="decimal" aria-invalid={Boolean(settings.atxRatedOutputW?.trim() && !isValidInputTestNumber(settings.atxRatedOutputW, true))} isValidForAutoAdvance={(value) => isValidInputTestNumber(value, true)} onChange={(event) => changeSettings(props, { atxRatedOutputW: event.target.value }, "更新 ATX 輸出額定瓦特數")} /></label>
    </SequentialInputGroup>}
    <p className="clearance-paste-hint">U、Hz 等輸入欄可從 Word 或 Excel 複製整欄或多列表格，點選起始欄位後貼上；超出目前行數時自動新增。</p>
    <div className="input-test-top-scroll" ref={topScrollRef} role="region" aria-label="表格上方橫向捲動" tabIndex={0} onScroll={(event) => { if (tableScrollRef.current) tableScrollRef.current.scrollLeft = event.currentTarget.scrollLeft; }}><div className="input-test-top-scroll-track" /></div>
    <div className="input-test-table-wrap" ref={tableScrollRef} onScroll={(event) => { if (topScrollRef.current) topScrollRef.current.scrollLeft = event.currentTarget.scrollLeft; }}><SequentialInputGroup>
      <table className="input-test-data-table">
        <thead><tr><th>#</th><th>U<br />(V)</th><th>Hz</th><th>I<br />(A)</th><th>I rated<br />(A)</th><th>P<br />(W){settings.mode === "dc" && <small>U × I · 可修改</small>}</th><th>VA<br />U × I</th><th>VA &gt; P (W)</th><th>P (W)<br />shift</th><th>VA &gt; P (W)<br />shift</th><th>Rated Output<br />(W)</th><th>P (W) &gt;<br />Rated Output (W)</th><th aria-label="刪除行" /></tr></thead>
        <tbody>{group.rows.map((row, rowIndex) => {
          const data = row.inputTest ?? emptyInputTestData();
          const iRatedA = effectiveInputTestRatedCurrent(group.rows, rowIndex, settings);
          const ratedOutputW = effectiveInputTestRatedOutput(group.rows, rowIndex, settings);
          const result = data.result?.ruleVersion === INPUT_TEST_RULE_VERSION ? data.result : calculateInputTestResult({ ...data, iRatedA, ratedOutputW }, settings, undefined, currentColumnMode);
          return <tr key={row.id}>
            <td className="row-number">{rowIndex + 1}</td>
            {ENTRY_FIELDS.map((field, columnIndex) => {
              if (field === "hz" && settings.mode === "dc") return <td key={field} className="input-test-calculated">--</td>;
              const value = field === "pW" ? result.effectivePowerW : field === "iRatedA" ? iRatedA : field === "hz" ? effectiveInputTestHz(group.rows, rowIndex, settings) : field === "iA" && focusedCurrentRowId !== row.id ? result.currentDisplay ?? data.iA : data[field];
              const isValid = field === "iRatedA" ? isValidInputTestRatedCurrent : isValidInputTestNumber;
              const invalid = Boolean(value.trim() && !isValid(field === "iA" ? data.iA : value));
              const currentFail = field === "iA" && result.currentVerdict === "FAIL";
              const cell = <SequentialInput
                className={`numeric-input ${currentFail ? "input-test-current-fail" : ""}`}
                aria-label={`第 ${rowIndex + 1} 行 ${field === "pW" ? "P (W)" : field === "hz" ? "Hz" : field}`}
                aria-invalid={invalid}
                inputMode={field === "iRatedA" ? "text" : "decimal"}
                isValidForAutoAdvance={isValid}
                value={value}
                onFocus={field === "iA" ? () => setFocusedCurrentRowId(row.id) : undefined}
                onBlur={field === "iA" ? () => setFocusedCurrentRowId((current) => current === row.id ? null : current) : undefined}
                onChange={(event) => editInputRow(props, row.id, field === "pW" ? (settings.mode === "dc" ? { pDcOverrideW: event.target.value || undefined } : { pAcW: event.target.value }) : { [field]: event.target.value }, `Annex B.2.5：第 ${rowIndex + 1} 行 ${field}`)}
                onPaste={(event) => pasteBlock(event, rowIndex, columnIndex)}
              />;
              return <td key={field}>{cell}</td>;
            })}
            <td className="input-test-calculated">{result.vaExact || "—"}</td>
            <td>{settings.mode === "dc" ? "--" : verdict(result.vaPowerVerdict)}</td>
            <td className="input-test-calculated" aria-label={`第 ${rowIndex + 1} 行 P (W) shift`}>{result.powerShiftDisplay}</td>
            <td aria-label={`第 ${rowIndex + 1} 行 VA > P (W) shift：${result.shiftVaVerdict === "FAIL" ? "P shift 大於 VA" : result.shiftVaVerdict === "PASS" ? "P shift 未超過 VA" : "未判定"}`}>{settings.mode === "dc" ? "--" : verdict(result.shiftVaVerdict)}</td>
            <td><SequentialInput className="numeric-input" aria-label={`第 ${rowIndex + 1} 行 Rated Output (W)`} aria-invalid={Boolean(ratedOutputW.trim() && !isValidInputTestRatedOutput(ratedOutputW))} inputMode="text" isValidForAutoAdvance={isValidInputTestRatedOutput} value={ratedOutputW} onChange={(event) => editInputRow(props, row.id, { ratedOutputW: event.target.value }, `Annex B.2.5：第 ${rowIndex + 1} 行 Rated Output`)} onPaste={(event) => pasteBlock(event, rowIndex, 5)} /></td>
            <td>{verdict(result.powerRatedVerdict)}</td>
            <td className="input-test-action"><Button type="button" className="icon-button danger" aria-label={`刪除第 ${rowIndex + 1} 行`} onClick={() => deleteInputRow(props, row)}><Trash2 size={14} /></Button></td>
          </tr>;
        })}</tbody>
      </table>
    </SequentialInputGroup></div>
    {failedRows.length > 0 && <div className="input-test-fail-notice" role="alert">{failedRows.map(({ row, rated }) => <p key={row.id}>第 {row.sequence} 行 FAIL：I = {row.inputTest?.iA} A，大於 1.1 × I rated = {calculateApparentPower("1.1", rated).exactVa} A。</p>)}</div>}
    <div className="input-test-add-row"><Button type="button" className="button-ghost" onClick={() => addInputRow(props)}><Plus size={15} />新增一列</Button></div>
    <p className="precision-note">I (A) 先依顯示值判定；若任一列超過 1.1 × I rated，整欄改顯示原始值並重判，最終 FAIL 列標紅。VA 使用目前顯示值的等效 A 計算；P (W) shift 依顯示值換算回 W 後比較。此為驗算示範，不可用於合規判定。</p>
  </div>;
}

export function InputTestResults(props: TemplateEditorProps) {
  useInitializeInputTest(props);
  const { group } = props;
  const settings = group.inputTestSettings ?? defaultInputTestSettings();
  const powerSource = inputTestResultPowerSource(group.rows, settings);
  const currentColumnMode = inputTestCurrentColumnMode(group.rows, settings);
  const currentColumnFailed = group.rows.some((row, index) => {
    const data = row.inputTest ?? emptyInputTestData();
    const result = data.result?.ruleVersion === INPUT_TEST_RULE_VERSION ? data.result : calculateInputTestResult({ ...data, iRatedA: effectiveInputTestRatedCurrent(group.rows, index, settings) }, settings, undefined, currentColumnMode);
    return result.currentVerdict === "FAIL";
  });

  function changeResultField(run: MeasurementGroup, row: MeasurementRow, patch: Partial<InputTestRowData>, detail: string) {
    editInputRow(props, row.id, patch, detail, run.id);
  }

  function pasteConditions(event: ClipboardEvent<HTMLInputElement>, run: MeasurementGroup, rowIndex: number) {
    const grid = readInputTestClipboard(event.clipboardData.getData("text/plain"), event.clipboardData.getData("text/html"));
    if (!grid) return;
    event.preventDefault();
    updateRun(props, (current) => ({ ...current, rows: pasteInputTestConditions(current.rows, rowIndex, grid, current.inputTestSettings ?? defaultInputTestSettings()) }), "measurement.rows-pasted", `Annex B.2.5：貼上 Condition/status ${grid.length} 行`, run.id);
  }

  return <div className="input-test-results">
    <div className="input-test-results-header">
      <div className="table-title"><div><h2>計算結果</h2><p>Annex B.2.5 Input test (驗算) · {group.name}</p></div><Badge tone="warning">demo／不可用於合規判定</Badge></div>
      <div className="input-test-fuse-controls">
        <strong>目前設定：{group.name}</strong>
        <label><input type="checkbox" checked={settings.considerFuse} onChange={(event) => changeSettings(props, { considerFuse: event.target.checked }, "切換 Fuse 欄位")} />考量 Fuse No &amp; I fuse (A) 欄位</label>
        <label>Fuse No: <SequentialInput autoAdvance={false} aria-label="共用 Fuse No" value={settings.commonFuseNo} disabled={!settings.considerFuse} onChange={(event) => changeSettings(props, { commonFuseNo: event.target.value }, "更新共用 Fuse No")} /></label>
      </div>
    </div>
    <p className="clearance-paste-hint">Condition/status 可從 Word 複製整欄，點選起始行後貼上；超出現有行數會自動新增。</p>
    <div className="input-test-results-wrap"><SequentialInputGroup>
      <table className="input-test-results-table">
        <colgroup><col className="input-test-result-u" /><col className="input-test-result-hz" /><col className="input-test-result-i" /><col className="input-test-result-rated-i" /><col className="input-test-result-p" /><col className="input-test-result-rated-p" /><col className="input-test-result-fuse" /><col className="input-test-result-ifuse" /><col className="input-test-result-condition" /><col className="input-test-result-action" /></colgroup>
        <thead><tr className="input-test-result-title"><td>B.2.5</td><td colSpan={8}>TABLE: Input test</td><td className="input-test-action" /></tr><tr><th>U (V)</th><th>Hz</th><th>I (A)</th><th>I rated (A)</th><th>P (W)</th><th>P rated (W)</th><th>Fuse No</th><th>I fuse (A)</th><th>Condition/status</th><th className="input-test-action" /></tr></thead>
        <tbody>
            {group.rows.map((row, index) => {
              const data = row.inputTest ?? emptyInputTestData();
              const iRatedA = effectiveInputTestRatedCurrent(group.rows, index, settings);
              const ratedOutputW = effectiveInputTestRatedOutput(group.rows, index, settings);
              const result = data.result?.ruleVersion === INPUT_TEST_RULE_VERSION ? data.result : calculateInputTestResult({ ...data, iRatedA, ratedOutputW }, settings, undefined, currentColumnMode);
              const fuseNo = inputTestFuseNo(data, settings);
              const rowLabel = `${group.name} 第 ${index + 1} 行`;
              return <tr key={row.id}>
                <td>{data.uV}</td>
                <td>{effectiveInputTestHz(group.rows, index, settings)}</td>
                <td className={currentColumnFailed ? "input-test-result-current-fail" : undefined}>{currentColumnFailed ? "FAIL" : result.currentDisplay ?? data.iA}</td><td>{iRatedA}</td><td className={powerSource.bothFailed ? "input-test-result-power-fail" : undefined} aria-label={`${rowLabel} P (W)`}>{powerSource.bothFailed ? "數據不合理" : powerSource.source === "shift" ? result.powerShiftDisplay : powerSource.source === "raw" ? result.effectivePowerW : ""}</td><td><SequentialInput aria-label={`${rowLabel} P rated (W)`} value={data.pRatedW ?? "--"} inputMode="decimal" aria-invalid={Boolean(data.pRatedW?.trim() && data.pRatedW !== "--" && !isValidInputTestNumber(data.pRatedW))} isValidForAutoAdvance={isValidInputTestNumber} onFocus={(event) => { if (data.pRatedW === undefined) event.currentTarget.select(); }} onChange={(event) => changeResultField(group, row, { pRatedW: event.target.value }, `${rowLabel} P rated (W)`)} /></td>
                <td>{!settings.considerFuse ? "--" : !data.uV.trim() ? "" : <SequentialInput aria-label={`${rowLabel} Fuse No`} value={fuseNo} onChange={(event) => changeResultField(group, row, { fuseNoOverride: event.target.value }, `${rowLabel} Fuse No`)} />}</td>
                <td>{!settings.considerFuse ? "--" : <SequentialInput aria-label={`${rowLabel} I fuse (A)`} value={inputTestIFuse(data, settings, result.currentDisplay ?? data.iA)} inputMode="decimal" aria-invalid={Boolean(data.iFuseOverrideA?.trim() && !isValidInputTestNumber(data.iFuseOverrideA))} isValidForAutoAdvance={isValidInputTestNumber} onChange={(event) => changeResultField(group, row, { iFuseOverrideA: event.target.value }, `${rowLabel} I fuse`)} />}</td>
                <td><SequentialInput aria-label={`${rowLabel} Condition/status`} value={data.conditionStatus} onChange={(event) => changeResultField(group, row, { conditionStatus: event.target.value }, `${rowLabel} Condition/status`)} onPaste={(event) => pasteConditions(event, group, index)} /></td>
                <td className="input-test-action"><Button type="button" className="icon-button danger" aria-label={`刪除 ${rowLabel}`} onClick={() => deleteInputRow(props, row, group.id)}><Trash2 size={14} /></Button></td>
              </tr>;
            })}
        </tbody>
      </table>
    </SequentialInputGroup></div>
    <div className="input-test-add-row"><Button type="button" className="button-ghost" title={`新增至 ${group.name}`} onClick={() => addInputRow(props)}><Plus size={15} />新增一列</Button></div>
  </div>;
}
