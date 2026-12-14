import { uid, type InputTestResult, type InputTestRowData, type InputTestSettings, type MeasurementRow } from "../../domain/model";
import { calculateApparentPower, compareDecimalValues } from "../power-source-circuit/calculations";

export const INPUT_TEST_DEFAULT_ROWS = 8;
export const INPUT_TEST_RULE_VERSION = "annex-b25-verification-demo-v4" as const;
const ATX_VOLTAGES_PER_CONDITION = [90, 90, 100, 100, 240, 240, 264, 264];
export const ATX_INPUT_VOLTAGES = Array.from({ length: 3 }, () => ATX_VOLTAGES_PER_CONDITION.map(String)).flat();

const LEGACY_ATX_254_INDICES = new Set([6, 7, 16, 17, 26, 27]);

export function emptyInputTestData(): InputTestRowData {
  return { uV: "", iA: "", iRatedA: "", pAcW: "", ratedOutputW: "", hz: "", conditionStatus: "" };
}

export function defaultInputTestSettings(): InputTestSettings {
  return { inputCategory: "other", mode: "ac", atxRatedInputCurrentA: "", atxRatedOutputW: "", considerFuse: false, commonFuseNo: "" };
}

export function inheritInputTestFuseDefaults(settings: InputTestSettings, firstRunSettings?: InputTestSettings): InputTestSettings {
  if (settings.fuseDefaultsInitialized) return settings;
  if (settings.considerFuse || settings.commonFuseNo.trim()) return { ...settings, fuseDefaultsInitialized: true };
  return {
    ...settings,
    considerFuse: firstRunSettings?.considerFuse ?? false,
    commonFuseNo: firstRunSettings?.commonFuseNo ?? "",
    fuseDefaultsInitialized: true,
  };
}

export function createInputTestRow(sequence: number): MeasurementRow {
  return { id: uid(), sequence, inputTest: emptyInputTestData() };
}

export function createInitialInputTestRows(): MeasurementRow[] {
  return Array.from({ length: INPUT_TEST_DEFAULT_ROWS }, (_, index) => createInputTestRow(index + 1));
}

export function applyAtxInputTestTemplate(rows: MeasurementRow[], settings: InputTestSettings): MeasurementRow[] {
  const retainedRows = settings.atxTemplateVersion === 2 || rows.length < 30 ? rows : rows.filter((row, index) => !(LEGACY_ATX_254_INDICES.has(index) && row.inputTest?.uV.trim() === "254"));
  const next = Array.from({ length: Math.max(ATX_INPUT_VOLTAGES.length, retainedRows.length) }, (_, index) => {
    const row = retainedRows[index] ?? createInputTestRow(index + 1);
    const data = row.inputTest ?? emptyInputTestData();
    const conditionIndex = Math.floor(index / ATX_VOLTAGES_PER_CONDITION.length);
    const conditionStatus = index < ATX_INPUT_VOLTAGES.length ? index % ATX_VOLTAGES_PER_CONDITION.length === 0 ? `Load condition ${"ABC"[conditionIndex]}` : "ditto" : "";
    return { ...row, sequence: index + 1, inputTest: { ...data, uV: data.uV || ATX_INPUT_VOLTAGES[index] || "", conditionStatus: data.conditionStatus || conditionStatus } };
  });
  return recalculateInputTestRows(next, settings);
}

export function isValidInputTestNumber(value: string, positive = false): boolean {
  const text = value.trim();
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return false;
  return compareDecimalValues(text, "0") >= (positive ? 1 : 0);
}

export function isValidInputTestRatedCurrent(value: string): boolean {
  return value.trim() === "--" || isValidInputTestNumber(value, true);
}

export function isValidInputTestRatedOutput(value: string): boolean {
  return value.trim() === "--" || isValidInputTestNumber(value);
}

