// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SEQUENTIAL_INPUT_DELAY_MS } from "../../components/SequentialInput";
import { newProject, type ProjectState } from "../../domain/model";
import { PowerSourceCircuitEditor, PowerSourceCircuitResults } from "./PowerSourceCircuitEditor";
import { createInitialPowerSourceRows, createPowerSourceRow } from "./calculations";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
function DataHarness() {
  const initial = newProject();
  initial.groupsByTestItem["family-power-source-circuit-classification"] = [{ id: "run-1", name: "Test Run 1", sortOrder: 0, rows: createInitialPowerSourceRows() }];
  const [project, setProject] = useState<ProjectState>(initial);
  const group = project.groupsByTestItem["family-power-source-circuit-classification"][0];
  return <>
    <PowerSourceCircuitEditor group={group} activeItemId="family-power-source-circuit-classification" selectedEditions={["2", "3", "4"]} update={setProject} />
    <output data-testid="stored-source">{group.powerSourceTables?.[0]?.source ?? ""}</output>
    <output data-testid="stored-description">{group.powerSourceTables?.[0]?.description ?? ""}</output>
    <output data-testid="stored-va">{group.powerSourceTables?.[0]?.rows[0]?.apparentPowerVa ?? ""}</output>
    <output data-testid="table-count">{group.powerSourceTables?.length ?? 0}</output>
    <output data-testid="row-count">{group.powerSourceTables?.[0]?.rows.length ?? 0}</output>
  </>;
}

function OldRowsHarness({ filledLast = false, savedFour = false }: { filledLast?: boolean; savedFour?: boolean }) {
  const initial = newProject();
  const rows = Array.from({ length: savedFour ? 4 : 6 }, (_, index) => createPowerSourceRow(index + 1));
  if (filledLast) rows[5] = { ...rows[5], voltsV: "12" };
  initial.groupsByTestItem["family-power-source-circuit-classification"] = [{
    id: "legacy-run", name: "Test Run 1", sortOrder: 0, rows: [],
    powerSourceTables: [{ id: "legacy-table", source: "", description: "", rows, ...(savedFour ? { rowTemplateV2: true as const } : {}) }],
  }];
  const [project, setProject] = useState<ProjectState>(initial);
  const table = project.groupsByTestItem["family-power-source-circuit-classification"][0].powerSourceTables![0];
  return <><PowerSourceCircuitEditor group={project.groupsByTestItem["family-power-source-circuit-classification"][0]} activeItemId="family-power-source-circuit-classification" selectedEditions={["2"]} update={setProject} />
    <output data-testid="old-row-count">{table.rows.length}</output><output data-testid="template-version">{String(table.rowTemplateV2 ?? false)}</output></>;
}

const resultGroup = { id: "run-1", name: "Test Run 1", sortOrder: 0, rows: [] };

