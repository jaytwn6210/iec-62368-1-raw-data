// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { newProject, uid, type ProjectState } from "../../domain/model";
import { deserializeProject, serializeProject } from "../../data/project-store";
import { SEQUENTIAL_INPUT_DELAY_MS } from "../../components/SequentialInput";
import { PlugTorqueEditor, UlDirectPlugInEditor } from "./PlugTorqueEditor";
import { createInitialUlPlugPinRows, createPlugTorqueRow } from "./calculations";
import { UlPlugPinResults } from "./UlPlugPinResults";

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

function UlHarness({ showResults = false }: { showResults?: boolean }) {
  const initial = newProject();
  const groupId = uid();
  initial.groupsByTestItem["family-blade-securement"] = [{ id: groupId, name: "Test Run 1", sortOrder: 0, rows: createInitialUlPlugPinRows() }];
  const [project, setProject] = useState<ProjectState>(initial);
  const group = project.groupsByTestItem["family-blade-securement"][0];
  return <>
    <UlDirectPlugInEditor group={group} activeItemId="family-blade-securement" selectedEditions={["2", "3", "4"]} update={setProject} />
    {showResults && <UlPlugPinResults group={group} activeItemId="family-blade-securement" selectedEditions={["2", "3", "4"]} update={setProject} />}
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

function LinkedUlHarness() {
  const [project, setProject] = useState<ProjectState>(() => {
    const state = newProject();
    for (const familyId of ["family-blade-securement", "family-input-contact-security"]) {
      state.groupsByTestItem[familyId] = [0, 1].map((sortOrder) => ({ id: uid(), name: `Test Run ${sortOrder + 1}`, sortOrder, rows: createInitialUlPlugPinRows() }));
    }
    return state;
  });
  const source = project.groupsByTestItem["family-blade-securement"];
  const target = project.groupsByTestItem["family-input-contact-security"];
  return <>
    <section aria-label="blade securement run 1"><UlDirectPlugInEditor project={project} group={source[0]} activeItemId="family-blade-securement" selectedEditions={["2"]} update={setProject} /></section>
    <section aria-label="blade securement run 2"><UlDirectPlugInEditor project={project} group={source[1]} activeItemId="family-blade-securement" selectedEditions={["2"]} update={setProject} /></section>
    <section aria-label="input contact run 1"><UlDirectPlugInEditor project={project} group={target[0]} activeItemId="family-input-contact-security" selectedEditions={["2"]} update={setProject} /></section>
    <section aria-label="input contact run 2"><UlDirectPlugInEditor project={project} group={target[1]} activeItemId="family-input-contact-security" selectedEditions={["2"]} update={setProject} /></section>
    <output data-testid="linked-project">{serializeProject(project)}</output>
  </>;
}

describe("PlugTorqueEditor", () => {
  it("links the model and Earthing Pin deletion only across corresponding UL Test Runs", () => {
    render(<LinkedUlHarness />);
    const source = screen.getByRole("region", { name: "blade securement run 1" });
    const target = screen.getByRole("region", { name: "input contact run 1" });
    const otherSource = screen.getByRole("region", { name: "blade securement run 2" });
    const otherTarget = screen.getByRole("region", { name: "input contact run 2" });
    fireEvent.change(source.querySelector(".eut-description-field input")!, { target: { value: "Model X" } });
    expect((target.querySelector(".eut-description-field input") as HTMLInputElement).value).toBe("Model X");
    expect((target.querySelector(".eut-description-field input") as HTMLInputElement).readOnly).toBe(true);
    expect((otherTarget.querySelector(".eut-description-field input") as HTMLInputElement).value).toBe("");
    fireEvent.click(target.querySelector(".ul-plug-pin-delete-cell button")!);
    expect(source.querySelectorAll(".ul-plug-pin-delete-cell button")).toHaveLength(0);
    expect(target.querySelectorAll(".ul-plug-pin-delete-cell button")).toHaveLength(0);
    expect(otherSource.querySelectorAll(".ul-plug-pin-delete-cell button")).toHaveLength(3);
    expect(otherTarget.querySelectorAll(".ul-plug-pin-delete-cell button")).toHaveLength(3);
    const saved = deserializeProject(screen.getByTestId("linked-project").textContent!);
    expect(saved.groupsByTestItem["family-blade-securement"][0].rows).toHaveLength(9);
    expect(saved.groupsByTestItem["family-input-contact-security"][0].rows).toHaveLength(9);
    expect(saved.groupsByTestItem["family-input-contact-security"][0].eutDescription).toBe("Model X");
  });
  it.each([
    ["equipment moment", <Harness />, /EUT Description/],
    ["blade securement", <UlHarness />, /Model/],
    ["input contact security", <UlSecurityHarness />, /Model/],
  ] as const)("marks the %s description as empty only until entered", (_name, element, label) => {
    render(element);
    const input = screen.getByLabelText(label);
    expect(input.getAttribute("data-entry-empty")).toBe("true");
    fireEvent.change(input, { target: { value: "Model A" } });
    expect(input.getAttribute("data-entry-empty")).toBe("false");
  });

  it("persists EUT description and recalculates a row immediately", () => {
    render(<Harness />);
    fireEvent.change(screen.getByLabelText(/EUT Description/), { target: { value: "Type A enclosure" } });
    expect(screen.getByTestId("stored-description").textContent).toBe("Type A enclosure");

    fireEvent.change(screen.getByPlaceholderText("A"), { target: { value: "10" } });
    fireEvent.change(screen.getByPlaceholderText("B"), { target: { value: "20" } });
    expect(screen.getByTestId("stored-moment").textContent).toBe("0.175");
    expect(document.querySelector(".moment-cell")?.textContent).toBe("0.18");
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
    expect(view.getAllByTitle(/^刪除第 \d+ 列 Earthing Pin$/).map((button) => button.getAttribute("title"))).toEqual([
      "刪除第 4 列 Earthing Pin", "刪除第 8 列 Earthing Pin", "刪除第 12 列 Earthing Pin",
    ]);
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

  });

  it("deletes rows 4, 8 and 12 together and immediately clears their Earthing Pin results", () => {
    const view = render(<UlHarness showResults />);
    const firstEarthingA = screen.getAllByPlaceholderText("A")[3];
    const firstEarthingB = screen.getAllByPlaceholderText("B")[3];
    fireEvent.change(firstEarthingA, { target: { value: "10" } });
    fireEvent.change(firstEarthingB, { target: { value: "11" } });
    const result = screen.getByRole("table", { name: "4.7 UL blade securement 計算結果" }) as HTMLTableElement;
    expect(result.rows[1].cells[3].textContent).toBe("1");

    fireEvent.click(screen.getByTitle("刪除第 8 列 Earthing Pin"));
    for (const sequence of [4, 8, 12]) expect(screen.queryByTitle(`刪除第 ${sequence} 列 Earthing Pin`)).toBeNull();
    expect(view.container.querySelectorAll(".ul-plug-pin-row:not(.plug-torque-head)")).toHaveLength(9);
    expect(view.container.querySelectorAll(".ul-plug-pin-group-1")).toHaveLength(3);
    expect(view.container.querySelectorAll(".ul-plug-pin-group-2")).toHaveLength(3);
    expect(view.container.querySelectorAll(".ul-plug-pin-group-3")).toHaveLength(3);
    expect([1, 2, 3].map((index) => result.rows[index].cells[3].textContent)).toEqual(["--", "--", "--"]);
    expect(view.container.querySelectorAll(".ul-plug-pin-delete-cell button")).toHaveLength(0);
  });

  it("removes limit and verdict columns only from input-contact security", () => {
    const view = render(<UlSecurityHarness />);
    expect(screen.getByText(/Direct plug-in security of input contacts/)).toBeTruthy();
    expect(view.queryByText("限制值")).toBeNull();
    expect(view.queryByText("判定")).toBeNull();
    expect(view.container.querySelectorAll(".ul-plug-pin-row.without-evaluation")).toHaveLength(13);
    expect(view.getAllByTitle(/^刪除第 \d+ 列 Earthing Pin$/)).toHaveLength(3);
    fireEvent.click(view.getByTitle("刪除第 12 列 Earthing Pin"));
    expect(view.container.querySelectorAll(".ul-plug-pin-row:not(.plug-torque-head)")).toHaveLength(9);
    expect(view.queryByTitle("刪除第 4 列 Earthing Pin")).toBeNull();
    expect(view.queryByTitle("刪除第 8 列 Earthing Pin")).toBeNull();
  });
});
