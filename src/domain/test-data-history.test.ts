import { describe, expect, it } from "vitest";
import { newProject, type ProjectState } from "./model";
import { deserializeProject, serializeProject } from "../data/project-store";
import { emptyTestDataHistory, recordTestDataChange, stepTestDataHistory } from "./test-data-history";

function projectWithValue(value: string): ProjectState {
  return { ...newProject(), activeTestItemId: "item-a", activeGroupId: "run-a", groupsByTestItem: { "item-a": [{ id: "run-a", name: "Test Run 1", sortOrder: 0, rows: [{ id: "row-a", sequence: 1, torqueNm: value, note: "" }] }] } };
}

describe("test data undo and redo", () => {
  it("restores the previous edit, redoes it, and keeps audit events", () => {
    const before = projectWithValue("1");
    const after = { ...before, groupsByTestItem: projectWithValue("2").groupsByTestItem };
    const history = recordTestDataChange(emptyTestDataHistory(), before, after);
    const undone = stepTestDataHistory(history, after, "undo")!;
    expect(undone.project.groupsByTestItem["item-a"][0].rows[0].torqueNm).toBe("1");
    expect(undone.project.audit.at(-1)?.action).toBe("measurement.undo");
    expect(deserializeProject(serializeProject(undone.project)).groupsByTestItem["item-a"][0].rows[0].torqueNm).toBe("1");
    const redone = stepTestDataHistory(undone.history, undone.project, "redo")!;
    expect(redone.project.groupsByTestItem["item-a"][0].rows[0].torqueNm).toBe("2");
    expect(redone.project.audit.at(-1)?.action).toBe("measurement.redo");
  });

  it("groups quick changes in one field and discards redo after a new edit", () => {
    const input = {};
    const one = projectWithValue("1");
    const two = { ...one, groupsByTestItem: projectWithValue("12").groupsByTestItem };
    const three = { ...two, groupsByTestItem: projectWithValue("123").groupsByTestItem };
    const history = recordTestDataChange(recordTestDataChange(emptyTestDataHistory(), one, two, input, 100), two, three, input, 200);
    expect(history.undo).toHaveLength(1);
    const undone = stepTestDataHistory(history, three, "undo")!;
    expect(undone.project.groupsByTestItem["item-a"][0].rows[0].torqueNm).toBe("1");
    const changed = { ...undone.project, groupsByTestItem: projectWithValue("9").groupsByTestItem };
    expect(recordTestDataChange(undone.history, undone.project, changed).redo).toHaveLength(0);
  });

  it("does not apply an earlier test run's history to another run", () => {
    const before = projectWithValue("1");
    expect(stepTestDataHistory(emptyTestDataHistory(), before, "undo")).toBeNull();
    const after = { ...before, groupsByTestItem: projectWithValue("2").groupsByTestItem };
    const history = recordTestDataChange(emptyTestDataHistory(), before, after);
    expect(stepTestDataHistory(history, { ...after, activeGroupId: "run-b" }, "undo")).toBeNull();
  });
});
