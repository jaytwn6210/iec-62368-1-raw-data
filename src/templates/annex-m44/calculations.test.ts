import { describe, expect, it } from "vitest";
import { calculateM44Result, formatM44PeakVoltage, formatM44Percent } from "./calculations";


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


  const at = (seconds: number) => new Date(Date.UTC(2026, 0, 1, 17, 0, seconds)).toISOString().replace(".000Z", "");
  const series = (values: string[], offset = 0) => values.map((value, index) => ({ time: at(index + offset), value }));
  const stable = () => series(Array(10).fill("100"));

  it("finds the first jointly stable ten-pair window then includes both 24-hour endpoints", () => {
    const left = [...series(["200", ...Array(10).fill("100")]), { time: at(20), value: "90" }, { time: at(86401), value: "110" }, { time: at(86402), value: "999" }];
    const right = [...series(["200", ...Array(10).fill("100")]), { time: at(20), value: "100" }, { time: at(86401), value: "100" }, { time: at(86402), value: "1" }];
    const result = calculateM44Result(left, right, "test").result!;
    expect(result).toMatchObject({ ruleVersion: "m44-stable-before-pair-0p1-v7", t0: at(1), t1: at(86401), validPairCount: 12, initialDroppedV: "100", maximumPairDroppedV: "90", maximumPairReferenceV: "100", maximumPairTime: at(20), voltageDifferencePercent: "10", verdict: "FAIL" });
    expect(result).not.toHaveProperty("maximumPairTotalTime");
  });

  it("requires both batteries and all nine lookahead points to be within 0.1 percent inclusive", () => {
    const left = series(["200", ...Array(10).fill("100")]);
    const right = series(["100", "200", ...Array(10).fill("100")]);
    expect(calculateM44Result(left, right, "test").error).toMatch(/起算點/);
    const boundary = series(["100", ...Array(9).fill("100.1")]);
    expect(calculateM44Result(boundary, boundary, "test").result?.t0).toBe(at(0));
    expect(calculateM44Result(series(["100", ...Array(9).fill("100.10000001")]), stable(), "test").error).toMatch(/起算點/);
  });

  it("preserves each file's original row numbers despite sorting and pairing", () => {
    const left = stable().map((point, index) => ({ ...point, sourceRow: index + 20 }));
    const right = stable().map((point, index) => ({ ...point, sourceRow: index + 50 }));
    left.push({ time: at(20), value: "90", sourceRow: 123 });
    right.push({ time: at(20), value: "100", sourceRow: 456 });
    const result = calculateM44Result(left.reverse(), right, "test").result!;
    expect(result).toMatchObject({ initialDroppedSourceRow: 20, initialReferenceSourceRow: 50, maximumPairDroppedSourceRow: 123, maximumPairReferenceSourceRow: 456 });
    expect(calculateM44Result([{ ...left[0], sourceRow: 0 }], right, "test").error).toMatch(/來源行號/);
  });

  it("excludes unmatched points from percentage calculations", () => {
    const result = calculateM44Result([...stable(), { time: at(100), value: "999" }], stable(), "test").result!;
    expect(result.validPairCount).toBe(10);
    expect(result.voltageDifferencePercent).toBe("0");
  });

  it("keeps unmatched outliers in each file's own nine-point stability window", () => {
    const raw = series(Array(20).fill("100"));
    const withOutlier = raw.map((point, index) => ({ ...point, value: index === 1 ? "999" : point.value }));
    const missing = raw.filter((_, index) => index !== 1);
    expect(calculateM44Result(withOutlier, missing, "test").result?.t0).toBe(at(2));
    expect(calculateM44Result(missing, withOutlier, "test").result?.t0).toBe(at(2));
  });

  it("excludes the 17.174 spike under 0.1 percent on either Initial battery", () => {
    const spike = series(["17.174", ...Array(10).fill("17.099")]);
    const other = series(Array(11).fill("16.969"));
    expect(calculateM44Result(spike, other, "test").result).toMatchObject({ t0: at(1), initialDroppedV: "17.099", initialReferenceV: "16.969" });
    expect(calculateM44Result(other, spike, "test").result).toMatchObject({ t0: at(1), initialDroppedV: "16.969", initialReferenceV: "17.099" });
  });

  it("allows fewer than ten common pairs when each raw file independently has ten stable points", () => {
    const right = [{ time: at(0), value: "100" }, ...series(Array(9).fill("100"), 100)];
    expect(calculateM44Result(stable(), right, "test").result).toMatchObject({ t0: at(0), initialDroppedV: "100", initialReferenceV: "100", validPairCount: 1, voltageDifferencePercent: "0" });
  });

  it("uses the maximum paired absolute percentage with earliest ties and unrounded judgement", () => {
    const evaluate = (value: string) => calculateM44Result([...stable(), { time: at(20), value }, { time: at(21), value }], [...stable(), { time: at(20), value: "100" }, { time: at(21), value: "100" }], "test").result!;
    expect(evaluate("95")).toMatchObject({ maximumPairDroppedV: "95", maximumPairTime: at(20), voltageDifferencePercent: "5", verdict: "PASS" });
    expect(evaluate("105.000000001").verdict).toBe("FAIL");
    expect(evaluate("94.999999999").verdict).toBe("FAIL");
  });

  it("rejects missing, duplicate, invalid Time, insufficient pairs, and zero references after T0", () => {
    expect(calculateM44Result(stable(), series(Array(10).fill("100"), 100), "test").error).toMatch(/不存在相同/);
    expect(calculateM44Result([...stable(), stable()[0]], stable(), "test").error).toMatch(/重複/);
    expect(calculateM44Result([{ time: "2026/2/30 01:00:00", value: "1" }], stable(), "test").error).toMatch(/無效/);
    expect(calculateM44Result(stable().slice(1), stable(), "test").error).toMatch(/至少需要 10/);
    expect(calculateM44Result(series(Array(10).fill("0")), stable(), "test").error).toMatch(/起算點/);
    expect(calculateM44Result([...stable(), { time: at(20), value: "100" }], [...stable(), { time: at(20), value: "0" }], "test").error).toMatch(/電壓為 0/);
  });

  it("normalizes Chinese midnight/noon Time without depending on the machine timezone", () => {
    const midnight = Array.from({ length: 10 }, (_, index) => ({ time: `2026/1/2 上午 12:00:${String(index).padStart(2, "0")}`, value: "100" }));
    const noon = Array.from({ length: 10 }, (_, index) => ({ time: `2026/1/2 下午 12:00:${String(index).padStart(2, "0")}`, value: "100" }));
    expect(calculateM44Result(midnight, midnight, "test").result?.t0).toBe("2026-01-02T00:00:00");
    midnight[0].time = "2026/1/2";
    expect(calculateM44Result(midnight, midnight, "test").result?.t0).toBe("2026-01-02T00:00:00");
    expect(calculateM44Result(noon, noon, "test").result?.t0).toBe("2026-01-02T12:00:00");
    expect(formatM44PeakVoltage("17.072", "0.428")).toBe("17.5");
  });
});
