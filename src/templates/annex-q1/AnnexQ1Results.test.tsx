// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { newProject, type Edition, type ProjectState } from "../../domain/model";
import { SEQUENTIAL_INPUT_DELAY_MS } from "../../components/SequentialInput";
import { PowerSourceCircuitEditor } from "../power-source-circuit/PowerSourceCircuitEditor";
import { createInitialPowerSourceRows } from "../power-source-circuit/calculations";
import { AnnexQ1Results } from "./AnnexQ1Results";

afterEach(() => { cleanup(); vi.useRealTimers(); });

function DataHarness() {
  const initial = newProject();
  initial.groupsByTestItem["family-annex-q1"] = [{ id: "run-1", name: "Test Run 1", sortOrder: 0, rows: createInitialPowerSourceRows() }];
  const [project, setProject] = useState<ProjectState>(initial);
  return <PowerSourceCircuitEditor group={project.groupsByTestItem["family-annex-q1"][0]} activeItemId="family-annex-q1" selectedEditions={["2", "3", "4"]} update={setProject} />;
}

function ResultHarness({ editions = ["2", "3", "4"] }: { editions?: Edition[] }) {
  const initial = newProject();
  initial.groupsByTestItem["family-annex-q1"] = [{ id: "run-1", name: "Test Run 1", sortOrder: 0, rows: [], powerSourceTables: [
    { id: "table-1", source: "LPS output", description: "Normal", rows: [
      { id: "row-1", sequence: 1, voltsV: "12.345", loadA: "1.2", apparentPowerVa: "14.814" },
      { id: "row-2", sequence: 2, voltsV: "", loadA: "", apparentPowerVa: "" },
    ] },
  ] }];
  const [project, setProject] = useState<ProjectState>(initial);
  const group = project.groupsByTestItem["family-annex-q1"][0];
  return <AnnexQ1Results group={group} groups={[group]} activeItemId="family-annex-q1" selectedEditions={editions} update={setProject} />;
}

describe("AnnexQ1Results", () => {
  it("renames the Q.1 data fields and keeps focus without delayed auto advance", () => {
    vi.useFakeTimers();
    render(<DataHarness />);
    const outputCircuit = screen.getByLabelText("第 1 組 Output Circuit");
    expect(screen.getByLabelText("第 1 組 Components").getAttribute("value")).toBe("");
    outputCircuit.focus();
    fireEvent.change(outputCircuit, { target: { value: "LPS Output" } });
    vi.advanceTimersByTime(SEQUENTIAL_INPUT_DELAY_MS);
    expect(document.activeElement).toBe(outputCircuit);
    expect(screen.getByRole("button", { name: "新增 Output Circuit 表格" })).toBeTruthy();
  });

  it("shows the supplied E2 and E3/E4 output headings with raw measurements", () => {
    const { container } = render(<ResultHarness />);
    expect(screen.getByText("E2 輸出格式")).toBeTruthy();
    expect(screen.getByText("E3／E4 共用輸出格式")).toBeTruthy();
    expect(container.querySelector(".annex-q1-e2-output thead")?.textContent).toContain("Components");
    expect(container.querySelector(".annex-q1-e34-output thead")?.textContent).toContain("Condition");
    expect(container.querySelector(".annex-q1-e34-output thead")?.textContent).toContain("Time (s)");
    expect(container.querySelector(".annex-q1-e2-output tbody tr")?.textContent).toContain("14.82");
    expect(container.querySelector(".annex-q1-e34-output tbody tr")?.textContent).toContain("14.82");
    expect(screen.getByLabelText("E3／E4 第 1 組第 1 列 Time (s)")).toBeTruthy();
    expect(screen.queryByText(/PS[123]/)).toBeNull();
  });

  it("stores user-entered E2 limits separately from E3/E4 time and limits", () => {
    render(<ResultHarness />);
    fireEvent.change(screen.getByLabelText("E2 第 1 組第 1 列 Isc Limit (A)"), { target: { value: "2.5" } });
    fireEvent.change(screen.getByLabelText("E2 第 1 組第 1 列 S Limit (VA)"), { target: { value: "15" } });
    fireEvent.change(screen.getByLabelText("E3／E4 第 1 組第 1 列 Time (s)"), { target: { value: "5" } });
    fireEvent.change(screen.getByLabelText("E3／E4 第 1 組第 1 列 Isc Limit (A)"), { target: { value: "3" } });
    fireEvent.change(screen.getByLabelText("E3／E4 第 1 組第 1 列 S Limit (VA)"), { target: { value: "20" } });
    expect(screen.getByLabelText("E2 第 1 組第 1 列 Isc Limit (A)").getAttribute("value")).toBe("2.5");
    expect(screen.getByLabelText("E2 第 1 組第 1 列 S Limit (VA)").getAttribute("value")).toBe("15");
    expect(screen.getByLabelText("E3／E4 第 1 組第 1 列 Time (s)").getAttribute("value")).toBe("5");
    expect(screen.getByLabelText("E3／E4 第 1 組第 1 列 Isc Limit (A)").getAttribute("value")).toBe("3");
    expect(screen.getByLabelText("E3／E4 第 1 組第 1 列 S Limit (VA)").getAttribute("value")).toBe("20");
  });

  it("adds and deletes shared measurement rows from either result table", () => {
    const { container } = render(<ResultHarness />);
    fireEvent.click(screen.getAllByRole("button", { name: "新增一列" })[0]);
    expect(container.querySelectorAll(".annex-q1-e2-output tbody tr")).toHaveLength(3);
    expect(container.querySelectorAll(".annex-q1-e34-output tbody tr")).toHaveLength(3);
    fireEvent.click(screen.getAllByRole("button", { name: "刪除第 1 組第 1 列" })[0]);
    expect(container.querySelectorAll(".annex-q1-e2-output tbody tr")).toHaveLength(2);
    fireEvent.click(screen.getAllByRole("button", { name: "刪除第 1 組第 1 列" })[1]);
    expect(container.querySelectorAll(".annex-q1-e2-output tbody tr")).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "刪除第 1 組第 1 列" }).every((button) => button.hasAttribute("disabled"))).toBe(true);
  });

  it("shows only the selected edition format", () => {
    render(<ResultHarness editions={["2"]} />);
    expect(screen.getByText("E2 輸出格式")).toBeTruthy();
    expect(screen.queryByText("E3／E4 共用輸出格式")).toBeNull();
  });
});
