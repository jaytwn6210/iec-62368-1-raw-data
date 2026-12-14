import { describe, expect, it } from "vitest";
import { deserializeProject, serializeProject } from "../../data/project-store";
import { newProject } from "../../domain/model";
import { applyAtxInputTestTemplate, calculateInputTestResult, createInitialInputTestRows, defaultInputTestSettings, effectiveInputTestHz, effectiveInputTestRatedCurrent, effectiveInputTestRatedOutput, emptyInputTestData, inheritInputTestFuseDefaults, inputTestCurrentDisplay, inputTestFuseNo, inputTestIFuse, inputTestPowerShift, inputTestResultPowerSource, isValidInputTestRatedCurrent, isValidInputTestRatedOutput, parseAtxFrequency, parseAtxRatedCurrent, pasteInputTestCells, pasteInputTestConditions, readInputTestClipboard, recalculateInputTestRows } from "./calculations";

describe("Annex B.2.5 verification calculations", () => {
  it("formats I (A) in A or mA while retaining the original source", () => {
    expect(inputTestCurrentDisplay("")).toBeUndefined();
    expect(inputTestCurrentDisplay("--")).toBeUndefined();
    expect(inputTestCurrentDisplay("0")).toEqual({ display: "0", equivalentA: "0" });
    expect(inputTestCurrentDisplay("0.435")).toEqual({ display: "435 mA", equivalentA: "0.435" });
    expect(inputTestCurrentDisplay("1.001")).toEqual({ display: "1.01", equivalentA: "1.01" });
    expect(inputTestCurrentDisplay("9.999")).toEqual({ display: "10", equivalentA: "10" });
    expect(inputTestCurrentDisplay("10.01")).toEqual({ display: "10.1", equivalentA: "10.1" });
    expect(inputTestCurrentDisplay("12.00")).toEqual({ display: "12", equivalentA: "12" });
    const data = { ...emptyInputTestData(), uV: "100", iA: "0.435", iRatedA: "--" };
    const result = calculateInputTestResult(data, defaultInputTestSettings());
    expect(result.inputSnapshot.iA).toBe("0.435");
    expect(result.currentDisplay).toBe("435 mA");
    expect(result.vaExact).toBe("43.5");
    expect(result.currentVerdict).toBeUndefined();
    expect(calculateInputTestResult({ ...data, iRatedA: "0.4" }, defaultInputTestSettings()).currentVerdict).toBe("PASS");
    expect(calculateInputTestResult({ ...data, iRatedA: "0.39" }, defaultInputTestSettings()).currentVerdict).toBe("FAIL");
  });

  it("switches every row to raw I after one stage-one failure and uses final raw verdicts", () => {
    const settings = defaultInputTestSettings();
    const rows = createInitialInputTestRows().slice(0, 3);
    rows[0].inputTest = { ...emptyInputTestData(), uV: "100", iA: "1.001", iRatedA: "0.913" };
    rows[1].inputTest = { ...emptyInputTestData(), uV: "100", iA: "10.01", iRatedA: "9" };
    rows[2].inputTest = { ...emptyInputTestData(), uV: "100", iA: "0.435", iRatedA: "--" };
    const calculated = recalculateInputTestRows(rows, settings);
    expect(calculated.map((row) => row.inputTest?.result?.currentDisplay)).toEqual(["1.001", "10.01", "0.435"]);
    expect(calculated.map((row) => row.inputTest?.result?.currentVerdict)).toEqual(["PASS", "FAIL", undefined]);
    expect(calculated[0].inputTest?.result?.vaExact).toBe("100.1");
    expect(calculated[0].inputTest?.iA).toBe("1.001");
    const recovered = recalculateInputTestRows(calculated.map((row, index) => index === 0 ? { ...row, inputTest: { ...row.inputTest!, iRatedA: "1" } } : index === 1 ? { ...row, inputTest: { ...row.inputTest!, iA: "9" } } : row), settings);
    expect(recovered.map((row) => row.inputTest?.result?.currentDisplay)).toEqual(["1.01", "9", "435 mA"]);
    expect(recovered[0].inputTest?.result?.vaExact).toBe("101");
    expect(recovered.every((row) => row.inputTest?.result?.currentVerdict !== "FAIL")).toBe(true);
    const saved = newProject();
    saved.groupsByTestItem["family-input-test-verification"] = [{ id: "run-1", name: "Test Run 1", sortOrder: 0, rows: calculated, inputTestSettings: settings }];
    expect(deserializeProject(serializeProject(saved)).groupsByTestItem["family-input-test-verification"][0].rows[0].inputTest?.result?.currentDisplay).toBe("1.001");
  });

  it("ceil formats shifted power and returns its displayed equivalent in watts", () => {
    expect(inputTestPowerShift("")).toBeUndefined();
    expect(inputTestPowerShift("invalid")).toBeUndefined();
    for (const [source, display, equivalentW] of [
      ["0", "0", "0"], ["0.001", "0.01", "0.01"], ["9.999", "10", "10"],
      ["99.91", "100", "100"], ["999.1", "1 kW", "1000"],
      ["1000", "1 kW", "1000"], ["1403", "1.41 kW", "1410"],
      ["10099", "10.1 kW", "10100"], ["99999", "100 kW", "100000"],
    ]) expect(inputTestPowerShift(source)).toEqual({ display, equivalentW });
    const data = { ...emptyInputTestData(), uV: "281", iA: "5", pAcW: "1403" };
    const result = calculateInputTestResult(data, defaultInputTestSettings());
    expect(result.vaExact).toBe("1405");
    expect(result.effectivePowerW).toBe("1403");
    expect(result.powerShiftEquivalentW).toBe("1410");
    expect(result.shiftVaVerdict).toBe("FAIL");
    expect(data.pAcW).toBe("1403");
  });
  it("copies Fuse defaults once without overwriting existing secondary run settings", () => {
    const first = { ...defaultInputTestSettings(), considerFuse: true, commonFuseNo: "F1" };
    const copied = inheritInputTestFuseDefaults(defaultInputTestSettings(), first);
    expect(copied).toMatchObject({ considerFuse: true, commonFuseNo: "F1", fuseDefaultsInitialized: true });
    expect(inheritInputTestFuseDefaults({ ...copied, considerFuse: false, commonFuseNo: "F2" }, first)).toMatchObject({ considerFuse: false, commonFuseNo: "F2" });
    expect(inheritInputTestFuseDefaults({ ...defaultInputTestSettings(), considerFuse: true, commonFuseNo: "custom" }, first)).toMatchObject({ considerFuse: true, commonFuseNo: "custom" });
    expect(inheritInputTestFuseDefaults({ ...defaultInputTestSettings(), commonFuseNo: "F2" }, first)).toMatchObject({ considerFuse: false, commonFuseNo: "F2" });
    const project = newProject();
    project.groupsByTestItem["family-input-test-verification"] = [{ id: "run-2", name: "Test Run 2", sortOrder: 1, rows: createInitialInputTestRows(), inputTestSettings: copied }];
    expect(deserializeProject(serializeProject(project)).groupsByTestItem["family-input-test-verification"][0].inputTestSettings).toEqual(copied);
  });
  it("compares exact values and treats equality as FAIL for strict greater-than rules", () => {
    const settings = defaultInputTestSettings();
    const data = { ...emptyInputTestData(), uV: "0.333", iA: "3", iRatedA: "3", pAcW: "0.998", ratedOutputW: "0.997" };
    const result = calculateInputTestResult(data, settings, "2026-11-29T00:00:00.000Z");
    expect(result.vaExact).toBe("0.999");
    expect(result.vaPowerVerdict).toBe("PASS");
    expect(result.powerRatedVerdict).toBe("PASS");
    expect(calculateInputTestResult({ ...data, pAcW: "0.999", ratedOutputW: "0.999" }, settings).vaPowerVerdict).toBe("FAIL");
    expect(calculateInputTestResult({ ...data, pAcW: "0.999", ratedOutputW: "0.999" }, settings).powerRatedVerdict).toBe("FAIL");
  });

  it("flags current only above 110 percent and leaves invalid or missing comparisons undecided", () => {
    const settings = defaultInputTestSettings();
    const data = { ...emptyInputTestData(), iA: "1.1", iRatedA: "1" };
    expect(calculateInputTestResult(data, settings).currentVerdict).toBe("PASS");
    expect(calculateInputTestResult({ ...data, iA: "1.1000000000001" }, settings).currentVerdict).toBe("FAIL");
    expect(calculateInputTestResult({ ...data, iRatedA: "0" }, settings).currentVerdict).toBeUndefined();
    expect(calculateInputTestResult({ ...data, iA: "bad" }, settings).currentVerdict).toBeUndefined();
  });

  it("accepts -- for I rated and skips only the current-limit verdict", () => {
    const settings = defaultInputTestSettings();
    const data = { ...emptyInputTestData(), uV: "90", iA: "10", iRatedA: "--", pAcW: "521", ratedOutputW: "500" };
    const result = calculateInputTestResult(data, settings);
    expect(isValidInputTestRatedCurrent("--")).toBe(true);
    expect(isValidInputTestRatedCurrent("- ")).toBe(false);
    expect(result.inputSnapshot.iRatedA).toBe("--");
    expect(result.currentVerdict).toBeUndefined();
    expect(result.vaPowerVerdict).toBe("PASS");
    expect(result.powerRatedVerdict).toBe("PASS");
  });

  it("fills DC P from U × I until a row has a manual override", () => {
    const settings = { ...defaultInputTestSettings(), mode: "dc" as const };
    const data = { ...emptyInputTestData(), uV: "230", iA: "0.8", pAcW: "150", ratedOutputW: "120" };
    const auto = calculateInputTestResult(data, settings);
    expect(auto.effectivePowerW).toBe("184");
    expect(auto.vaPowerVerdict).toBeUndefined();
    expect(calculateInputTestResult({ ...data, pDcOverrideW: "175" }, settings).vaPowerVerdict).toBeUndefined();
    expect(calculateInputTestResult(data, { ...settings, mode: "ac" }).effectivePowerW).toBe("150");
  });

  it("uses shifted P for DC results without a VA shift verdict", () => {
    const settings = { ...defaultInputTestSettings(), mode: "dc" as const };
    const rows = createInitialInputTestRows().slice(0, 1);
    rows[0].inputTest = { ...emptyInputTestData(), uV: "281", iA: "5", pDcOverrideW: "1403" };
    const calculated = recalculateInputTestRows(rows, settings);
    expect(calculated[0].inputTest?.result).toMatchObject({ effectivePowerW: "1403", powerShiftDisplay: "1.41 kW" });
    expect(calculated[0].inputTest?.result?.shiftVaVerdict).toBeUndefined();
    expect(inputTestResultPowerSource(calculated, settings)).toEqual({ source: "shift", bothFailed: false });
  });

  it("accepts -- for Rated Output and skips its comparison", () => {
    const settings = defaultInputTestSettings();
    const data = { ...emptyInputTestData(), uV: "230", iA: "1", pAcW: "180", ratedOutputW: "--" };
    expect(isValidInputTestRatedOutput("--")).toBe(true);
    expect(isValidInputTestRatedOutput("- ")).toBe(false);
    expect(isValidInputTestRatedOutput("0")).toBe(true);
    expect(calculateInputTestResult(data, settings).powerRatedVerdict).toBeUndefined();
    expect(calculateInputTestResult({ ...data, ratedOutputW: "170" }, settings).powerRatedVerdict).toBe("PASS");
  });

  it("uses the first Rated Output as the run default while preserving row overrides and exact results", () => {
    const rows = createInitialInputTestRows();
    rows[0].inputTest = { ...emptyInputTestData(), ratedOutputW: "180" };
    rows[1].inputTest = { ...emptyInputTestData(), pAcW: "190" };
    rows[2].inputTest = { ...emptyInputTestData(), pAcW: "190", ratedOutputW: "200" };
    const calculated = recalculateInputTestRows(rows, defaultInputTestSettings());
    expect(effectiveInputTestRatedOutput(calculated, 1, defaultInputTestSettings())).toBe("180");
    expect(calculated[1].inputTest?.ratedOutputW).toBe("");
    expect(calculated[1].inputTest?.result?.inputSnapshot.ratedOutputW).toBe("180");
    expect(calculated[1].inputTest?.result?.powerRatedVerdict).toBe("PASS");
    expect(calculated[2].inputTest?.result?.powerRatedVerdict).toBe("FAIL");
    rows[0].inputTest.ratedOutputW = "195";
    const updated = recalculateInputTestRows(rows, defaultInputTestSettings());
    expect(updated[1].inputTest?.result?.inputSnapshot.ratedOutputW).toBe("195");
    expect(updated[1].inputTest?.result?.powerRatedVerdict).toBe("FAIL");
    expect(effectiveInputTestRatedOutput(updated, 2, defaultInputTestSettings())).toBe("200");
  });

  it("mirrors measured current when Fuse is enabled while preserving row overrides", () => {
    const settings = { ...defaultInputTestSettings(), considerFuse: true, commonFuseNo: "F1" };
    const data = { ...emptyInputTestData(), uV: "230", iA: "0.724", iRatedA: "2.6" };
    expect(inputTestFuseNo(data, settings)).toBe("F1");
    expect(inputTestIFuse(data, settings)).toBe("0.724");
    expect(inputTestIFuse(data, { ...settings, commonFuseNo: "" }, "724 mA")).toBe("724 mA");
    expect(inputTestIFuse({ ...data, iRatedA: "1.4" }, settings)).toBe("0.724");
    expect(inputTestIFuse(data, settings, "724 mA")).toBe("724 mA");
    expect(inputTestIFuse({ ...data, iFuseOverrideA: "1.2" }, settings)).toBe("1.2");
    expect(inputTestFuseNo({ ...data, fuseNoOverride: "F2" }, settings)).toBe("F2");
    expect(inputTestFuseNo({ ...data, uV: "" }, settings)).toBe("");
    expect(inputTestFuseNo(data, { ...settings, considerFuse: false })).toBe("--");
    expect(inputTestIFuse(data, { ...settings, considerFuse: false })).toBe("--");
  });

  it("expands rows for multi-line paste while preserving prior cells and stores only selected inputs", () => {
    const settings = defaultInputTestSettings();
    const original = createInitialInputTestRows();
    original[7].inputTest = { ...emptyInputTestData(), iRatedA: "9" };
    const grid = readInputTestClipboard("230\t50\t0.8\t1\t150\n240\t60\t0.9\t1\t170", "");
    expect(grid).toHaveLength(2);
    const pasted = pasteInputTestCells(original, 7, 0, grid!, settings);
    expect(pasted).toHaveLength(9);
    expect(pasted[7].inputTest?.uV).toBe("230");
    expect(pasted[7].inputTest?.hz).toBe("50");
    expect(pasted[7].inputTest?.pAcW).toBe("150");
    expect(pasted[8].inputTest?.result?.vaExact).toBe("216");
    expect(original[7].inputTest?.iRatedA).toBe("9");
  });

  it("maps the five columns copied from 90.docx in their visible order", () => {
    const html = "<table><tr><td>90</td><td>47</td><td>12.5</td><td>--</td><td>1117</td></tr><tr><td>90</td><td>63</td><td>12.5</td><td>--</td><td>1117</td></tr></table>";
    const grid = readInputTestClipboard("90\t47\t12.5\t--\t1117\n90\t63\t12.5\t--\t1117", html);
    const pasted = pasteInputTestCells(createInitialInputTestRows(), 0, 0, grid!, defaultInputTestSettings());
    expect(pasted[0].inputTest).toMatchObject({ uV: "90", hz: "47", iA: "12.5", iRatedA: "--", pAcW: "1117", ratedOutputW: "" });
    expect(pasted[1].inputTest).toMatchObject({ uV: "90", hz: "63", iA: "12.5", iRatedA: "--", pAcW: "1117" });
    expect(pasted[0].inputTest?.result?.vaExact).toBe("1125");
  });

  it("skips copied headers and ignores calculated columns in a full Word table", () => {
    const settings = defaultInputTestSettings();
    const grid = readInputTestClipboard("U (V)\tI (A)\tI rated (A)\tP (W)\tVA\tVA > P\tRated Output (W)\tVerdict\n230\t0.8\t1\t150\t9999\tFAIL\t120\tPASS", "");
    expect(grid).toHaveLength(1);
    const result = pasteInputTestCells(createInitialInputTestRows(), 0, 0, grid!, settings)[0].inputTest!;
    expect(result.uV).toBe("230");
    expect(result.ratedOutputW).toBe("120");
    expect(result.result?.vaExact).toBe("184");
    expect(JSON.stringify(result)).not.toContain("9999");
    const dc = pasteInputTestCells(createInitialInputTestRows(), 0, 0, grid!, { ...defaultInputTestSettings(), mode: "dc" })[0].inputTest!;
    expect(dc.hz).toBe("");
  });

  it("pastes the new Hz column and skips calculated cells in a full data table", () => {
    const grid = readInputTestClipboard("U (V)\tHz\tI (A)\tI rated (A)\tP (W)\tVA\tVA > P\tRated Output (W)\tVerdict\n230\t60\t0.8\t1\t150\t9999\tFAIL\t120\tPASS", "");
    const result = pasteInputTestCells(createInitialInputTestRows(), 0, 0, grid!, defaultInputTestSettings())[0].inputTest!;
    expect(result).toMatchObject({ uV: "230", hz: "60", iA: "0.8", iRatedA: "1", pAcW: "150", ratedOutputW: "120" });
    expect(result.result?.vaExact).toBe("184");
    expect(JSON.stringify(result)).not.toContain("9999");
  });

  it("skips both shift columns when pasting the expanded full data table", () => {
    const grid = readInputTestClipboard("U (V)\tHz\tI (A)\tI rated (A)\tP (W)\tVA\tVA > P (W)\tP (W) shift\tVA > P (W) shift\tRated Output (W)\tP > Rated\n230\t60\t0.8\t1\t150\t184\tPASS\t151\tPASS\t120\tPASS", "");
    const row = pasteInputTestCells(createInitialInputTestRows(), 0, 0, grid!, defaultInputTestSettings())[0].inputTest!;
    expect(row).toMatchObject({ uV: "230", hz: "60", iA: "0.8", pAcW: "150", ratedOutputW: "120" });
    expect(row.result?.powerShiftDisplay).toBe("150");
    expect(row.result?.powerShiftEquivalentW).toBe("150");
  });

  it("round-trips optional inputs and exact results through the project snapshot", () => {
    const project = newProject();
    const settings = defaultInputTestSettings();
    const rows = createInitialInputTestRows();
    rows[0] = { ...rows[0], inputTest: { ...emptyInputTestData(), uV: "0.333", hz: "60", iA: "3", pRatedW: "1200", result: calculateInputTestResult({ ...emptyInputTestData(), uV: "0.333", iA: "3" }, settings) } };
    project.groupsByTestItem["family-input-test-verification"] = [{ id: "run-1", name: "Test Run 1", sortOrder: 0, rows, inputTestSettings: settings }];
    const reopened = deserializeProject(serializeProject(project));
    expect(reopened.groupsByTestItem["family-input-test-verification"][0].rows[0].inputTest?.result?.vaExact).toBe("0.999");
    expect(reopened.groupsByTestItem["family-input-test-verification"][0].rows[0].inputTest?.hz).toBe("60");
    expect(reopened.groupsByTestItem["family-input-test-verification"][0].rows[0].inputTest?.pRatedW).toBe("1200");
  });

  it("reopens inherited Rated Output with only the first raw value saved", () => {
    const project = newProject();
    const settings = defaultInputTestSettings();
    const rows = createInitialInputTestRows();
    rows[0].inputTest = { ...emptyInputTestData(), ratedOutputW: "180" };
    rows[1].inputTest = { ...emptyInputTestData(), pAcW: "190" };
    project.groupsByTestItem["family-input-test-verification"] = [{ id: "run-1", name: "Test Run 1", sortOrder: 0, rows: recalculateInputTestRows(rows, settings), inputTestSettings: settings }];
    const reopenedRows = deserializeProject(serializeProject(project)).groupsByTestItem["family-input-test-verification"][0].rows;
    expect(reopenedRows[1].inputTest?.ratedOutputW).toBe("");
    expect(effectiveInputTestRatedOutput(reopenedRows, 1, settings)).toBe("180");
    expect(reopenedRows[1].inputTest?.result?.inputSnapshot.ratedOutputW).toBe("180");
    expect(reopenedRows[1].inputTest?.result?.powerRatedVerdict).toBe("PASS");
  });

  it("preserves optional ATX Power ratings in a project snapshot", () => {
    const project = newProject();
    const settings = { ...defaultInputTestSettings(), inputCategory: "atx" as const, atxRatedInputCurrentA: "10", atxFrequencyHz: "50-60", atxRatedOutputW: "500" };
    project.groupsByTestItem["family-input-test-verification"] = [{ id: "run-1", name: "Test Run 1", sortOrder: 0, rows: createInitialInputTestRows(), inputTestSettings: settings }];
    const reopened = deserializeProject(serializeProject(project));
    expect(reopened.groupsByTestItem["family-input-test-verification"][0].inputTestSettings).toEqual(settings);
    expect(defaultInputTestSettings().inputCategory).toBe("other");
  });

  it("keeps the ATX voltage and condition defaults after saving and reopening", () => {
    const project = newProject();
    const settings = { ...defaultInputTestSettings(), inputCategory: "atx" as const, atxTemplateInitialized: true };
    const rows = applyAtxInputTestTemplate(createInitialInputTestRows(), settings);
    project.groupsByTestItem["family-input-test-verification"] = [{ id: "run-1", name: "Test Run 1", sortOrder: 0, rows, inputTestSettings: settings }];
    const reopened = deserializeProject(serializeProject(project)).groupsByTestItem["family-input-test-verification"][0];
    expect(reopened.inputTestSettings?.atxTemplateInitialized).toBe(true);
    expect(reopened.rows).toHaveLength(24);
    expect([0, 8, 16].map((index) => reopened.rows[index].inputTest?.conditionStatus)).toEqual(["Load condition A", "Load condition B", "Load condition C"]);
    expect(reopened.rows[23].inputTest?.uV).toBe("264");
    expect(reopened.rows[23].inputTest?.conditionStatus).toBe("ditto");
  });

  it("migrates old ATX 254 V template rows while preserving following measurements", () => {
    const settings = { ...defaultInputTestSettings(), inputCategory: "atx" as const, atxTemplateInitialized: true };
    const oldVoltages = Array(3).fill([90, 90, 100, 100, 240, 240, 254, 254, 264, 264]).flat();
    const legacy = oldVoltages.map((voltage, index) => ({
      ...createInitialInputTestRows()[0],
      id: `old-${index}`,
      sequence: index + 1,
      inputTest: { ...emptyInputTestData(), uV: String(voltage), iA: index === 28 ? "2.5" : "", conditionStatus: index % 10 === 0 ? `Load condition ${"ABC"[Math.floor(index / 10)]}` : "ditto" },
    }));
    const migrated = applyAtxInputTestTemplate(legacy, settings);
    expect(migrated).toHaveLength(24);
    expect(migrated.map((row) => row.inputTest?.uV)).not.toContain("254");
    expect(migrated[22].id).toBe("old-28");
    expect(migrated[22].inputTest?.iA).toBe("2.5");
    expect([0, 8, 16].map((index) => migrated[index].inputTest?.conditionStatus)).toEqual(["Load condition A", "Load condition B", "Load condition C"]);
  });

  it("pastes a Word status column downward and expands the run without altering prior values", () => {
    const settings = defaultInputTestSettings();
    const rows = createInitialInputTestRows();
    rows[0].inputTest = { ...emptyInputTestData(), uV: "230", conditionStatus: "existing" };
    const grid = readInputTestClipboard("Condition/status\nLoad A\nditto\nLoad B", "");
    const pasted = pasteInputTestConditions(rows, 7, grid!, settings);
    expect(pasted).toHaveLength(10);
    expect(pasted[0].inputTest?.conditionStatus).toBe("existing");
    expect(pasted.slice(7).map((row) => row.inputTest?.conditionStatus)).toEqual(["Load A", "ditto", "Load B"]);
    expect(pasted[0].inputTest?.uV).toBe("230");
  });

  it("maps a single ATX frequency to every row and a range to each voltage pair", () => {
    const rows = applyAtxInputTestTemplate(createInitialInputTestRows(), { ...defaultInputTestSettings(), inputCategory: "atx" });
    const single = { ...defaultInputTestSettings(), inputCategory: "atx" as const, atxFrequencyHz: "50" };
    const range = { ...single, atxFrequencyHz: "50-60" };
    expect(parseAtxFrequency("50")).toEqual(["50"]);
    expect(parseAtxFrequency("50-60")).toEqual(["50", "60"]);
    expect(parseAtxFrequency("50-bad")).toBeUndefined();
    expect(rows.map((_, index) => effectiveInputTestHz(rows, index, single))).toEqual(Array(24).fill("50"));
    expect(rows.map((_, index) => effectiveInputTestHz(rows, index, range))).toEqual(Array(12).fill(["50", "60"]).flat());
    expect(rows[0].inputTest?.hz).toBe("");
    rows[1].inputTest = { ...rows[1].inputTest!, hz: "55" };
    expect(effectiveInputTestHz(rows, 1, range)).toBe("55");
    expect(effectiveInputTestHz(rows, 1, { ...range, mode: "dc" })).toBe("--");
  });

  it("uses ATX ratings as row defaults while retaining individual overrides", () => {
    const settings = { ...defaultInputTestSettings(), inputCategory: "atx" as const, atxRatedInputCurrentA: "10", atxRatedOutputW: "500" };
    const rows = createInitialInputTestRows();
    rows[0].inputTest = { ...emptyInputTestData(), uV: "100", iA: "2", pAcW: "520" };
    rows[1].inputTest = { ...emptyInputTestData(), uV: "240", iA: "2", iRatedA: "--", pAcW: "520", ratedOutputW: "550" };
    const calculated = recalculateInputTestRows(rows, settings);
    expect(effectiveInputTestRatedCurrent(calculated, 0, settings)).toBe("10");
    expect(effectiveInputTestRatedOutput(calculated, 0, settings)).toBe("500");
    expect(calculated[0].inputTest?.result?.powerRatedVerdict).toBe("PASS");
    expect(calculated[1].inputTest?.result?.currentVerdict).toBeUndefined();
    expect(calculated[1].inputTest?.result?.powerRatedVerdict).toBe("FAIL");
    const changed = { ...settings, atxRatedInputCurrentA: "8", atxRatedOutputW: "510" };
    const updated = recalculateInputTestRows(calculated, changed);
    expect(effectiveInputTestRatedCurrent(updated, 0, changed)).toBe("8");
    expect(effectiveInputTestRatedOutput(updated, 0, changed)).toBe("510");
    expect(effectiveInputTestRatedCurrent(updated, 1, changed)).toBe("--");
    expect(effectiveInputTestRatedOutput(updated, 1, changed)).toBe("550");
  });

  it("maps ATX current input to 100 V and 240 V, leaving other voltages undecided", () => {
    expect(parseAtxRatedCurrent("5")).toEqual({ at100A: "5", at240A: "5" });
    expect(parseAtxRatedCurrent("5 - 2.5")).toEqual({ at100A: "5", at240A: "2.5" });
    expect(parseAtxRatedCurrent("5~2.5")).toEqual({ at100A: "5", at240A: "2.5" });
    expect(parseAtxRatedCurrent("5 - bad")).toBeUndefined();
    const rows = createInitialInputTestRows();
    rows[0].inputTest = { ...emptyInputTestData(), uV: "100", iA: "2" };
    rows[1].inputTest = { ...emptyInputTestData(), uV: "240.0", iA: "2" };
    rows[2].inputTest = { ...emptyInputTestData(), uV: "230", iA: "2" };
    const settings = { ...defaultInputTestSettings(), inputCategory: "atx" as const, atxRatedInputCurrentA: "5 - 2.5" };
    const calculated = recalculateInputTestRows(rows, settings);
    expect(effectiveInputTestRatedCurrent(calculated, 0, settings)).toBe("5");
    expect(effectiveInputTestRatedCurrent(calculated, 1, settings)).toBe("2.5");
    expect(effectiveInputTestRatedCurrent(calculated, 2, settings)).toBe("--");
    expect(calculated[2].inputTest?.result?.currentVerdict).toBeUndefined();
    const single = { ...settings, atxRatedInputCurrentA: "5" };
    expect(effectiveInputTestRatedCurrent(calculated, 0, single)).toBe("5");
    expect(effectiveInputTestRatedCurrent(calculated, 1, single)).toBe("5");
    expect(effectiveInputTestRatedCurrent(calculated, 2, single)).toBe("--");
  });
});
