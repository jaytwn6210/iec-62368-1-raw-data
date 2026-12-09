// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SEQUENTIAL_INPUT_DELAY_MS } from "../../components/SequentialInput";
import { deserializeProject, serializeProject } from "../../data/project-store";
import { newProject, uid, type ProjectState } from "../../domain/model";
import { FanBladesEditor, FanBladesResults } from "./FanBladesEditor";
import { createFanBladeRow, createInitialFanBladeRows, recalculateFanBladeRow } from "./calculations";

const familyId = "family-mechanical-energy-fan-blades";
afterEach(() => { cleanup(); vi.useRealTimers(); });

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
    state.groupsByTestItem[familyId] = [{ id: uid(), name: "Test Run 1", sortOrder: 0, rows: [{ ...createInitialFanBladeRows()[0], fanCalculationVersion: "demo-6e-7-v2", fanOperatingCondition: "N", fanMassG: "49", fanRadiusMm: "32.5", fanSpeedRpm: "3632", fanKExact: "1280134947/3125", fanMsClassification: "MS3" }] }];
    return state;
  });
  const group = project.groupsByTestItem[familyId][0];
  return <><FanBladesResults group={group} groups={[group]} activeItemId={familyId} selectedEditions={["2"]} update={setProject} /><output data-testid="legacy-snapshot">{serializeProject(project)}</output></>;
}

