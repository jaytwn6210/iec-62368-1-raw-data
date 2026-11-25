import { describe, expect, it } from "vitest";
import { calculateM44Result, formatM44PeakVoltage, formatM44Percent } from "./calculations";

const at = (hours: number) => `${String(hours + 1).padStart(2, "0")}:00:00`;

describe("Annex M.4.4 calculations", () => {
  it("ceilings percentage display to three decimals and removes trailing zeros", () => {
    expect(formatM44Percent("300/1247")).toBe("0.241");
    expect(formatM44Percent("1.200")).toBe("1.2");
    expect(formatM44Percent("1.000")).toBe("1");
    expect(formatM44Percent("0")).toBe("0");
    expect(formatM44Percent("0.000000001")).toBe("0.001");
    expect(formatM44Percent("1.234")).toBe("1.234");
    expect(formatM44Percent("1.234000001")).toBe("1.235");
    expect(formatM44Percent("4.9999999")).toBe("5");
    expect(formatM44Percent("—")).toBe("—");
  });

  it("displays the voltage at the maximum difference and judges unrounded peak voltages", () => {
    expect(formatM44PeakVoltage("17.072", "0.428")).toBe("17.5");
    expect(formatM44PeakVoltage("17.070", "0.388")).toBe("17.458");
    const reference = [{ totalTime: "00:00:01", value: "9" }, { totalTime: "24:00:00", value: "10" }];
    const evaluate = (peak: string) => calculateM44Result([{ totalTime: "00:00:01", value: "9" }, { totalTime: "24:00:00", value: peak }], reference, "test").result;
    expect(evaluate("10.5")).toMatchObject({ voltageDifferencePercent: "5", verdict: "PASS" });
    expect(evaluate("10.500000001")?.verdict).toBe("FAIL");
    expect(evaluate("9")?.verdict).toBe("FAIL");
  });

  it("uses TotalTime and includes 24:00:00 while excluding later pairs", () => {
    const result = calculateM44Result([
      { totalTime: at(0), value: "9" },
      { totalTime: at(1), value: "10" },
      { totalTime: at(23), value: "12" },
      { totalTime: at(25), value: "99" },
    ], [
      { totalTime: at(1), value: "20" },
      { totalTime: at(23), value: "22" },
      { totalTime: at(25), value: "30" },
    ], "2026-01-02T00:00:00.000Z");

    expect(result.error).toBeUndefined();
    expect(result.result).toMatchObject({
      t0: at(1),
      t1: "24:00:00",
      validPairCount: 2,
      initialDroppedV: "10",
      initialReferenceV: "20",
      maximumPairDroppedV: "10",
      maximumPairReferenceV: "20",
      maximumPairTotalTime: at(1),
      voltageDifferencePercent: "50",
      verdict: "FAIL",
    });
  });

  it("excludes unmatched totalTimes from the valid pair count and calculations", () => {
    const result = calculateM44Result([
      { totalTime: at(0), value: "10" },
      { totalTime: at(1), value: "100" },
      { totalTime: at(2), value: "11" },
    ], [
      { totalTime: at(0), value: "20" },
      { totalTime: at(2), value: "21" },
    ], at(3));
    expect(result.result).toMatchObject({ validPairCount: 2, maximumPairDroppedV: "10", maximumPairReferenceV: "20", maximumPairTotalTime: at(0), voltageDifferencePercent: "50", verdict: "FAIL" });
  });

  it("stops when totalTimes do not overlap or are duplicated", () => {
    expect(calculateM44Result([{ totalTime: at(0), value: "1" }], [{ totalTime: at(1), value: "1" }], at(2)).error).toMatch(/不存在相同/);
    expect(calculateM44Result([{ totalTime: at(0), value: "1" }, { totalTime: at(0), value: "2" }], [{ totalTime: at(0), value: "1" }], at(2)).error).toMatch(/重複/);
  });

  it("selects both voltages from the same worst pair, uses absolute numerator, and keeps earliest ties", () => {
    const result = calculateM44Result([
      { totalTime: "00:00:01", value: "8" },
      { totalTime: "00:00:02", value: "20" },
      { totalTime: "00:00:03", value: "12" },
    ], [
      { totalTime: "00:00:01", value: "10" },
      { totalTime: "00:00:02", value: "20" },
      { totalTime: "00:00:03", value: "10" },
    ], "test");
    expect(result.result).toMatchObject({ ruleVersion: "m44-paired-percent-v4", maximumPairDroppedV: "8", maximumPairReferenceV: "10", maximumPairTotalTime: "00:00:01", voltageDifferencePercent: "20", verdict: "FAIL" });
    expect(result.result).not.toHaveProperty("maximumDifferenceDroppedV");
  });

  it("rejects a zero reference anywhere in the effective pairs", () => {
    expect(calculateM44Result([{ totalTime: "00:00:01", value: "1" }, { totalTime: "00:00:02", value: "1" }], [{ totalTime: "00:00:01", value: "1" }, { totalTime: "00:00:02", value: "0" }], "test").error).toMatch(/00:00:02/);
  });

  it("stops when the voltage at the reference maximum difference is zero", () => {
    const result = calculateM44Result([
      { totalTime: at(0), value: "10" }, { totalTime: at(1), value: "11" },
    ], [
      { totalTime: at(0), value: "0" }, { totalTime: at(1), value: "-1" },
    ], at(2));
    expect(result.error).toMatch(/電壓為 0/);
  });
});
