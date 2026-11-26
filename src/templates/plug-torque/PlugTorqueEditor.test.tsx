// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { newProject, uid, type ProjectState } from "../../domain/model";
import { SEQUENTIAL_INPUT_DELAY_MS } from "../../components/SequentialInput";
import { PlugTorqueEditor, UlDirectPlugInEditor } from "./PlugTorqueEditor";
import { createInitialUlPlugPinRows, createPlugTorqueRow } from "./calculations";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function Harness({ rowCount = 1 }: { rowCount?: number }) {
  const initial = newProject();
  const groupId = uid();
  initial.groupsByTestItem["family-plug-torque"] = [{ id: groupId, name: "Test Run 1", sortOrder: 0, rows: Array.from({ length: rowCount }, (_, index) => createPlugTorqueRow(index + 1, `Position ${index + 1}`)) }];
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
  initial.groupsByTestItem["family-blade-securement"] = [{ id: groupId, name: "Test Run 1", sortOrder: 0, rows: createInitialUlPlugPinRows() }];
  const [project, setProject] = useState<ProjectState>(initial);
  const group = project.groupsByTestItem["family-blade-securement"][0];
  return <>
    <UlDirectPlugInEditor group={group} activeItemId="family-blade-securement" selectedEditions={["2", "3", "4"]} update={setProject} />
    <output data-testid="stored-ul-a">{group.rows[0].beforeLengthMm ?? ""}</output>
    <output data-testid="stored-ul-displacement">{group.rows[0].displacementMm ?? ""}</output>
    <output data-testid="stored-ul-verdict">{group.rows[0].verdict ?? ""}</output>
  </>;
}

function UlSecurityHarness() {
  const initial = newProject();
  const groupId = uid();
  initial.groupsByTestItem["family-input-contact-security"] = [{ id: groupId, name: "Test Run 1", sortOrder: 0, rows: createInitialUlPlugPinRows() }];
  const [project, setProject] = useState<ProjectState>(initial);
  const group = project.groupsByTestItem["family-input-contact-security"][0];
  return <UlDirectPlugInEditor group={group} activeItemId="family-input-contact-security" selectedEditions={["2", "3", "4"]} update={setProject} />;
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

  it("advances from the last editable value in a row to the next row", () => {
    vi.useFakeTimers();
    const view = render(<Harness rowCount={2} />);
    const firstA = screen.getAllByPlaceholderText("A")[0];
    const firstB = screen.getAllByPlaceholderText("B")[0];
    const positions = view.container.querySelectorAll<HTMLInputElement>(".eut-position-input");
    firstA.focus();
    fireEvent.change(firstA, { target: { value: "10" } });
    vi.advanceTimersByTime(SEQUENTIAL_INPUT_DELAY_MS);
    expect(document.activeElement).toBe(firstB);
    fireEvent.change(firstB, { target: { value: "20" } });
    vi.advanceTimersByTime(SEQUENTIAL_INPUT_DELAY_MS);
    expect(document.activeElement).toBe(positions[1]);
    expect(positions[1].selectionStart).toBe(0);
    expect(positions[1].selectionEnd).toBe(positions[1].value.length);
  });

  it("renders and calculates the UL plug-pin table with Model, twelve fixed rows and the caliper diagram", () => {
    const view = render(<UlHarness />);
    expect(screen.getByText(/Direct plug-in blade securement test/)).toBeTruthy();
    expect(screen.getByLabelText(/Model/)).toBeTruthy();
    expect(screen.getAllByText("Blade 1")).toHaveLength(3);
    expect(screen.getAllByText("Blade 2")).toHaveLength(3);
    expect(screen.getAllByText("Blade 1 and 2")).toHaveLength(3);
    expect(screen.getAllByText("Earthing Pin")).toHaveLength(3);
    expect(view.container.querySelectorAll(".plug-torque-row:not(.plug-torque-head)")).toHaveLength(12);
    expect(view.container.querySelectorAll(".ul-plug-pin-group-1")).toHaveLength(4);
    expect(view.container.querySelectorAll(".ul-plug-pin-group-2")).toHaveLength(4);
    expect(view.container.querySelectorAll(".ul-plug-pin-group-3")).toHaveLength(4);
    expect(view.queryByRole("button", { name: "新增測量列" })).toBeNull();
    expect(view.getAllByTitle("刪除列")).toHaveLength(12);
    expect(view.container.textContent).toContain("限制值");
    expect(view.getByText("判定")).toBeTruthy();
    expect(view.getByRole("img", { name: /卡尺精密測量充電器插腳/ })).toBeTruthy();
    expect(view.queryByRole("img", { name: /法碼/ })).toBeNull();

    fireEvent.change(screen.getAllByPlaceholderText("A")[0], { target: { value: "10" } });
    fireEvent.change(screen.getAllByPlaceholderText("B")[0], { target: { value: "12.5" } });
    expect(screen.getByTestId("stored-ul-a").textContent).toBe("10");
    expect(screen.getByTestId("stored-ul-displacement").textContent).toBe("2.5");
    expect(screen.getByTestId("stored-ul-verdict").textContent).toBe("FAIL");
    expect(view.container.querySelector(".verdict-cell.fail")).toBeTruthy();

    fireEvent.click(view.getAllByTitle("刪除列")[0]);
    expect(view.container.querySelectorAll(".plug-torque-row:not(.plug-torque-head)")).toHaveLength(11);
    expect(screen.getAllByText("Blade 1")).toHaveLength(2);
    expect(view.container.querySelectorAll(".ul-plug-pin-group-1")).toHaveLength(3);
  });

  it("removes limit and verdict columns only from input-contact security", () => {
    const view = render(<UlSecurityHarness />);
    expect(screen.getByText(/Direct plug-in security of input contacts/)).toBeTruthy();
    expect(view.queryByText("限制值")).toBeNull();
    expect(view.queryByText("判定")).toBeNull();
    expect(view.container.querySelectorAll(".ul-plug-pin-row.without-evaluation")).toHaveLength(13);
  });
});
