import { describe, expect, it } from "vitest";
import { TEMPLATE_REGISTRY } from "./registry";

describe("test template registry", () => {
  it("keeps the removed Input test available only for old projects and registers the verification editor", () => {
    expect(TEMPLATE_REGISTRY["family-input-test"].editor).toBeDefined();
    expect(TEMPLATE_REGISTRY["family-input-test-verification"].editor).not.toBe(TEMPLATE_REGISTRY["family-input-test"].editor);
    expect(TEMPLATE_REGISTRY["family-input-test-verification"].resultEditor).toBeDefined();
    expect(TEMPLATE_REGISTRY["family-input-test-verification"].createInitialRows?.()).toHaveLength(8);
  });
  it("registers the 8.11 data and result templates", () => {
    const template = TEMPLATE_REGISTRY["family-rack-mounting"];
    expect(template.editor).toBeDefined();
    expect(template.resultEditor).toBeDefined();
    expect(template.createInitialRows?.()).toEqual([]);
  });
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
    expect(TEMPLATE_REGISTRY["family-blade-securement"].resultEditor).toBeDefined();
    expect(TEMPLATE_REGISTRY["family-input-contact-security"].resultEditor).toBeDefined();
  });

  it("registers a dedicated 6.2.2 result editor with six measurement rows", () => {
    const template = TEMPLATE_REGISTRY["family-power-source-circuit-classification"];
    expect(template.resultEditor).toBeDefined();
    const rows = template.createInitialRows?.();
    expect(rows).toHaveLength(6);
    expect(rows?.map((row) => row.sequence)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(rows?.every((row) => row.voltsV === "" && row.loadA === "" && row.apparentPowerVa === "")).toBe(true);
  });

  it("reuses the six-row measurement layout for Annex Q.1", () => {
    const template = TEMPLATE_REGISTRY["family-annex-q1"];
    expect(template.editor).toBe(TEMPLATE_REGISTRY["family-power-source-circuit-classification"].editor);
    expect(template.resultEditor).toBeDefined();
    expect(template.createInitialRows?.()).toHaveLength(6);
  });

  it("reuses the clearance table for Transformer Construction with independent 28-row data", () => {
    const clearance = TEMPLATE_REGISTRY["family-insulation-requirements-5-4"];
    const transformer = TEMPLATE_REGISTRY["family-transformer-construction"];
    expect(transformer.editor).toBe(clearance.editor);
    const clearanceRows = clearance.createInitialRows?.();
    const transformerRows = transformer.createInitialRows?.();
    expect(clearanceRows).toHaveLength(28);
    expect(transformerRows).toHaveLength(28);
    expect(transformerRows?.[0].id).not.toBe(clearanceRows?.[0].id);
  });

  it("uses the G.15 editor and result layout for modular LFC", () => {
    const shared = TEMPLATE_REGISTRY["family-tubing-compatibility-e2"];
    const modular = TEMPLATE_REGISTRY["family-tubing-compatibility-modular-lfc"];
    expect(modular.editor).toBe(shared.editor);
    expect(modular.resultEditor).toBe(shared.resultEditor);
    expect(modular.createInitialRows?.()).toEqual([]);
  });
});
