import { describe, expect, it } from "vitest";
import { newProject } from "../../domain/model";
import { ambientRule, applyTemperatureEditions, createTemperatureCondition, createTemperatureData, createTemperatureDataWithPointSetup, duplicateTemperatureData, editableTemperatureConditionName, isAtOrBelow, parseWordCells, pastePointColumn, processTemperatureValue, recalculateTemperatureData, reserveAdvantechConditions, shiftTemperature, temperatureConditionLabel, temperatureSettingsForGroup, upgradeTemperatureResultRules } from "./calculations";

describe("Temperature measurements", () => {
  it("keeps each run's Tma independent through edition recalculation and supports legacy fallback", () => {
    const project = newProject();
    project.temperatureSettings = { customer: "other", tmaC: "35" };
    const makeData = (tmaC?: string) => {
      const data = createTemperatureData();
      const point = { ...data.points[0], name: "Component", limitC: "90" };
      data.points[0] = point;
      data.conditions[0] = { ...data.conditions[0], actualAmbientC: "20", measurements: { [point.id]: { rawC: "60" } } };
      if (tmaC !== undefined) data.tmaC = tmaC;
      return data;
    };
    project.groupsByTestItem["family-temperature-rise"] = [
      { id: "first", name: "Test Run 1", sortOrder: 0, rows: [], temperature: makeData("40") },
      { id: "second", name: "Test Run 2", sortOrder: 1, rows: [], temperature: makeData("45") },
      { id: "legacy", name: "Test Run 3", sortOrder: 2, rows: [], temperature: makeData() },
    ];
    const changed = applyTemperatureEditions(project, ["2"]);
    const runs = changed.groupsByTestItem["family-temperature-rise"];
    expect(runs.map((run) => temperatureSettingsForGroup(changed, run).tmaC)).toEqual(["40", "45", "35"]);
    expect(runs.map((run) => Object.values(run.temperature!.conditions[0].measurements)[0].result?.shiftedC)).toEqual(["80.0", "85.0", "75.0"]);
  });

  it("copies previous run point names and limits independently without carrying measurements", () => {
    const source = createTemperatureData();
    source.points = [
      { id: "a", name: "Component", kind: "component", channel: "CH1", limitC: "80" },
      { id: "b", name: "Enclosure", kind: "accessible", channel: "CH2", limitC: "60" },
    ];
    const namesOnly = createTemperatureDataWithPointSetup(source, "other", { names: true, limits: false });
    const limitsOnly = createTemperatureDataWithPointSetup(source, "other", { names: false, limits: true });
    expect(namesOnly.points.map((point) => [point.name, point.kind, point.limitC, point.channel])).toEqual([["Component", "component", "", ""], ["Enclosure", "accessible", "", ""]]);
    expect(limitsOnly.points.map((point) => [point.name, point.kind, point.limitC, point.channel])).toEqual([["", "component", "80", ""], ["", "accessible", "60", ""]]);
    expect(namesOnly.conditions.every((condition) => Object.keys(condition.measurements).length === 0)).toBe(true);
  });

  it("uses entered condition names and hides old generated defaults without changing stored text", () => {
    expect(createTemperatureData().conditions).toHaveLength(4);
    expect(createTemperatureData("advantech").conditions).toHaveLength(2);
    expect(createTemperatureData().conditions[0].name).toBe("");
    expect(editableTemperatureConditionName("Condition 1")).toBe("");
    expect(temperatureConditionLabel("Condition 1")).toBe("未命名條件");
    expect(temperatureConditionLabel("Heating 180 V")).toBe("Heating 180 V");
  });
  it("reserves two Advantech conditions while preserving used or expanded conditions", () => {
    const blank = createTemperatureData("other");
    expect(reserveAdvantechConditions(blank).conditions).toHaveLength(2);
    expect(blank.conditions).toHaveLength(4);

    blank.conditions[2].name = "Heating 264 V";
    expect(reserveAdvantechConditions(blank).conditions.map((condition) => condition.id)).toEqual(blank.conditions.slice(0, 3).map((condition) => condition.id));
    blank.conditions[3].measurements = { point: { rawC: "52.1" } };
    expect(reserveAdvantechConditions(blank).conditions).toHaveLength(4);

    const expanded = { ...blank, conditions: [...blank.conditions, createTemperatureCondition(5)] };
    expect(reserveAdvantechConditions(expanded)).toBe(expanded);
    const reduced = { ...blank, conditions: blank.conditions.slice(0, 1) };
    expect(reserveAdvantechConditions(reduced).conditions).toHaveLength(2);
  });
  it("shifts with exact decimal values and judges the shifted number", () => {
    expect(createTemperatureData().points).toMatchObject([{ name: "", kind: "component" }]);
    expect(shiftTemperature("61.2", "23.4", "35")).toBe("72.8");
    expect(shiftTemperature("31.2", "23.4", "25")).toBe("32.8");
    expect(shiftTemperature("59.95", "20.05", "25")).toBe("64.9");
    expect(isAtOrBelow("64.9", "64.8")).toBe(false);
  });

  it("processes two- and three-digit values according to each result version", () => {
    const samples = [
      ["25", "25.0", "25.0"], ["25.1", "25.1", "25.1"], ["25.9", "25.9", "25.9"],
      ["99", "99.0", "99.0"], ["99.9", "99.9", "99.9"],
      ["100", "100", "100"], ["123", "123", "123"], ["123.0", "123", "123"],
      ["123.1", "124", "123.1"], ["123.5", "124", "123.5"], ["123.9", "124", "123.9"],
      ["999", "999", "999"], ["999.1", "1000", "999.1"],
    ];
    for (const [raw, expectedDefault, expectedTuv] of samples) {
      expect(processTemperatureValue(raw, "default")).toBe(expectedDefault);
      expect(processTemperatureValue(raw, "tuv-rh")).toBe(expectedTuv);
    }
  });

  it("recalculates and judges from stored raw values on every version change", () => {
    const data = createTemperatureData();
    data.points = [{ id: "point", name: "Part A", kind: "component", channel: "CH1", limitC: "123.5" }];
    data.conditions[0].actualAmbientC = "25";
    data.conditions[0].measurements = { point: { rawC: "123.1" } };
    const settings = { customer: "other" as const, tmaC: "25" };
    const first = recalculateTemperatureData(data, settings);
    expect(first.conditions[0].measurements.point).toMatchObject({ rawC: "123.1", result: { shiftedC: "124", verdict: "FAIL", resultFormat: "default", ruleVersion: "temperature-shift-v2" } });
    const tuv = recalculateTemperatureData({ ...first, resultFormat: "tuv-rh" }, settings);
    expect(tuv.conditions[0].measurements.point).toMatchObject({ rawC: "123.1", result: { shiftedC: "123.1", verdict: "PASS", resultFormat: "tuv-rh" } });
    const again = recalculateTemperatureData({ ...tuv, resultFormat: "default" }, settings);
    expect(again.conditions[0].measurements.point.result?.shiftedC).toBe("124");
    expect(again.conditions[0].measurements.point.result?.verdict).toBe("FAIL");
  });

  it("prioritizes E2 and applies the E3/E4 ambient interval at both boundaries", () => {
    const data = createTemperatureData();
    data.points = [
      { id: "part", name: "Part", kind: "component", channel: "CH1", limitC: "51" },
      { id: "cover", name: "Cover", kind: "accessible", channel: "CH2", limitC: "31" },
    ];
    data.conditions[0].measurements = { part: { rawC: "50" }, cover: { rawC: "30" } };
    const settings = { customer: "other" as const, tmaC: "35" };
    for (const ambient of ["25", "30"]) {
      data.conditions[0].actualAmbientC = ambient;
      expect(ambientRule(ambient, ["3"])).toBe("measured");
      for (const editions of [["3"], ["4"], ["3", "4"]] as const) {
        const calculated = recalculateTemperatureData(data, settings, undefined, [...editions]);
        expect(calculated.conditions[0].measurements.part.result).toMatchObject({ shiftedC: "50.0", verdict: "PASS", ruleVersion: "temperature-shift-v3" });
        expect(calculated.conditions[0].measurements.cover.result).toMatchObject({ shiftedC: "30.0", verdict: "PASS" });
      }
    }
    data.conditions[0].actualAmbientC = "27.5";
    const e2 = recalculateTemperatureData(data, settings, undefined, ["2", "3", "4"]);
    expect(e2.conditions[0].measurements.part.result).toMatchObject({ shiftedC: "57.5", verdict: "FAIL", ruleVersion: "temperature-shift-v2" });
    expect(e2.conditions[0].measurements.cover.result).toMatchObject({ shiftedC: "27.5", verdict: "PASS" });
  });

  it("uses E2 shift below 25°C and blocks calculations above 30°C only for E3/E4", () => {
    const data = createTemperatureData();
    data.points = [{ id: "cover", name: "Cover", kind: "accessible", channel: "CH1", limitC: "31" }];
    data.conditions[0].measurements = { cover: { rawC: "30" } };
    const settings = { customer: "other" as const, tmaC: "35" };
    data.conditions[0].actualAmbientC = "24.9";
    expect(recalculateTemperatureData(data, settings, undefined, ["4"]).conditions[0].measurements.cover.result).toMatchObject({ shiftedC: "30.1", verdict: "PASS" });
    data.conditions[0].actualAmbientC = "30.1";
    expect(ambientRule("30.1", ["3"])).toBe("invalid");
    const invalid = recalculateTemperatureData(data, settings, undefined, ["3"]);
    expect(invalid.conditions[0].measurements.cover).toEqual({ rawC: "30" });
    expect(recalculateTemperatureData(data, settings, undefined, ["2", "4"]).conditions[0].measurements.cover.result?.verdict).toBe("PASS");
  });

  it("recalculates saved results from raw values when the selected IEC editions change", () => {
    const project = newProject();
    project.selectedEditions = ["2"];
    project.temperatureSettings = { customer: "other", tmaC: "35" };
    const data = createTemperatureData();
    data.points = [{ id: "part", name: "Part", kind: "component", channel: "CH1", limitC: "51" }];
    data.conditions[0].actualAmbientC = "27";
    data.conditions[0].measurements = { part: { rawC: "50" } };
    project.groupsByTestItem["family-temperature-rise"] = [{ id: "run-1", name: "Test Run 1", sortOrder: 0, rows: [], temperature: recalculateTemperatureData(data, project.temperatureSettings, undefined, ["2"]) }];
    const e3 = applyTemperatureEditions(project, ["3"]);
    expect(e3.groupsByTestItem["family-temperature-rise"][0].temperature?.conditions[0].measurements.part.result).toMatchObject({ shiftedC: "50.0", verdict: "PASS" });
    expect(project.groupsByTestItem["family-temperature-rise"][0].temperature?.conditions[0].measurements.part.result?.verdict).toBe("FAIL");
    const e2 = applyTemperatureEditions(e3, ["2", "3"]);
    expect(e2.groupsByTestItem["family-temperature-rise"][0].temperature?.conditions[0].measurements.part.result).toMatchObject({ shiftedC: "58.0", verdict: "FAIL" });
  });

  it("uses mode-processed inputs in the shift formula", () => {
    const data = createTemperatureData();
    data.points = [{ id: "point", name: "Part A", kind: "component", channel: "CH1", limitC: "175.5" }];
    data.conditions[0].actualAmbientC = "25";
    data.conditions[0].measurements = { point: { rawC: "99.9" } };
    const settings = { customer: "other" as const, tmaC: "100.1" };
    const standard = recalculateTemperatureData(data, settings);
    expect(standard.conditions[0].measurements.point.result).toMatchObject({ targetAmbientC: "101", actualAmbientC: "25.0", shiftedC: "176", verdict: "FAIL" });
    const tuv = recalculateTemperatureData({ ...data, resultFormat: "tuv-rh" }, settings);
    expect(tuv.conditions[0].measurements.point.result).toMatchObject({ targetAmbientC: "100.1", actualAmbientC: "25.0", shiftedC: "175", verdict: "PASS" });
  });

  it("upgrades saved v1 results from raw values without touching other runs", () => {
    const project = newProject();
    project.temperatureSettings = { customer: "other", tmaC: "25" };
    const data = createTemperatureData();
    data.points = [{ id: "point", name: "Part A", kind: "component", channel: "CH1", limitC: "123.5" }];
    data.conditions[0].actualAmbientC = "25";
    data.conditions[0].measurements = { point: { rawC: "123.1", result: { ruleVersion: "temperature-shift-v1", shiftedC: "123.1", targetAmbientC: "25", actualAmbientC: "25", limitC: "123.5", verdict: "PASS", calculatedAt: "2026-01-01T00:00:00.000Z" } } };
    project.groupsByTestItem["family-temperature-rise"] = [{ id: "run-1", name: "Test Run 1", sortOrder: 0, rows: [], temperature: data }];
    const upgraded = upgradeTemperatureResultRules(project);
    expect(upgraded.groupsByTestItem["family-temperature-rise"][0].temperature?.conditions[0].measurements.point).toMatchObject({ rawC: "123.1", result: { shiftedC: "124", verdict: "FAIL", ruleVersion: "temperature-shift-v2" } });
    expect(upgradeTemperatureResultRules(upgraded)).toBe(upgraded);
  });

  it("upgrades a saved E3 result to the ambient rule without changing the raw PDF value", () => {
    const project = newProject();
    project.selectedEditions = ["3"];
    project.temperatureSettings = { customer: "other", tmaC: "35" };
    const data = createTemperatureData();
    data.points = [{ id: "point", name: "Cover", kind: "accessible", channel: "CH1", limitC: "29" }];
    data.conditions[0].actualAmbientC = "30";
    data.conditions[0].measurements = { point: { rawC: "30", result: { ruleVersion: "temperature-shift-v2", shiftedC: "25", targetAmbientC: "25", actualAmbientC: "30", limitC: "29", verdict: "PASS", calculatedAt: "2026-01-01T00:00:00.000Z" } } };
    project.groupsByTestItem["family-temperature-rise"] = [{ id: "run-1", name: "Test Run 1", sortOrder: 0, rows: [], temperature: data }];
    const upgraded = upgradeTemperatureResultRules(project);
    expect(upgraded.groupsByTestItem["family-temperature-rise"][0].temperature?.conditions[0].measurements.point).toMatchObject({ rawC: "30", result: { shiftedC: "30.0", verdict: "FAIL", ruleVersion: "temperature-shift-v3" } });
    expect(upgradeTemperatureResultRules(upgraded)).toBe(upgraded);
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
