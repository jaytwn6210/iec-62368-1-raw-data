import { uid, type MeasurementRow } from "../../domain/model";

export const CLEARANCE_COLUMNS = [
  { key: "clearanceLocation", label: "Clearance (cl) and creepage distance (cr) at/of/between:" },
  { key: "clearanceUpV", label: "Up (V)" },
  { key: "clearanceUrmsV", label: "U r.m.s. (V)" },
  { key: "clearanceFrequencyKhz", label: "Frequency (kHz)" },
  { key: "clearanceRequiredClMm", label: "Required cl (mm)" },
  { key: "clearanceClMm", label: "cl (mm)" },
  { key: "clearanceRequiredCrMm", label: "Required cr (mm)" },
  { key: "clearanceCrMm", label: "cr (mm)" },
] as const;

export type ClearanceField = (typeof CLEARANCE_COLUMNS)[number]["key"];

export function createClearanceRow(sequence: number): MeasurementRow {
  return { id: uid(), sequence, clearanceLocation: "", clearanceUpV: "", clearanceUrmsV: "", clearanceFrequencyKhz: "", clearanceRequiredClMm: "", clearanceClMm: "", clearanceRequiredCrMm: "", clearanceCrMm: "" };
}

export function createInitialClearanceRows(): MeasurementRow[] {
  return Array.from({ length: 28 }, (_, index) => createClearanceRow(index + 1));
}

function cleanCell(value: string): string {
  return value.replace(/[\u0007\u000b\u00a0]/g, " ").replace(/\s+/g, " ").trim();
}

function normalizeHeader(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function htmlTableGrid(html: string): string[][] | undefined {
  if (!/<table\b/i.test(html)) return undefined;
  const table = new DOMParser().parseFromString(html, "text/html").querySelector("table");
  if (!table) return undefined;
  const rows = Array.from(table.querySelectorAll("tr"), (tr) =>
    Array.from(tr.children)
      .filter((cell) => cell.matches("th, td"))
      .map((cell) => cleanCell(cell.textContent ?? "")),
  ).filter((row) => row.length);
  return rows.length ? rows : undefined;
}

export function readClearanceClipboard(plain: string, html: string, startColumn: number): string[][] | undefined {
  const cleanedPlain = plain.replace(/\u0007/g, "").replace(/[\u000b\u00a0]/g, " ").replace(/\r\n?|\n/g, "\n");
  const plainGrid = /[\t\n]/.test(cleanedPlain)
    ? cleanedPlain.split("\n").map((line) => {
      const cells = line.split("\t");
      if (line.endsWith("\t")) cells.pop();
      return cells.map(cleanCell);
    })
    : undefined;
  const grid = htmlTableGrid(html) ?? plainGrid;
  if (!grid) return undefined;
  while (grid.length && grid[grid.length - 1].every((cell) => !cell)) grid.pop();
  if (!grid.length) return undefined;
  const header = grid[0];
  if (header.every((cell, offset) => cell && normalizeHeader(cell) === normalizeHeader(CLEARANCE_COLUMNS[startColumn + offset]?.label ?? ""))) grid.shift();
  return grid.length ? grid : undefined;
}

export function pasteClearanceCells(rows: MeasurementRow[], startRow: number, startColumn: number, grid: string[][]): MeasurementRow[] {
  const next = [...rows];
  grid.forEach((cells, rowOffset) => {
    const target = startRow + rowOffset;
    while (next.length <= target) next.push(createClearanceRow(next.length + 1));
    const patch: Partial<MeasurementRow> = {};
    cells.forEach((value, columnOffset) => {
      const column = CLEARANCE_COLUMNS[startColumn + columnOffset];
      if (column) patch[column.key] = value;
    });
    next[target] = { ...next[target], ...patch };
  });
  return next;
}
