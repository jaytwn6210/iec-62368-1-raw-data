import { describe, expect, it } from "vitest";
import { calculateM44Result } from "./calculations";

const at = (hours: number) => `${String(hours + 1).padStart(2, "0")}:00:00`;

describe("Annex M.4.4 calculations", () => {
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
      maximumDifferenceDroppedV: "2",
      maximumDifferenceReferenceV: "2",
      voltageDifferencePercent: "0",
      verdict: "PASS",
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
    expect(result.result).toMatchObject({ validPairCount: 2, maximumDifferenceDroppedV: "1", maximumDifferenceReferenceV: "1", voltageDifferencePercent: "0", verdict: "PASS" });
  });

  it("stops when totalTimes do not overlap or are duplicated", () => {
    expect(calculateM44Result([{ totalTime: at(0), value: "1" }], [{ totalTime: at(1), value: "1" }], at(2)).error).toMatch(/不存在相同/);
    expect(calculateM44Result([{ totalTime: at(0), value: "1" }, { totalTime: at(0), value: "2" }], [{ totalTime: at(0), value: "1" }], at(2)).error).toMatch(/重複/);
  });

  it("stops when the reference maximum difference is zero", () => {
    const result = calculateM44Result([
      { totalTime: at(0), value: "10" }, { totalTime: at(1), value: "11" },
    ], [
      { totalTime: at(0), value: "20" }, { totalTime: at(1), value: "19" },
    ], at(2));
    expect(result.error).toMatch(/最大差值為 0/);
  });
});
