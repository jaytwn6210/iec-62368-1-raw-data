import { describe, expect, it } from "vitest";
import { calculateApparentPower, createInitialPowerSourceRows, createPowerSourceTable, recalculatePowerSourceRow } from "./calculations";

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

  it("creates six empty rows and stores the exact result", () => {
    const rows = createInitialPowerSourceRows();
    expect(rows).toHaveLength(6);
    expect(rows.map((row) => row.sequence)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(recalculatePowerSourceRow({ ...rows[0], voltsV: "2.555", loadA: "3" }).apparentPowerVa).toBe("7.665");
  });

  it("creates an independent Source table with default content", () => {
    const first = createPowerSourceTable();
    const second = createPowerSourceTable();
    expect(first.description).toBe("Normal / ??? short");
    expect(first.rows).toHaveLength(6);
    expect(second.id).not.toBe(first.id);
    expect(second.rows[0].id).not.toBe(first.rows[0].id);
  });
});
