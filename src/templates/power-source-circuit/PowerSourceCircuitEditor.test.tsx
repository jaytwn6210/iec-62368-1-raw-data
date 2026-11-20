// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SEQUENTIAL_INPUT_DELAY_MS } from "../../components/SequentialInput";
import { newProject, type ProjectState } from "../../domain/model";
import { PowerSourceCircuitEditor, PowerSourceCircuitResults } from "./PowerSourceCircuitEditor";
import { createInitialPowerSourceRows } from "./calculations";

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

const resultGroup = { id: "run-1", name: "Test Run 1", sortOrder: 0, rows: [] };

describe("PowerSourceCircuitEditor", () => {
  it("stores Source, Description and six measurement rows sequentially", () => {
    vi.useFakeTimers();
    render(<DataHarness />);
    const source = screen.getByLabelText("第 1 組 Source");
    const description = screen.getByLabelText("第 1 組 Description");
    expect(description.getAttribute("value")).toBe("Normal / ??? short");
    expect(screen.getByTestId("stored-description").textContent).toBe("Normal / ??? short");
    const firstVolts = screen.getByLabelText("第 1 組第 1 列 Volts (V)");
    const firstLoad = screen.getByLabelText("第 1 組第 1 列 Load (A)");
    const secondVolts = screen.getByLabelText("第 1 組第 2 列 Volts (V)");
    expect(screen.getAllByLabelText(/第 1 組第 \d+ 列 Volts \(V\)/)).toHaveLength(6);
    expect(screen.getAllByLabelText(/第 1 組第 \d+ 列 Load \(A\)/)).toHaveLength(6);
    source.focus();
    fireEvent.change(source, { target: { value: "PS-100" } });
    expect(screen.getByTestId("stored-source").textContent).toBe("PS-100");
    vi.advanceTimersByTime(SEQUENTIAL_INPUT_DELAY_MS);
    expect(document.activeElement).toBe(description);
    fireEvent.change(description, { target: { value: "Primary input" } });
    expect(screen.getByTestId("stored-description").textContent).toBe("Primary input");
    vi.advanceTimersByTime(SEQUENTIAL_INPUT_DELAY_MS);
    expect(document.activeElement).toBe(firstVolts);
    fireEvent.change(firstVolts, { target: { value: "12.345" } });
    vi.advanceTimersByTime(SEQUENTIAL_INPUT_DELAY_MS);
    expect(document.activeElement).toBe(firstLoad);
    fireEvent.change(firstLoad, { target: { value: "1.2" } });
    expect(screen.getByTestId("stored-va").textContent).toBe("14.814");
    expect(screen.getByText("14.82")).toBeTruthy();
    vi.advanceTimersByTime(SEQUENTIAL_INPUT_DELAY_MS);
    expect(document.activeElement).toBe(secondVolts);
  });

  it("adds an empty measurement row", () => {
    render(<DataHarness />);
    expect(screen.getByTestId("row-count").textContent).toBe("6");
    fireEvent.click(screen.getByRole("button", { name: "新增一列" }));
    expect(screen.getByTestId("row-count").textContent).toBe("7");
    expect(screen.getByLabelText("第 1 組第 7 列 Volts (V)")).toBeTruthy();
    expect(screen.getByLabelText("第 1 組第 7 列 Load (A)")).toBeTruthy();
  });

  it("adds a complete independent Source table", () => {
    render(<DataHarness />);
    expect(screen.getByTestId("table-count").textContent).toBe("1");
    fireEvent.click(screen.getByRole("button", { name: "新增 Source 表格" }));
    expect(screen.getByTestId("table-count").textContent).toBe("2");
    expect(screen.queryByLabelText("第 2 組 Source")).toBeNull();
    expect(screen.getByLabelText("第 2 組 Description").getAttribute("value")).toBe("Normal / ??? short");
    expect(screen.getAllByLabelText(/第 2 組第 \d+ 列 Volts \(V\)/)).toHaveLength(6);
    expect(screen.getAllByRole("button", { name: "新增一列" })).toHaveLength(2);
  });

  it("continues sequential input from the first table to the next Description", () => {
    vi.useFakeTimers();
    render(<DataHarness />);
    fireEvent.click(screen.getByRole("button", { name: "新增 Source 表格" }));
    const lastLoadInFirstTable = screen.getByLabelText("第 1 組第 6 列 Load (A)");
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

  it("shows only matching raw voltage and current in the E3/E4 output", () => {
    const group = { ...resultGroup, powerSourceTables: [{ id: "table-1", source: "PS-100", description: "Normal", rows: [
      { id: "row-1", sequence: 1, voltsV: "12.345", loadA: "1.2", apparentPowerVa: "14.814" },
      { id: "row-2", sequence: 2, voltsV: "invalid", loadA: "" },
    ] }] };
    render(<PowerSourceCircuitResults group={group} activeItemId="family-power-source-circuit-classification" selectedEditions={["3", "4"]} update={vi.fn()} />);
    expect(screen.getByText("12.345")).toBeTruthy();
    expect(screen.getByText("1.2")).toBeTruthy();
    expect(screen.queryByText("14.814")).toBeNull();
    expect(screen.queryByText("invalid")).toBeNull();
    expect(screen.queryByText("E2 輸出格式")).toBeNull();
    expect(screen.queryByText("PASS")).toBeNull();
  });

  it("omits unselected E2 layout from results", () => {
    render(<PowerSourceCircuitResults group={resultGroup} activeItemId="family-power-source-circuit-classification" selectedEditions={["3"]} update={vi.fn()} />);
    expect(screen.queryByText("E2 輸出格式")).toBeNull();
    expect(screen.getByText("E3／E4 共用輸出格式")).toBeTruthy();
  });
});
