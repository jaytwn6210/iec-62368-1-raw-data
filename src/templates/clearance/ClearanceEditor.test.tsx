// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { deserializeProject, serializeProject } from "../../data/project-store";
import { newProject, uid, type ProjectState } from "../../domain/model";
import { ClearanceEditor } from "./ClearanceEditor";
import { createInitialClearanceRows } from "./table-data";

const familyId = "family-insulation-requirements-5-4";
afterEach(cleanup);

function Harness() {
  const [project, setProject] = useState<ProjectState>(() => {
    const state = newProject();
    state.groupsByTestItem[familyId] = [{ id: uid(), name: "Test Run 1", sortOrder: 0, rows: createInitialClearanceRows() }];
    return state;
  });
  return <><ClearanceEditor group={project.groupsByTestItem[familyId][0]} activeItemId={familyId} selectedEditions={["2", "3", "4"]} update={setProject} /><output data-testid="snapshot">{serializeProject(project)}</output></>;
}

describe("clearance editor", () => {
  it("renders the eight supplied columns and persists a pasted Word block", () => {
    render(<Harness />);
    expect(screen.getAllByRole("columnheader")).toHaveLength(8);
    expect(document.querySelectorAll(".clearance-table tbody tr")).toHaveLength(28);
    fireEvent.paste(screen.getByRole("textbox", { name: "第 1 列 Clearance (cl) and creepage distance (cr) at/of/between:" }), {
      clipboardData: { getData: (type: string) => type === "text/plain" ? "Primary to chassis\t120\r\nSecondary to case\t240\r\n" : "" },
    });
    const rows = deserializeProject(screen.getByTestId("snapshot").textContent!).groupsByTestItem[familyId][0].rows;
    expect(rows[0].clearanceLocation).toBe("Primary to chassis");
    expect(rows[0].clearanceUpV).toBe("120");
    expect(rows[1].clearanceLocation).toBe("Secondary to case");
    expect(rows[1].clearanceUpV).toBe("240");
    expect(rows[1].clearanceUrmsV).toBe("");
    fireEvent.click(screen.getByRole("button", { name: "增加行" }));
    expect(document.querySelectorAll(".clearance-table tbody tr")).toHaveLength(29);
  });
});
