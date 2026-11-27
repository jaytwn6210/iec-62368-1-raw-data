import { describe, expect, it } from "vitest";
import { calculateVariation, displayAverage, processedAverage } from "./calculations";

describe("G.15 five-sample calculation", () => {
  it("uses all five displayed strengths and computes the variation", () => {
    const before = processedAverage(["10.000", "10.100", "10.200", "10.300", "10.400"], 2);
    const after = processedAverage(["8.000", "8.100", "8.200", "8.300", "8.400"], 2);
    expect(displayAverage(before, 2)).toBe("10.20");
    expect(displayAverage(after, 2)).toBe("8.20");
    expect(calculateVariation("10.20", "8.20", 75)).toEqual({ percent: "80", verdict: "PASS" });
  });
  it("requires five valid values and handles the 75 percent boundary", () => {
    expect(processedAverage(["1", "2", "3"], 2)).toBe("");
    expect(calculateVariation("10.00", "7.50", 75)?.verdict).toBe("PASS");
    expect(calculateVariation("10.00", "7.49", 75)?.verdict).toBe("FAIL");
    expect(calculateVariation("0", "7.50", 75)).toBeUndefined();
  });
});
