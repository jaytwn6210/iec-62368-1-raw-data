// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SEQUENTIAL_INPUT_DELAY_MS } from "../../components/SequentialInput";
import { newProject, type ProjectState } from "../../domain/model";
import { PowerSourceCircuitEditor, PowerSourceCircuitResults } from "./PowerSourceCircuitEditor";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function DataHarness() {
  const initial = newProject();
  initial.groupsByTestItem["family-power-source-circuit-classification"] = [{ id: "run-1", name: "Test Run 1", sortOrder: 0, rows: [] }];
  const [project, setProject] = useState<ProjectState>(initial);
  const group = project.groupsByTestItem["family-power-source-circuit-classification"][0];
  return <>
    <PowerSourceCircuitEditor group={group} activeItemId="family-power-source-circuit-classification" selectedEditions={["2", "3", "4"]} update={setProject} />
    <output data-testid="stored-source">{group.eutDescription ?? ""}</output>
    <output data-testid="stored-description">{group.description ?? ""}</output>
  </>;
}

const resultGroup = { id: "run-1", name: "Test Run 1", sortOrder: 0, rows: [] };

describe("PowerSourceCircuitEditor", () => {
  it("stores Source and Description sequentially", () => {
    vi.useFakeTimers();
    render(<DataHarness />);
    const source = screen.getByLabelText("Source");
    const description = screen.getByLabelText("Description");
    source.focus();
    fireEvent.change(source, { target: { value: "PS-100" } });
    expect(screen.getByTestId("stored-source").textContent).toBe("PS-100");
    vi.advanceTimersByTime(SEQUENTIAL_INPUT_DELAY_MS);
    expect(document.activeElement).toBe(description);
    fireEvent.change(description, { target: { value: "Primary input" } });
    expect(screen.getByTestId("stored-description").textContent).toBe("Primary input");
    vi.advanceTimersByTime(SEQUENTIAL_INPUT_DELAY_MS);
    expect(document.activeElement).toBe(description);
  });

  it("shows version layouts only in results", () => {
    render(<DataHarness />);
    expect(screen.queryByText("E2 輸出格式")).toBeNull();
    cleanup();

    render(<PowerSourceCircuitResults group={resultGroup} activeItemId="family-power-source-circuit-classification" selectedEditions={["2", "4"]} update={vi.fn()} />);
    expect(screen.getByText("E2 輸出格式")).toBeTruthy();
    expect(screen.getByText("E3／E4 共用輸出格式")).toBeTruthy();
    expect(screen.getAllByText("測試資料欄位待提供")).toHaveLength(2);
    expect(screen.queryByText("PASS")).toBeNull();
    expect(screen.queryByText("FAIL")).toBeNull();
  });

  it("omits unselected E2 layout from results", () => {
    render(<PowerSourceCircuitResults group={resultGroup} activeItemId="family-power-source-circuit-classification" selectedEditions={["3"]} update={vi.fn()} />);
    expect(screen.queryByText("E2 輸出格式")).toBeNull();
    expect(screen.getByText("E3／E4 共用輸出格式")).toBeTruthy();
  });
});
