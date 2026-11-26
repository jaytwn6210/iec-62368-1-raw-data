// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { createInitialClearanceRows, pasteClearanceCells, readClearanceClipboard } from "./table-data";

describe("clearance table Word paste", () => {
  it("starts with 28 blank rows matching the supplied table", () => {
    const rows = createInitialClearanceRows();
    expect(rows).toHaveLength(28);
    expect(rows.map((row) => row.sequence)).toEqual(Array.from({ length: 28 }, (_, index) => index + 1));
  });

  it("pastes a Word column downward without changing neighboring cells", () => {
    const grid = readClearanceClipboard("Up (V)\t\u0007\r\n120\t\u0007\r\n240\t\u0007\r\n", "", 1);
    expect(grid).toEqual([["120"], ["240"]]);
    const rows = createInitialClearanceRows();
    rows[0].clearanceLocation = "Primary to chassis";
    const next = pasteClearanceCells(rows, 0, 1, grid!);
    expect(next[0].clearanceUpV).toBe("120");
    expect(next[1].clearanceUpV).toBe("240");
    expect(next[0].clearanceLocation).toBe("Primary to chassis");
    expect(rows[0].clearanceUpV).toBe("");
  });

  it("reads Word HTML cells, skips the header, and expands beyond the last row", () => {
    const html = `<table><tr><th>Required cl (mm)</th><th>cl (mm)</th></tr><tr><td>1.2</td><td>1.5</td></tr><tr><td>2.0</td><td>2.4</td></tr></table>`;
    const grid = readClearanceClipboard("", html, 4);
    expect(grid).toEqual([["1.2", "1.5"], ["2.0", "2.4"]]);
    const next = pasteClearanceCells(createInitialClearanceRows(), 27, 4, grid!);
    expect(next).toHaveLength(29);
    expect(next[27].clearanceRequiredClMm).toBe("1.2");
    expect(next[28].clearanceClMm).toBe("2.4");
    expect(next[28].sequence).toBe(29);
  });

  it("keeps a native single-cell paste and ignores cells beyond the eighth column", () => {
    expect(readClearanceClipboard("120", "", 1)).toBeUndefined();
    const next = pasteClearanceCells(createInitialClearanceRows(), 0, 7, [["0.8", "ignored"]]);
    expect(next[0].clearanceCrMm).toBe("0.8");
    expect(Object.values(next[0])).not.toContain("ignored");
  });
});
