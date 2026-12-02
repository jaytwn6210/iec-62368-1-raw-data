import { describe, expect, it } from "vitest";
import { TEST_CATALOG } from "./catalog";

describe("test item catalog", () => {
  it("includes every item from the user supplied catalog without losing legacy IDs", () => {
    expect(TEST_CATALOG).toHaveLength(18);
    expect(new Set(TEST_CATALOG.map((item) => item.id)).size).toBe(18);
    expect(TEST_CATALOG.map((item) => item.id)).toEqual(expect.arrayContaining([
      "family-plug-torque", "family-blade-securement", "family-temperature-rise",
      "family-ps-fault", "family-m4-drop", "family-annex-q1",
      "family-input-contact-security", "family-power-source-circuit-classification",
      "family-mechanical-energy-fan-blades", "family-rack-mounting", "family-input-test",
      "family-input-test-verification", "family-tubing-compatibility",
      "family-tubing-compatibility-modular-lfc", "family-ringing-signal-method-a-europe",
      "family-transformer-construction", "family-insulation-requirements-5-4",
      "family-atx-formula",
    ]));
    expect(TEST_CATALOG.find((item) => item.id === "family-tubing-compatibility-modular-lfc")?.editions).toEqual(["4"]);
  });
});