export function parseAtxRatedCurrent(value: string): { at100A: string; at240A: string } | undefined {
  const text = value.trim();
  if (isValidInputTestNumber(text, true)) return { at100A: text, at240A: text };
  const match = text.match(/^((?:\d+(?:\.\d*)?|\.\d+))\s*(?:-|–|—|－|~|～|至|to)\s*((?:\d+(?:\.\d*)?|\.\d+))$/i);
  if (!match || !isValidInputTestNumber(match[1], true) || !isValidInputTestNumber(match[2], true)) return undefined;
  return { at100A: match[1], at240A: match[2] };
}

export function parseAtxFrequency(value: string): [string] | [string, string] | undefined {
  const text = value.trim();
  if (isValidInputTestNumber(text, true)) return [text];
  const match = text.match(/^((?:\d+(?:\.\d*)?|\.\d+))\s*(?:-|–|—|－|~|～|至|to)\s*((?:\d+(?:\.\d*)?|\.\d+))$/i);
  if (!match || !isValidInputTestNumber(match[1], true) || !isValidInputTestNumber(match[2], true)) return undefined;
  return [match[1], match[2]];
}

export function effectiveInputTestHz(rows: MeasurementRow[], index: number, settings: InputTestSettings): string {
  if (settings.mode === "dc") return "--";
  const own = rows[index]?.inputTest?.hz ?? "";
  if (own || settings.inputCategory !== "atx") return own;
  const frequencies = parseAtxFrequency(settings.atxFrequencyHz ?? "");
  return frequencies?.[index % frequencies.length] ?? "";
}

function atxRatedCurrentForVoltage(voltage: string, ratedCurrent: string): string {
  const parsed = parseAtxRatedCurrent(ratedCurrent);
  if (!parsed) return "";
  if (!isValidInputTestNumber(voltage)) return "--";
  if (compareDecimalValues(voltage, "100") === 0) return parsed.at100A;
  if (compareDecimalValues(voltage, "240") === 0) return parsed.at240A;
  return "--";
}

export function effectiveInputTestPower(data: InputTestRowData, settings: InputTestSettings, currentA = data.iA): string {
  if (settings.mode === "ac") return data.pAcW;
  if (data.pDcOverrideW !== undefined) return data.pDcOverrideW;
  return calculateInputTestVa(data, currentA);
}

export function calculateInputTestVa(data: InputTestRowData, currentA = data.iA): string {
  if (!isValidInputTestNumber(data.uV) || !isValidInputTestNumber(currentA)) return "";
  return calculateApparentPower(data.uV, currentA).exactVa;
}

/** Display current without changing the saved source string. The equivalent is always in A. */
export function inputTestCurrentDisplay(raw: string): { display: string; equivalentA: string } | undefined {
  if (!isValidInputTestNumber(raw)) return undefined;
  if (compareDecimalValues(raw, "0") === 0) return { display: "0", equivalentA: "0" };
  if (compareDecimalValues(raw, "1") < 0) {
    return { display: `${calculateApparentPower(raw, "1000").exactVa} mA`, equivalentA: calculateApparentPower(raw, "1").exactVa };
  }
  const [whole, fraction = ""] = raw.trim().split(".");
  const denominator = 10n ** BigInt(fraction.length);
  const numerator = BigInt(`${whole || "0"}${fraction}`);
  const places = compareDecimalValues(raw, "10") >= 0 ? 1 : 2;
  const scale = 10n ** BigInt(places);
  const rounded = (numerator * scale + denominator - 1n) / denominator;
  const fractionPart = (rounded % scale).toString().padStart(places, "0").replace(/0+$/, "");
  const display = `${rounded / scale}${fractionPart ? `.${fractionPart}` : ""}`;
  return { display, equivalentA: display };
}

export type InputTestCurrentColumnMode = "formatted" | "raw";

function currentExceedsRated(currentA: string, ratedA: string): boolean {
  return isValidInputTestNumber(currentA) && isValidInputTestNumber(ratedA, true)
    && compareDecimalValues(currentA, calculateApparentPower("1.1", ratedA).exactVa) > 0;
}

