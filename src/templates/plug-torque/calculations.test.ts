import { describe, expect, it } from "vitest";
import { deserializeProject, serializeProject } from "../../data/project-store";
import { newProject } from "../../domain/model";
import { calculatePlugTorque, calculateUlPlugPinDisplacement, createInitialPlugTorqueRows, createInitialUlPlugPinRows, displayPlugTorqueMoment, normalizeUlPlugPinRows, removeUlEarthingPinRows } from "./calculations";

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

  it("rounds the displayed moment upward to two decimals without changing the exact result", () => {
    expect(displayPlugTorqueMoment("0.175")).toBe("0.18");
    expect(displayPlugTorqueMoment("0.250075")).toBe("0.26");
    expect(displayPlugTorqueMoment("0.25")).toBe("0.25");
    expect(displayPlugTorqueMoment("0")).toBe("0.00");
    expect(displayPlugTorqueMoment("0.1701")).toBe("0.18");
    expect(displayPlugTorqueMoment("")).toBe("");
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

  it("creates twelve fixed UL plug-pin rows in three repeated groups", () => {
    const rows = createInitialUlPlugPinRows();
    expect(rows).toHaveLength(12);
    expect(rows.map((row) => row.plugPin)).toEqual([
      "Blade 1", "Blade 2", "Blade 1 and 2", "Earthing Pin",
      "Blade 1", "Blade 2", "Blade 1 and 2", "Earthing Pin",
      "Blade 1", "Blade 2", "Blade 1 and 2", "Earthing Pin",
    ]);
    expect(rows.every((row) => row.limitMm === "2.4" && row.verdict === undefined)).toBe(true);
  });

  it("normalizes old UL rows to twelve fixed labels while preserving measurements", () => {
    const oldRows = Array.from({ length: 15 }, (_, index) => ({ id: `row-${index}`, sequence: index + 1, plugPin: "old", beforeLengthMm: `${index}` }));
    const normalized = normalizeUlPlugPinRows(oldRows);
    expect(normalized).toHaveLength(12);
    expect(normalized[2]).toMatchObject({ id: "row-2", sequence: 3, plugPin: "Blade 1 and 2", beforeLengthMm: "2" });
    expect(normalized[11]).toMatchObject({ id: "row-11", sequence: 12, plugPin: "Earthing Pin", beforeLengthMm: "11" });
  });

  it("keeps deleted Earthing Pin slots absent when existing UL rows are reopened", () => {
    const originalRows = createInitialUlPlugPinRows();
    const rows = removeUlEarthingPinRows(originalRows);
    expect(originalRows).toHaveLength(12);
    const project = newProject();
    project.groupsByTestItem["family-blade-securement"] = [{ id: "run-1", name: "Test Run 1", sortOrder: 0, rows }];
    const reopened = deserializeProject(serializeProject(project));
    const normalized = normalizeUlPlugPinRows(reopened.groupsByTestItem["family-blade-securement"][0].rows);
    expect(normalized).toHaveLength(9);
    expect(normalized.map((row) => row.sequence)).toEqual([1, 2, 3, 5, 6, 7, 9, 10, 11]);
    expect(normalized.every((row) => row.plugPin !== "Earthing Pin")).toBe(true);
  });
});
