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
    <button onClick={() => { setProject((state) => ({ ...state, groupsByTestItem: { ...state.groupsByTestItem, "family-input-test-verification": [...state.groupsByTestItem["family-input-test-verification"], { id: uid(), name: `Test Run ${groups.length + 1}`, sortOrder: groups.length, rows: createInitialInputTestRows() }] } })); setActiveIndex(groups.length); }}>新增 Test Run</button>
    {page === "data" ? <InputTestEditor {...props} /> : <InputTestResults {...props} />}
    <output data-testid="row-count">{group.rows.length}</output>
    <output data-testid="all-row-count">{groups.reduce((count, run) => count + run.rows.length, 0)}</output>
    <output data-testid="result-rule-version">{group.rows[0]?.inputTest?.result?.ruleVersion}</output>
  </>;
}

describe("Annex B.2.5 verification pages", () => {
  it("recalculates a saved v1 result from its original power without changing the source", async () => {
    const project = newProject();
    const data = { ...emptyInputTestData(), uV: "281", iA: "5", pAcW: "1403" };
    const oldResult = calculateInputTestResult(data, defaultInputTestSettings());
    project.groupsByTestItem["family-input-test-verification"] = [{ id: uid(), name: "Test Run 1", sortOrder: 0, rows: [{ ...createInitialInputTestRows()[0], inputTest: { ...data, result: { ...oldResult, ruleVersion: "annex-b25-verification-demo-v1", powerShiftDisplay: undefined, powerShiftEquivalentW: undefined } } }] }];
    render(<Harness initialProject={project} />);
    await waitFor(() => expect(screen.getByTestId("result-rule-version").textContent).toBe("annex-b25-verification-demo-v2"));
    await waitFor(() => expect(screen.getByLabelText("第 1 行 P (W) shift").textContent).toBe("1.41 kW"));
    expect((screen.getByLabelText("第 1 行 P (W)") as HTMLInputElement).value).toBe("1403");
  });
  it("shows read-only shifted power, flags values above VA, and uses shifted watts on the results page", () => {
    render(<Harness />);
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
    expect(screen.getByLabelText("第 1 行 VA > P (W) shift：P shift 大於 VA").classList.contains("input-test-shift-over-va")).toBe(true);
    const cells = document.querySelector(".input-test-data-table tbody tr")!.querySelectorAll("td");
    expect(cells[7].textContent).toBe("PASS");
    expect(cells[8].textContent).toBe("1.41 kW");
    expect(cells[9].classList.contains("input-test-shift-over-va")).toBe(true);
    expect(cells[9].textContent).toBe("FAIL");
    fireEvent.click(screen.getByText("切換頁面"));
    expect(document.querySelector(".input-test-results-table tbody tr:not(.input-test-run-divider) td:nth-child(5)")?.textContent).toBe("1.41 kW");
    fireEvent.click(screen.getByText("切換頁面"));
    fireEvent.change(screen.getByLabelText("第 1 行 P (W)"), { target: { value: "1400" } });
    expect(screen.getByLabelText("第 1 行 P (W) shift").textContent).toBe("1.4 kW");
    expect(screen.getByLabelText("第 1 行 VA > P (W) shift：P shift 未超過 VA").classList.contains("input-test-shift-over-va")).toBe(false);
    expect(screen.getByLabelText("第 1 行 VA > P (W) shift：P shift 未超過 VA").textContent).toBe("PASS");
    fireEvent.click(screen.getByText("切換頁面"));
    expect(document.querySelector(".input-test-results-table tbody tr:not(.input-test-run-divider) td:nth-child(5)")?.textContent).toBe("1.4 kW");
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
    expect(screen.getByText("Test Run 1 · 8 行")).toBeTruthy();
    expect(document.querySelector(".input-test-results-table tbody tr:not(.input-test-run-divider) td")?.textContent).toBe("");
    fireEvent.click(screen.getByText("切換頁面"));
    fireEvent.click(screen.getByLabelText("ATX Power"));
    expect(screen.getByTestId("row-count").textContent).toBe("24");
    expect((screen.getByLabelText("第 1 行 uV") as HTMLInputElement).value).toBe("90");
    expect((screen.getByLabelText("第 1 行 iA") as HTMLInputElement).value).toBe("1");
    fireEvent.click(screen.getByText("切換頁面"));
    expect(screen.getByText("Test Run 1 · 24 行")).toBeTruthy();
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
    expect(screen.getByText("AC 230 V · 8 行")).toBeTruthy();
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
    fireEvent.paste(screen.getByLabelText("第 8 行 uV"), { clipboardData: { getData: (type: string) => type === "text/plain" ? "230\t0.8\t1\t150\t120\n240\t0.9\t1\t170\t140" : "" } });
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

  it("adds each new Test Run's rows to one result table and edits the correct run", () => {
    const view = render(<Harness />);
    fireEvent.click(screen.getByText("切換頁面"));
    expect(view.container.querySelectorAll(".input-test-results-table tbody tr:not(.input-test-run-divider)")).toHaveLength(8);
    fireEvent.click(screen.getByText("新增 Test Run"));
    expect(screen.getByTestId("all-row-count").textContent).toBe("16");
    expect(view.container.querySelectorAll(".input-test-results-table tbody tr:not(.input-test-run-divider)")).toHaveLength(16);
    expect(view.container.querySelectorAll(".input-test-run-divider")).toHaveLength(2);
    fireEvent.change(screen.getByLabelText("Test Run 2 第 1 行 Condition/status"), { target: { value: "Run 2 only" } });
    expect((screen.getByLabelText("Test Run 1 第 1 行 Condition/status") as HTMLInputElement).value).toBe("");
    fireEvent.click(screen.getByRole("button", { name: "刪除 Test Run 2 第 8 行" }));
    expect(screen.getByTestId("all-row-count").textContent).toBe("15");
    expect(view.container.querySelectorAll(".input-test-results-table tbody tr:not(.input-test-run-divider)")).toHaveLength(15);
    expect(view.container.querySelectorAll(".input-test-run-divider")[0].textContent).toContain("8 行");
    expect(view.container.querySelectorAll(".input-test-run-divider")[1].textContent).toContain("7 行");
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
