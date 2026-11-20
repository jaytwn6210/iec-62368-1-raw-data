import { describe, expect, it } from "vitest";
import { createFanBladeRow, currentFanBladeRow, displayExact, FAN_DEMO_RULE_VERSION, fanScore2Display, formatFanK, formatFanSpeed, recalculateFanBladeRow } from "./calculations";

describe("8.5.1 demo calculations", () => {
  it("keeps full precision and compares exact thresholds", () => {
    const base = { ...createFanBladeRow(1), fanOperatingCondition: "S", fanMassG: "0", fanRadiusMm: "0" };
    const ms1 = recalculateFanBladeRow({ ...base, fanSpeedRpm: "15000" });
    const ms2 = recalculateFanBladeRow({ ...base, fanSpeedRpm: "15001" });
    const ms3 = recalculateFanBladeRow({ ...base, fanSpeedRpm: "44001" });
    expect(ms1.fanScore1Exact).toBe("1/1");
    expect(ms1.fanMsClassification).toBe("MS1");
    expect(ms2.fanMsClassification).toBe("MS2");
    expect(ms3.fanMsClassification).toBe("MS3");
  });

  it("uses the supplied K formula and displays -- for a normal-condition second score at or below one", () => {
    const result = recalculateFanBladeRow({ ...createFanBladeRow(1), fanOperatingCondition: "N", fanMassG: "1", fanRadiusMm: "1", fanSpeedRpm: "1" });
    expect(result.fanKExact).toBe("3/5000000000");
    expect(result.fanScore1Exact).toBe("800000003/12000000000000");
    expect(fanScore2Display(result)).toBe("--");
    expect(displayExact(result.fanScore1Exact!)).toBe("0.000067");
  });

  it("divides K by 1000 before scoring and keeps compact speed formatting", () => {
    const row = recalculateFanBladeRow({ ...createFanBladeRow(1), fanOperatingCondition: "N", fanMassG: "49", fanRadiusMm: "32.5", fanSpeedRpm: "3632" });
    expect(row.fanKExact).toBe("1280134947/3125000");
    expect(formatFanK(row.fanKExact!)).toBe("409.643183");
    expect(displayExact(row.fanScore1Exact!)).toBe("0.412818");
    expect(fanScore2Display(row)).toBe("--");
    expect(row.fanMsClassification).toBe("MS1");
    expect(formatFanSpeed("3632")).toBe("3.64 k");
    expect(formatFanSpeed("1000")).toBe("1.00 k");
    expect(formatFanSpeed("999")).toBe("999");
    expect(formatFanSpeed("999999")).toBe("1.00 M");
    const legacy = { ...row, fanCalculationVersion: "demo-6e-7-v2", fanKExact: "1280134947/3125", fanMsClassification: "MS3" as const };
    const migrated = currentFanBladeRow(legacy);
    expect(migrated.fanKExact).toBe(row.fanKExact);
    expect(migrated.fanMsClassification).toBe("MS1");
    expect(migrated.fanCalculationVersion).toBe(FAN_DEMO_RULE_VERSION);
  });

  it("does not produce stale results from missing or invalid input", () => {
    const valid = recalculateFanBladeRow({ ...createFanBladeRow(1), fanOperatingCondition: "S", fanMassG: "1", fanRadiusMm: "1", fanSpeedRpm: "1" });
    const invalid = recalculateFanBladeRow({ ...valid, fanMassG: "bad" });
    expect(invalid.fanKExact).toBe("");
    expect(invalid.fanMsClassification).toBeUndefined();
    expect(recalculateFanBladeRow({ ...valid, fanOperatingCondition: "other" }).fanMsClassification).toBeUndefined();
    expect(recalculateFanBladeRow({ ...valid, fanMassG: ".5" }).fanKExact).toBe("3/10000000000");
  });
});
