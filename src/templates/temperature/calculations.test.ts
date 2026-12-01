import { describe, expect, it } from "vitest";
import { newProject } from "../../domain/model";
import { createTemperatureData, duplicateTemperatureData, ensureInitialTemperatureRun, isAtOrBelow, parsePointPaste, recalculateTemperatureData, replacePointCategory, shiftTemperature, TEMPERATURE_ITEM_ID } from "./calculations";

describe("Temperature measurements", () => {
  it("reserves exactly one Test Run 1 when the item first opens", () => {
    const project = { ...newProject(), selectedTestItemIds: [TEMPERATURE_ITEM_ID] };
    const initialized = ensureInitialTemperatureRun(project);
    expect(initialized.groupsByTestItem[TEMPERATURE_ITEM_ID]).toMatchObject([{ name: "Test Run 1", rows: [] }]);
    expect(initialized.activeGroupId).toBe(initialized.groupsByTestItem[TEMPERATURE_ITEM_ID][0].id);
    expect(ensureInitialTemperatureRun(initialized)).toBe(initialized);
    const voided = { ...initialized, groupsByTestItem: { [TEMPERATURE_ITEM_ID]: [{ ...initialized.groupsByTestItem[TEMPERATURE_ITEM_ID][0], voidedAt: "2026-01-01" }] } };
    expect(ensureInitialTemperatureRun(voided)).toBe(voided);
  });

  it("shifts with exact decimal values and judges the shifted number", () => {
    expect(shiftTemperature("61.2", "23.4", "35")).toBe("72.8");
    expect(shiftTemperature("31.2", "23.4", "25")).toBe("32.8");
    expect(shiftTemperature("59.95", "20.05", "25")).toBe("64.9");
    expect(isAtOrBelow("64.9", "64.8")).toBe(false);
  });

  it("keeps one condition independent of another and retains only mapped values", () => {
    const data = createTemperatureData();
    const component = { id: "component-1", name: "Part A", kind: "component" as const, channel: "CH0001", limitC: "72.8" };
    const accessible = { id: "accessible-1", name: "Surface A", kind: "accessible" as const, channel: "CH0002", limitC: "32" };
    data.points.push(component, accessible);
    data.conditions[0].actualAmbientC = "23.4";
    data.conditions[0].measurements = { [component.id]: { rawC: "61.2" }, [accessible.id]: { rawC: "31.2" } };
    const result = recalculateTemperatureData(data, { customer: "advantech", tmaC: "35" }, "2026-01-01T00:00:00.000Z");
    expect(result.conditions[0].measurements[component.id].result).toMatchObject({ shiftedC: "72.8", verdict: "PASS" });
    expect(result.conditions[0].measurements[accessible.id].result).toMatchObject({ shiftedC: "32.8", verdict: "FAIL" });
    expect(Object.keys(result.conditions[0].measurements)).toEqual([component.id, accessible.id]);
    expect(result.conditions[0].actualAmbientC).toBe("23.4");
  });

  it("reads point names and limits from Word table paste", () => {
    expect(parsePointPaste("CPU\t105\r\nTamb\t\r\nCover\t60")).toEqual([
      { name: "CPU", limitC: "105" }, { name: "Tamb", limitC: "" }, { name: "Cover", limitC: "60" },
    ]);
  });

  it("replaces one pasted category while retaining the other category and matching measurements", () => {
    const data = createTemperatureData();
    data.points.push(
      { id: "component-a", name: "Part A", kind: "component", channel: "CH0001", limitC: "100" },
      { id: "component-b", name: "Part B", kind: "component", channel: "CH0002", limitC: "100" },
      { id: "accessible-a", name: "Cover", kind: "accessible", channel: "CH0003", limitC: "60" },
    );
    data.conditions[0].measurements = {
      "component-a": { rawC: "40" }, "component-b": { rawC: "45" }, "accessible-a": { rawC: "30" },
    };
    data.conditions[0].channels = { "component-a": "CH0001", "component-b": "CH0002", "accessible-a": "CH0003" };

    const componentPaste = replacePointCategory(data, "component", [
      { name: "Part A", limitC: "105" }, { name: "Part C", limitC: "110" },
    ]);
    expect(componentPaste.points.map((point) => point.kind)).toEqual(["component", "component", "ambient", "accessible", "ambient"]);
    expect(componentPaste.points.find((point) => point.name === "Part A")).toMatchObject({ id: "component-a", channel: "CH0001", limitC: "105" });
    expect(componentPaste.points.find((point) => point.name === "Cover")).toMatchObject({ id: "accessible-a", channel: "CH0003" });
    expect(Object.keys(componentPaste.conditions[0].measurements).sort()).toEqual(["accessible-a", "component-a"]);

    const accessiblePaste = replacePointCategory(componentPaste, "accessible", [{ name: "Cover", limitC: "65" }]);
    expect(accessiblePaste.points.find((point) => point.name === "Part A")?.limitC).toBe("105");
    expect(accessiblePaste.points.find((point) => point.name === "Cover")).toMatchObject({ id: "accessible-a", limitC: "65" });
    expect(accessiblePaste.conditions[0].channels?.["accessible-a"]).toBe("CH0003");
  });

  it("duplicates a Test Run without copying imported PDF values", () => {
    const data = createTemperatureData();
    data.conditions[0].actualAmbientC = "23.4";
    data.conditions[0].measurements = { point: { rawC: "61.2" } };
    const copy = duplicateTemperatureData(data);
    expect(copy.conditions[0].measurements).toEqual({});
    expect(copy.conditions[0].actualAmbientC).toBeUndefined();
    expect(copy.points[0].id).not.toBe(data.points[0].id);
  });
});
