import { describe, expect, it } from "vitest";
import { deserializeProject, serializeProject } from "../data/project-store";
import { newProject, uid } from "./model";
import { calculateRackMounting, emptyRackMountingData, formatRackKg, RACK_MOUNTING_ID, reconcileRackMountingEditions, updateRackMountingData } from "./rack-mounting";

describe("8.11 rack mounting", () => {
  it("uses exact decimal inputs, selects the larger option, and caps only E3/E4", () => {
    const e2 = calculateRackMounting("100", "2", "12", "2026-01-01")!;
    expect(e2).toMatchObject({ option1Kg: "83.7", option2Kg: "54.1", selectedOption: 1, selectedKg: "83.7", suggestedAdditionalForceKg: "-16.3", ruleVersion: "rack-811-e2-v1" });
    const e3 = calculateRackMounting("100", "3")!;
    expect(e3.selectedOption).toBe(3);
    expect(e3.selectedKg).toBe("81.7");
    expect(e3.suggestedAdditionalForceKg).toBe("-18.3");
    expect(calculateRackMounting("34", "2")?.selectedOption).toBe(2);
    expect(calculateRackMounting("34", "4")?.selectedOption).toBe(2);
    expect(calculateRackMounting("96", "3")?.selectedOption).toBe(1);
    expect(calculateRackMounting("2.27", "2")?.option1Kg).toBe("34.835");
    expect(formatRackKg("1.25")).toBe("1.3");
    expect(formatRackKg("-1.25")).toBe("-1.3");
    expect(calculateRackMounting("0", "2")).toBeUndefined();
    expect(calculateRackMounting("1.", "2")).toBeUndefined();
  });

  it("synchronizes weight and keeps E2 actual force separate from shared E3/E4 actual force", () => {
    let data = emptyRackMountingData();
    data = updateRackMountingData(data, "weightKg", "3", "25", ["3", "4"]);
    expect(data.weightKgE2).toBe("");
    data = updateRackMountingData(data, "weightKg", "2", "30", ["2", "3", "4"]);
    expect(data.weightKgE34).toBe("30");
    data = updateRackMountingData(data, "weightKg", "4", "31", ["2", "3", "4"]);
    expect(data.weightKgE2).toBe("30");
    expect(data.weightKgE34).toBe("30");
    data = updateRackMountingData(data, "actualAdditionalForceKg", "2", "4", ["2", "3", "4"]);
    data = updateRackMountingData(data, "actualAdditionalForceKg", "3", "5", ["2", "3", "4"]);
    expect(data.actualAdditionalForceKgE2).toBe("4");
    expect(data.actualAdditionalForceKgE34).toBe("5");
  });

  it("takes the viewed version on later coupling and reopens without source files", () => {
    const project = newProject();
    project.selectedEditions = ["2"];
    project.groupsByTestItem[RACK_MOUNTING_ID] = [{ id: uid(), name: "Test Run 1", sortOrder: 0, rows: [], rackMounting: { ...emptyRackMountingData(), weightKgE2: "12.34", weightKgE34: "56.78" } }];
    const linked = reconcileRackMountingEditions(project, ["2", "3"], "2");
    const reopened = deserializeProject(serializeProject(linked)).groupsByTestItem[RACK_MOUNTING_ID][0].rackMounting!;
    expect(reopened.weightKgE34).toBe("12.34");
    expect(reopened.resultE34?.selectedKg).toBe(calculateRackMounting("12.34", "3")?.selectedKg);
    expect(JSON.stringify(reopened)).not.toContain("rawData");
  });
});
