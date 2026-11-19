import { describe, expect, it } from "vitest";
import { calculatePlugTorque, calculateUlPlugPinDisplacement, createInitialPlugTorqueRows, createInitialUlPlugPinRows } from "./calculations";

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

  it("calculates UL plug-pin displacement and applies the 2.4 mm boundary at full precision", () => {
    expect(calculateUlPlugPinDisplacement("10", "12.4")).toEqual({ displacementMm: "2.4", verdict: "PASS", valid: true });
    expect(calculateUlPlugPinDisplacement("10", "12.4001")).toEqual({ displacementMm: "2.4001", verdict: "FAIL", valid: true });
    expect(calculateUlPlugPinDisplacement("", "12.4").valid).toBe(false);
    expect(calculateUlPlugPinDisplacement("invalid", "12.4").valid).toBe(false);
  });

  it("creates fifteen UL plug-pin rows from the supplied field definition", () => {
    const rows = createInitialUlPlugPinRows();
    expect(rows).toHaveLength(15);
    expect(rows.slice(0, 4).map((row) => row.plugPin)).toEqual(["Blade 1", "Blade 2", "Earthing Pin", "Blade 1 and 2"]);
    expect(rows.slice(4).every((row) => row.plugPin === "")).toBe(true);
    expect(rows.every((row) => row.limitMm === "2.4" && row.verdict === undefined)).toBe(true);
  });
});