/** A first-stage failure switches the entire run to raw-current display and comparison. */
export function inputTestCurrentColumnMode(rows: MeasurementRow[], settings: InputTestSettings): InputTestCurrentColumnMode {
  return rows.some((row, index) => {
    const data = row.inputTest ?? emptyInputTestData();
    return currentExceedsRated(inputTestCurrentDisplay(data.iA)?.equivalentA ?? "", effectiveInputTestRatedCurrent(rows, index, settings));
  }) ? "raw" : "formatted";
}

/** Round upward in the displayed unit, then return the same value converted back to watts. */
export function inputTestPowerShift(raw: string): { display: string; equivalentW: string } | undefined {
  if (!isValidInputTestNumber(raw)) return undefined;
  const [whole, fraction = ""] = raw.trim().split(".");
  const denominator = 10n ** BigInt(fraction.length);
  const numerator = BigInt(`${whole || "0"}${fraction}`);
  if (numerator === 0n) return { display: "0", equivalentW: "0" };
  const kilowatts = numerator >= 1000n * denominator;
  const unitDenominator = denominator * (kilowatts ? 1000n : 1n);
  const places = numerator >= 100n * unitDenominator ? 0 : numerator >= 10n * unitDenominator ? 1 : 2;
  const scale = 10n ** BigInt(places);
  const rounded = (numerator * scale + unitDenominator - 1n) / unitDenominator;
  if (!kilowatts && rounded >= 1000n * scale) return { display: "1 kW", equivalentW: "1000" };
  const wholePart = rounded / scale;
  const fractionPart = places ? (rounded % scale).toString().padStart(places, "0").replace(/0+$/, "") : "";
  const number = fractionPart ? `${wholePart}.${fractionPart}` : wholePart.toString();
  return { display: kilowatts ? `${number} kW` : number, equivalentW: kilowatts ? (rounded * 1000n / scale).toString() : number };
}

export function calculateInputTestResult(data: InputTestRowData, settings: InputTestSettings, generatedAt = new Date().toISOString(), currentColumnMode: InputTestCurrentColumnMode = "formatted"): InputTestResult {
  const formattedCurrent = inputTestCurrentDisplay(data.iA);
  const currentA = currentColumnMode === "raw" ? data.iA : formattedCurrent?.equivalentA ?? data.iA;
  const vaExact = calculateInputTestVa(data, currentA);
  const effectivePowerW = effectiveInputTestPower(data, settings, currentA);
  const powerShift = inputTestPowerShift(effectivePowerW);
  const currentValid = isValidInputTestNumber(currentA) && isValidInputTestNumber(data.iRatedA, true);
  const powerValid = isValidInputTestNumber(effectivePowerW);
  const ratedOutputValid = isValidInputTestNumber(data.ratedOutputW);
  const currentLimit = currentValid ? calculateApparentPower("1.1", data.iRatedA).exactVa : "";
  return {
    ruleVersion: INPUT_TEST_RULE_VERSION,
    generatedAt,
    inputSnapshot: {
      mode: settings.mode, uV: data.uV, iA: data.iA, iRatedA: data.iRatedA, currentColumnMode,
      pAcW: data.pAcW, pDcOverrideW: data.pDcOverrideW, ratedOutputW: data.ratedOutputW,
    },
    vaExact,
    effectivePowerW,
    powerShiftDisplay: powerShift?.display ?? "",
    powerShiftEquivalentW: powerShift?.equivalentW ?? "",
    shiftVaVerdict: settings.mode === "ac" && vaExact && powerShift ? (compareDecimalValues(powerShift.equivalentW, vaExact) > 0 ? "FAIL" : "PASS") : undefined,
    currentDisplay: currentColumnMode === "raw" ? data.iA : formattedCurrent?.display ?? data.iA,
    currentEquivalentA: isValidInputTestNumber(currentA) ? currentA : "",
    currentVerdict: currentValid ? (compareDecimalValues(currentA, currentLimit) > 0 ? "FAIL" : "PASS") : undefined,
    vaPowerVerdict: settings.mode === "ac" && vaExact && powerValid ? (compareDecimalValues(vaExact, effectivePowerW) > 0 ? "PASS" : "FAIL") : undefined,
    powerRatedVerdict: powerValid && ratedOutputValid ? (compareDecimalValues(effectivePowerW, data.ratedOutputW) > 0 ? "PASS" : "FAIL") : undefined,
  };
}

