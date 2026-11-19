import { describe, expect, it } from "vitest";
import { TEMPLATE_REGISTRY } from "./registry";

describe("test template registry", () => {
  it("registers both UL direct plug-in families with fifteen plug-pin rows", () => {
    for (const familyId of ["family-blade-securement", "family-input-contact-security"]) {
      const rows = TEMPLATE_REGISTRY[familyId].createInitialRows?.();
      expect(rows).toHaveLength(15);
      expect(rows?.slice(0, 4).map((row) => row.plugPin)).toEqual(["Blade 1", "Blade 2", "Earthing Pin", "Blade 1 and 2"]);
      expect(rows?.every((row) => row.limitMm === "2.4" && row.verdict === undefined)).toBe(true);
    }
  });
});
