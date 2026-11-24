import { describe, expect, it } from "vitest";
import { calculateM44Result } from "./calculations";

const at = (hours: number) => new Date(Date.UTC(2026, 0, 1, hours)).toISOString();

describe("Annex M.4.4 calculations", () => {
  it("uses the earliest shared timestamp as T0 and includes the T1 endpoint", () => {
    const result = calculateM44Result([
      { timestamp: at(0), value: "9" },
      { timestamp: at(1), value: "10" },
      { timestamp: at(24), value: "12" },
      { timestamp: at(25), value: "99" },
    ], [
      { timestamp: at(1), value: "20" },
      { timestamp: at(24), value: "22" },
      { timestamp: at(25), value: "30" },
    ], "2026-01-02T00:00:00.000Z");

    expect(result.error).toBeUndefined();
    expect(result.result).toMatchObject({
      t0: at(1),
      t1: at(25),
      validPairCount: 3,
      initialDroppedV: "10",
      initialReferenceV: "20",
      maximumDifferenceDroppedV: "89",
      maximumDifferenceReferenceV: "10",
      voltageDifferencePercent: "790",
      verdict: "FAIL",
    });
  });

  it("excludes unmatched timestamps from the valid pair count and calculations", () => {
    const result = calculateM44Result([
      { timestamp: at(0), value: "10" },
      { timestamp: at(1), value: "100" },
      { timestamp: at(2), value: "11" },
    ], [
      { timestamp: at(0), value: "20" },
      { timestamp: at(2), value: "21" },
    ], at(3));
    expect(result.result).toMatchObject({ validPairCount: 2, maximumDifferenceDroppedV: "1", maximumDifferenceReferenceV: "1", voltageDifferencePercent: "0", verdict: "PASS" });
  });

  it("stops when timestamps do not overlap or are duplicated", () => {
    expect(calculateM44Result([{ timestamp: at(0), value: "1" }], [{ timestamp: at(1), value: "1" }], at(2)).error).toMatch(/不存在相同/);
    expect(calculateM44Result([{ timestamp: at(0), value: "1" }, { timestamp: at(0), value: "2" }], [{ timestamp: at(0), value: "1" }], at(2)).error).toMatch(/重複/);
  });

  it("stops when the reference maximum difference is zero", () => {
    const result = calculateM44Result([
      { timestamp: at(0), value: "10" }, { timestamp: at(1), value: "11" },
    ], [
      { timestamp: at(0), value: "20" }, { timestamp: at(1), value: "19" },
    ], at(2));
    expect(result.error).toMatch(/最大差值為 0/);
  });
});
