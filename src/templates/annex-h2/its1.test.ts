import { describe, expect, it } from "vitest";
import type { H2RowData } from "../../domain/model";
import { displayMilliamp } from "./calculations";
import { calculateITS1, calculateITS1CurveLimit, evaluateITS1, formatITS1WarningNumber } from "./its1";

function row(patch: Partial<H2RowData> = {}): H2RowData {
  return { location: "tip-ring", vdc: "", vp: "", vpp: "", t1Ms: "", t2Ms: "", ringing: "intermittent", ...patch };
}

describe("Annex H.2 ITS1 calculation", () => {
  it("uses the correct formula at 600 and 1200 ms and checks only its inputs", () => {
    expect(calculateITS1(600, 20)?.formula).toBe("ip");
    expect(calculateITS1(600, 20)?.rawMa).toBeCloseTo(20 / Math.SQRT2, 12);
    expect(calculateITS1(600.001, 20)).toBeUndefined();
    const middle = calculateITS1(900, 20, 40);
    expect(middle?.formula).toBe("transition");
    expect(middle?.rawMa).toBeCloseTo(0.5 * (40 / (2 * Math.SQRT2)) + 0.5 * (20 / Math.SQRT2), 12);
    expect(calculateITS1(1199.999, 20, 40)?.formula).toBe("transition");
    expect(calculateITS1(1200, undefined, 40)?.formula).toBe("ipp");
    expect(calculateITS1(1200, undefined, 40)?.rawMa).toBeCloseTo(40 / (2 * Math.SQRT2), 12);
    expect(calculateITS1("600.00000000000000000001", 20)).toBeUndefined();
    expect(calculateITS1(-1, 20, 40)).toBeUndefined();
  });

  it("uses each Figure H.2 segment only within its stated bounds", () => {
    expect(calculateITS1CurveLimit(9.999)).toBeUndefined();
    expect(calculateITS1CurveLimit(10)).toBe(60);
    expect(calculateITS1CurveLimit(200)).toBe(60);
    expect(calculateITS1CurveLimit(200.001)).toBeCloseTo(60 * (200 / 200.001) ** 0.72069, 12);
    expect(calculateITS1CurveLimit(500)).toBeCloseTo(60 * (200 / 500) ** 0.72069, 12);
    expect(calculateITS1CurveLimit(500.001)).toBeCloseTo(31 * (500 / 500.001) ** 0.63227, 12);
    expect(calculateITS1CurveLimit(1000)).toBeCloseTo(31 * (500 / 1000) ** 0.63227, 12);
    expect(calculateITS1CurveLimit(1000.001)).toBeCloseTo(20 * (1000 / 1000.001) ** 0.32193, 12);
    expect(calculateITS1CurveLimit(2000)).toBeCloseTo(20 * (1000 / 2000) ** 0.32193, 12);
    expect(calculateITS1CurveLimit(2000.001)).toBe(16);
    expect(calculateITS1CurveLimit(10000)).toBe(16);
    expect(calculateITS1CurveLimit(10000.001)).toBeUndefined();
    expect(calculateITS1CurveLimit("10000.00000000000000000001")).toBeUndefined();
  });

  it("switches limits by condition and ringing form without extending the curve", () => {
    const data = row({ t1Ms: "2000", vp: "500", vpp: "100" });
    expect(evaluateITS1({ h2Condition: "normal" }, { ...data, ringing: "continuous" }).limitMa).toBe(16);
    expect(evaluateITS1({ h2Condition: "normal" }, data).limitMa).toBeCloseTo(20 * (1000 / 2000) ** 0.32193, 12);
    const fault = evaluateITS1({ h2Condition: "single-fault" }, data);
    expect(fault.curveLimitMa).toBeLessThan(20);
    expect(fault.limitMa).toBe(20);
    expect(evaluateITS1({ h2Condition: "single-fault" }, { ...data, t1Ms: "100" }).limitMa).toBe(60);
    expect(evaluateITS1({ h2Condition: "normal" }, { ...data, t1Ms: "5", ringing: "continuous" }).limitMa).toBe(16);
    expect(evaluateITS1({ h2Condition: "normal" }, { ...data, t1Ms: "5" }).status).toBe("out-of-range");
    expect(evaluateITS1({ h2Condition: "single-fault" }, { ...data, t1Ms: "10001" }).status).toBe("out-of-range");
  });

  it("compares displayed ITS1 with full-precision limit and passes at equality", () => {
    const equal = evaluateITS1({ h2Condition: "normal" }, row({ t1Ms: "200", vp: "424" }));
    expect(equal.calculation?.rawMa).toBeLessThan(60);
    expect(equal.calculation?.displayMa).toBe("60");
    expect(equal.limitMa).toBe(60);
    expect(equal.status).toBe("PASS");

    const curve = calculateITS1CurveLimit(300)!;
    const vp = String(44.77 * Math.SQRT2 * 5);
    const rounded = evaluateITS1({ h2Condition: "normal" }, row({ t1Ms: "300", vp }));
    expect(rounded.calculation?.rawMa).toBeCloseTo(Number(displayMilliamp(vp)) / Math.SQRT2, 12);
    expect(rounded.calculation?.displayMa).toBe("44.9");
    expect(rounded.status).toBe("FAIL");
    expect(rounded.overageMa).toBeCloseTo(44.9 - curve, 12);
  });

  it("uses the visible IP, IPP and t1 values in ITS1 and the curve limit", () => {
    const fromIp = evaluateITS1({ h2Condition: "normal" }, row({ t1Ms: "100", vp: "66.4" }));
    expect(fromIp.calculation?.rawMa).toBeCloseTo(13.3 / Math.SQRT2, 12);
    const fromIpp = evaluateITS1({ h2Condition: "normal" }, row({ t1Ms: "1200", vpp: "66.4" }));
    expect(fromIpp.calculation?.rawMa).toBeCloseTo(13.3 / (2 * Math.SQRT2), 12);
    const roundedTime = evaluateITS1({ h2Condition: "normal" }, row({ t1Ms: "1000.001", vp: "100", vpp: "200" }));
    expect(roundedTime.calculation?.rawMa).toBeCloseTo(calculateITS1(1010, 20, 40)!.rawMa, 12);
    expect(roundedTime.curveLimitMa).toBeCloseTo(calculateITS1CurveLimit(1010)!, 12);
  });

  it("keeps missing, invalid or inactive cases unjudged", () => {
    const data = row({ t1Ms: "900", vp: "100" });
    expect(evaluateITS1({ h2Condition: "normal" }, data).status).toBe("incomplete");
    expect(evaluateITS1({ h2Condition: "normal" }, { ...data, vpp: "bad" }).status).toBe("incomplete");
    expect(evaluateITS1({ h2Condition: "normal" }, { ...data, t1Ms: "" }).status).toBe("incomplete");
    expect(evaluateITS1({}, data).status).toBe("inactive");
    expect(evaluateITS1({ h2Condition: "normal" }, { ...data, ringing: "" }).status).toBe("inactive");
    expect(evaluateITS1({ h2Condition: "normal" }, { ...data, t1Ms: "600" }).status).toBe("PASS");
    expect(evaluateITS1({ h2Condition: "normal" }, { ...data, t1Ms: "1200", vp: "", vpp: "100" }).status).toBe("PASS");
  });

  it("shows a readable warning difference without changing the compared value", () => {
    expect(formatITS1WarningNumber(70.8 - 60)).toBe("10.8");
  });
});
