import { describe, expect, it } from "vitest";
import { deserializeProject, serializeProject } from "../data/project-store";
import { newProject, uid } from "./model";
import { calculateRackMounting, emptyRackMountingData, formatRackKg, formatRackSuggestedForceKg, RACK_MOUNTING_ID, reconcileRackMountingEditions, updateRackMountingData, upgradeRackMountingRules } from "./rack-mounting";

describe("8.11 rack mounting", () => {
  it("uses exact decimal inputs, selects the larger option, and caps only E3/E4", () => {
    const e2 = calculateRackMounting("100", "2", "12", "2026-01-01")!;
    expect(e2).toMatchObject({ option1Kg: "83.7", option2Kg: "104.1", selectedOption: 2, selectedKg: "104.1", suggestedAdditionalForceKg: "104.1", ruleVersion: "rack-811-e2-v2" });
    const e3 = calculateRackMounting("100", "3")!;
    expect(e3.option2Kg).toBe("104.1");
    expect(e3.selectedOption).toBe(3);
    expect(e3.selectedKg).toBe("81.7");
    expect(e3.suggestedAdditionalForceKg).toBe("81.7");
    expect(e3.ruleVersion).toBe("rack-811-e34-v2");
    expect(calculateRackMounting("34", "2")?.selectedOption).toBe(2);
    expect(calculateRackMounting("34", "2")?.option2Kg).toBe("51");
    expect(calculateRackMounting("1", "2")?.selectedOption).toBe(1);
    expect(calculateRackMounting("100", "2")?.suggestedAdditionalForceKg).toBe("104.1");
    expect(calculateRackMounting("34", "4")?.selectedOption).toBe(2);
    expect(calculateRackMounting("34", "4")?.option2Kg).toBe("51");
    expect(calculateRackMounting("96", "3")?.selectedOption).toBe(3);
    expect(calculateRackMounting("2.27", "2")?.option1Kg).toBe("34.835");
    expect(formatRackKg("1.25")).toBe("1.3");
    expect(formatRackKg("-1.25")).toBe("-1.3");
    expect(formatRackSuggestedForceKg("104.1")).toBe("105");
    expect(formatRackSuggestedForceKg("104")).toBe("104");
    expect(formatRackSuggestedForceKg("0.0001")).toBe("1");
    expect(formatRackSuggestedForceKg("-18.3")).toBe("-18");
    expect(formatRackSuggestedForceKg("invalid")).toBe("—");
    expect(calculateRackMounting("0", "2")).toBeUndefined();
    expect(calculateRackMounting("1.", "2")).toBeUndefined();
  });

  it("upgrades saved E2 v1 and E3/E4 v1 calculations without changing inputs", () => {
    const project = newProject();
    const current = calculateRackMounting("100", "2", "12")!;
    const e34 = calculateRackMounting("100", "3")!;
    project.groupsByTestItem[RACK_MOUNTING_ID] = [{ id: uid(), name: "Test Run 1", sortOrder: 0, rows: [], rackMounting: {
      ...emptyRackMountingData(), weightKgE2: "100", weightKgE34: "100", actualAdditionalForceKgE2: "12",
      resultE2: { ...current, ruleVersion: "rack-811-e2-v1", option2Kg: "54.1", selectedKg: "83.7", suggestedAdditionalForceKg: "-16.3" },
      resultE34: { ...e34, ruleVersion: "rack-811-e34-v1", option2Kg: "54.1", suggestedAdditionalForceKg: "-18.3" },
    } }];
    const upgraded = upgradeRackMountingRules(deserializeProject(serializeProject(project)));
    const data = upgraded.groupsByTestItem[RACK_MOUNTING_ID][0].rackMounting!;
    expect(data.weightKgE2).toBe("100");
    expect(data.actualAdditionalForceKgE2).toBe("12");
    expect(data.resultE2).toMatchObject({ ruleVersion: "rack-811-e2-v2", option2Kg: "104.1", suggestedAdditionalForceKg: "104.1" });
    expect(data.resultE34).toMatchObject({ ruleVersion: "rack-811-e34-v2", option2Kg: "104.1", suggestedAdditionalForceKg: "81.7" });
    expect(upgraded.audit.at(-1)?.action).toBe("calculation.rule-updated");
    expect(upgradeRackMountingRules(upgraded)).toBe(upgraded);
  });

  it("synchronizes equipment weight from any edition while retaining legacy force inputs", () => {
    let data = emptyRackMountingData();
    data = updateRackMountingData(data, "weightKg", "3", "25", ["3", "4"]);
    expect(data.weightKgE2).toBe("25");
    expect(data.weightKgE34).toBe("25");
    data = updateRackMountingData(data, "weightKg", "2", "30", ["2", "3", "4"]);
    expect(data.weightKgE34).toBe("30");
    data = updateRackMountingData(data, "weightKg", "4", "31", ["2", "3", "4"]);
    expect(data.weightKgE2).toBe("31");
    expect(data.weightKgE34).toBe("31");
    expect(data.resultE2?.inputSnapshot.weightKg).toBe("31");
    expect(data.resultE34?.inputSnapshot.weightKg).toBe("31");
    data = updateRackMountingData(data, "weightKg", "3", "32", ["2", "3", "4"]);
    expect(data.weightKgE2).toBe("32");
    expect(data.weightKgE34).toBe("32");
    data = updateRackMountingData(data, "actualAdditionalForceKg", "2", "4", ["2", "3", "4"]);
    data = updateRackMountingData(data, "actualAdditionalForceKg", "3", "5", ["2", "3", "4"]);
    expect(data.actualAdditionalForceKgE2).toBe("4");
    expect(data.actualAdditionalForceKgE34).toBe("5");
    data = updateRackMountingData(data, "weightKg", "4", "", ["2", "3", "4"]);
    expect(data.weightKgE2).toBe("");
    expect(data.weightKgE34).toBe("");
    expect(data.resultE2).toBeUndefined();
    expect(data.resultE34).toBeUndefined();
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
