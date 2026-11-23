import { describe, expect, it } from "vitest";
import type { AtxFormulaInputs } from "../../domain/model";
import { atxInputError, calculateAtx, emptyAtxInputs } from "./calculations";

const example: AtxFormulaInputs = {
  current33A: "25", current5A: "25", current12A: "83.34", currentNeg12A: "0.3", current5VsbA: "2.5", totalPowerW: "1000", combinedPowerW: "150",
};

describe("ATX Formula example", () => {
  it("reproduces all three supplied conditions after rounding currents upward", () => {
    const result = calculateAtx(example, "2026-11-23T00:00:00.000Z")!;
    expect(result.conditions.map((row) => row.primaryRail)).toEqual(["v33", "v5", "v12"]);
    expect(result.conditions.map((row) => [row.currentsA.v33, row.currentsA.v5, row.currentsA.v12, row.currentsA.vNeg12, row.currentsA.v5Vsb, row.totalPowerW])).toEqual([
      ["25", "13.5", "69.5", "0.3", "2.5", "1000.1"],
      ["7.58", "25", "69.5", "0.3", "2.5", "1000.114"],
      ["0", "0", "83.34", "0", "0", "1000.08"],
    ]);
    expect(result.conditions.map((row) => row.combinedPowerW)).toEqual(["150", "150.014", "0"]);
    expect(result.conditions[1].exactCurrentsA.v33).toBe("250/33");
    expect(result.conditions.map((row) => row.warnings.length)).toEqual([1, 2, 1]);
    expect(result.inputSnapshot).toEqual(example);
  });

  it("waits for all seven valid inputs and keeps zero current valid", () => {
    expect(calculateAtx(emptyAtxInputs(), "now")).toBeUndefined();
    expect(calculateAtx({ ...example, current5VsbA: "" }, "now")).toBeUndefined();
    expect(calculateAtx({ ...example, current5VsbA: "0" }, "now")).toBeDefined();
    expect(atxInputError("current33A", "-1")).toBeDefined();
    expect(atxInputError("totalPowerW", "0")).toBeDefined();
  });

  it("caps a computed rail at its rated current and retains over-limit warnings", () => {
    const capped = calculateAtx({ ...example, current12A: "50" }, "now")!;
    expect(capped.conditions[0].currentsA.v12).toBe("50");
    expect(capped.conditions[1].currentsA.v12).toBe("50");
    const impossible = calculateAtx({ ...example, combinedPowerW: "50" }, "now")!;
    expect(impossible.conditions[0].warnings.some((message) => message.includes("3.3 Vdc + 5 Vdc"))).toBe(true);
  });
});
