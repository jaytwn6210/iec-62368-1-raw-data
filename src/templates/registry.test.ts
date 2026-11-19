import { describe, expect, it } from "vitest";
import { TEMPLATE_REGISTRY } from "./registry";

describe("test template registry", () => {
  it("registers both UL direct plug-in families with three layout-only rows", () => {
    for (const familyId of ["family-blade-securement", "family-input-contact-security"]) {
      const rows = TEMPLATE_REGISTRY[familyId].createInitialRows?.();
      expect(rows?.map((row) => row.eutPosition)).toEqual(["輸出朝下", "輸出朝上", "輸出朝右"]);
      expect(rows?.every((row) => row.weightN === "" && row.limitNm === "" && row.verdict === undefined)).toBe(true);
    }
  });
});
