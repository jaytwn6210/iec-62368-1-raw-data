import { describe, expect, it } from "vitest";
import { calculatePlugTorque } from "./calculations";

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

  it("does not evaluate incomplete, non-numeric or reversed positions", () => {
    expect(calculatePlugTorque("", "20").valid).toBe(false);
    expect(calculatePlugTorque("abc", "20").valid).toBe(false);
    expect(calculatePlugTorque("20", "10").valid).toBe(false);
  });
});