export function effectiveInputTestRatedCurrent(rows: MeasurementRow[], index: number, settings: InputTestSettings): string {
  const own = rows[index]?.inputTest?.iRatedA ?? "";
  return own || (settings.inputCategory === "atx" ? atxRatedCurrentForVoltage(rows[index]?.inputTest?.uV ?? "", settings.atxRatedInputCurrentA ?? "") : "");
}

export function effectiveInputTestRatedOutput(rows: MeasurementRow[], index: number, settings: InputTestSettings): string {
  const own = rows[index]?.inputTest?.ratedOutputW ?? "";
  if (settings.inputCategory === "atx") return own || settings.atxRatedOutputW || "";
  return index === 0 || own !== "" ? own : rows[0]?.inputTest?.ratedOutputW ?? "";
}

export function recalculateInputTestRow(row: MeasurementRow, settings: InputTestSettings, inheritedRatedOutputW = "", currentColumnMode: InputTestCurrentColumnMode = "formatted"): MeasurementRow {
  const data = row.inputTest ?? emptyInputTestData();
  const effective = {
    ...data,
    iRatedA: data.iRatedA || (settings.inputCategory === "atx" ? atxRatedCurrentForVoltage(data.uV, settings.atxRatedInputCurrentA ?? "") : ""),
    ratedOutputW: data.ratedOutputW || (settings.inputCategory === "atx" ? settings.atxRatedOutputW ?? "" : inheritedRatedOutputW),
  };
  return { ...row, inputTest: { ...data, result: calculateInputTestResult(effective, settings, undefined, currentColumnMode) } };
}

export function recalculateInputTestRows(rows: MeasurementRow[], settings: InputTestSettings): MeasurementRow[] {
  const mode = inputTestCurrentColumnMode(rows, settings);
  return rows.map((row, index) => recalculateInputTestRow(row, settings, index === 0 ? "" : rows[0]?.inputTest?.ratedOutputW, mode));
}

export function inputTestResultPowerSource(rows: MeasurementRow[], settings: InputTestSettings): { source: "shift" | "raw" | "none"; bothFailed: boolean } {
  if (settings.mode === "dc") return { source: "shift", bothFailed: false };
  const results = rows.flatMap((row, index) => {
    const data = row.inputTest ?? emptyInputTestData();
    const result = data.result?.ruleVersion === INPUT_TEST_RULE_VERSION ? data.result : calculateInputTestResult({
      ...data,
      iRatedA: effectiveInputTestRatedCurrent(rows, index, settings),
      ratedOutputW: effectiveInputTestRatedOutput(rows, index, settings),
    }, settings);
    // Only rows with an applicable comparison take part in the whole-column choice.
    // Empty templates and rows such as "194 Vdc" in an AC run have no verdict.
    return result.shiftVaVerdict || result.vaPowerVerdict ? [result] : [];
  });
  if (results.length > 0 && results.every((result) => result.shiftVaVerdict === "PASS")) return { source: "shift", bothFailed: false };
  if (results.length > 0 && results.every((result) => result.vaPowerVerdict === "PASS")) return { source: "raw", bothFailed: false };
  return { source: "none", bothFailed: results.some((result) => result.shiftVaVerdict === "FAIL") && results.some((result) => result.vaPowerVerdict === "FAIL") };
}

export function inputTestFuseNo(data: InputTestRowData, settings: InputTestSettings): string {
  if (!settings.considerFuse) return "--";
  if (!data.uV.trim()) return "";
  return data.fuseNoOverride ?? settings.commonFuseNo;
}

export function inputTestIFuse(data: InputTestRowData, settings: InputTestSettings, currentDisplay = data.result?.currentDisplay ?? data.iA): string {
  if (!settings.considerFuse) return "--";
  // Keep an explicit per-row override, otherwise mirror the displayed measured current.
  return data.iFuseOverrideA ?? currentDisplay;
}

