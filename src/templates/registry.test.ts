import { describe, expect, it } from "vitest";
import { TEMPLATE_REGISTRY } from "./registry";

describe("test template registry", () => {
  it("registers both UL direct plug-in families with twelve fixed plug-pin rows", () => {
    for (const familyId of ["family-blade-securement", "family-input-contact-security"]) {
      const rows = TEMPLATE_REGISTRY[familyId].createInitialRows?.();
      expect(rows).toHaveLength(12);
      expect(rows?.slice(0, 4).map((row) => row.plugPin)).toEqual(["Blade 1", "Blade 2", "Blade 1 and 2", "Earthing Pin"]);
      expect(rows?.slice(4, 8).map((row) => row.plugPin)).toEqual(rows?.slice(0, 4).map((row) => row.plugPin));
      expect(rows?.map((row) => row.plugPinGroup)).toEqual([1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3]);
      expect(rows?.every((row) => row.verdict === undefined)).toBe(true);
      expect(rows?.every((row) => row.limitMm === (familyId === "family-blade-securement" ? "2.4" : undefined))).toBe(true);
    }
  });

  it("registers a dedicated 6.2.2 result editor without measurement rows", () => {
    const template = TEMPLATE_REGISTRY["family-power-source-circuit-classification"];
    expect(template.resultEditor).toBeDefined();
    expect(template.createInitialRows?.()).toEqual([]);
  });
});
