// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { newProject, uid, type ProjectState } from "../../domain/model";
import { PlugTorqueEditor } from "./PlugTorqueEditor";
import { createPlugTorqueRow } from "./calculations";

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
});