describe("PowerSourceCircuitEditor", () => {
  it("upgrades only blank old template rows and keeps entered row six", () => {
    render(<OldRowsHarness />);
    expect(screen.getByTestId("old-row-count").textContent).toBe("5");
    expect(screen.getByTestId("template-version").textContent).toBe("true");
    cleanup();
    render(<OldRowsHarness filledLast />);
    expect(screen.getByTestId("old-row-count").textContent).toBe("6");
    expect((screen.getByLabelText("第 1 組第 6 列 Volts (V)") as HTMLInputElement).value).toBe("12");
  });
  it("keeps a saved four-row table unchanged", () => {
    render(<OldRowsHarness savedFour />);
    expect(screen.getByTestId("old-row-count").textContent).toBe("4");
    expect(screen.getByTestId("template-version").textContent).toBe("true");
  });
  it("keeps Source and Description focused until manually advanced, then advances measurements", () => {
    vi.useFakeTimers();
    render(<DataHarness />);
    const source = screen.getByLabelText("第 1 組 Source");
    const description = screen.getByLabelText("第 1 組 Description");
    expect(description.getAttribute("value")).toBe("Normal / ???; SC");
    expect(description.getAttribute("data-entry-pending")).toBe("true");
    expect(screen.getByTestId("stored-description").textContent).toBe("Normal / ???; SC");
    const firstVolts = screen.getByLabelText("第 1 組第 1 列 Volts (V)");
    const firstLoad = screen.getByLabelText("第 1 組第 1 列 Load (A)");
    const secondVolts = screen.getByLabelText("第 1 組第 2 列 Volts (V)");
    expect(screen.getAllByLabelText(/第 1 組第 \d+ 列 Volts \(V\)/)).toHaveLength(5);
    expect(screen.getAllByLabelText(/第 1 組第 \d+ 列 Load \(A\)/)).toHaveLength(5);
    source.focus();
    fireEvent.change(source, { target: { value: "PS-100" } });
    expect(screen.getByTestId("stored-source").textContent).toBe("PS-100");
    vi.advanceTimersByTime(SEQUENTIAL_INPUT_DELAY_MS);
    expect(document.activeElement).toBe(source);
    fireEvent.keyDown(source, { key: "Enter" });
    expect(document.activeElement).toBe(description);
    fireEvent.change(description, { target: { value: "Primary input" } });
    expect(screen.getByTestId("stored-description").textContent).toBe("Primary input");
    expect(description.getAttribute("data-entry-pending")).toBe("false");
    expect(description.getAttribute("data-entry-edited")).toBe("true");
    vi.advanceTimersByTime(SEQUENTIAL_INPUT_DELAY_MS);
    expect(document.activeElement).toBe(description);
    fireEvent.keyDown(description, { key: "Enter" });
    expect(document.activeElement).toBe(firstVolts);
    fireEvent.change(firstVolts, { target: { value: "12.345" } });
    vi.advanceTimersByTime(SEQUENTIAL_INPUT_DELAY_MS);
    expect(document.activeElement).toBe(firstLoad);
    fireEvent.change(firstLoad, { target: { value: "1.2" } });
    expect(screen.getByTestId("stored-va").textContent).toBe("14.814");
    expect(screen.getByText("14.9")).toBeTruthy();
    vi.advanceTimersByTime(SEQUENTIAL_INPUT_DELAY_MS);
    expect(document.activeElement).toBe(secondVolts);
  });

  it("keeps user-added rows after reaching six", () => {
    render(<DataHarness />);
    expect(screen.getByTestId("row-count").textContent).toBe("5");
    expect(screen.getByLabelText("第 1 組第 5 列 Volts (V)")).toBeTruthy();
    expect(screen.getByLabelText("第 1 組第 5 列 Load (A)")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "新增一列" }));
    expect(screen.getByTestId("row-count").textContent).toBe("6");
    fireEvent.change(screen.getByLabelText("第 1 組第 1 列 Volts (V)"), { target: { value: "12" } });
    expect(screen.getByTestId("row-count").textContent).toBe("6");
  });

  it("deletes a measurement row, renumbers it and keeps one row", () => {
    render(<DataHarness />);
    fireEvent.change(screen.getByLabelText("第 1 組第 1 列 Volts (V)"), { target: { value: "10" } });
    fireEvent.change(screen.getByLabelText("第 1 組第 1 列 Load (A)"), { target: { value: "2" } });
    expect(screen.getByTestId("stored-va").textContent).toBe("20");
    fireEvent.click(screen.getByRole("button", { name: "刪除第 1 組第 1 列" }));
    expect(screen.getByTestId("row-count").textContent).toBe("4");
    expect(screen.getByTestId("stored-va").textContent).toBe("");
    expect(screen.getByLabelText("第 1 組第 4 列 Volts (V)")).toBeTruthy();
    for (let count = 4; count > 1; count--) fireEvent.click(screen.getByRole("button", { name: "刪除第 1 組第 1 列" }));
    expect(screen.getByTestId("row-count").textContent).toBe("1");
    expect(screen.getByRole("button", { name: "刪除第 1 組第 1 列" }).hasAttribute("disabled")).toBe(true);
  });

  it("adds a complete independent Source table", () => {
    render(<DataHarness />);
    expect(screen.getByTestId("table-count").textContent).toBe("1");
    fireEvent.click(screen.getByRole("button", { name: "新增 Source 表格" }));
    expect(screen.getByTestId("table-count").textContent).toBe("2");
    expect(screen.queryByLabelText("第 2 組 Source")).toBeNull();
    expect(screen.getByLabelText("第 2 組 Description").getAttribute("value")).toBe("Normal / ???; SC");
    expect(screen.getAllByLabelText(/第 2 組第 \d+ 列 Volts \(V\)/)).toHaveLength(5);
    expect(screen.getAllByRole("button", { name: "新增一列" })).toHaveLength(2);
  });

  it("continues sequential input from the first table to the next Description", () => {
    vi.useFakeTimers();
    render(<DataHarness />);
    fireEvent.click(screen.getByRole("button", { name: "新增 Source 表格" }));
    const lastLoadInFirstTable = screen.getByLabelText("第 1 組第 5 列 Load (A)");
    const secondDescription = screen.getByLabelText("第 2 組 Description");
    lastLoadInFirstTable.focus();
    fireEvent.change(lastLoadInFirstTable, { target: { value: "1" } });
    vi.advanceTimersByTime(SEQUENTIAL_INPUT_DELAY_MS);
    expect(document.activeElement).toBe(secondDescription);
  });

  it("shows version layouts only in results", () => {
    render(<DataHarness />);
    expect(screen.queryByText("E2 輸出格式")).toBeNull();
    cleanup();

    render(<PowerSourceCircuitResults group={resultGroup} activeItemId="family-power-source-circuit-classification" selectedEditions={["2", "4"]} update={vi.fn()} />);
    expect(screen.getByText("E2 輸出格式")).toBeTruthy();
    expect(screen.getByText("E3／E4 共用輸出格式")).toBeTruthy();
    expect(screen.getByText("Max Power after 3 s")).toBeTruthy();
    expect(screen.getByText("Operating and fault condition")).toBeTruthy();
    expect(screen.queryByText("PASS")).toBeNull();
    expect(screen.queryByText("FAIL")).toBeNull();
  });

  it("shows only valid voltage and current in the E3/E4 output", () => {
    const group = { ...resultGroup, powerSourceTables: [{ id: "table-1", source: "PS-100", description: "Normal", rows: [
      { id: "row-1", sequence: 1, voltsV: "12.345", loadA: "1.2", apparentPowerVa: "14.814" },
      { id: "row-2", sequence: 2, voltsV: "invalid", loadA: "" },
    ] }] };
    render(<PowerSourceCircuitResults group={group} activeItemId="family-power-source-circuit-classification" selectedEditions={["3", "4"]} update={vi.fn()} />);
    expect(screen.getByText("12.4")).toBeTruthy();
    expect(screen.getByText("1.2")).toBeTruthy();
    expect(screen.queryByText("14.814")).toBeNull();
    expect(screen.queryByText("invalid")).toBeNull();
    expect(screen.queryByText("E2 輸出格式")).toBeNull();
    expect(screen.queryByText("PASS")).toBeNull();
  });

  it("maps ordered test runs and Source tables to both result formats", () => {
    const run1 = { ...resultGroup, id: "run-1", name: "Test Run 1", sortOrder: 0, powerSourceTables: [
      { id: "table-1", source: "Source A", description: "Normal", rows: [{ id: "row-1", sequence: 1, voltsV: "15", loadA: "1" }] },
      { id: "table-2", source: "ignored", description: "Fault", rows: [{ id: "row-2", sequence: 1, voltsV: "20", loadA: "1" }] },
    ] };
    const run2 = { ...resultGroup, id: "run-2", name: "Test Run 2", sortOrder: 1, powerSourceTables: [
      { id: "table-3", source: "Source B", description: "Other", rows: [{ id: "row-3", sequence: 1, voltsV: "101", loadA: "1" }] },
    ] };
    const { container } = render(<PowerSourceCircuitResults group={run2} groups={[run2, run1]} activeItemId="family-power-source-circuit-classification" selectedEditions={["2", "3", "4"]} update={vi.fn()} />);
    const e2 = [...container.querySelectorAll(".power-source-e2-output tbody")];
    expect(e2).toHaveLength(3);
    expect(e2.map((body) => body.querySelector("tr td")?.textContent)).toEqual(["Source A", "--", "Source B"]);
    expect(e2[0].querySelectorAll("tr")[0].querySelectorAll("td")[2].textContent).toBe("15.0");
    expect(e2[0].querySelectorAll("tr")[0].querySelectorAll("td")[3].textContent).toBe("--");
    expect(e2[1].querySelectorAll("tr")[0].querySelectorAll("td")[2].textContent).toBe("--");
    expect(e2[1].querySelectorAll("tr")[0].querySelectorAll("td")[3].textContent).toBe("20.0");
    expect(e2.map((body) => body.querySelector("tr td:last-child")?.textContent)).toEqual(["PS1", "PS2", "PS3"]);
    const e34 = [...container.querySelectorAll(".power-source-e34-output tbody tr")];
    expect(e34.map((row) => row.querySelector("td")?.textContent)).toEqual(["Source A", "--", "Source B"]);
    expect(e34.map((row) => row.querySelectorAll("td")[5].textContent)).toEqual(["3", "5", "5"]);
    expect(e34.map((row) => row.querySelectorAll("td")[6].textContent)).toEqual(["PS1", "PS2", "PS3"]);
  });

  it("shows kilowatts in both result power columns without changing time or classification", () => {
    const group = { ...resultGroup, powerSourceTables: [{ id: "table-kw", source: "Source kW", description: "Normal", rows: [
      { id: "row-kw", sequence: 1, voltsV: "1111", loadA: "1", apparentPowerVa: "1111" },
    ] }] };
    const { container } = render(<PowerSourceCircuitResults group={group} activeItemId="family-power-source-circuit-classification" selectedEditions={["2", "3", "4"]} update={vi.fn()} />);
    const e2 = container.querySelector(".power-source-e2-output tbody tr")!;
    expect(e2.querySelectorAll("td")[3].textContent).toBe("1.12 kW");
    expect(e2.querySelectorAll("td")[4].textContent).toBe("PS3");
    const e34 = container.querySelector(".power-source-e34-output tbody tr")!;
    expect(e34.querySelectorAll("td")[4].textContent).toBe("1.12 kW");
    expect(e34.querySelectorAll("td")[5].textContent).toBe("5");
    expect(e34.querySelectorAll("td")[6].textContent).toBe("PS3");
  });

  it("leaves derived fields blank when no valid VA exists", () => {
    const group = { ...resultGroup, powerSourceTables: [{ id: "table-1", source: "Input", description: "Normal", rows: [{ id: "row-1", sequence: 1, voltsV: "bad", loadA: "2" }] }] };
    const { container } = render(<PowerSourceCircuitResults group={group} activeItemId="family-power-source-circuit-classification" selectedEditions={["2", "3"]} update={vi.fn()} />);
    expect(container.querySelector(".power-source-e2-output tbody tr td:last-child")?.textContent).toBe("—");
    expect([...container.querySelectorAll(".power-source-e34-output tbody tr td")].slice(2).map((cell) => cell.textContent)).toEqual(["—", "—", "—", "—", "—"]);
  });

  it("omits unselected E2 layout from results", () => {
    render(<PowerSourceCircuitResults group={resultGroup} activeItemId="family-power-source-circuit-classification" selectedEditions={["3"]} update={vi.fn()} />);
    expect(screen.queryByText("E2 輸出格式")).toBeNull();
    expect(screen.getByText("E3／E4 共用輸出格式")).toBeTruthy();
  });
});
