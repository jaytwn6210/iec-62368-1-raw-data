// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { newProject, uid, type ProjectState } from "../../domain/model";
import { InputTestEditor, InputTestResults } from "./InputTestEditor";
import { calculateInputTestResult, createInitialInputTestRows, defaultInputTestSettings, emptyInputTestData } from "./calculations";

afterEach(cleanup);

function Harness({ initialProject }: { initialProject?: ProjectState } = {}) {
  const [project, setProject] = useState<ProjectState>(() => {
    if (initialProject) return initialProject;
    const initial = newProject();
    initial.groupsByTestItem["family-input-test-verification"] = [{ id: uid(), name: "Test Run 1", sortOrder: 0, rows: createInitialInputTestRows() }];
    return initial;
  });
  const [page, setPage] = useState<"data" | "results">("data");
  const [activeIndex, setActiveIndex] = useState(0);
  const groups = project.groupsByTestItem["family-input-test-verification"];
  const group = groups[activeIndex];
  const props = { group, groups, activeItemId: "family-input-test-verification", selectedEditions: ["2", "3", "4"] as Array<"2" | "3" | "4">, update: setProject };
  return <>
    <button onClick={() => setPage(page === "data" ? "results" : "data")}>切換頁面</button>
    <button onClick={() => setActiveIndex(0)}>選擇 Test Run 1</button>
    <button onClick={() => setActiveIndex(1)}>選擇 Test Run 2</button>
    <button onClick={() => { setProject((state) => ({ ...state, groupsByTestItem: { ...state.groupsByTestItem, "family-input-test-verification": [...state.groupsByTestItem["family-input-test-verification"], { id: uid(), name: `Test Run ${groups.length + 1}`, sortOrder: groups.length, rows: createInitialInputTestRows() }] } })); setActiveIndex(groups.length); }}>新增 Test Run</button>
    {page === "data" ? <InputTestEditor {...props} /> : <InputTestResults {...props} />}
    <output data-testid="row-count">{group.rows.length}</output>
    <output data-testid="all-row-count">{groups.reduce((count, run) => count + run.rows.length, 0)}</output>
    <output data-testid="result-rule-version">{group.rows[0]?.inputTest?.result?.ruleVersion}</output>
  </>;
}

