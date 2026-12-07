import { describe, expect, it } from "vitest";
import { calculateApparentPower, classifyPowerSourceVa, createInitialPowerSourceRows, createPowerSourceRow, createPowerSourceTable, findMaximumPowerSourceRow, powerSourceTimeSeconds, recalculatePowerSourceRow, trimOldBlankPowerSourceRows } from "./calculations";

describe("power source circuit calculations", () => {
  it("multiplies Volts by Load while preserving full precision", () => {
    expect(calculateApparentPower("12.345", "1.2")).toEqual({ exactVa: "14.814", displayVa: "14.82", valid: true });
    expect(calculateApparentPower("10", "2")).toEqual({ exactVa: "20", displayVa: "20.00", valid: true });
  });

  it("rounds any non-zero third decimal away from zero", () => {
    expect(calculateApparentPower("1.001", "1").displayVa).toBe("1.01");
    expect(calculateApparentPower("-1.001", "1").displayVa).toBe("-1.01");
    expect(calculateApparentPower("1.230", "1").displayVa).toBe("1.23");
  });

  it("does not calculate incomplete or invalid values", () => {
    expect(calculateApparentPower("", "1").valid).toBe(false);
    expect(calculateApparentPower("invalid", "1").valid).toBe(false);
  });

  it("selects the maximum valid VA at full precision", () => {
    const rows = [
      { id: "invalid", sequence: 1, voltsV: "bad", loadA: "1" },
      { id: "first", sequence: 2, voltsV: "15", loadA: "1" },
      { id: "maximum", sequence: 3, voltsV: "15.0001", loadA: "1" },
      { id: "negative", sequence: 4, voltsV: "-20", loadA: "1" },
    ];
    expect(findMaximumPowerSourceRow(rows)).toMatchObject({ row: { id: "maximum" }, exactVa: "15.0001", displayVa: "15.01" });
    expect(findMaximumPowerSourceRow([{ id: "empty", sequence: 1, voltsV: "", loadA: "" }])).toBeUndefined();
  });

  it("uses the user-provided 15 and 100 VA boundaries without display rounding", () => {
    expect(powerSourceTimeSeconds("15")).toBe(3);
    expect(powerSourceTimeSeconds("15.0001")).toBe(5);
    expect(classifyPowerSourceVa("15")).toBe("PS1");
    expect(classifyPowerSourceVa("15.0001")).toBe("PS2");
    expect(classifyPowerSourceVa("100")).toBe("PS2");
    expect(classifyPowerSourceVa("100.0001")).toBe("PS3");
  });

  it("creates five empty rows and stores the exact result", () => {
    const rows = createInitialPowerSourceRows();
    expect(rows).toHaveLength(5);
    expect(rows.map((row) => row.sequence)).toEqual([1, 2, 3, 4, 5]);
    expect(recalculatePowerSourceRow({ ...rows[0], voltsV: "2.555", loadA: "3" }).apparentPowerVa).toBe("7.665");
  });

  it("creates an independent Source table with default content", () => {
    const first = createPowerSourceTable();
    const second = createPowerSourceTable();
    expect(first.description).toBe("Normal / ??? short");
    expect(first.rows).toHaveLength(5);
    expect(second.id).not.toBe(first.id);
    expect(second.rows[0].id).not.toBe(first.rows[0].id);
  });

  it("trims only untouched row six from the old template", () => {
    const oldRows = Array.from({ length: 6 }, (_, index) => createPowerSourceRow(index + 1));
    expect(trimOldBlankPowerSourceRows(oldRows)).toHaveLength(5);
    expect(trimOldBlankPowerSourceRows(oldRows)[0]).toBe(oldRows[0]);
    const filledFifth = [...oldRows];
    filledFifth[4] = { ...filledFifth[4], voltsV: "5" };
    expect(trimOldBlankPowerSourceRows(filledFifth)).toHaveLength(5);
    expect(trimOldBlankPowerSourceRows(filledFifth)[4]).toBe(filledFifth[4]);
    const populated = [...oldRows];
    populated[5] = { ...populated[5], voltsV: "12" };
    expect(trimOldBlankPowerSourceRows(populated)).toHaveLength(6);
    expect(trimOldBlankPowerSourceRows([...oldRows, createPowerSourceRow(7)])).toHaveLength(7);
  });
});
