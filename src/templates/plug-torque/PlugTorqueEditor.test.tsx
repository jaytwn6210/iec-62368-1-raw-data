// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { newProject, uid, type ProjectState } from "../../domain/model";
import { PlugTorqueEditor, UlDirectPlugInEditor } from "./PlugTorqueEditor";
import { createInitialDirectPlugInLayoutRows, createPlugTorqueRow } from "./calculations";

afterEach(cleanup);

function Harness() {
  const initial = newProject();
  const groupId = uid();
  initial.groupsByTestItem["family-plug-torque"] = [{ id: groupId, name: "Test Run 1", sortOrder: 0, rows: [createPlugTorqueRow(1)] }];
  const [project, setProject] = useState<ProjectState>(initial);
  const group = project.groupsByTestItem["family-plug-torque"][0];
  return <>
    <PlugTorqueEditor group={group} activeItemId="family-plug-torque" selectedEditions={["2", "3", "4"]} update={setProject} />
    <output data-testid="stored-description">{group.eutDescription ?? ""}</output>
    <output data-testid="stored-moment">{group.rows[0].calculatedMomentNm ?? ""}</output>
    <output data-testid="stored-verdict">{group.rows[0].verdict ?? ""}</output>
  </>;
}

function UlHarness() {
  const initial = newProject();
  const groupId = uid();
  initial.groupsByTestItem["family-blade-securement"] = [{ id: groupId, name: "Test Run 1", sortOrder: 0, rows: createInitialDirectPlugInLayoutRows() }];
  const [project, setProject] = useState<ProjectState>(initial);
  const group = project.groupsByTestItem["family-blade-securement"][0];
  return <>
    <UlDirectPlugInEditor group={group} activeItemId="family-blade-securement" selectedEditions={["2", "3", "4"]} update={setProject} />
    <output data-testid="stored-ul-a">{group.rows[0].startPositionCm ?? ""}</output>
    <output data-testid="stored-ul-moment">{group.rows[0].calculatedMomentNm ?? ""}</output>
  </>;
}

describe("PlugTorqueEditor", () => {
  it("persists EUT description and recalculates a row immediately", () => {
    render(<Harness />);
    fireEvent.change(screen.getByLabelText(/EUT Description/), { target: { value: "Type A enclosure" } });
    expect(screen.getByTestId("stored-description").textContent).toBe("Type A enclosure");

    fireEvent.change(screen.getByPlaceholderText("A"), { target: { value: "10" } });
    fireEvent.change(screen.getByPlaceholderText("B"), { target: { value: "20" } });
    expect(screen.getByTestId("stored-moment").textContent).toBe("0.175");
    expect(screen.getByTestId("stored-verdict").textContent).toBe("PASS");
  });

  it("renders the UL layout with Model, fifteen rows and the caliper diagram without applying moment rules", () => {
    const view = render(<UlHarness />);
    expect(screen.getByText(/Direct plug-in blade securement test/)).toBeTruthy();
    expect(screen.getByLabelText(/Model/)).toBeTruthy();
    expect(screen.getAllByText("待提供").length).toBeGreaterThan(0);
    expect(screen.getAllByDisplayValue(/輸出朝/)).toHaveLength(3);
    expect(view.container.querySelectorAll(".plug-torque-row:not(.plug-torque-head)")).toHaveLength(15);
    expect(view.getByRole("img", { name: /卡尺精密測量充電器插腳/ })).toBeTruthy();
    expect(view.queryByRole("img", { name: /法碼/ })).toBeNull();

    fireEvent.change(screen.getAllByPlaceholderText("A")[0], { target: { value: "10" } });
    fireEvent.change(screen.getAllByPlaceholderText("B")[0], { target: { value: "20" } });
    expect(screen.getByTestId("stored-ul-a").textContent).toBe("10");
    expect(screen.getByTestId("stored-ul-moment").textContent).toBe("");
  });
});
