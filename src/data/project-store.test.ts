import { describe, expect, it } from "vitest";
import { deserializeProject, serializeProject } from "./project-store";
import { newProject, uid } from "../domain/model";

describe("project snapshot reopen", () => {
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
    for (const [familyId, position, startPositionCm] of [
      ["family-plug-torque", "原 4.7", "1"],
      ["family-blade-securement", "Blade UL", "2"],
      ["family-input-contact-security", "Contact UL", "3"],
    ] as const) {
      project.groupsByTestItem[familyId] = [{
        id: uid(),
        name: "Test Run 1",
        eutDescription: position,
        sortOrder: 0,
        rows: [{ id: uid(), sequence: 1, eutPosition: position, startPositionCm, endPositionCm: "10" }],
      }];
    }

    const reopened = deserializeProject(serializeProject(project));
    expect(reopened.groupsByTestItem["family-plug-torque"][0].rows[0].startPositionCm).toBe("1");
    expect(reopened.groupsByTestItem["family-blade-securement"][0].rows[0].startPositionCm).toBe("2");
    expect(reopened.groupsByTestItem["family-input-contact-security"][0].rows[0].startPositionCm).toBe("3");
  });
});
