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
});