describe("Annex B.2.5 verification pages", () => {
  it("shows formatted I while preserving the editable source and result display", () => {
    const project = newProject();
    const rows = createInitialInputTestRows().slice(0, 1);
    rows[0].inputTest = { ...emptyInputTestData(), uV: "100", iA: "0.435", iRatedA: "--", pAcW: "100" };
    project.groupsByTestItem["family-input-test-verification"] = [{ id: uid(), name: "Test Run 1", sortOrder: 0, rows }];
    render(<Harness initialProject={project} />);
    const current = screen.getByLabelText("第 1 行 iA") as HTMLInputElement;
    expect(current.value).toBe("435 mA");
    fireEvent.focus(current);
    expect(current.value).toBe("0.435");
    fireEvent.blur(current);
    expect(current.value).toBe("435 mA");
    expect(document.querySelector(".input-test-data-table tbody tr td:nth-child(7)")?.textContent).toBe("43.5");
    fireEvent.click(screen.getByText("切換頁面"));
    expect(document.querySelector(".input-test-results-table tbody tr td:nth-child(3)")?.textContent).toBe("435 mA");
    fireEvent.click(screen.getByLabelText("考量 Fuse No & I fuse (A) 欄位"));
    expect((screen.getByLabelText("Test Run 1 第 1 行 I fuse (A)") as HTMLInputElement).value).toBe("435 mA");
  });

  it("shows FAIL in the full results I column only while a final raw-current failure remains", () => {
    const project = newProject();
    const rows = createInitialInputTestRows().slice(0, 3);
    rows[0].inputTest = { ...emptyInputTestData(), uV: "100", iA: "1.001", iRatedA: "0.913" };
    rows[1].inputTest = { ...emptyInputTestData(), uV: "100", iA: "10.01", iRatedA: "9" };
    project.groupsByTestItem["family-input-test-verification"] = [{ id: uid(), name: "Test Run 1", sortOrder: 0, rows }];
    const view = render(<Harness initialProject={project} />);
    const current = (index: number) => screen.getByLabelText(`第 ${index} 行 iA`) as HTMLInputElement;
    expect(current(1).value).toBe("1.001");
    expect(current(2).value).toBe("10.01");
    expect(current(1).classList.contains("input-test-current-fail")).toBe(false);
    expect(current(2).classList.contains("input-test-current-fail")).toBe(true);
    fireEvent.click(screen.getByText("切換頁面"));
    const resultCells = () => Array.from(view.container.querySelectorAll<HTMLTableCellElement>(".input-test-results-table tbody tr td:nth-child(3)"));
    expect(resultCells().map((cell) => cell.textContent)).toEqual(["FAIL", "FAIL", "FAIL"]);
    fireEvent.click(screen.getByText("切換頁面"));
    fireEvent.change(current(2), { target: { value: "9" } });
    fireEvent.change(screen.getByLabelText("第 1 行 iRatedA"), { target: { value: "1" } });
    expect(current(1).value).toBe("1.01");
    expect(current(2).classList.contains("input-test-current-fail")).toBe(false);
    fireEvent.click(screen.getByText("切換頁面"));
    expect(resultCells().map((cell) => cell.textContent)).toEqual(["1.01", "9", ""]);
  });

  it("keeps the raw column but does not mark results FAIL when stage two clears the only failure", () => {
    const project = newProject();
    const rows = createInitialInputTestRows().slice(0, 2);
    rows[0].inputTest = { ...emptyInputTestData(), iA: "1.001", iRatedA: "0.913" };
    rows[1].inputTest = { ...emptyInputTestData(), iA: "0.435", iRatedA: "--" };
    project.groupsByTestItem["family-input-test-verification"] = [{ id: uid(), name: "Test Run 1", sortOrder: 0, rows }];
    const view = render(<Harness initialProject={project} />);
    expect((screen.getByLabelText("第 1 行 iA") as HTMLInputElement).value).toBe("1.001");
    expect((screen.getByLabelText("第 1 行 iA") as HTMLInputElement).classList.contains("input-test-current-fail")).toBe(false);
    fireEvent.click(screen.getByText("切換頁面"));
    expect(Array.from(view.container.querySelectorAll(".input-test-results-table tbody tr td:nth-child(3)"), (cell) => cell.textContent)).toEqual(["1.001", "0.435"]);
  });

  it("recalculates a saved v1 result from its original power without changing the source", async () => {
    const project = newProject();
    const data = { ...emptyInputTestData(), uV: "281", iA: "5", pAcW: "1403" };
    const oldResult = calculateInputTestResult(data, defaultInputTestSettings());
    project.groupsByTestItem["family-input-test-verification"] = [{ id: uid(), name: "Test Run 1", sortOrder: 0, rows: [{ ...createInitialInputTestRows()[0], inputTest: { ...data, result: { ...oldResult, ruleVersion: "annex-b25-verification-demo-v1", powerShiftDisplay: undefined, powerShiftEquivalentW: undefined } } }] }];
    render(<Harness initialProject={project} />);
    await waitFor(() => expect(screen.getByTestId("result-rule-version").textContent).toBe("annex-b25-verification-demo-v4"));
    await waitFor(() => expect(screen.getByLabelText("第 1 行 P (W) shift").textContent).toBe("1.41 kW"));
    expect((screen.getByLabelText("第 1 行 P (W)") as HTMLInputElement).value).toBe("1403");
  });
  it("shows read-only shifted power, flags values above VA, and uses shifted watts on the results page", () => {
    const project = newProject();
    project.groupsByTestItem["family-input-test-verification"] = [{ id: uid(), name: "Test Run 1", sortOrder: 0, rows: createInitialInputTestRows().slice(0, 1) }];
    render(<Harness initialProject={project} />);
    const shift = screen.getByLabelText("第 1 行 P (W) shift");
    expect(shift.textContent).toBe("");
    expect(screen.getByLabelText("第 1 行 VA > P (W) shift：未判定").textContent).toBe("—");
    fireEvent.change(screen.getByLabelText("第 1 行 uV"), { target: { value: "281" } });
    fireEvent.change(screen.getByLabelText("第 1 行 iA"), { target: { value: "5" } });
    fireEvent.change(screen.getByLabelText("第 1 行 P (W)"), { target: { value: "1403" } });
    const headers = document.querySelectorAll(".input-test-data-table thead th");
    expect([headers[7].textContent, headers[8].textContent, headers[9].textContent]).toEqual(["VA > P (W)", "P (W)shift", "VA > P (W)shift"]);
    expect(headers[8].querySelector("br")).not.toBeNull();
    expect(headers[9].querySelector("br")).not.toBeNull();
    expect((screen.getByLabelText("第 1 行 P (W)") as HTMLInputElement).value).toBe("1403");
    expect(shift.textContent).toBe("1.41 kW");
    expect(screen.getByLabelText("第 1 行 VA > P (W) shift：P shift 大於 VA").querySelector(".input-test-verdict.fail")).not.toBeNull();
    const cells = document.querySelector(".input-test-data-table tbody tr")!.querySelectorAll("td");
    expect(cells[7].textContent).toBe("PASS");
    expect(cells[8].textContent).toBe("1.41 kW");
    expect(cells[9].classList.contains("input-test-shift-over-va")).toBe(false);
    expect(cells[9].textContent).toBe("FAIL");
    fireEvent.click(screen.getByText("切換頁面"));
    expect(document.querySelector(".input-test-results-table tbody tr td:nth-child(5)")?.textContent).toBe("1403");
    fireEvent.click(screen.getByText("切換頁面"));
    fireEvent.change(screen.getByLabelText("第 1 行 P (W)"), { target: { value: "1400" } });
    expect(screen.getByLabelText("第 1 行 P (W) shift").textContent).toBe("1.4 kW");
    expect(screen.getByLabelText("第 1 行 VA > P (W) shift：P shift 未超過 VA").querySelector(".input-test-verdict.pass")).not.toBeNull();
    expect(screen.getByLabelText("第 1 行 VA > P (W) shift：P shift 未超過 VA").textContent).toBe("PASS");
    fireEvent.click(screen.getByText("切換頁面"));
    expect(document.querySelector(".input-test-results-table tbody tr td:nth-child(5)")?.textContent).toBe("1.4 kW");
  });
  it("marks the three empty ATX rating fields and clears each mark after entry", () => {
    render(<Harness />);
    fireEvent.click(screen.getByLabelText("ATX Power"));
    for (const [label, value] of [
      ["輸入額定電流 (A)", "5"],
      ["頻率 (Hz)", "50"],
      ["輸出額定瓦特數 (W)", "500"],
    ]) {
      const field = screen.getByLabelText(label);
      expect(field.getAttribute("data-entry-empty")).toBe("true");
      fireEvent.change(field, { target: { value } });
      expect(field.getAttribute("data-entry-empty")).toBe("false");
    }
    expect(screen.getByLabelText("輸入電壓 Vac").hasAttribute("readonly")).toBe(true);
  });

  it("marks an empty Rated Output input and clears the mark when entered", () => {
    render(<Harness />);
    const ratedOutput = screen.getByLabelText("第 1 行 Rated Output (W)");
    expect(ratedOutput.getAttribute("data-entry-empty")).toBe("true");
    fireEvent.change(ratedOutput, { target: { value: "50" } });
    expect(ratedOutput.getAttribute("data-entry-empty")).toBe("false");
  });

  it("accepts -- Rated Output and leaves P versus Rated Output undecided", () => {
    render(<Harness />);
    fireEvent.change(screen.getByLabelText("第 1 行 uV"), { target: { value: "230" } });
    fireEvent.change(screen.getByLabelText("第 1 行 iA"), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText("第 1 行 P (W)"), { target: { value: "180" } });
    const ratedOutput = screen.getByLabelText("第 1 行 Rated Output (W)") as HTMLInputElement;
    fireEvent.change(ratedOutput, { target: { value: "--" } });
    expect(ratedOutput.value).toBe("--");
    expect(ratedOutput.getAttribute("aria-invalid")).toBe("false");
    expect(document.querySelector(".input-test-data-table tbody tr td:nth-child(12)")?.textContent).toBe("—");
    fireEvent.change(ratedOutput, { target: { value: "170" } });
    expect(document.querySelector(".input-test-data-table tbody tr td:nth-child(12)")?.textContent).toBe("PASS");
  });

  it("shows shifted P in DC results and skips the VA shift judgment", () => {
    render(<Harness />);
    fireEvent.click(screen.getByLabelText("DC 輸入"));
    fireEvent.change(screen.getByLabelText("第 1 行 uV"), { target: { value: "281" } });
    fireEvent.change(screen.getByLabelText("第 1 行 iA"), { target: { value: "5" } });
    fireEvent.change(screen.getByLabelText("第 1 行 P (W)"), { target: { value: "1403" } });
    expect(screen.getByLabelText("第 1 行 P (W) shift").textContent).toBe("1.41 kW");
    expect(screen.getByLabelText("第 1 行 VA > P (W) shift：未判定").textContent).toBe("--");
    fireEvent.click(screen.getByText("切換頁面"));
    expect(document.querySelector(".input-test-results-table tbody tr td:nth-child(5)")?.textContent).toBe("1.41 kW");
  });

  it("maps a manual AC Hz value to results and leaves DC Hz inapplicable", () => {
    render(<Harness />);
    fireEvent.change(screen.getByLabelText("第 1 行 Hz"), { target: { value: "60" } });
    fireEvent.click(screen.getByText("切換頁面"));
    const first = document.querySelector<HTMLTableRowElement>(".input-test-results-table tbody tr:not(.input-test-run-divider)")!;
    expect(first.cells[1].textContent).toBe("60");
    expect(first.cells[1].querySelector("input")).toBeNull();
    fireEvent.click(screen.getByText("切換頁面"));
    fireEvent.click(screen.getByLabelText("DC 輸入"));
    expect(screen.queryByLabelText("第 1 行 Hz")).toBeNull();
    expect(document.querySelector(".input-test-data-table tbody tr td:nth-child(3)")?.textContent).toBe("--");
    fireEvent.click(screen.getByText("切換頁面"));
    expect(document.querySelector(".input-test-results-table tbody tr:not(.input-test-run-divider) td:nth-child(2)")?.textContent).toBe("--");
  });

  it("pastes complete Hz columns from Word and Excel without changing adjacent fields", () => {
    const view = render(<Harness />);
    const html = "<table><tr><th>Hz</th></tr><tr><td>50</td></tr><tr><td>60</td></tr><tr><td>55</td></tr></table>";
    fireEvent.paste(screen.getByLabelText("第 2 行 Hz"), { clipboardData: { getData: (type: string) => type === "text/html" ? html : "Hz\n50\n60\n55" } });
    expect([2, 3, 4].map((row) => (screen.getByLabelText(`第 ${row} 行 Hz`) as HTMLInputElement).value)).toEqual(["50", "60", "55"]);
    expect((screen.getByLabelText("第 2 行 iA") as HTMLInputElement).value).toBe("");
    fireEvent.paste(screen.getByLabelText("第 8 行 Hz"), { clipboardData: { getData: (type: string) => type === "text/plain" ? "70\n71" : "" } });
    expect(screen.getByTestId("row-count").textContent).toBe("9");
    expect((screen.getByLabelText("第 9 行 Hz") as HTMLInputElement).value).toBe("71");
    fireEvent.click(screen.getByText("切換頁面"));
    expect(view.container.querySelectorAll<HTMLTableRowElement>(".input-test-results-table tbody tr")[8].cells[1].textContent).toBe("71");
  });

  it("keeps the upper and lower horizontal scrollbars synchronized", () => {
    const view = render(<Harness />);
    const top = view.container.querySelector<HTMLElement>(".input-test-top-scroll")!;
    const table = view.container.querySelector<HTMLElement>(".input-test-table-wrap")!;
    top.scrollLeft = 120;
    fireEvent.scroll(top);
    expect(table.scrollLeft).toBe(120);
    table.scrollLeft = 240;
    fireEvent.scroll(table);
    expect(top.scrollLeft).toBe(240);
  });

  it("selects the result P column by whole-run verdicts and clears a recovered warning", () => {
    const project = newProject();
    project.groupsByTestItem["family-input-test-verification"] = [{ id: uid(), name: "Test Run 1", sortOrder: 0, rows: createInitialInputTestRows().slice(0, 2).map((row, index) => ({ ...row, inputTest: { ...emptyInputTestData(), uV: "281", iA: "5", pAcW: index ? "1403" : "1400" } })) }];
    const view = render(<Harness initialProject={project} />);
    const resultPowerCells = () => Array.from(view.container.querySelectorAll<HTMLTableCellElement>(".input-test-results-table tbody tr td:nth-child(5)"));
    fireEvent.click(screen.getByText("切換頁面"));
    expect(resultPowerCells().map((cell) => cell.textContent)).toEqual(["1400", "1403"]);
    expect((screen.getByLabelText("Test Run 1 第 1 行 P rated (W)") as HTMLInputElement).value).toBe("--");
    fireEvent.click(screen.getByText("切換頁面"));
    fireEvent.change(screen.getByLabelText("第 2 行 P (W)"), { target: { value: "1400" } });
    fireEvent.click(screen.getByText("切換頁面"));
    expect(resultPowerCells().map((cell) => cell.textContent)).toEqual(["1.4 kW", "1.4 kW"]);
    fireEvent.click(screen.getByText("切換頁面"));
    fireEvent.change(screen.getByLabelText("第 1 行 P (W)"), { target: { value: "1500" } });
    fireEvent.click(screen.getByText("切換頁面"));
    expect(resultPowerCells().map((cell) => cell.textContent)).toEqual(["數據不合理", "數據不合理"]);
    expect(resultPowerCells().every((cell) => cell.classList.contains("input-test-result-power-fail"))).toBe(true);
    fireEvent.click(screen.getByText("切換頁面"));
    fireEvent.change(screen.getByLabelText("第 1 行 P (W)"), { target: { value: "1400" } });
    fireEvent.click(screen.getByText("切換頁面"));
    expect(resultPowerCells().map((cell) => cell.textContent)).toEqual(["1.4 kW", "1.4 kW"]);
    expect(resultPowerCells().every((cell) => !cell.classList.contains("input-test-result-power-fail"))).toBe(true);
  });

  it("shows P for filled rows while ignoring untouched template rows", () => {
    const project = newProject();
    const rows = createInitialInputTestRows();
    rows[0] = { ...rows[0], inputTest: { ...emptyInputTestData(), uV: "90", hz: "50", iA: "12.5", iRatedA: "--", pAcW: "1117" } };
    project.groupsByTestItem["family-input-test-verification"] = [{ id: uid(), name: "Test Run 1", sortOrder: 0, rows }];
    const view = render(<Harness initialProject={project} />);
    fireEvent.click(screen.getByText("切換頁面"));
    const cells = view.container.querySelectorAll<HTMLTableCellElement>(".input-test-results-table tbody tr td:nth-child(5)");
    expect(cells[0].textContent).toBe("1.12 kW");
    expect(cells[1].textContent).toBe("");
  });

  it("falls back to raw P when the only filled row fails the shift comparison", () => {
    const project = newProject();
    const rows = createInitialInputTestRows();
    rows[0] = { ...rows[0], inputTest: { ...emptyInputTestData(), uV: "90", hz: "50", iA: "12.5", iRatedA: "--", pAcW: "1123" } };
    project.groupsByTestItem["family-input-test-verification"] = [{ id: uid(), name: "Test Run 1", sortOrder: 0, rows }];
    const view = render(<Harness initialProject={project} />);
    expect(screen.getByLabelText("第 1 行 VA > P (W) shift：P shift 大於 VA").querySelector(".input-test-verdict.fail")).not.toBeNull();
    fireEvent.click(screen.getByText("切換頁面"));
    expect(view.container.querySelector(".input-test-results-table tbody tr td:nth-child(5)")?.textContent).toBe("1123");
  });

  it("keeps raw P visible when an AC run also contains Vdc-labelled rows without verdicts", () => {
    const project = newProject();
    const rows = createInitialInputTestRows().slice(0, 3);
    rows[0] = { ...rows[0], inputTest: { ...emptyInputTestData(), uV: "90", hz: "47", iA: "12.5", pAcW: "1123" } };
    rows[1] = { ...rows[1], inputTest: { ...emptyInputTestData(), uV: "100", hz: "47", iA: "11.1", pAcW: "1104" } };
    rows[2] = { ...rows[2], inputTest: { ...emptyInputTestData(), uV: "194 Vdc", hz: "--", iA: "18.2", pAcW: "3531" } };
    project.groupsByTestItem["family-input-test-verification"] = [{ id: uid(), name: "Test Run 1", sortOrder: 0, rows }];
    const view = render(<Harness initialProject={project} />);
    fireEvent.click(screen.getByText("切換頁面"));
    const powerCells = view.container.querySelectorAll<HTMLTableCellElement>(".input-test-results-table tbody tr td:nth-child(5)");
    expect(Array.from(powerCells, (cell) => cell.textContent)).toEqual(["1123", "1104", "3531"]);
  });

  it("creates 24 ATX voltage rows without 254 V and three result conditions only once", () => {
    render(<Harness />);
    fireEvent.click(screen.getByLabelText("ATX Power"));
    expect(screen.getByTestId("row-count").textContent).toBe("24");
    const expectedVoltages = Array(3).fill([90, 90, 100, 100, 240, 240, 264, 264]).flat().map(String);
    expect(expectedVoltages.map((_, index) => (screen.getByLabelText(`第 ${index + 1} 行 uV`) as HTMLInputElement).value)).toEqual(expectedVoltages);
    fireEvent.change(screen.getByLabelText("第 1 行 uV"), { target: { value: "91" } });
    fireEvent.change(screen.getByLabelText("第 1 行 iA"), { target: { value: "1" } });
    fireEvent.click(screen.getByLabelText("其它"));
    expect(screen.getByTestId("row-count").textContent).toBe("8");
    expect(Array.from({ length: 8 }, (_, index) => (screen.getByLabelText(`第 ${index + 1} 行 uV`) as HTMLInputElement).value)).toEqual(Array(8).fill(""));
    expect(screen.queryByLabelText("第 9 行 uV")).toBeNull();
    expect((screen.getByLabelText("第 1 行 iA") as HTMLInputElement).value).toBe("1");
    fireEvent.click(screen.getByText("切換頁面"));
    expect(screen.getByText("Annex B.2.5 Input test (驗算) · Test Run 1")).toBeTruthy();
    expect(document.querySelector(".input-test-results-table tbody tr:not(.input-test-run-divider) td")?.textContent).toBe("");
    fireEvent.click(screen.getByText("切換頁面"));
    fireEvent.click(screen.getByLabelText("ATX Power"));
    expect(screen.getByTestId("row-count").textContent).toBe("24");
    expect((screen.getByLabelText("第 1 行 uV") as HTMLInputElement).value).toBe("90");
    expect((screen.getByLabelText("第 1 行 iA") as HTMLInputElement).value).toBe("1");
    fireEvent.click(screen.getByText("切換頁面"));
    expect(screen.getByText("Annex B.2.5 Input test (驗算) · Test Run 1")).toBeTruthy();
    const expectedStatuses = ["A", "B", "C"].flatMap((letter) => [`Load condition ${letter}`, ...Array(7).fill("ditto")]);
    expect(expectedStatuses.map((_, index) => (screen.getByLabelText(`Test Run 1 第 ${index + 1} 行 Condition/status`) as HTMLInputElement).value)).toEqual(expectedStatuses);
  });

  it("enters Hz on the data page and shows the same value read only in results", () => {
    render(<Harness />);
    fireEvent.click(screen.getByLabelText("ATX Power"));
    fireEvent.change(screen.getByLabelText("頻率 (Hz)"), { target: { value: "50" } });
    expect((screen.getByLabelText("第 1 行 Hz") as HTMLInputElement).value).toBe("50");
    expect((screen.getByLabelText("第 24 行 Hz") as HTMLInputElement).value).toBe("50");
    fireEvent.click(screen.getByText("切換頁面"));
    let resultRows = document.querySelectorAll<HTMLTableRowElement>(".input-test-results-table tbody tr:not(.input-test-run-divider)");
    expect(resultRows[0].cells[1].textContent).toBe("50");
    expect(resultRows[23].cells[1].textContent).toBe("50");
    expect(screen.queryByLabelText("Test Run 1 第 1 行 Hz")).toBeNull();
    fireEvent.click(screen.getByText("切換頁面"));
    fireEvent.change(screen.getByLabelText("頻率 (Hz)"), { target: { value: "50-60" } });
    expect((screen.getByLabelText("第 2 行 Hz") as HTMLInputElement).value).toBe("60");
    fireEvent.change(screen.getByLabelText("第 2 行 Hz"), { target: { value: "55" } });
    fireEvent.change(screen.getByLabelText("頻率 (Hz)"), { target: { value: "50-65" } });
    fireEvent.click(screen.getByText("切換頁面"));
    resultRows = document.querySelectorAll<HTMLTableRowElement>(".input-test-results-table tbody tr:not(.input-test-run-divider)");
    expect(resultRows[0].cells[1].textContent).toBe("50");
    expect(resultRows[1].cells[1].textContent).toBe("55");
    expect(resultRows[3].cells[1].textContent).toBe("65");
  });

  it("shows ATX Power rating fields and restores the Other AC/DC controls", () => {
    render(<Harness />);
    expect((screen.getByLabelText("其它") as HTMLInputElement).checked).toBe(true);
    expect(screen.getByLabelText("AC 輸入")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("DC 輸入"));
    fireEvent.click(screen.getByLabelText("ATX Power"));
    expect((screen.getByLabelText("ATX Power") as HTMLInputElement).checked).toBe(true);
    expect(screen.queryByLabelText("AC 輸入")).toBeNull();
    expect(screen.queryByLabelText("DC 輸入")).toBeNull();
    const voltage = screen.getByLabelText("輸入電壓 Vac") as HTMLInputElement;
    expect(voltage.value).toBe("100 - 240");
    expect(voltage.readOnly).toBe(true);
    fireEvent.change(screen.getByLabelText("輸入額定電流 (A)"), { target: { value: "10" } });
    fireEvent.change(screen.getByLabelText("輸出額定瓦特數 (W)"), { target: { value: "500" } });
    fireEvent.change(screen.getByLabelText("第 1 行 uV"), { target: { value: "100" } });
    fireEvent.change(screen.getByLabelText("第 2 行 uV"), { target: { value: "240" } });
    expect((screen.getByLabelText("第 1 行 iRatedA") as HTMLInputElement).value).toBe("10");
    expect((screen.getByLabelText("第 2 行 iRatedA") as HTMLInputElement).value).toBe("10");
    expect((screen.getByLabelText("第 7 行 iRatedA") as HTMLInputElement).value).toBe("--");
    expect((screen.getByLabelText("第 1 行 Rated Output (W)") as HTMLInputElement).value).toBe("500");
    expect((screen.getByLabelText("第 2 行 Rated Output (W)") as HTMLInputElement).value).toBe("500");
    fireEvent.change(screen.getByLabelText("第 2 行 iRatedA"), { target: { value: "8" } });
    fireEvent.change(screen.getByLabelText("第 2 行 Rated Output (W)"), { target: { value: "550" } });
    fireEvent.change(screen.getByLabelText("輸入額定電流 (A)"), { target: { value: "11" } });
    fireEvent.change(screen.getByLabelText("輸出額定瓦特數 (W)"), { target: { value: "510" } });
    expect((screen.getByLabelText("第 1 行 iRatedA") as HTMLInputElement).value).toBe("11");
    expect((screen.getByLabelText("第 2 行 iRatedA") as HTMLInputElement).value).toBe("8");
    expect((screen.getByLabelText("第 1 行 Rated Output (W)") as HTMLInputElement).value).toBe("510");
    expect((screen.getByLabelText("第 2 行 Rated Output (W)") as HTMLInputElement).value).toBe("550");
    fireEvent.click(screen.getByLabelText("其它"));
    expect((screen.getByLabelText("AC 輸入") as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByLabelText("ATX Power"));
    expect((screen.getByLabelText("輸入額定電流 (A)") as HTMLInputElement).value).toBe("11");
    expect((screen.getByLabelText("輸出額定瓦特數 (W)") as HTMLInputElement).value).toBe("510");
    fireEvent.change(screen.getByLabelText("第 1 行 uV"), { target: { value: "100" } });
    fireEvent.change(screen.getByLabelText("第 2 行 uV"), { target: { value: "240" } });
    fireEvent.click(screen.getByText("切換頁面"));
    const resultRows = document.querySelectorAll<HTMLTableRowElement>(".input-test-results-table tbody tr:not(.input-test-run-divider)");
    expect(resultRows[0].cells[3].textContent).toBe("11");
    expect((screen.getByLabelText("Test Run 1 第 1 行 P rated (W)") as HTMLInputElement).value).toBe("--");
    expect(resultRows[1].cells[3].textContent).toBe("8");
    expect((screen.getByLabelText("Test Run 1 第 2 行 P rated (W)") as HTMLInputElement).value).toBe("--");
    fireEvent.change(screen.getByLabelText("Test Run 1 第 1 行 P rated (W)"), { target: { value: "1200" } });
    fireEvent.click(screen.getByText("切換頁面"));
    expect((screen.getByLabelText("第 1 行 Rated Output (W)") as HTMLInputElement).value).toBe("510");
    fireEvent.click(screen.getByText("切換頁面"));
    expect((screen.getByLabelText("Test Run 1 第 1 行 P rated (W)") as HTMLInputElement).value).toBe("1200");
  });

  it("maps an ATX current range to 100 V and 240 V rows only", () => {
    render(<Harness />);
    fireEvent.click(screen.getByLabelText("ATX Power"));
    fireEvent.change(screen.getByLabelText("輸入額定電流 (A)"), { target: { value: "5 - 2.5" } });
    fireEvent.change(screen.getByLabelText("第 1 行 uV"), { target: { value: "100" } });
    fireEvent.change(screen.getByLabelText("第 2 行 uV"), { target: { value: "240" } });
    fireEvent.change(screen.getByLabelText("第 3 行 uV"), { target: { value: "230" } });
    expect((screen.getByLabelText("第 1 行 iRatedA") as HTMLInputElement).value).toBe("5");
    expect((screen.getByLabelText("第 2 行 iRatedA") as HTMLInputElement).value).toBe("2.5");
    expect((screen.getByLabelText("第 3 行 iRatedA") as HTMLInputElement).value).toBe("--");
    fireEvent.click(screen.getByText("切換頁面"));
    const rows = document.querySelectorAll<HTMLTableRowElement>(".input-test-results-table tbody tr:not(.input-test-run-divider)");
    expect(rows[0].cells[3].textContent).toBe("5");
    expect(rows[1].cells[3].textContent).toBe("2.5");
    expect(rows[2].cells[3].textContent).toBe("--");
  });

  it("renames the active Test Run from the data page and reflects it in results", () => {
    render(<Harness />);
    const name = screen.getByRole("textbox", { name: "Test Run 名稱" }) as HTMLInputElement;
    expect(name.value).toBe("Test Run 1");
    fireEvent.change(name, { target: { value: "" } });
    fireEvent.blur(name);
    expect(name.value).toBe("Test Run 1");
    fireEvent.change(name, { target: { value: "AC 230 V" } });
    expect(name.value).toBe("AC 230 V");
    fireEvent.click(screen.getByText("切換頁面"));
    expect(screen.getByText("Annex B.2.5 Input test (驗算) · AC 230 V")).toBeTruthy();
    expect(screen.getByText("目前設定：AC 230 V")).toBeTruthy();
  });

  it("treats -- in I rated as a valid entry without a current PASS or FAIL", () => {
    render(<Harness />);
    fireEvent.change(screen.getByLabelText("第 1 行 uV"), { target: { value: "90" } });
    fireEvent.change(screen.getByLabelText("第 1 行 iA"), { target: { value: "10" } });
    fireEvent.change(screen.getByLabelText("第 1 行 iRatedA"), { target: { value: "--" } });
    fireEvent.change(screen.getByLabelText("第 1 行 P (W)"), { target: { value: "521" } });
    fireEvent.change(screen.getByLabelText("第 1 行 Rated Output (W)"), { target: { value: "500" } });
    expect(screen.getByLabelText("第 1 行 iRatedA").getAttribute("aria-invalid")).toBe("false");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(document.querySelectorAll(".input-test-data-table tbody td:nth-child(8) .input-test-verdict.pass")).toHaveLength(1);
    expect(document.querySelectorAll(".input-test-data-table tbody td:nth-child(12) .input-test-verdict.pass")).toHaveLength(1);
    fireEvent.click(screen.getByText("切換頁面"));
    expect(document.querySelector(".input-test-results-table tbody tr:not(.input-test-run-divider) td:nth-child(4)")?.textContent).toBe("--");
  });

  it("inherits the first Rated Output within a Test Run and keeps later row edits independent", () => {
    const view = render(<Harness />);
    fireEvent.change(screen.getByLabelText("第 2 行 P (W)"), { target: { value: "190" } });
    fireEvent.change(screen.getByLabelText("第 1 行 Rated Output (W)"), { target: { value: "180" } });
    expect((screen.getByLabelText("第 2 行 Rated Output (W)") as HTMLInputElement).value).toBe("180");
    expect(view.container.querySelectorAll(".input-test-verdict.pass")).toHaveLength(1);
    fireEvent.change(screen.getByLabelText("第 2 行 Rated Output (W)"), { target: { value: "200" } });
    fireEvent.change(screen.getByLabelText("第 1 行 Rated Output (W)"), { target: { value: "170" } });
    expect((screen.getByLabelText("第 2 行 Rated Output (W)") as HTMLInputElement).value).toBe("200");
    expect((screen.getByLabelText("第 3 行 Rated Output (W)") as HTMLInputElement).value).toBe("170");
    fireEvent.click(screen.getByRole("button", { name: "新增一列" }));
    expect((screen.getByLabelText("第 9 行 Rated Output (W)") as HTMLInputElement).value).toBe("170");
    fireEvent.click(screen.getByText("切換頁面"));
    const resultRows = view.container.querySelectorAll<HTMLTableRowElement>(".input-test-results-table tbody tr:not(.input-test-run-divider)");
    expect(resultRows[1].cells[5].querySelector("input")?.value).toBe("--");
    expect(resultRows[2].cells[5].querySelector("input")?.value).toBe("--");
    expect(resultRows[8].cells[5].querySelector("input")?.value).toBe("--");
  });

  it("links the input and result pages, applies DC auto power, and preserves manual fuse values", () => {
    const view = render(<Harness />);
    expect(screen.getByTestId("row-count").textContent).toBe("8");
    fireEvent.change(screen.getByLabelText("第 1 行 uV"), { target: { value: "230" } });
    fireEvent.change(screen.getByLabelText("第 1 行 iA"), { target: { value: "1.2" } });
    fireEvent.change(screen.getByLabelText("第 1 行 iRatedA"), { target: { value: "1" } });
    expect(screen.getByRole("alert").textContent).toContain("第 1 行 FAIL");
    fireEvent.click(screen.getByLabelText("DC 輸入"));
    expect((screen.getByLabelText("第 1 行 P (W)") as HTMLInputElement).value).toBe("276");
    fireEvent.change(screen.getByLabelText("第 1 行 P (W)"), { target: { value: "250" } });
    expect(view.container.querySelectorAll(".input-test-data-table tbody td:nth-child(8) .input-test-verdict.pass")).toHaveLength(0);
    expect(view.container.querySelector(".input-test-data-table tbody tr td:nth-child(8)")?.textContent).toBe("--");
    expect(view.container.querySelector(".input-test-data-table tbody tr td:nth-child(10)")?.textContent).toBe("--");

    fireEvent.click(screen.getByText("切換頁面"));
    const first = view.container.querySelector<HTMLTableRowElement>(".input-test-results-table tbody tr:not(.input-test-run-divider)")!;
    expect(first.cells[0].textContent).toBe("230");
    expect(first.cells[1].textContent).toBe("--");
    expect(first.cells[4].textContent).toBe("250");
    expect(first.cells[6].textContent).toBe("--");
    expect(first.cells[7].textContent).toBe("--");
    fireEvent.click(screen.getByLabelText("考量 Fuse No & I fuse (A) 欄位"));
    fireEvent.change(screen.getByLabelText("共用 Fuse No"), { target: { value: "F1" } });
    expect((within(first as HTMLElement).getByLabelText("Test Run 1 第 1 行 Fuse No") as HTMLInputElement).value).toBe("F1");
    expect((within(first as HTMLElement).getByLabelText("Test Run 1 第 1 行 I fuse (A)") as HTMLInputElement).value).toBe("1.2");
    fireEvent.change(within(first as HTMLElement).getByLabelText("Test Run 1 第 1 行 I fuse (A)"), { target: { value: "1.5" } });
    fireEvent.click(screen.getByLabelText("考量 Fuse No & I fuse (A) 欄位"));
    fireEvent.click(screen.getByLabelText("考量 Fuse No & I fuse (A) 欄位"));
    expect((screen.getByLabelText("Test Run 1 第 1 行 I fuse (A)") as HTMLInputElement).value).toBe("1.5");
  });

  it("extends on multi-row Word paste and keeps row controls synchronized between pages", () => {
    const view = render(<Harness />);
    fireEvent.paste(screen.getByLabelText("第 8 行 uV"), { clipboardData: { getData: (type: string) => type === "text/plain" ? "230\t50\t0.8\t1\t150\n240\t60\t0.9\t1\t170" : "" } });
    expect(screen.getByTestId("row-count").textContent).toBe("9");
    expect((screen.getByLabelText("第 9 行 uV") as HTMLInputElement).value).toBe("240");
    fireEvent.click(screen.getByText("切換頁面"));
    expect(view.container.querySelectorAll(".input-test-results-table tbody tr:not(.input-test-run-divider)")).toHaveLength(9);
    fireEvent.click(screen.getByRole("button", { name: "新增一列" }));
    expect(screen.getByTestId("row-count").textContent).toBe("10");
    fireEvent.click(screen.getByRole("button", { name: "刪除 Test Run 1 第 10 行" }));
    expect(screen.getByTestId("row-count").textContent).toBe("9");
    fireEvent.click(screen.getByText("切換頁面"));
    expect(view.container.querySelectorAll(".input-test-data-table tbody tr")).toHaveLength(9);
  });

  it("shows only the selected Test Run and edits its own rows", () => {
    const view = render(<Harness />);
    fireEvent.click(screen.getByText("切換頁面"));
    expect(view.container.querySelectorAll(".input-test-results-table tbody tr:not(.input-test-run-divider)")).toHaveLength(8);
    fireEvent.click(screen.getByText("新增 Test Run"));
    expect(screen.getByTestId("all-row-count").textContent).toBe("16");
    expect(view.container.querySelectorAll(".input-test-results-table tbody tr")).toHaveLength(8);
    expect(screen.getByText("Annex B.2.5 Input test (驗算) · Test Run 2")).toBeTruthy();
    expect(screen.queryByLabelText("Test Run 1 第 1 行 Condition/status")).toBeNull();
    fireEvent.change(screen.getByLabelText("Test Run 2 第 1 行 Condition/status"), { target: { value: "Run 2 only" } });
    fireEvent.click(screen.getByText("選擇 Test Run 1"));
    expect((screen.getByLabelText("Test Run 1 第 1 行 Condition/status") as HTMLInputElement).value).toBe("");
    fireEvent.click(screen.getByText("選擇 Test Run 2"));
    expect((screen.getByLabelText("Test Run 2 第 1 行 Condition/status") as HTMLInputElement).value).toBe("Run 2 only");
    fireEvent.click(screen.getByRole("button", { name: "刪除 Test Run 2 第 8 行" }));
    expect(screen.getByTestId("all-row-count").textContent).toBe("15");
    expect(view.container.querySelectorAll(".input-test-results-table tbody tr")).toHaveLength(7);
    expect(view.container.querySelector(".input-test-run-divider")).toBeNull();
  });

  it("pastes a Word table into Condition/status from the selected row", () => {
    render(<Harness />);
    fireEvent.click(screen.getByText("切換頁面"));
    const html = "<table><tr><td>Condition/status</td></tr><tr><td>Load A</td></tr><tr><td>ditto</td></tr><tr><td>Load B</td></tr></table>";
    fireEvent.paste(screen.getByLabelText("Test Run 1 第 8 行 Condition/status"), { clipboardData: { getData: (type: string) => type === "text/html" ? html : "Condition/status\nLoad A\nditto\nLoad B" } });
    expect(screen.getByTestId("row-count").textContent).toBe("10");
    expect((screen.getByLabelText("Test Run 1 第 1 行 Condition/status") as HTMLInputElement).value).toBe("");
    expect([8, 9, 10].map((index) => (screen.getByLabelText(`Test Run 1 第 ${index} 行 Condition/status`) as HTMLInputElement).value)).toEqual(["Load A", "ditto", "Load B"]);
    fireEvent.click(screen.getByText("新增 Test Run"));
    fireEvent.paste(screen.getByLabelText("Test Run 2 第 1 行 Condition/status"), { clipboardData: { getData: (type: string) => type === "text/plain" ? "Run 2 first\nRun 2 second" : "" } });
    expect((screen.getByLabelText("Test Run 2 第 2 行 Condition/status") as HTMLInputElement).value).toBe("Run 2 second");
    fireEvent.click(screen.getByText("選擇 Test Run 1"));
    expect((screen.getByLabelText("Test Run 1 第 8 行 Condition/status") as HTMLInputElement).value).toBe("Load A");
  });

  it("inherits the first run's Fuse defaults and lets the second run edit them independently", () => {
    render(<Harness />);
    fireEvent.click(screen.getByText("切換頁面"));
    fireEvent.click(screen.getByLabelText("考量 Fuse No & I fuse (A) 欄位"));
    fireEvent.change(screen.getByLabelText("共用 Fuse No"), { target: { value: "F1" } });
    fireEvent.click(screen.getByText("新增 Test Run"));
    expect((screen.getByLabelText("考量 Fuse No & I fuse (A) 欄位") as HTMLInputElement).checked).toBe(true);
    expect((screen.getByLabelText("共用 Fuse No") as HTMLInputElement).value).toBe("F1");
    fireEvent.change(screen.getByLabelText("共用 Fuse No"), { target: { value: "F2" } });
    fireEvent.click(screen.getByLabelText("考量 Fuse No & I fuse (A) 欄位"));
    expect((screen.getByLabelText("考量 Fuse No & I fuse (A) 欄位") as HTMLInputElement).checked).toBe(false);
    fireEvent.click(screen.getByText("切換頁面"));
    fireEvent.click(screen.getByText("切換頁面"));
    expect((screen.getByLabelText("共用 Fuse No") as HTMLInputElement).value).toBe("F2");
    expect((screen.getByLabelText("考量 Fuse No & I fuse (A) 欄位") as HTMLInputElement).checked).toBe(false);
  });
});
