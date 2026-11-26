import { describe, expect, it } from "vitest";
import { calculateVariation, displayAverage, displayCeiling, exactAverage, processedAverage } from "./calculations";

describe("Y.4.3 three sample average", () => {
  it("retains the exact rational value and formats the supplied PDFs", () => {
    expect(exactAverage(["6.400", "6.400", "6.733"])).toBe("6511/1000");
    expect(displayAverage(processedAverage(["6.400", "6.400", "6.733"], 2), 2)).toBe("6.52");
    expect(displayAverage(processedAverage(["390.985", "384.775", "400.983"], 0), 0)).toBe("393");
    expect(displayAverage(processedAverage(["7.267", "7.000", "7.133"], 2), 2)).toBe("7.14");
    expect(displayAverage(processedAverage(["372.423", "368.159", "369.635"], 0), 0)).toBe("371");
    expect(displayCeiling("6.733", 2)).toBe("6.74");
    expect(displayCeiling("7.000", 2)).toBe("7.00");
    expect(displayCeiling("390.985", 0)).toBe("391");
    expect(displayCeiling("384.000", 0)).toBe("384");
  });

  it("averages the three processed readings rather than the raw readings", () => {
    const tensile = ["1.001", "1.001", "1.011"];
    expect(displayAverage(exactAverage(tensile), 2)).toBe("1.01");
    expect(displayAverage(processedAverage(tensile, 2), 2)).toBe("1.02");
    const elongation = ["0.001", "0.001", "1.001"];
    expect(displayAverage(exactAverage(elongation), 0)).toBe("1");
    expect(displayAverage(processedAverage(elongation, 0), 0)).toBe("2");
  });

  it("truncates variation percentages and applies the supplied strict limits", () => {
    expect(calculateVariation("6.52", "7.14", 75)).toEqual({ percent: "109", verdict: "PASS" });
    expect(calculateVariation("393", "371", 60)).toEqual({ percent: "94", verdict: "PASS" });
    expect(calculateVariation("100", "74.99", 75)).toEqual({ percent: "74", verdict: "FAIL" });
    expect(calculateVariation("100", "75.00", 75)).toEqual({ percent: "75", verdict: "PASS" });
    expect(calculateVariation("100", "59.99", 60)).toEqual({ percent: "59", verdict: "FAIL" });
    expect(calculateVariation("100", "60", 60)).toEqual({ percent: "60", verdict: "PASS" });
    expect(calculateVariation("0", "7.40", 75)).toBeUndefined();
  });
});
