// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { GroupSidebar } from "./App";
import { newProject, uid, type ProjectState } from "./domain/model";
import { TEMPLATE_REGISTRY } from "./templates/registry";

const bladeId = "family-blade-securement";
const securityId = "family-input-contact-security";
afterEach(cleanup);

function Harness() {
  const [itemId, setItemId] = useState(bladeId);
  const [project, setProject] = useState<ProjectState>(() => {
    const state = newProject();
    state.groupsByTestItem[bladeId] = [{ id: uid(), name: "Test Run 1", sortOrder: 0, rows: TEMPLATE_REGISTRY[bladeId].createInitialRows!() }];
    state.groupsByTestItem[securityId] = [0, 1].map((sortOrder) => ({ id: uid(), name: `Test Run ${sortOrder + 1}`, sortOrder, rows: TEMPLATE_REGISTRY[securityId].createInitialRows!() }));
    return state;
  });
  return <>
    <button onClick={() => setItemId(itemId === bladeId ? securityId : bladeId)}>切換 UL 測項</button>
    <GroupSidebar project={project} activeItemId={itemId} groups={project.groupsByTestItem[itemId]} update={setProject} />
    <output data-testid="project-state">{JSON.stringify(project.groupsByTestItem)}</output>
  </>;
}

describe("independent 4.7 UL Test Run creation", () => {
  it("adds runs only to the selected test item", () => {
    render(<Harness />);
    fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: "新增" }));
    let groups = JSON.parse(screen.getByTestId("project-state").textContent!);
    expect(groups[bladeId].map((run: { sortOrder: number }) => run.sortOrder)).toEqual([0, 1, 2]);
    expect(groups[securityId].map((run: { sortOrder: number }) => run.sortOrder)).toEqual([0, 1]);
    expect(groups[bladeId][2].rows).toHaveLength(12);
    expect(groups[bladeId][2].rows[0].limitMm).toBe("2.4");

    fireEvent.click(screen.getByRole("button", { name: "切換 UL 測項" }));
    fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "1" } });
    fireEvent.click(screen.getByRole("button", { name: "新增" }));
    groups = JSON.parse(screen.getByTestId("project-state").textContent!);
    expect(groups[bladeId].map((run: { sortOrder: number }) => run.sortOrder)).toEqual([0, 1, 2]);
    expect(groups[securityId].map((run: { sortOrder: number }) => run.sortOrder)).toEqual([0, 1, 2]);
    expect(groups[securityId][2].rows[0].limitMm).toBeUndefined();
    expect(groups[bladeId].every((run: { rows: Array<{ limitMm?: string }> }) => run.rows[0].limitMm === "2.4")).toBe(true);
  });
});