const EDITABLE_COLUMNS = ["uV", "hz", "iA", "iRatedA", "pW", "ratedOutputW"] as const;
export type InputTestEditableColumn = (typeof EDITABLE_COLUMNS)[number];

function cleanCell(value: string): string {
  return value.replace(/[\u0007\u000b\u00a0]/g, " ").replace(/\s+/g, " ").trim();
}

export function readInputTestClipboard(plain: string, html: string): string[][] | undefined {
  let grid: string[][] | undefined;
  if (/<table\b/i.test(html) && typeof DOMParser !== "undefined") {
    const table = new DOMParser().parseFromString(html, "text/html").querySelector("table");
    if (table) grid = Array.from(table.querySelectorAll("tr"), (tr) => Array.from(tr.children).filter((cell) => cell.matches("th,td")).map((cell) => cleanCell(cell.textContent ?? ""))).filter((row) => row.length);
  }
  if (!grid) {
    const normalized = plain.replace(/\u0007/g, "").replace(/[\u000b\u00a0]/g, " ").replace(/\r\n?|\n/g, "\n");
    if (!/[\t\n]/.test(normalized)) return undefined;
    grid = normalized.split("\n").map((line) => {
      const values = line.split("\t");
      if (line.endsWith("\t")) values.pop();
      return values.map(cleanCell);
    });
  }
  while (grid.length && grid[grid.length - 1].every((cell) => !cell)) grid.pop();
  const first = grid[0]?.[0]?.toLowerCase().replace(/[^a-z]/g, "") ?? "";
  if (grid.length > 1 && ["uv", "hz", "ia", "irateda", "pw", "ratedoutputw"].includes(first)) grid.shift();
  return grid.length ? grid : undefined;
}

export function pasteInputTestCells(rows: MeasurementRow[], startRow: number, startColumn: number, grid: string[][], settings: InputTestSettings): MeasurementRow[] {
  const next = [...rows];
  grid.forEach((cells, rowOffset) => {
    const target = startRow + rowOffset;
    while (next.length <= target) next.push(createInputTestRow(next.length + 1));
    const data = { ...(next[target].inputTest ?? emptyInputTestData()) };
    const shiftedFullTable = cells.length >= 11;
    const fullTable = cells.length >= 9;
    const legacyFullTable = cells.length >= 7 && !fullTable;
    const physicalStart = legacyFullTable ? [0, 0, 1, 2, 3, 6][startColumn] : shiftedFullTable ? [0, 1, 2, 3, 4, 9][startColumn] : [0, 1, 2, 3, 4, 7][startColumn];
    cells.forEach((value, columnOffset) => {
      const column = shiftedFullTable ? [0, 1, 2, 3, 4, -1, -1, -1, -1, 5, -1][physicalStart + columnOffset]
        : fullTable ? [0, 1, 2, 3, 4, -1, -1, 5, -1][physicalStart + columnOffset]
        : legacyFullTable ? [0, 2, 3, 4, -1, -1, 5, -1][physicalStart + columnOffset]
        : startColumn + columnOffset;
      const field = EDITABLE_COLUMNS[column];
      if (!field) return;
      if (field === "hz" && settings.mode === "dc") return;
      if (field === "pW") {
        if (settings.mode === "dc") data.pDcOverrideW = value || undefined;
        else data.pAcW = value;
      } else data[field] = value;
    });
    next[target] = { ...next[target], inputTest: data };
  });
  return recalculateInputTestRows(next, settings);
}

export function pasteInputTestConditions(rows: MeasurementRow[], startRow: number, grid: string[][], settings: InputTestSettings): MeasurementRow[] {
  const values = grid.map((cells) => cells.length >= 9 ? cells[8] : cells[0]);
  if (values[0]?.trim().toLowerCase() === "condition/status") values.shift();
  const next = [...rows];
  values.forEach((value, offset) => {
    const target = startRow + offset;
    while (next.length <= target) next.push(createInputTestRow(next.length + 1));
    next[target] = { ...next[target], inputTest: { ...(next[target].inputTest ?? emptyInputTestData()), conditionStatus: value ?? "" } };
  });
  return recalculateInputTestRows(next, settings);
}
