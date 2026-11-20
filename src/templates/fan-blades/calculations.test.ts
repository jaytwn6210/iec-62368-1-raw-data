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
    expect(result.fanKExact).toBe("3/5000000");
    expect(result.fanScore1Exact).toBe("800003/12000000000");
    expect(fanScore2Display(result)).toBe("--");
    expect(displayExact(result.fanScore1Exact!)).toBe("0.000067");
  });

  it("uses the revised coefficient and rounds compact display upward to three significant digits", () => {
    const row = recalculateFanBladeRow({ ...createFanBladeRow(1), fanOperatingCondition: "N", fanMassG: "49", fanRadiusMm: "32.5", fanSpeedRpm: "3632" });
    expect(row.fanKExact).toBe("1280134947/3125");
    expect(formatFanK(row.fanKExact!)).toBe("410 k");
    expect(formatFanSpeed("3632")).toBe("3.64 k");
    expect(formatFanSpeed("1000")).toBe("1.00 k");
    expect(formatFanSpeed("999")).toBe("999");
    expect(formatFanSpeed("999999")).toBe("1.00 M");
    const legacy = { ...row, fanCalculationVersion: undefined, fanKExact: "682738638400/1" };
    const migrated = currentFanBladeRow(legacy);
    expect(migrated.fanKExact).toBe(row.fanKExact);
    expect(migrated.fanCalculationVersion).toBe(FAN_DEMO_RULE_VERSION);
  });

  it("does not produce stale results from missing or invalid input", () => {
    const valid = recalculateFanBladeRow({ ...createFanBladeRow(1), fanOperatingCondition: "S", fanMassG: "1", fanRadiusMm: "1", fanSpeedRpm: "1" });
    const invalid = recalculateFanBladeRow({ ...valid, fanMassG: "bad" });
    expect(invalid.fanKExact).toBe("");
    expect(invalid.fanMsClassification).toBeUndefined();
    expect(recalculateFanBladeRow({ ...valid, fanOperatingCondition: "other" }).fanMsClassification).toBeUndefined();
    expect(recalculateFanBladeRow({ ...valid, fanMassG: ".5" }).fanKExact).toBe("3/10000000");
  });
});
