import { uid, type InputTestResult, type InputTestRowData, type InputTestSettings, type MeasurementRow } from "../../domain/model";
import { calculateApparentPower, compareDecimalValues } from "../power-source-circuit/calculations";

export const INPUT_TEST_DEFAULT_ROWS = 8;
export const INPUT_TEST_RULE_VERSION = "annex-b25-verification-demo-v1" as const;

export function emptyInputTestData(): InputTestRowData {
  return { uV: "", iA: "", iRatedA: "", pAcW: "", ratedOutputW: "", hz: "", conditionStatus: "" };
}

export function defaultInputTestSettings(): InputTestSettings {
  return { mode: "ac", considerFuse: false, commonFuseNo: "" };
}

export function createInputTestRow(sequence: number): MeasurementRow {
  return { id: uid(), sequence, inputTest: emptyInputTestData() };
}

export function createInitialInputTestRows(): MeasurementRow[] {
  return Array.from({ length: INPUT_TEST_DEFAULT_ROWS }, (_, index) => createInputTestRow(index + 1));
}

export function isValidInputTestNumber(value: string, positive = false): boolean {
  const text = value.trim();
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return false;
  return compareDecimalValues(text, "0") >= (positive ? 1 : 0);
}

export function isValidInputTestRatedCurrent(value: string): boolean {
  return value.trim() === "--" || isValidInputTestNumber(value, true);
}

export function effectiveInputTestPower(data: InputTestRowData, settings: InputTestSettings): string {
  if (settings.mode === "ac") return data.pAcW;
  if (data.pDcOverrideW !== undefined) return data.pDcOverrideW;
  return calculateInputTestVa(data);
}

export function calculateInputTestVa(data: InputTestRowData): string {
  if (!isValidInputTestNumber(data.uV) || !isValidInputTestNumber(data.iA)) return "";
  return calculateApparentPower(data.uV, data.iA).exactVa;
}

export function calculateInputTestResult(data: InputTestRowData, settings: InputTestSettings, generatedAt = new Date().toISOString()): InputTestResult {
  const vaExact = calculateInputTestVa(data);
  const effectivePowerW = effectiveInputTestPower(data, settings);
  const currentValid = isValidInputTestNumber(data.iA) && isValidInputTestNumber(data.iRatedA, true);
  const powerValid = isValidInputTestNumber(effectivePowerW);
  const ratedOutputValid = isValidInputTestNumber(data.ratedOutputW);
  const currentLimit = currentValid ? calculateApparentPower("1.1", data.iRatedA).exactVa : "";
  return {
    ruleVersion: INPUT_TEST_RULE_VERSION,
    generatedAt,
    inputSnapshot: {
      mode: settings.mode, uV: data.uV, iA: data.iA, iRatedA: data.iRatedA,
      pAcW: data.pAcW, pDcOverrideW: data.pDcOverrideW, ratedOutputW: data.ratedOutputW,
    },
    vaExact,
    effectivePowerW,
    currentVerdict: currentValid ? (compareDecimalValues(data.iA, currentLimit) > 0 ? "FAIL" : "PASS") : undefined,
    vaPowerVerdict: vaExact && powerValid ? (compareDecimalValues(vaExact, effectivePowerW) > 0 ? "PASS" : "FAIL") : undefined,
    powerRatedVerdict: powerValid && ratedOutputValid ? (compareDecimalValues(effectivePowerW, data.ratedOutputW) > 0 ? "PASS" : "FAIL") : undefined,
  };
}

export function effectiveInputTestRatedOutput(rows: MeasurementRow[], index: number): string {
  const own = rows[index]?.inputTest?.ratedOutputW ?? "";
  return index === 0 || own !== "" ? own : rows[0]?.inputTest?.ratedOutputW ?? "";
}

export function recalculateInputTestRow(row: MeasurementRow, settings: InputTestSettings, inheritedRatedOutputW = ""): MeasurementRow {
  const data = row.inputTest ?? emptyInputTestData();
  const effective = { ...data, ratedOutputW: data.ratedOutputW || inheritedRatedOutputW };
  return { ...row, inputTest: { ...data, result: calculateInputTestResult(effective, settings) } };
}

export function recalculateInputTestRows(rows: MeasurementRow[], settings: InputTestSettings): MeasurementRow[] {
  return rows.map((row, index) => recalculateInputTestRow(row, settings, index === 0 ? "" : rows[0]?.inputTest?.ratedOutputW));
}

export function inputTestFuseNo(data: InputTestRowData, settings: InputTestSettings): string {
  if (!settings.considerFuse) return "--";
  if (!data.uV.trim()) return "";
  return data.fuseNoOverride ?? settings.commonFuseNo;
}

export function inputTestIFuse(data: InputTestRowData, settings: InputTestSettings): string {
  if (!settings.considerFuse) return "--";
  const fuseNo = inputTestFuseNo(data, settings).trim();
  return data.iFuseOverrideA ?? (fuseNo && fuseNo !== "--" ? data.iA : "");
}

const EDITABLE_COLUMNS = ["uV", "iA", "iRatedA", "pW", "ratedOutputW"] as const;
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
  if (grid.length > 1 && ["uv", "ia", "irateda", "pw", "ratedoutputw"].includes(first)) grid.shift();
  return grid.length ? grid : undefined;
}

export function pasteInputTestCells(rows: MeasurementRow[], startRow: number, startColumn: number, grid: string[][], settings: InputTestSettings): MeasurementRow[] {
  const next = [...rows];
  grid.forEach((cells, rowOffset) => {
    const target = startRow + rowOffset;
    while (next.length <= target) next.push(createInputTestRow(next.length + 1));
    const data = { ...(next[target].inputTest ?? emptyInputTestData()) };
    const fullTable = cells.length >= 7;
    const physicalStart = [0, 1, 2, 3, 6][startColumn];
    cells.forEach((value, columnOffset) => {
      const column = fullTable ? [0, 1, 2, 3, -1, -1, 4, -1][physicalStart + columnOffset] : startColumn + columnOffset;
      const field = EDITABLE_COLUMNS[column];
      if (!field) return;
      if (field === "pW") {
        if (settings.mode === "dc") data.pDcOverrideW = value || undefined;
        else data.pAcW = value;
      } else data[field] = value;
    });
    next[target] = { ...next[target], inputTest: data };
  });
  return recalculateInputTestRows(next, settings);
}
