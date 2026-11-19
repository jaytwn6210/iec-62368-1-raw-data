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
    <output data-testid="stored-source">{group.eutDescription ?? ""}</output>
    <output data-testid="stored-description">{group.description ?? ""}</output>
    <output data-testid="stored-va">{group.rows[0]?.apparentPowerVa ?? ""}</output>
    <output data-testid="row-count">{group.rows.length}</output>
  </>;
}

const resultGroup = { id: "run-1", name: "Test Run 1", sortOrder: 0, rows: [] };

describe("PowerSourceCircuitEditor", () => {
  it("stores Source, Description and six measurement rows sequentially", () => {
    vi.useFakeTimers();
    render(<DataHarness />);
    const source = screen.getByLabelText("Source");
    const description = screen.getByLabelText("Description");
    expect(description.getAttribute("value")).toBe("Normal / ??? short");
    expect(screen.getByTestId("stored-description").textContent).toBe("Normal / ??? short");
    const firstVolts = screen.getByLabelText("第 1 列 Volts (V)");
    const firstLoad = screen.getByLabelText("第 1 列 Load (A)");
    const secondVolts = screen.getByLabelText("第 2 列 Volts (V)");
    expect(screen.getAllByLabelText(/第 \d+ 列 Volts \(V\)/)).toHaveLength(6);
    expect(screen.getAllByLabelText(/第 \d+ 列 Load \(A\)/)).toHaveLength(6);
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
    expect(screen.getByLabelText("第 7 列 Volts (V)")).toBeTruthy();
    expect(screen.getByLabelText("第 7 列 Load (A)")).toBeTruthy();
  });

  it("shows version layouts only in results", () => {
    render(<DataHarness />);
    expect(screen.queryByText("E2 輸出格式")).toBeNull();
    cleanup();

    render(<PowerSourceCircuitResults group={resultGroup} activeItemId="family-power-source-circuit-classification" selectedEditions={["2", "4"]} update={vi.fn()} />);
    expect(screen.getByText("E2 輸出格式")).toBeTruthy();
    expect(screen.getByText("E3／E4 共用輸出格式")).toBeTruthy();
    expect(screen.getAllByText("結果欄位待提供")).toHaveLength(3);
    expect(screen.queryByText("PASS")).toBeNull();
    expect(screen.queryByText("FAIL")).toBeNull();
  });

  it("omits unselected E2 layout from results", () => {
    render(<PowerSourceCircuitResults group={resultGroup} activeItemId="family-power-source-circuit-classification" selectedEditions={["3"]} update={vi.fn()} />);
    expect(screen.queryByText("E2 輸出格式")).toBeNull();
    expect(screen.getByText("E3／E4 共用輸出格式")).toBeTruthy();
  });
});
