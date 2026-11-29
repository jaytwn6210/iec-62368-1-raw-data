import { describe, expect, it } from "vitest";
import { getTestItemDefinition, TEST_CATALOG } from "./catalog";
import { previewProject } from "./model";

describe("provided test item catalog", () => {
  it("contains 16 selectable families with matching edition revisions", () => {
    expect(TEST_CATALOG).toHaveLength(16);
    expect(new Set(TEST_CATALOG.map((item) => item.id)).size).toBe(16);
    for (const item of TEST_CATALOG) {
      expect(item.revisions.map((revision) => revision.edition).sort()).toEqual([...item.editions].sort());
    }
  });

  it("removes the plain Annex B.2.5 Input test from selection while retaining old project lookup", () => {
    expect(TEST_CATALOG.some((item) => item.id === "family-input-test")).toBe(false);
    expect(TEST_CATALOG.find((item) => item.id === "family-input-test-verification")?.name).toBe("Input test (驗算)");
    expect(getTestItemDefinition("family-input-test")?.name).toBe("Input test");
  });

  it("marks all three completed 4.7 templates as implemented", () => {
    expect(TEST_CATALOG.filter((item) => item.templateStatus === "implemented").map((item) => item.id)).toEqual([
      "family-plug-torque",
      "family-blade-securement",
      "family-input-contact-security",
      "family-rack-mounting",
      "family-input-test-verification",
    ]);
    expect(TEST_CATALOG.filter((item) => item.templateStatus === "layout_ready").map((item) => item.id)).toEqual([
      "family-power-source-circuit-classification",
      "family-mechanical-energy-fan-blades",
      "family-m4-drop",
      "family-annex-q1",
      "family-transformer-construction",
      "family-insulation-requirements-5-4",
      "family-atx-formula",
    ]);
  });

  it("keeps the E4 modular LFC test edition-specific", () => {
    const item = TEST_CATALOG.find((candidate) => candidate.id === "family-tubing-compatibility-modular-lfc");
    expect(item?.editions).toEqual(["4"]);
    expect(item?.revisions[0].clause).toBe("Annex G.15.3.4");
  });

  it("preserves temperature edition differences and review status", () => {
    const item = TEST_CATALOG.find((candidate) => candidate.id === "family-temperature-rise");
    expect(item?.revisions.find((revision) => revision.edition === "2")?.tableVariant).toBe("E2");
    expect(item?.revisions.find((revision) => revision.edition === "3")?.needsReview).toBe(true);
    expect(item?.revisions.find((revision) => revision.edition === "4")?.tableVariant).toBe("E3-E4");
  });

  it("separates the 6.2.2 E2 output format while sharing E3 and E4", () => {
    const item = TEST_CATALOG.find((candidate) => candidate.id === "family-power-source-circuit-classification");
    expect(item?.sharingMode).toBe("edition_specific");
    expect(item?.revisions.map((revision) => revision.clause)).toEqual(["6.2.2", "6.2.2", "6.2.2"]);
    expect(item?.revisions.find((revision) => revision.edition === "2")?.tableVariant).toBe("E2");
    expect(item?.revisions.find((revision) => revision.edition === "3")?.tableVariant).toBe("E3-E4");
    expect(item?.revisions.find((revision) => revision.edition === "4")?.tableVariant).toBe("E3-E4");
  });

  it("shows placeholder codes and the supplied clearance test name", () => {
    expect(TEST_CATALOG.find((item) => item.id === "family-transformer-construction")?.code).toBe("--");
    expect(TEST_CATALOG.find((item) => item.id === "family-atx-formula")?.code).toBe("--");
    const plasticFan = TEST_CATALOG.find((item) => item.id === "family-mechanical-energy-fan-blades");
    expect(plasticFan?.name).toBe("Mechanical energy source classifications (Plastic Fan)");
    expect(plasticFan?.revisions.map((revision) => revision.displayName)).toEqual(Array(3).fill(plasticFan?.name));
    const clearance = TEST_CATALOG.find((item) => item.id === "family-insulation-requirements-5-4");
    expect(clearance?.code).toBe("--");
    expect(clearance?.name).toBe("Minimum Clearances/Creepage distance");
    expect(clearance?.revisions.map((revision) => revision.displayName)).toEqual(Array(3).fill("Minimum Clearances/Creepage distance"));
  });

  it("starts the preview with one Test Run and twelve fixed UL rows", () => {
    const project = previewProject();
    expect(project.selectedTestItemIds).toEqual([]);
    expect(project.activeTestItemId).toBeUndefined();
    expect(project.groupsByTestItem["family-plug-torque"]).toHaveLength(1);
    expect(project.groupsByTestItem["family-blade-securement"][0].rows).toHaveLength(12);
    expect(project.groupsByTestItem["family-input-contact-security"][0].rows).toHaveLength(12);
    expect(project.groupsByTestItem["family-power-source-circuit-classification"]).toHaveLength(1);
    expect(project.groupsByTestItem["family-power-source-circuit-classification"][0].rows).toEqual([]);
  });
});
