// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SEQUENTIAL_INPUT_DELAY_MS } from "../../components/SequentialInput";
import { newProject, type Edition, type ProjectState } from "../../domain/model";
import { createInitialPowerSourceRows } from "../power-source-circuit/calculations";
import { PowerSourceCircuitEditor } from "../power-source-circuit/PowerSourceCircuitEditor";
import { AnnexQ1Results } from "./AnnexQ1Results";

afterEach(() => { cleanup(); vi.useRealTimers(); });

function DataHarness() {
  const initial = newProject();
  initial.groupsByTestItem["family-annex-q1"] = [{ id: "run-1", name: "Test Run 1", sortOrder: 0, rows: createInitialPowerSourceRows() }];
  const [project, setProject] = useState<ProjectState>(initial);
  return <><PowerSourceCircuitEditor group={project.groupsByTestItem["family-annex-q1"][0]} activeItemId="family-annex-q1" selectedEditions={["2", "3", "4"]} update={setProject} />
    <output data-testid="stored-va">{project.groupsByTestItem["family-annex-q1"][0].powerSourceTables?.[0]?.rows[0]?.apparentPowerVa}</output></>;
}

function ResultHarness({ editions = ["2", "3", "4"], firstVolts = "3.3", secondVolts = "3.2", firstLoad = "0", legacyTime, existingE2PowerLimit }: { editions?: Edition[]; firstVolts?: string; secondVolts?: string; firstLoad?: string; legacyTime?: string; existingE2PowerLimit?: string }) {
  const initial = newProject();
  initial.groupsByTestItem["family-annex-q1"] = [{ id: "run-1", name: "Test Run 1", sortOrder: 0, rows: [], powerSourceTables: [
    { id: "table-1", source: "LPS output", description: "Normal", q1E34TimeS: legacyTime, q1E2PowerLimitVa: existingE2PowerLimit, rows: [
      { id: "row-1", sequence: 1, voltsV: firstVolts, loadA: firstLoad, apparentPowerVa: "0" },
      { id: "row-2", sequence: 2, voltsV: secondVolts, loadA: "2", apparentPowerVa: "6.4" },
    ] },
    { id: "table-2", source: "", description: "Short", rows: [
      { id: "row-3", sequence: 1, voltsV: "5", loadA: "0", apparentPowerVa: "0" },
      { id: "row-4", sequence: 2, voltsV: "4.9", loadA: "3", apparentPowerVa: "14.7" },
    ] },
  ] }];
  const [project, setProject] = useState<ProjectState>(initial);
  const group = project.groupsByTestItem["family-annex-q1"][0];
  return <>
    <AnnexQ1Results group={group} groups={[group]} activeItemId="family-annex-q1" selectedEditions={editions} update={setProject} />
    <output data-testid="source-table-count">{group.powerSourceTables?.length}</output>
    <output data-testid="source-row-count">{group.powerSourceTables?.[0].rows.length}</output>
    <output data-testid="e2-limit">{group.powerSourceTables?.[0].q1E2CurrentLimitA}</output>
  </>;
}

