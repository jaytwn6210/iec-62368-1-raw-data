// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { newProject, type MeasurementGroup } from "../domain/model";
import { createInitialH2Rows, H2_FAMILY_ID } from "../templates/annex-h2/calculations";
import { createInitialUlPlugPinRows } from "../templates/plug-torque/calculations";
import { createPlugTorqueRow } from "../templates/plug-torque/calculations";
import { collectProjectResultSections } from "./project-results";

function run(id: string, rows: MeasurementGroup["rows"]): MeasurementGroup {
  return { id, name: "Test Run 1", sortOrder: 0, rows };
}

describe("whole-project calculation result export", () => {
  it("includes every selected item and the 4.7 UL result table", () => {
    const project = newProject();
    project.selectedEditions = ["2", "3", "4"];
    project.selectedTestItemIds = [H2_FAMILY_ID, "family-blade-securement"];
    project.groupsByTestItem = {
      [H2_FAMILY_ID]: [run("h2", createInitialH2Rows())],
      "family-blade-securement": [{ ...run("blade", createInitialUlPlugPinRows()), eutDescription: "Model A" }],
    };
    const sections = collectProjectResultSections(project);
    expect(sections).toHaveLength(2);
    expect(sections[0].title).toContain("Annex H.2");
    expect(sections[0].title).toContain("Telephone");
    expect(sections[0].table?.rows.length).toBeGreaterThan(1);
    expect(sections[1].title).toContain("4.7");
    expect(sections[1].table?.rows).toHaveLength(4);
    expect(sections[1].table?.rows[1].cells[0].textContent).toBe("Model A");
    expect(sections[1].table?.rows[1].cells[1].textContent).toBe("--");
  });

  it("exports all selected editions of 8.11 and skips voided Test Runs", () => {
    const project = newProject();
    project.selectedEditions = ["2", "3", "4"];
    project.selectedTestItemIds = ["family-rack-mounting"];
    project.groupsByTestItem = {
      "family-rack-mounting": [run("active", []), { ...run("void", []), voidedAt: "2026-12-05T00:00:00.000Z" }],
    };
    const sections = collectProjectResultSections(project);
    expect(sections.map((section) => section.title)).toEqual([
      expect.stringContaining("E2"), expect.stringContaining("E3"), expect.stringContaining("E4"),
    ]);
    expect(sections.every((section) => Boolean(section.table))).toBe(true);
    expect(sections.every((section) => !section.table?.textContent?.includes("void"))).toBe(true);
  });

  it("reports a selected result page with no Test Run", () => {
    const project = newProject();
    project.selectedTestItemIds = [H2_FAMILY_ID];
    const sections = collectProjectResultSections(project);
    expect(sections).toHaveLength(1);
    expect(sections[0].note).toContain("尚無 Test Run");
  });

  it("includes the 4.7 result table in the whole-project Word export", () => {
    const project = newProject();
    project.selectedTestItemIds = ["family-plug-torque"];
    project.groupsByTestItem = { "family-plug-torque": [run("torque", [{ ...createPlugTorqueRow(1, "Left"), startPositionCm: "10", endPositionCm: "20" }])] };
    const sections = collectProjectResultSections(project);
    expect(sections).toHaveLength(1);
    expect(sections[0].table?.rows[2].cells[2].textContent).toBe("0.18");
    expect(sections[0].note).toBeUndefined();
  });

  it("includes the 4.7 UL input contacts result table with both displacement labels", () => {
    const project = newProject();
    project.selectedEditions = ["2"];
    project.selectedTestItemIds = ["family-input-contact-security"];
    const rows = createInitialUlPlugPinRows();
    rows[2] = { ...rows[2], beforeLengthMm: "10", afterLengthMm: "11" };
    project.groupsByTestItem = { "family-input-contact-security": [run("contacts", rows)] };
    const sections = collectProjectResultSections(project);
    expect(sections).toHaveLength(1);
    expect(sections[0].table?.tHead?.rows[0].cells[0].rowSpan).toBe(2);
    expect(sections[0].table?.tHead?.rows[0].cells[1].colSpan).toBe(3);
    expect(sections[0].table?.tBodies[0].rows[0].cells[3].textContent).toBe("Both Blades: 1 / Earthing Pin: -");
  });
});
