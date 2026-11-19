import { describe, expect, it } from "vitest";
import { TEST_CATALOG } from "./catalog";

describe("provided test item catalog", () => {
  it("contains 17 stable families with matching edition revisions", () => {
    expect(TEST_CATALOG).toHaveLength(17);
    expect(new Set(TEST_CATALOG.map((item) => item.id)).size).toBe(17);
    for (const item of TEST_CATALOG) {
      expect(item.revisions.map((revision) => revision.edition).sort()).toEqual([...item.editions].sort());
    }
  });

  it("distinguishes the completed 4.7 template from the two UL layout-only templates", () => {
    expect(TEST_CATALOG.filter((item) => item.templateStatus === "implemented").map((item) => item.id)).toEqual(["family-plug-torque"]);
    expect(TEST_CATALOG.filter((item) => item.templateStatus === "layout_ready").map((item) => item.id)).toEqual([
      "family-blade-securement",
      "family-input-contact-security",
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
});
