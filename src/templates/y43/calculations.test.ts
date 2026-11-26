import { describe, expect, it } from "vitest";
import { displayAverage, exactAverage } from "./calculations";

describe("Y.4.3 three sample average", () => {
  it("retains the exact rational value and formats the supplied PDFs", () => {
    expect(exactAverage(["6.400", "6.400", "6.733"])).toBe("6511/1000");
    expect(displayAverage(exactAverage(["6.400", "6.400", "6.733"]))).toBe("6.511");
    expect(displayAverage(exactAverage(["390.985", "384.775", "400.983"]))).toBe("392.248");
    expect(displayAverage(exactAverage(["7.267", "7.000", "7.133"]))).toBe("7.133");
    expect(displayAverage(exactAverage(["372.423", "368.159", "369.635"]))).toBe("370.072");
  });
});