describe("8.5.1 template", () => {
  it("edits metadata and rows, then saves raw values and exact results", () => {
    render(<Harness />);
    expect(screen.getByText("8.5.1 Mechanical energy source classifications (Plastic Fan)")).toBeTruthy();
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
    expect(result.querySelectorAll("tr:not(.fan-meta-row):not(.fan-column-head):not(.fan-run-label)")).toHaveLength(2);
    expect(result.textContent).toContain("6 × 10−7 (mr²N²) / 1000");
    expect(screen.getByAltText("風扇軸心至扇葉邊緣的半徑測量示意圖")).toBeTruthy();
  });

  it("adds a row below the table and removes a selected row", () => {
    render(<Harness />);
    expect(screen.getAllByTitle("刪除列")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "增加行" }));
    expect(screen.getAllByTitle("刪除列")).toHaveLength(3);
    fireEvent.change(screen.getByLabelText("Test Run 1 第 3 列 Operating Condition"), { target: { value: "S" } });
    expect(document.querySelectorAll(".fan-result-table tr[title^='Test Run 1']")).toHaveLength(3);
    fireEvent.click(screen.getByRole("button", { name: "刪除第 2 列" }));
    expect(screen.getAllByTitle("刪除列")).toHaveLength(2);
  });

  it("carries mass into an empty next row but keeps a manual override", () => {
    render(<Harness />);
    const first = screen.getByLabelText("Test Run 1 第 1 列 m (g)") as HTMLInputElement;
    const second = screen.getByLabelText("Test Run 1 第 2 列 m (g)") as HTMLInputElement;
    fireEvent.change(first, { target: { value: "50" } });
    expect(second.value).toBe("50");
    fireEvent.change(second, { target: { value: "60" } });
    fireEvent.change(first, { target: { value: "55" } });
    expect(second.value).toBe("60");
    fireEvent.click(screen.getByRole("button", { name: "增加行" }));
    expect((screen.getByLabelText("Test Run 1 第 3 列 m (g)") as HTMLInputElement).value).toBe("60");
  });

  it("keeps inherited mass and radius aligned with the final previous-row values", () => {
    render(<Harness />);
    const firstMass = screen.getByLabelText("Test Run 1 第 1 列 m (g)") as HTMLInputElement;
    const secondMass = screen.getByLabelText("Test Run 1 第 2 列 m (g)") as HTMLInputElement;
    const firstRadius = screen.getByLabelText("Test Run 1 第 1 列 r (mm)") as HTMLInputElement;
    const secondRadius = screen.getByLabelText("Test Run 1 第 2 列 r (mm)") as HTMLInputElement;
    fireEvent.change(firstMass, { target: { value: "3" } });
    fireEvent.change(firstMass, { target: { value: "30" } });
    fireEvent.change(firstRadius, { target: { value: "2" } });
    fireEvent.change(firstRadius, { target: { value: "22" } });
    expect(secondMass.value).toBe("30");
    expect(secondRadius.value).toBe("22");
    fireEvent.change(secondMass, { target: { value: "40" } });
    fireEvent.change(firstMass, { target: { value: "31" } });
    fireEvent.change(firstRadius, { target: { value: "23" } });
    expect(secondMass.value).toBe("40");
    expect(secondRadius.value).toBe("23");
    const row = deserializeProject(screen.getByTestId("snapshot").textContent!).groupsByTestItem[familyId][0].rows[1];
    expect(row.fanMassInherited).toBe(false);
    expect(row.fanRadiusInherited).toBe(true);
  });

  it("does not automatically advance from Operating Condition", () => {
    vi.useFakeTimers();
    render(<Harness />);
    const condition = screen.getByLabelText("Test Run 1 第 1 列 Operating Condition") as HTMLInputElement;
    condition.focus();
    fireEvent.change(condition, { target: { value: "S" } });
    vi.advanceTimersByTime(SEQUENTIAL_INPUT_DELAY_MS);
    expect(document.activeElement).toBe(condition);
  });

  it("keeps raw speed in the editor and formats it in results", () => {
    render(<Harness />);
    const speed = screen.getByLabelText("Test Run 1 第 1 列 N (r/min)") as HTMLInputElement;
    fireEvent.change(speed, { target: { value: "3632" } });
    expect(speed.value).toBe("3632");
    fireEvent.blur(speed);
    expect(speed.value).toBe("3632");
    expect(document.querySelector(".fan-result-table")?.textContent).toContain("3.64 k");
    const reopened = deserializeProject(screen.getByTestId("snapshot").textContent!);
    expect(reopened.groupsByTestItem[familyId][0].rows[0].fanSpeedRpm).toBe("3632");
  });

  it("classifies a complete measurement when Operating Condition is blank", () => {
    render(<Harness />);
    fireEvent.change(screen.getByLabelText("Test Run 1 第 2 列 m (g)"), { target: { value: "49" } });
    fireEvent.change(screen.getByLabelText("Test Run 1 第 2 列 r (mm)"), { target: { value: "32.5" } });
    fireEvent.change(screen.getByLabelText("Test Run 1 第 2 列 N (r/min)"), { target: { value: "4858" } });
    const row = deserializeProject(screen.getByTestId("snapshot").textContent!).groupsByTestItem[familyId][0].rows[1];
    expect(row.fanOperatingCondition).toBe("");
    expect(row.fanMsClassification).toBe("MS1");
    expect(row.fanScore1Exact).toBeTruthy();
    expect(row.fanScore2Exact).toBeTruthy();
  });

  it("copies the previous row's mass and radius when a new condition is entered", () => {
    render(<Harness />);
    fireEvent.change(screen.getByLabelText("Test Run 1 第 1 列 m (g)"), { target: { value: "49" } });
    fireEvent.change(screen.getByLabelText("Test Run 1 第 1 列 r (mm)"), { target: { value: "32.5" } });
    fireEvent.change(screen.getByLabelText("Test Run 1 第 2 列 Operating Condition"), { target: { value: "S" } });
    expect((screen.getByLabelText("Test Run 1 第 2 列 m (g)") as HTMLInputElement).value).toBe("49");
    expect((screen.getByLabelText("Test Run 1 第 2 列 r (mm)") as HTMLInputElement).value).toBe("32.5");
    fireEvent.change(screen.getByLabelText("Test Run 1 第 2 列 m (g)"), { target: { value: "60" } });
    fireEvent.change(screen.getByLabelText("Test Run 1 第 2 列 Operating Condition"), { target: { value: "S again" } });
    expect(screen.getByLabelText("Test Run 1 第 2 列 Operating Condition").getAttribute("aria-invalid")).toBeNull();
    expect((screen.getByLabelText("Test Run 1 第 2 列 m (g)") as HTMLInputElement).value).toBe("60");
    expect((screen.getByLabelText("Test Run 1 第 2 列 r (mm)") as HTMLInputElement).value).toBe("32.5");
  });

  it("aggregates every row of every active Test Run", () => {
    const project = newProject();
    const first = { id: uid(), name: "Test Run 1", sortOrder: 0, fanManufacturer: "Maker A", eutDescription: "Fan A", rows: [recalculateFanBladeRow({ ...createInitialFanBladeRows()[0], fanOperatingCondition: "S", fanMassG: "0", fanRadiusMm: "0", fanSpeedRpm: "1" })] };
    const second = { id: uid(), name: "Test Run 2", sortOrder: 1, fanManufacturer: "Maker B", eutDescription: "Fan B", rows: [...createInitialFanBladeRows(), createFanBladeRow(3)] };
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
    expect(view.container.querySelectorAll(".fan-result-table tr[title^='Test Run 2']")).toHaveLength(2);
  });

  it("recalculates an older saved row from raw inputs when results open", () => {
    render(<LegacyResultsHarness />);
    const reopened = deserializeProject(screen.getByTestId("legacy-snapshot").textContent!);
    const row = reopened.groupsByTestItem[familyId][0].rows[0];
    expect(row.fanMassG).toBe("49");
    expect(row.fanKExact).toBe("1280134947/3125000");
    expect(row.fanMsClassification).toBe("MS1");
    expect(screen.getByText("410")).toBeTruthy();
  });
});
