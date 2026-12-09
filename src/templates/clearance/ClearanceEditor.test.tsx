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

function Harness({ itemId = familyId }: { itemId?: string }) {
  const [project, setProject] = useState<ProjectState>(() => {
    const state = newProject();
    state.groupsByTestItem[itemId] = [{ id: uid(), name: "Test Run 1", sortOrder: 0, rows: createInitialClearanceRows() }];
    return state;
  });
  return <><ClearanceEditor group={project.groupsByTestItem[itemId][0]} activeItemId={itemId} selectedEditions={["2", "3", "4"]} update={setProject} /><output data-testid="snapshot">{serializeProject(project)}</output></>;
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
    expect(document.querySelectorAll(".clearance-table tbody tr")).toHaveLength(38);
    expect(screen.getByRole("textbox", { name: "第 38 列 Up (V)" })).toBeTruthy();
  });

  it("shows Transformer Construction and stores pasted values in its own Test Run", () => {
    const itemId = "family-transformer-construction";
    render(<Harness itemId={itemId} />);
    expect(screen.getByText("Transformer Construction")).toBeTruthy();
    expect(screen.getAllByRole("columnheader")).toHaveLength(8);
    fireEvent.paste(screen.getByRole("textbox", { name: "第 1 列 Up (V)" }), {
      clipboardData: { getData: (type: string) => type === "text/plain" ? "120\r\n240" : "" },
    });
    const project = deserializeProject(screen.getByTestId("snapshot").textContent!);
    expect(project.groupsByTestItem[itemId][0].rows.slice(0, 2).map((row) => row.clearanceUpV)).toEqual(["120", "240"]);
    expect(project.groupsByTestItem[familyId]).toBeUndefined();
  });
});
