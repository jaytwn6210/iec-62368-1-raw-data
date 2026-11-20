// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { deserializeProject, serializeProject } from "../../data/project-store";
import { newProject, uid, type ProjectState } from "../../domain/model";
import { FanBladesEditor, FanBladesResults } from "./FanBladesEditor";
import { createInitialFanBladeRows, recalculateFanBladeRow } from "./calculations";

const familyId = "family-mechanical-energy-fan-blades";
afterEach(cleanup);

function Harness() {
  const [project, setProject] = useState<ProjectState>(() => {
    const state = newProject();
    state.groupsByTestItem[familyId] = [{ id: uid(), name: "Test Run 1", sortOrder: 0, rows: createInitialFanBladeRows() }];
    return state;
  });
  const groups = project.groupsByTestItem[familyId];
  return <>
    <FanBladesEditor group={groups[0]} groups={groups} activeItemId={familyId} selectedEditions={["2", "3", "4"]} update={setProject} />
    <FanBladesResults group={groups[0]} groups={groups} activeItemId={familyId} selectedEditions={["2", "3", "4"]} update={setProject} />
    <output data-testid="snapshot">{serializeProject(project)}</output>
  </>;
}

function LegacyResultsHarness() {
  const [project, setProject] = useState<ProjectState>(() => {
    const state = newProject();
    state.groupsByTestItem[familyId] = [{ id: uid(), name: "Test Run 1", sortOrder: 0, rows: [{ ...createInitialFanBladeRows()[0], fanCalculationVersion: undefined, fanOperatingCondition: "N", fanMassG: "49", fanRadiusMm: "32.5", fanSpeedRpm: "3632", fanKExact: "682738638400/1" }] }];
    return state;
  });
  const group = project.groupsByTestItem[familyId][0];
  return <><FanBladesResults group={group} groups={[group]} activeItemId={familyId} selectedEditions={["2"]} update={setProject} /><output data-testid="legacy-snapshot">{serializeProject(project)}</output></>;
}

describe("8.5.1 template", () => {
  it("edits metadata and rows, then saves raw values and exact results", () => {
    render(<Harness />);
    fireEvent.change(screen.getByLabelText("Manufacturer of Fan"), { target: { value: "Maker A" } });
    fireEvent.change(screen.getByLabelText("Model"), { target: { value: "Fan X" } });
    fireEvent.change(screen.getByLabelText("Test Run 1 第 1 列 Operating Condition"), { target: { value: "S" } });
    fireEvent.change(screen.getByLabelText("Test Run 1 第 1 列 m (g)"), { target: { value: "0" } });
    fireEvent.change(screen.getByLabelText("Test Run 1 第 1 列 r (mm)"), { target: { value: "0" } });
    fireEvent.change(screen.getByLabelText("Test Run 1 第 1 列 N (r/min)"), { target: { value: "15000" } });
    const reopened = deserializeProject(screen.getByTestId("snapshot").textContent!);
    const group = reopened.groupsByTestItem[familyId][0];
    expect(group.fanManufacturer).toBe("Maker A");
    expect(group.eutDescription).toBe("Fan X");
    expect(group.rows[0].fanSpeedRpm).toBe("15000");
    expect(group.rows[0].fanScore1Exact).toBe("1/1");
    expect(group.rows[0].fanMsClassification).toBe("MS1");
    expect(screen.getByText("Maker A")).toBeTruthy();
    const result = document.querySelector(".fan-result-table")!;
    expect(result.querySelectorAll(".fan-meta-row")).toHaveLength(2);
    expect(result.querySelectorAll(".fan-column-head")).toHaveLength(1);
    expect(result.querySelectorAll("tr:not(.fan-meta-row):not(.fan-column-head):not(.fan-run-label)")).toHaveLength(3);
    expect(result.textContent).toContain("6 × 10−7 (mr²N²)");
  });

  it("adds a row below the table and removes a selected row", () => {
    render(<Harness />);
    expect(screen.getAllByTitle("刪除列")).toHaveLength(3);
    fireEvent.click(screen.getByRole("button", { name: "增加行" }));
    expect(screen.getAllByTitle("刪除列")).toHaveLength(4);
    fireEvent.click(screen.getByRole("button", { name: "刪除第 2 列" }));
    expect(screen.getAllByTitle("刪除列")).toHaveLength(3);
  });

  it("shows compact speed outside editing without changing the stored input", () => {
    render(<Harness />);
    const speed = screen.getByLabelText("Test Run 1 第 1 列 N (r/min)") as HTMLInputElement;
    fireEvent.change(speed, { target: { value: "3632" } });
    expect(speed.value).toBe("3632");
    expect(document.querySelector(".fan-speed-overlay")?.textContent).toBe("3.64 k");
    fireEvent.focus(speed);
    expect(document.querySelector(".fan-speed-overlay")).toBeNull();
    fireEvent.blur(speed);
    expect(document.querySelector(".fan-speed-overlay")?.textContent).toBe("3.64 k");
    const reopened = deserializeProject(screen.getByTestId("snapshot").textContent!);
    expect(reopened.groupsByTestItem[familyId][0].rows[0].fanSpeedRpm).toBe("3632");
  });

  it("aggregates every row of every active Test Run", () => {
    const project = newProject();
    const first = { id: uid(), name: "Test Run 1", sortOrder: 0, fanManufacturer: "Maker A", eutDescription: "Fan A", rows: [recalculateFanBladeRow({ ...createInitialFanBladeRows()[0], fanOperatingCondition: "S", fanMassG: "0", fanRadiusMm: "0", fanSpeedRpm: "1" })] };
    const second = { id: uid(), name: "Test Run 2", sortOrder: 1, fanManufacturer: "Maker B", eutDescription: "Fan B", rows: createInitialFanBladeRows().slice(0, 2) };
    project.groupsByTestItem[familyId] = [first, second];
    const view = render(<FanBladesResults group={first} groups={[first, second]} activeItemId={familyId} selectedEditions={["2"]} update={() => {}} />);
    expect(view.container.querySelectorAll("tbody tr:not(.fan-meta-row):not(.fan-column-head):not(.fan-run-label)")).toHaveLength(3);
    expect(screen.getByText("Maker A")).toBeTruthy();
    expect(screen.getByText("Maker B")).toBeTruthy();
    expect(view.container.querySelectorAll(".fan-result-table .fan-meta-row")).toHaveLength(4);
    expect(view.container.querySelectorAll(".fan-result-table .fan-column-head")).toHaveLength(2);
    expect(view.container.querySelectorAll(".fan-result-table .fan-run-label")).toHaveLength(0);
    expect(view.container.querySelector(".fan-result-table")?.textContent).not.toContain("Test Run 1");
    expect(view.container.textContent).toContain("共 3 列。");
  });

  it("recalculates an older saved row from raw inputs when results open", () => {
    render(<LegacyResultsHarness />);
    const reopened = deserializeProject(screen.getByTestId("legacy-snapshot").textContent!);
    const row = reopened.groupsByTestItem[familyId][0].rows[0];
    expect(row.fanMassG).toBe("49");
    expect(row.fanKExact).toBe("1280134947/3125");
    expect(screen.getByText("410 k")).toBeTruthy();
  });
});