describe("AnnexQ1Results", () => {
  it("formats the test-data VA display by magnitude while preserving its exact stored value", () => {
    const { container } = render(<DataHarness />);
    fireEvent.change(screen.getByLabelText("第 1 組第 1 列 Volts (V)"), { target: { value: "0.001234" } });
    fireEvent.change(screen.getByLabelText("第 1 組第 1 列 Load (A)"), { target: { value: "1" } });
    expect(screen.getByTestId("stored-va").textContent).toBe("0.001234");
    expect(container.querySelector(".power-source-va")?.textContent).toBe("0.01");
    fireEvent.change(screen.getByLabelText("第 1 組第 1 列 Volts (V)"), { target: { value: "999.9" } });
    expect(screen.getByTestId("stored-va").textContent).toBe("999.9");
    expect(container.querySelector(".power-source-va")?.textContent).toBe("1000");
  });

  it("keeps metadata in place but advances between valid numeric measurements", () => {
    vi.useFakeTimers();
    render(<DataHarness />);
    const outputCircuit = screen.getByLabelText("第 1 組 Output Circuit");
    const components = screen.getByLabelText("第 1 組 Components");
    expect(components.getAttribute("value")).toBe("Normal / ???; SC");
    expect(components.getAttribute("data-entry-pending")).toBe("true");
    fireEvent.change(components, { target: { value: "Output capacitor" } });
    expect(components.getAttribute("data-entry-pending")).toBe("false");
    expect(components.getAttribute("data-entry-edited")).toBe("true");
    outputCircuit.focus();
    fireEvent.change(outputCircuit, { target: { value: "LPS Output" } });
    vi.advanceTimersByTime(SEQUENTIAL_INPUT_DELAY_MS);
    expect(document.activeElement).toBe(outputCircuit);
    const volts = screen.getByLabelText("第 1 組第 1 列 Volts (V)");
    const load = screen.getByLabelText("第 1 組第 1 列 Load (A)");
    volts.focus();
    fireEvent.change(volts, { target: { value: "3.3" } });
    vi.advanceTimersByTime(SEQUENTIAL_INPUT_DELAY_MS);
    expect(document.activeElement).toBe(load);
  });

  it("shows one E2 and E3/E4 row per source table with independent column maxima", () => {
    const { container } = render(<ResultHarness />);
    expect(screen.getByText("E2 輸出格式")).toBeTruthy();
    expect(screen.getByText("E3／E4 共用輸出格式")).toBeTruthy();
    const e2 = [...container.querySelectorAll(".annex-q1-e2-output tbody tr")];
    const e34 = [...container.querySelectorAll(".annex-q1-e34-output tbody tr")];
    expect(e2).toHaveLength(2);
    expect(e34).toHaveLength(2);
    expect([...e2[0].querySelectorAll("td")].slice(0, 7).map((cell) => cell.textContent)).toEqual(["LPS output", "Normal", "3.3", "2", "", "6.4", ""]);
    expect([...e2[1].querySelectorAll("td")].slice(0, 7).map((cell) => cell.textContent)).toEqual(["--", "Short", "5", "3", "", "14.7", ""]);
    expect(e34[0].textContent).toContain("6.4");
  });

  it("uses the largest nonzero measured voltage and leaves all-zero readings blank", () => {
    const view = render(<ResultHarness firstVolts="0" secondVolts="3.2" />);
    expect(view.container.querySelector(".annex-q1-e2-output tbody tr td:nth-child(3)")?.textContent).toBe("3.2");
    view.rerender(<ResultHarness key="zero" firstVolts="0" secondVolts="0" />);
    expect(view.container.querySelector(".annex-q1-e2-output tbody tr td:nth-child(3)")?.textContent).toBe("—");
  });

  it("excludes zero-voltage rows when finding Isc Meas. in both edition tables", () => {
    const view = render(<ResultHarness firstVolts="0.00" firstLoad="9" secondVolts="3.2" />);
    expect(view.container.querySelector(".annex-q1-e2-output tbody tr td:nth-child(4)")?.textContent).toBe("2");
    expect(view.container.querySelector(".annex-q1-e34-output tbody tr td:nth-child(5)")?.textContent).toBe("2");

    view.rerender(<ResultHarness key="all-zero" firstVolts="0" secondVolts="0" firstLoad="9" />);
    expect(view.container.querySelector(".annex-q1-e2-output tbody tr td:nth-child(4)")?.textContent).toBe("—");
    expect(view.container.querySelector(".annex-q1-e34-output tbody tr td:nth-child(5)")?.textContent).toBe("—");
  });
  it("uses the test-data VA display rule in both edition result tables", () => {
    const { container, rerender } = render(<ResultHarness firstVolts="60.50" firstLoad="1" />);
    expect(container.querySelector(".annex-q1-e2-output tbody tr td:nth-child(6)")?.textContent).toBe("60.5");
    expect(container.querySelector(".annex-q1-e34-output tbody tr td:nth-child(7)")?.textContent).toBe("60.5");

    rerender(<ResultHarness key="large" firstVolts="999.9" firstLoad="1" />);
    expect(container.querySelector(".annex-q1-e2-output tbody tr td:nth-child(6)")?.textContent).toBe("1000");
    expect(container.querySelector(".annex-q1-e34-output tbody tr td:nth-child(7)")?.textContent).toBe("1000");
  });

  it("stores user-entered limits and time on the source table", () => {
    render(<ResultHarness />);
    expect(screen.getByLabelText("E2 第 1 組 Isc Limit (A)").getAttribute("value")).toBe("8");
    expect(screen.getByLabelText("E2 第 1 組 S Limit (VA)").getAttribute("value")).toBe("100");
    expect(screen.getByLabelText("E3／E4 第 1 組 Isc Limit (A)").getAttribute("value")).toBe("8");
    expect(screen.getByLabelText("E3／E4 第 1 組 S Limit (VA)").getAttribute("value")).toBe("100");
    const time = screen.getByLabelText("E3／E4 第 1 組 Time (s)") as HTMLSelectElement;
    expect([...time.options].map((option) => option.value)).toEqual(["", "5", "60"]);
    expect(time.classList.contains("annex-q1-time-unselected")).toBe(true);
    expect(time.getAttribute("aria-invalid")).toBe("true");
    fireEvent.change(screen.getByLabelText("E2 第 1 組 Isc Limit (A)"), { target: { value: "2.5" } });
    fireEvent.change(time, { target: { value: "60" } });
    expect(screen.getByTestId("e2-limit").textContent).toBe("2.5");
    expect(time.value).toBe("60");
    expect(time.classList.contains("annex-q1-time-unselected")).toBe(false);
    expect(time.getAttribute("aria-invalid")).toBe("false");
  });

  it("advances from a valid limit to the next editable result field after one second", () => {
    vi.useFakeTimers();
    render(<ResultHarness />);
    const currentLimit = screen.getByLabelText("E2 第 1 組 Isc Limit (A)");
    const powerLimit = screen.getByLabelText("E2 第 1 組 S Limit (VA)");
    currentLimit.focus();
    fireEvent.change(currentLimit, { target: { value: "7" } });
    vi.advanceTimersByTime(SEQUENTIAL_INPUT_DELAY_MS);
    expect(document.activeElement).toBe(powerLimit);
  });

  it("preserves an earlier free-text Time value until the user chooses a listed value", () => {
    render(<ResultHarness legacyTime="3" />);
    const time = screen.getByLabelText("E3／E4 第 1 組 Time (s)") as HTMLSelectElement;
    expect(time.value).toBe("3");
    expect(time.classList.contains("annex-q1-time-unselected")).toBe(true);
    expect([...time.options].map((option) => option.value)).toEqual(["", "5", "60", "3"]);
    fireEvent.change(time, { target: { value: "5" } });
    expect(time.value).toBe("5");
    expect(time.classList.contains("annex-q1-time-unselected")).toBe(false);
  });

  it("keeps a previously entered E2 S limit instead of replacing it with the new default", () => {
    render(<ResultHarness existingE2PowerLimit="75" />);
    expect(screen.getByLabelText("E2 第 1 組 S Limit (VA)").getAttribute("value")).toBe("75");
  });

  it("highlights Uoc above 60 and measured values above editable limits", () => {
    const { container } = render(<ResultHarness firstVolts="60.01" firstLoad="9" />);
    const e2 = container.querySelector(".annex-q1-e2-output tbody tr")!;
    const e34 = container.querySelector(".annex-q1-e34-output tbody tr")!;
    expect([...e2.querySelectorAll(".annex-q1-over-limit")].map((cell) => cell.textContent)).toEqual(["60.1", "9", "541"]);
    expect(e34.querySelectorAll(".annex-q1-over-limit")).toHaveLength(3);
    expect(container.querySelectorAll(".annex-q1-fail-notice")).toHaveLength(2);
    fireEvent.change(screen.getByLabelText("E2 第 1 組 Isc Limit (A)"), { target: { value: "9" } });
    fireEvent.change(screen.getByLabelText("E2 第 1 組 S Limit (VA)"), { target: { value: "541" } });
    expect([...e2.querySelectorAll(".annex-q1-over-limit")].map((cell) => cell.textContent)).toEqual(["60.1"]);
    expect(e34.querySelectorAll(".annex-q1-over-limit")).toHaveLength(3);
  });

  it("shows a Fail notice only above the edition table with visible failing rows", () => {
    const { container } = render(<ResultHarness firstVolts="8.001" firstLoad="1" />);
    const e2Card = container.querySelector(".annex-q1-e2-output")!.closest(".power-source-layout-card")!;
    const e34Card = container.querySelector(".annex-q1-e34-output")!.closest(".power-source-layout-card")!;
    expect(container.querySelectorAll(".annex-q1-fail-notice")).toHaveLength(0);

    fireEvent.change(screen.getByLabelText("E2 第 1 組 S Limit (VA)"), { target: { value: "8" } });
    expect(e2Card.querySelector("[role='alert']")?.textContent).toContain("Fail");
    expect(e34Card.querySelector("[role='alert']")).toBeNull();
    fireEvent.change(screen.getByLabelText("E2 第 1 組 S Limit (VA)"), { target: { value: "8.01" } });
    expect(e2Card.querySelector("[role='alert']")).toBeNull();

    fireEvent.change(screen.getByLabelText("E3／E4 第 1 組 S Limit (VA)"), { target: { value: "8" } });
    expect(e34Card.querySelector("[role='alert']")?.textContent).toContain("Fail");
    expect(e2Card.querySelector("[role='alert']")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "刪除E3／E4第 1 組結果列" }));
    expect(e34Card.querySelector("[role='alert']")).toBeNull();
  });

  it("shows the 150/Uoc reminder only when Uoc is above 30 and at most 60", () => {
    const { container, rerender } = render(<ResultHarness key="30" firstVolts="30" />);
    expect(container.querySelectorAll(".annex-q1-limit-hint")).toHaveLength(0);
    rerender(<ResultHarness key="40" firstVolts="40" />);
    expect(container.querySelectorAll(".annex-q1-limit-hint")).toHaveLength(2);
    expect(container.querySelector(".annex-q1-limit-hint")?.textContent).toContain("3.75 A");
    rerender(<ResultHarness key="60" firstVolts="60" />);
    expect(container.querySelectorAll(".annex-q1-limit-hint")).toHaveLength(2);
    rerender(<ResultHarness key="60.01" firstVolts="60.01" />);
    expect(container.querySelectorAll(".annex-q1-limit-hint")).toHaveLength(0);
  });

  it("compares the displayed ceiling VA to the limit and ignores an invalid limit", () => {
    const { container } = render(<ResultHarness firstVolts="8.001" firstLoad="1" />);
    const e2 = container.querySelector(".annex-q1-e2-output tbody tr")!;
    expect(e2.querySelectorAll(".annex-q1-over-limit")).toHaveLength(0);
    fireEvent.change(screen.getByLabelText("E2 第 1 組 S Limit (VA)"), { target: { value: "8" } });
    expect(e2.querySelectorAll(".annex-q1-over-limit")).toHaveLength(1);
    fireEvent.change(screen.getByLabelText("E2 第 1 組 S Limit (VA)"), { target: { value: "8.005" } });
    expect(e2.querySelectorAll(".annex-q1-over-limit")).toHaveLength(1);
    fireEvent.change(screen.getByLabelText("E2 第 1 組 S Limit (VA)"), { target: { value: "8.01" } });
    expect(e2.querySelectorAll(".annex-q1-over-limit")).toHaveLength(0);
    fireEvent.change(screen.getByLabelText("E2 第 1 組 S Limit (VA)"), { target: { value: "invalid" } });
    expect(screen.getByLabelText("E2 第 1 組 S Limit (VA)").getAttribute("aria-invalid")).toBe("true");
    expect(e2.querySelectorAll(".annex-q1-over-limit")).toHaveLength(0);
  });

  it("hides a result row without removing its measurements and restores it on add", () => {
    const { container } = render(<ResultHarness />);
    fireEvent.click(screen.getByRole("button", { name: "刪除E2第 1 組結果列" }));
    expect(container.querySelectorAll(".annex-q1-e2-output tbody tr")).toHaveLength(1);
    expect(container.querySelectorAll(".annex-q1-e34-output tbody tr")).toHaveLength(2);
    expect(screen.getByTestId("source-table-count").textContent).toBe("2");
    expect(screen.getByTestId("source-row-count").textContent).toBe("2");
    fireEvent.click(screen.getAllByRole("button", { name: "新增一列" })[0]);
    expect(container.querySelectorAll(".annex-q1-e2-output tbody tr")).toHaveLength(2);
    fireEvent.click(screen.getAllByRole("button", { name: "新增一列" })[0]);
    expect(container.querySelectorAll(".annex-q1-e2-output tbody tr")).toHaveLength(3);
    expect(screen.getByTestId("source-table-count").textContent).toBe("3");
  });

  it("shows only the selected edition format", () => {
    render(<ResultHarness editions={["2"]} />);
    expect(screen.getByText("E2 輸出格式")).toBeTruthy();
    expect(screen.queryByText("E3／E4 共用輸出格式")).toBeNull();
  });
});
