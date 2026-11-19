import { describe, expect, it } from "vitest";
import { calculatePlugTorque, createInitialDirectPlugInLayoutRows, createInitialPlugTorqueRows } from "./calculations";

describe("plug torque calculations", () => {
  it("calculates displacement, moment and PASS without display rounding", () => {
    expect(calculatePlugTorque("10", "20")).toEqual({
      displacementM: "0.1",
      calculatedMomentNm: "0.175",
      verdict: "PASS",
      valid: true,
    });
  });

  it("returns FAIL when the full precision moment exceeds 0.25 Nm", () => {
    expect(calculatePlugTorque("0", "14.29")).toMatchObject({
      displacementM: "0.1429",
      calculatedMomentNm: "0.250075",
      verdict: "FAIL",
      valid: true,
    });
  });

  it("does not evaluate incomplete, non-numeric or reversed positions", () => {
    expect(calculatePlugTorque("", "20").valid).toBe(false);
    expect(calculatePlugTorque("abc", "20").valid).toBe(false);
    expect(calculatePlugTorque("20", "10").valid).toBe(false);
  });

  it("creates three default rows with EUT positions and blank A/B values", () => {
    const rows = createInitialPlugTorqueRows();
    expect(rows).toHaveLength(3);
    expect(rows.map((row) => row.eutPosition)).toEqual(["輸出朝下", "輸出朝上", "輸出朝右"]);
    expect(rows.every((row) => row.startPositionCm === "" && row.endPositionCm === "")).toBe(true);
  });

  it("creates UL layout rows without copying moment constants or results", () => {
    const rows = createInitialDirectPlugInLayoutRows();
    expect(rows).toHaveLength(15);
    expect(rows.slice(0, 3).map((row) => row.eutPosition)).toEqual(["輸出朝下", "輸出朝上", "輸出朝右"]);
    expect(rows.slice(3).every((row) => row.eutPosition === "")).toBe(true);
    expect(rows.every((row) => row.weightN === "" && row.limitNm === "" && row.verdict === undefined)).toBe(true);
  });
});
