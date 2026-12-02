import { describe, expect, it } from "vitest";
import { createTemperatureData, duplicateTemperatureData, editableTemperatureConditionName, isAtOrBelow, parseWordCells, pastePointColumn, recalculateTemperatureData, shiftTemperature, temperatureConditionLabel } from "./calculations";

describe("Temperature measurements", () => {
  it("uses entered condition names and hides old generated defaults without changing stored text", () => {
    expect(createTemperatureData().conditions).toHaveLength(4);
    expect(createTemperatureData("advantech").conditions).toHaveLength(2);
    expect(createTemperatureData().conditions[0].name).toBe("");
    expect(editableTemperatureConditionName("Condition 1")).toBe("");
    expect(temperatureConditionLabel("Condition 1")).toBe("未命名條件");
    expect(temperatureConditionLabel("Heating 180 V")).toBe("Heating 180 V");
  });
  it("shifts with exact decimal values and judges the shifted number", () => {
    expect(createTemperatureData().points).toMatchObject([{ name: "", kind: "component" }]);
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

  it("retains text limits and shifted values without inventing a PASS or FAIL", () => {
    const data = createTemperatureData();
    const point = { id: "component-text", name: "Part B", kind: "component" as const, channel: "CH0001", limitC: "See note" };
    data.points.unshift(point);
    data.conditions[0].actualAmbientC = "23.4";
    data.conditions[0].measurements = { [point.id]: { rawC: "61.2" } };
    const textResult = recalculateTemperatureData(data, { customer: "other", tmaC: "35" }, "2026-01-01T00:00:00.000Z");
    expect(textResult.points[0].limitC).toBe("See note");
    expect(textResult.conditions[0].measurements[point.id].result).toMatchObject({ shiftedC: "72.8", limitC: "See note" });
    expect(textResult.conditions[0].measurements[point.id].result?.verdict).toBeUndefined();
    const numericResult = recalculateTemperatureData({ ...data, points: [{ ...point, limitC: "72.8" }, ...data.points.slice(1)] }, { customer: "other", tmaC: "35" });
    expect(numericResult.conditions[0].measurements[point.id].result?.verdict).toBe("PASS");
  });

  it("reads Word table cells from left to right, then top to bottom", () => {
    expect(parseWordCells("Part A\tPart B\r\nPart C\tPart D\r\n")).toEqual(["Part A", "Part B", "Part C", "Part D"]);
    expect(parseWordCells("105\t110\n60\t65")).toEqual(["105", "110", "60", "65"]);
  });

  it("fills names and limits downward from the chosen row without changing channels or measurements", () => {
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

    const named = pastePointColumn(data, "component", "component-b", "name", ["Part C", "Part D"]);
    expect(named.points.map((point) => point.kind)).toEqual(["component", "component", "component", "component", "accessible"]);
    expect(named.points.slice(0, 4).map((point) => point.name)).toEqual(["", "Part A", "Part C", "Part D"]);
    expect(named.points[2]).toMatchObject({ id: "component-b", channel: "CH0002", limitC: "100" });
    const limited = pastePointColumn(named, "component", "component-a", "limitC", ["105", "110"]);
    expect(limited.points.slice(0, 4).map((point) => point.limitC)).toEqual(["", "105", "110", ""]);
    expect(limited.points.find((point) => point.id === "accessible-a")).toMatchObject({ name: "Cover", channel: "CH0003", limitC: "60" });
    expect(limited.conditions[0]).toEqual(data.conditions[0]);
  });

  it("duplicates a Test Run without copying imported PDF values", () => {
    const data = createTemperatureData();
    data.resultFormat = "tuv-rh";
    data.conditions[0].actualAmbientC = "23.4";
    data.conditions[0].measurements = { point: { rawC: "61.2" } };
    const copy = duplicateTemperatureData(data);
    expect(copy.conditions[0].measurements).toEqual({});
    expect(copy.conditions[0].actualAmbientC).toBeUndefined();
    expect(copy.points[0].id).not.toBe(data.points[0].id);
    expect(copy.resultFormat).toBe("tuv-rh");
  });

  it("keeps unmatched PDF value rows when fewer names are pasted", () => {
    const data = createTemperatureData();
    data.points.unshift(
      { id: "blank-1", name: "", kind: "component", channel: "CH0001", limitC: "" },
      { id: "blank-2", name: "", kind: "component", channel: "CH0002", limitC: "" },
    );
    data.conditions[0].measurements = { "blank-1": { rawC: "40.1" }, "blank-2": { rawC: "41.2" } };
    const updated = pastePointColumn(data, "component", "blank-1", "name", ["Part A"]);
    expect(updated.points.slice(0, 2)).toMatchObject([
      { id: "blank-1", name: "Part A", channel: "CH0001" },
      { id: "blank-2", name: "", channel: "CH0002" },
    ]);
    expect(updated.conditions[0].measurements["blank-2"].rawC).toBe("41.2");
  });
});
