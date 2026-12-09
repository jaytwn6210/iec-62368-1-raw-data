import { describe, expect, it } from "vitest";
import { createFanBladeRow, currentFanBladeRow, FAN_DEMO_RULE_VERSION, fanScore2Display, formatFanK, formatFanScore, formatFanSpeed, recalculateFanBladeRow, synchronizeFanInheritedRows } from "./calculations";

describe("8.5.1 demo calculations", () => {
  it("repairs inherited prefixes from older saved rows without changing independent values", () => {
    const rows = [
      { ...createFanBladeRow(1), fanMassG: "30", fanRadiusMm: "22" },
      { ...createFanBladeRow(2), fanMassG: "3", fanRadiusMm: "2", fanMassInherited: undefined, fanRadiusInherited: undefined },
      { ...createFanBladeRow(3), fanMassG: "40", fanRadiusMm: "25", fanMassInherited: undefined, fanRadiusInherited: undefined },
    ];
    const updated = synchronizeFanInheritedRows(rows);
    expect(updated[1]).toMatchObject({ fanMassG: "30", fanRadiusMm: "22", fanMassInherited: true, fanRadiusInherited: true });
    expect(updated[2]).toMatchObject({ fanMassG: "40", fanRadiusMm: "25", fanMassInherited: false, fanRadiusInherited: false });
    expect(synchronizeFanInheritedRows(updated)).toBe(updated);
  });
  it("keeps full precision and compares exact thresholds", () => {
    const base = { ...createFanBladeRow(1), fanOperatingCondition: "", fanMassG: "0", fanRadiusMm: "0" };
    const ms1 = recalculateFanBladeRow({ ...base, fanSpeedRpm: "15000" });
    const ms2 = recalculateFanBladeRow({ ...base, fanSpeedRpm: "15001" });
    const ms3 = recalculateFanBladeRow({ ...base, fanSpeedRpm: "44001" });
    expect(ms1.fanScore1Exact).toBe("1/1");
    expect(ms1.fanMsClassification).toBe("MS1");
    expect(ms2.fanMsClassification).toBe("MS2");
    expect(ms3.fanMsClassification).toBe("MS3");
    expect(fanScore2Display(ms1)).toBe("0.35");
    expect(fanScore2Display({ ...ms1, fanOperatingCondition: "N" })).toBe("--");
    expect(fanScore2Display({ ...ms1, fanOperatingCondition: "n" })).toBe("--");
    expect(fanScore2Display({ ...ms1, fanOperatingCondition: "PU8 pin 16 to 11 short" })).toBe("0.35");
    expect(fanScore2Display(ms2)).not.toBe("--");
    expect(fanScore2Display(ms3)).not.toBe("--");
    expect(fanScore2Display({ ...ms2, fanOperatingCondition: "N" })).not.toBe("--");
    const migrated = currentFanBladeRow({ ...ms1, fanCalculationVersion: "demo-6e-7-div-1000-v3", fanMsClassification: undefined });
    expect(migrated.fanMsClassification).toBe("MS1");
  });

  it("uses the supplied K formula and hides the second score for N when the first is at or below one", () => {
    const result = recalculateFanBladeRow({ ...createFanBladeRow(1), fanOperatingCondition: "N", fanMassG: "1", fanRadiusMm: "1", fanSpeedRpm: "1" });
    expect(result.fanKExact).toBe("3/5000000000");
    expect(result.fanScore1Exact).toBe("800000003/12000000000000");
    expect(fanScore2Display(result)).toBe("--");
    expect(formatFanScore(result.fanScore1Exact!)).toBe("0.01");
  });

  it("divides K by 1000 before scoring and keeps compact speed formatting", () => {
    const row = recalculateFanBladeRow({ ...createFanBladeRow(1), fanOperatingCondition: "N", fanMassG: "49", fanRadiusMm: "32.5", fanSpeedRpm: "3632" });
    expect(row.fanKExact).toBe("1280134947/3125000");
    expect(formatFanK(row.fanKExact!)).toBe("410");
    expect(formatFanScore(row.fanScore1Exact!)).toBe("0.42");
    expect(fanScore2Display(row)).toBe("--");
    expect(fanScore2Display({ ...row, fanOperatingCondition: "PU8 pin 16 to 11 short" })).toBe("0.14");
    expect(row.fanMsClassification).toBe("MS1");
    expect(formatFanSpeed("3632")).toBe("3.64 k");
    expect(formatFanSpeed("1000")).toBe("1.00 k");
    expect(formatFanSpeed("1001")).toBe("1.01 k");
    expect(formatFanSpeed("999")).toBe("999");
    expect(formatFanSpeed("999999")).toBe("1.00 M");
    const legacy = { ...row, fanCalculationVersion: "demo-6e-7-v2", fanKExact: "1280134947/3125", fanMsClassification: "MS3" as const };
    const migrated = currentFanBladeRow(legacy);
    expect(migrated.fanKExact).toBe(row.fanKExact);
    expect(migrated.fanMsClassification).toBe("MS1");
    expect(migrated.fanCalculationVersion).toBe(FAN_DEMO_RULE_VERSION);
  });

  it("rounds calculated cells upward using the requested display precision", () => {
    expect(formatFanK("4091/10")).toBe("410");
    expect(formatFanK("3212/100")).toBe("32.2");
    expect(formatFanK("1222/100")).toBe("12.3");
    expect(formatFanK("1234/1000")).toBe("1.24");
    expect(formatFanScore("4121/10000")).toBe("0.42");
    expect(formatFanK("1000/1")).toBe("1.00 k");
    expect(formatFanK("1001/1")).toBe("1.01 k");
  });

  it("does not produce stale results from missing or invalid input", () => {
    const valid = recalculateFanBladeRow({ ...createFanBladeRow(1), fanOperatingCondition: "S", fanMassG: "1", fanRadiusMm: "1", fanSpeedRpm: "1" });
    const invalid = recalculateFanBladeRow({ ...valid, fanMassG: "bad" });
    expect(invalid.fanKExact).toBe("");
    expect(invalid.fanMsClassification).toBeUndefined();
    expect(recalculateFanBladeRow({ ...valid, fanOperatingCondition: "other" }).fanMsClassification).toBe("MS1");
    expect(recalculateFanBladeRow({ ...valid, fanMassG: ".5" }).fanKExact).toBe("3/10000000000");
  });
});
