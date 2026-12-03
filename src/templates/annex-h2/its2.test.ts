import { describe, expect, it } from "vitest";
import type { H2RowData } from "../../domain/model";
import { calculateITS1, type ITS1Evaluation } from "./its1";
import { calculateITS2, evaluateITS2 } from "./its2";

function row(patch: Partial<H2RowData> = {}): H2RowData {
  return { location: "tip-ring", vdc: "0", vp: "", vpp: "", t1Ms: "100", t2Ms: "100", ringing: "continuous", ...patch };
}

function first(value: number): ITS1Evaluation {
  return { status: "PASS", calculation: calculateITS1(100, value)! };
}

describe("Annex H.2 ITS2 calculation", () => {
  it("uses displayed ITS1 and keeps intermediate arithmetic unrounded", () => {
    const its1 = calculateITS1(100, 22.6)!;
    expect(its1.rawMa).toBeLessThan(16);
    expect(its1.displayMa).toBe("16");
    const result = evaluateITS2({ h2Condition: "normal" }, row(), { status: "PASS", calculation: its1 });
    expect(result.calculation?.rawMa).toBe(16);
    expect(result.calculation?.displayMa).toBe("16");
    expect(result.status).toBe("PASS");
    expect(calculateITS2(500, 1000, 12, 15)?.rawMa).toBeCloseTo(Math.sqrt(0.5 * 12 ** 2 + 0.5 * (15 ** 2 / 3.75 ** 2)), 12);
  });

  it("uses the visible IDC and t1/t2 values in ITS2", () => {
    const its1 = first(0);
    const fromIdc = evaluateITS2({ h2Condition: "normal" }, row({ vdc: "0.617", t1Ms: "0", t2Ms: "100" }), its1);
    expect(fromIdc.calculation?.rawMa).toBeCloseTo(0.13 / 3.75, 12);
    expect(fromIdc.calculation?.displayMa).toBe("0.035");
    const roundedTime = evaluateITS2({ h2Condition: "normal" }, row({ vdc: "50", t1Ms: "1000", t2Ms: "1000.001" }), first(20));
    expect(roundedTime.calculation?.rawMa).toBeCloseTo(Math.sqrt((1000 / 1010) * first(20).calculation!.comparedMa ** 2 + (10 / 1010) * (10 ** 2 / 3.75 ** 2)), 12);
  });

  it("uses 16 mA for Normal and 20 mA for Single-fault regardless of ringing form", () => {
    const data = row();
    const its1 = first(25.4);
    const normalContinuous = evaluateITS2({ h2Condition: "normal" }, data, its1);
    const normalIntermittent = evaluateITS2({ h2Condition: "normal" }, { ...data, ringing: "intermittent" }, its1);
    const fault = evaluateITS2({ h2Condition: "single-fault" }, data, its1);
    expect(normalContinuous.limitMa).toBe(16);
    expect(normalIntermittent.limitMa).toBe(16);
    expect(normalContinuous.status).toBe("FAIL");
    expect(fault.limitMa).toBe(20);
    expect(fault.status).toBe("PASS");
    const faultEqual = evaluateITS2({ h2Condition: "single-fault" }, data, first(28.2));
    expect(faultEqual.calculation?.displayMa).toBe("20");
    expect(faultEqual.status).toBe("PASS");
  });

  it("does not use the ITS1 limit verdict and accepts its out-of-curve calculation", () => {
    const calculation = calculateITS1(5, 30)!;
    const data = row({ t1Ms: "5", t2Ms: "10", vdc: "0" });
    expect(evaluateITS2({ h2Condition: "normal" }, data, { status: "out-of-range", calculation }).status).toBe("PASS");
    expect(evaluateITS2({ h2Condition: "normal" }, { ...data, t1Ms: "0", t2Ms: "10" }, { status: "FAIL", calculation }).status).toBe("PASS");
  });

  it("leaves invalid, missing and inactive inputs without a verdict", () => {
    const its1 = first(20);
    expect(evaluateITS2({ h2Condition: "normal" }, row({ t2Ms: "" }), its1).status).toBe("incomplete");
    expect(evaluateITS2({ h2Condition: "normal" }, row({ t2Ms: "0" }), its1).status).toBe("incomplete");
    expect(evaluateITS2({ h2Condition: "normal" }, row({ t1Ms: "101" }), its1).status).toBe("incomplete");
    expect(evaluateITS2({ h2Condition: "normal" }, row({ t1Ms: "100.0000000000000001" }), its1).status).toBe("incomplete");
    expect(evaluateITS2({ h2Condition: "normal" }, row({ t1Ms: "-1" }), its1).status).toBe("incomplete");
    expect(evaluateITS2({ h2Condition: "normal" }, row({ vdc: "bad" }), its1).status).toBe("incomplete");
    expect(evaluateITS2({ h2Condition: "normal" }, row(), { status: "incomplete" }).status).toBe("incomplete");
    expect(evaluateITS2({}, row(), its1).status).toBe("inactive");
    expect(evaluateITS2({ h2Condition: "normal" }, row({ ringing: "" }), its1).status).toBe("inactive");
    expect(calculateITS2(0, 0, 10, 10)).toBeUndefined();
  });
});
