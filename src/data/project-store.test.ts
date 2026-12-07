import { describe, expect, it } from "vitest";
import { deserializeProject, serializeProject } from "./project-store";
import { duplicateMeasurementGroup, newProject, uid } from "../domain/model";

describe("project snapshot reopen", () => {
  it("keeps legacy G.15 data while exposing one item in an E2/E3 project", () => {
    const project = newProject();
    project.selectedEditions = ["2", "3"];
    project.selectedTestItemIds = ["family-tubing-compatibility"];
    project.activeTestItemId = "family-tubing-compatibility";
    project.groupsByTestItem["family-tubing-compatibility"] = [{ id: uid(), name: "Model A", sortOrder: 0, rows: [], g15ManufacturerModel: "Model A" }];
    const reopened = deserializeProject(serializeProject(project));
    expect(reopened.selectedTestItemIds).toEqual(["family-tubing-compatibility"]);
    expect(reopened.groupsByTestItem["family-tubing-compatibility"]).toEqual(project.groupsByTestItem["family-tubing-compatibility"]);
  });

  it("maps a legacy E2-only G.15 selection to the combined item without moving its data", () => {
    const project = newProject();
    project.selectedEditions = ["2"];
    project.selectedTestItemIds = ["family-tubing-compatibility-e2"];
    project.activeTestItemId = "family-tubing-compatibility-e2";
    project.groupsByTestItem["family-tubing-compatibility"] = [{ id: uid(), name: "Test Run 1", sortOrder: 0, rows: [] }];
    const reopened = deserializeProject(serializeProject(project));
    expect(reopened.selectedTestItemIds).toEqual(["family-tubing-compatibility"]);
    expect(reopened.activeTestItemId).toBe("family-tubing-compatibility");
    expect(reopened.groupsByTestItem["family-tubing-compatibility"]).toEqual(project.groupsByTestItem["family-tubing-compatibility"]);
  });
  it("deduplicates two legacy G.15 selections without changing their shared measurements", () => {
    const project = newProject();
    project.selectedEditions = ["2", "3", "4"];
    project.selectedTestItemIds = ["family-tubing-compatibility-e2", "family-tubing-compatibility"];
    project.activeTestItemId = "family-tubing-compatibility-e2";
    project.groupsByTestItem["family-tubing-compatibility"] = [{ id: uid(), name: "Test Run 1", sortOrder: 0, rows: [], g15ManufacturerModel: "Model A" }];
    const reopened = deserializeProject(serializeProject(project));
    expect(reopened.selectedTestItemIds).toEqual(["family-tubing-compatibility"]);
    expect(reopened.activeTestItemId).toBe("family-tubing-compatibility");
    expect(reopened.groupsByTestItem).toEqual(project.groupsByTestItem);
  });
  it("reopens M44 worst-pair results independently of source files without storing raw series", () => {
    const project = newProject();
    const result = { ruleVersion: "m44-stable-before-pair-0p1-v7", generatedAt: "test", t0: "00:00:01", t1: "24:00:00", validPairCount: 100000,
      initialDroppedV: "10", initialReferenceV: "10", maximumPairDroppedV: "10.50000001", maximumPairReferenceV: "10", maximumPairTime: "2026-01-01T01:00:00", voltageDifferencePercent: "5.0000001", verdict: "FAIL" as const,
      initialDroppedSourceRow: 20, initialReferenceSourceRow: 50, maximumPairDroppedSourceRow: 123, maximumPairReferenceSourceRow: 456 };
    project.groupsByTestItem["family-m4-drop"] = [{ id: uid(), name: "Test Run 1", sortOrder: 0, rows: [], m44Result: result }];
    const snapshot = serializeProject(project);
    const reopened = deserializeProject(snapshot).groupsByTestItem["family-m4-drop"][0];
    expect(reopened.m44Result).toEqual(result);
    expect(reopened.rows).toEqual([]);
    expect(snapshot.length).toBeLessThan(10000);
  });

  it("preserves editions, selected item, raw value, void metadata and audit events", () => {
    const project = newProject();
    project.selectedEditions = ["2", "3", "4"];
    project.wordExport = { documentPath: "C:\\reports\\result.docx", documentName: "result.docx", selectedAt: "2026-11-13T07:00:00.000Z" };
    project.selectedTestItemIds = ["family-plug-torque"];
    project.groupsByTestItem["family-plug-torque"] = [{
      id: uid(), name: "Test Run 1", sortOrder: 0,
      rows: [{ id: uid(), sequence: 1, torqueNm: "0.123456789", note: "raw" }],
      voidedAt: "2026-11-13T08:00:00.000Z", voidedBy: "tester", voidReason: "setup error",
    }];
    project.audit.push({ id: uid(), at: "2026-11-13T08:00:00.000Z", action: "group.voided", entityId: project.groupsByTestItem["family-plug-torque"][0].id, detail: "setup error" });

    const reopened = deserializeProject(serializeProject(project));
    expect(reopened).toEqual(project);
    expect(reopened.groupsByTestItem["family-plug-torque"][0].rows[0].torqueNm).toBe("0.123456789");
    expect(reopened.wordExport?.documentPath).toBe("C:\\reports\\result.docx");
  });

  it("rejects unsupported snapshots", () => {
    expect(() => deserializeProject('{"schemaVersion":99}')).toThrow(/不支援/);
  });

  it("preserves plug torque EUT description, raw positions and full precision result", () => {
    const project = newProject();
    project.groupsByTestItem["family-plug-torque"] = [{
      id: uid(),
      name: "Test Run 1",
      eutDescription: "Type A enclosure",
      sortOrder: 0,
      rows: [{
        id: uid(),
        sequence: 1,
        eutPosition: "Vertical",
        weightN: "1.75",
        startPositionCm: "0",
        endPositionCm: "14.29",
        displacementM: "0.1429",
        calculatedMomentNm: "0.250075",
        limitNm: "0.25",
        verdict: "FAIL",
      }],
    }];

    const reopened = deserializeProject(serializeProject(project));
    const testRun = reopened.groupsByTestItem["family-plug-torque"][0];
    expect(testRun.eutDescription).toBe("Type A enclosure");
    expect(testRun.rows[0]).toMatchObject({ startPositionCm: "0", endPositionCm: "14.29", calculatedMomentNm: "0.250075", verdict: "FAIL" });
  });

  it("reopens the three direct plug-in families without mixing their Test Run data", () => {
    const project = newProject();
    project.groupsByTestItem["family-plug-torque"] = [{ id: uid(), name: "Test Run 1", eutDescription: "原 4.7", sortOrder: 0, rows: [{ id: uid(), sequence: 1, eutPosition: "原 4.7", startPositionCm: "1", endPositionCm: "10" }] }];
    project.groupsByTestItem["family-blade-securement"] = [{ id: uid(), name: "Test Run 1", eutDescription: "Blade UL", sortOrder: 0, rows: [{ id: uid(), sequence: 1, plugPin: "Blade 1", beforeLengthMm: "10", afterLengthMm: "12.5", displacementMm: "2.5", limitMm: "2.4", verdict: "FAIL" }] }];
    project.groupsByTestItem["family-input-contact-security"] = [{ id: uid(), name: "Test Run 1", eutDescription: "Contact UL", sortOrder: 0, rows: [{ id: uid(), sequence: 1, plugPin: "Earthing Pin", beforeLengthMm: "20", afterLengthMm: "22", displacementMm: "2" }] }];

    const reopened = deserializeProject(serializeProject(project));
    expect(reopened.groupsByTestItem["family-plug-torque"][0].rows[0].startPositionCm).toBe("1");
    expect(reopened.groupsByTestItem["family-blade-securement"][0].rows[0]).toMatchObject({ plugPin: "Blade 1", displacementMm: "2.5", verdict: "FAIL" });
    expect(reopened.groupsByTestItem["family-input-contact-security"][0].rows[0]).toMatchObject({ plugPin: "Earthing Pin", displacementMm: "2" });
  });

  it("preserves the 6.2.2 Source, Description and full-precision VA data", () => {
    const project = newProject();
    project.groupsByTestItem["family-power-source-circuit-classification"] = [{
      id: uid(), name: "Test Run 1", eutDescription: "PS-100", sortOrder: 0, rows: [],
      powerSourceTables: [
        { id: uid(), source: "PS-100", description: "Primary input source", rows: [{ id: uid(), sequence: 1, voltsV: "12.345", loadA: "1.2", apparentPowerVa: "14.814" }] },
        { id: uid(), source: "USB-C", description: "Normal / ??? short", rows: [{ id: uid(), sequence: 1, voltsV: "5", loadA: "3", apparentPowerVa: "15" }] },
      ],
    }];

    const reopened = deserializeProject(serializeProject(project));
    const testRun = reopened.groupsByTestItem["family-power-source-circuit-classification"][0];
    expect(testRun.eutDescription).toBe("PS-100");
    expect(testRun.powerSourceTables).toHaveLength(2);
    expect(testRun.powerSourceTables?.[0]).toMatchObject({ source: "PS-100", description: "Primary input source" });
    expect(testRun.powerSourceTables?.[0].rows[0]).toMatchObject({ voltsV: "12.345", loadA: "1.2", apparentPowerVa: "14.814" });
    expect(testRun.powerSourceTables?.[1]).toMatchObject({ source: "USB-C", description: "Normal / ??? short" });
  });

  it("duplicates power source tables with new stable IDs", () => {
    const tableId = uid();
    const rowId = uid();
    const original = { id: uid(), name: "Test Run 1", sortOrder: 0, rows: [], powerSourceTables: [{ id: tableId, source: "HDMI", description: "Normal", rows: [{ id: rowId, sequence: 1, voltsV: "5" }] }] };
    const copy = duplicateMeasurementGroup(original, "Test Run 1 副本", 1);
    expect(copy.id).not.toBe(original.id);
    expect(copy.powerSourceTables?.[0].id).not.toBe(tableId);
    expect(copy.powerSourceTables?.[0].rows[0].id).not.toBe(rowId);
    expect(copy.powerSourceTables?.[0].source).toBe("HDMI");
  });

  it("preserves M.4.4 attachment references but does not copy them to a duplicated Test Run", () => {
    const original = {
      id: uid(), name: "Test Run 1", sortOrder: 0, rows: [], m44Manufacturer: "Maker", m44Type: "Type 1",
      m44Attachments: [{ id: uid(), role: "dropped" as const, fileName: "drop.xlsx", byteLength: 128, sha256: "abc", importedAt: "2026-11-24T00:00:00.000Z" }],
    };
    const project = newProject();
    project.groupsByTestItem["family-m4-drop"] = [original];
    const reopened = deserializeProject(serializeProject(project));
    expect(reopened.groupsByTestItem["family-m4-drop"][0]).toMatchObject({ m44Manufacturer: "Maker", m44Type: "Type 1", m44Attachments: [{ role: "dropped", fileName: "drop.xlsx", sha256: "abc" }] });
    const copy = duplicateMeasurementGroup(original, "Test Run 1 副本", 1);
    expect(copy.m44Attachments).toBeUndefined();
  });

  it("reopens Annex Q.1 measurements independently of 6.2.2", () => {
    const project = newProject();
    project.groupsByTestItem["family-annex-q1"] = [{
      id: uid(), name: "Test Run 1", sortOrder: 0, rows: [],
      powerSourceTables: [{ id: uid(), source: "LPS output", description: "Normal", q1E2ResultHidden: true, q1E34ResultHidden: false, q1E2CurrentLimitA: "2.5", q1E2PowerLimitVa: "15", q1E34TimeS: "5", q1E34CurrentLimitA: "3", q1E34PowerLimitVa: "20", rows: [
        { id: uid(), sequence: 1, voltsV: "12.345", loadA: "1.2", apparentPowerVa: "14.814" },
      ] }],
    }];

    const reopened = deserializeProject(serializeProject(project));
    expect(reopened.groupsByTestItem["family-annex-q1"][0].powerSourceTables?.[0]).toMatchObject({
      source: "LPS output", description: "Normal", q1E2ResultHidden: true, q1E34ResultHidden: false,
      q1E2CurrentLimitA: "2.5", q1E2PowerLimitVa: "15", q1E34TimeS: "5", q1E34CurrentLimitA: "3", q1E34PowerLimitVa: "20",
      rows: [{ voltsV: "12.345", loadA: "1.2", apparentPowerVa: "14.814" }],
    });
    expect(reopened.groupsByTestItem["family-power-source-circuit-classification"]).toBeUndefined();
  });
});
