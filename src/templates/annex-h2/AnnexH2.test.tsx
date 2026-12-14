// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { deserializeProject, serializeProject } from "../../data/project-store";
import { newProject, uid, type ProjectState } from "../../domain/model";
import { AnnexH2Editor, AnnexH2Results } from "./AnnexH2";
import { createInitialH2Rows, currentMilliampExact, displayMilliamp, displayedH2TimeMs, formatH2Time, H2_FAMILY_ID } from "./calculations";

afterEach(cleanup);

function Harness({ initial }: { initial?: ProjectState }) {
  const [project, setProject] = useState<ProjectState>(() => initial ?? {
    ...newProject(), groupsByTestItem: { [H2_FAMILY_ID]: [{ id: uid(), name: "Test Run 1", sortOrder: 0, rows: createInitialH2Rows() }] },
  });
  const [page, setPage] = useState<"data" | "results">("data");
  const group = project.groupsByTestItem[H2_FAMILY_ID][0];
  const props = { group, groups: project.groupsByTestItem[H2_FAMILY_ID], activeItemId: H2_FAMILY_ID, selectedEditions: ["2", "3", "4"] as const, update: setProject };
  return <><button onClick={() => setPage(page === "data" ? "results" : "data")}>切換頁面</button><output data-testid="run-name">{group.name}</output>{page === "data" ? <AnnexH2Editor {...props} selectedEditions={[...props.selectedEditions]} /> : <AnnexH2Results {...props} selectedEditions={[...props.selectedEditions]} />}<output data-testid="saved">{serializeProject(project)}</output></>;
}

describe("Annex H.2 template", () => {
  it("keeps out-of-range values in the table without showing the repeated notices below it", () => {
    const project = newProject();
    const rows = createInitialH2Rows();
    rows[0].h2 = { ...rows[0].h2!, vp: "0", t1Ms: "0", ringing: "continuous" };
    project.groupsByTestItem[H2_FAMILY_ID] = [{ id: uid(), name: "Single-fault: U7", h2Condition: "single-fault", h2FaultDescription: "U7", sortOrder: 0, rows }];
    const { container } = render(<Harness initial={project} />);
    fireEvent.click(screen.getByRole("button", { name: "切換頁面" }));
    expect(screen.getByRole("table", { name: "Annex H.2 計算結果" })).toBeTruthy();
    expect(container.querySelector(".h2-curve-notice")).toBeNull();
  });
  it("keeps out-of-range values in the table without showing the repeated notices below it", () => {
    const project = newProject();
    const rows = createInitialH2Rows();
    rows[0].h2 = { ...rows[0].h2!, vp: "0", t1Ms: "0", ringing: "continuous" };
    project.groupsByTestItem[H2_FAMILY_ID] = [{ id: uid(), name: "Single-fault: U7", h2Condition: "single-fault", h2FaultDescription: "U7", sortOrder: 0, rows }];
    const { container } = render(<Harness initial={project} />);
    fireEvent.click(screen.getByRole("button", { name: "切換頁面" }));
    expect(screen.getByRole("table", { name: "Annex H.2 計算結果" })).toBeTruthy();
    expect(container.querySelector(".h2-curve-notice")).toBeNull();
  });
  it("keeps three fixed locations, synchronizes the run name, and displays mapped results", () => {
    render(<Harness />);
    const dataTable = screen.getByRole("table", { name: "Annex H.2 測試資料" });
    expect(within(dataTable).getAllByRole("row")).toHaveLength(4);
    fireEvent.change(screen.getByLabelText("Test Run 條件"), { target: { value: "single-fault" } });
    fireEvent.change(screen.getByLabelText("Single-fault 故障說明"), { target: { value: "U7 pin 2 to 1 short" } });
    expect(screen.getByTestId("run-name").textContent).toBe("Single-fault: U7 pin 2 to 1 short");
    fireEvent.change(screen.getByLabelText("Tip to Ring Vdc"), { target: { value: "0.123456789" } });
    fireEvent.change(screen.getByLabelText("Tip to Ring Vp"), { target: { value: "2.5" } });
    fireEvent.change(screen.getByLabelText("Tip to Ring Vpp"), { target: { value: "10" } });
    fireEvent.change(screen.getByLabelText("Tip to Ring t1 (ms)"), { target: { value: "1.25" } });
    fireEvent.change(screen.getByLabelText("Tip to Ring t2 (ms)"), { target: { value: "2.5" } });
    fireEvent.change(screen.getByLabelText("Tip to Ring 響鈴形式"), { target: { value: "intermittent" } });
    const reopened = deserializeProject(screen.getByTestId("saved").textContent!);
    cleanup();
    render(<Harness initial={reopened} />);
    fireEvent.click(screen.getByRole("button", { name: "切換頁面" }));
    const table = screen.getByRole("table", { name: "Annex H.2 計算結果" });
    expect(within(table).getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual(["Condition", "IDC(mA)", "IP(mA)", "IPP(mA)", "t1(ms)", "t2(ms)", "ITS1(mA)", "ITS2(mA)"]);
    expect(table.querySelectorAll("thead sub")).toHaveLength(7);
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(5);
    expect(rows[1].textContent).toBe("Single-fault: U7 pin 2 to 1 short");
    const cells = Array.from((rows[2] as HTMLTableRowElement).cells).map((cell) => cell.textContent);
    expect(cells.slice(0, 6)).toEqual(["Tip-Ring", "0.025", "0.5", "2", "1.25", "2.5"]);
    expect(cells[6]).toBe("0.36");
    expect(cells[7]).toBe("0.26");
    expect(reopened.groupsByTestItem[H2_FAMILY_ID][0].rows).toHaveLength(3);
    expect(reopened.groupsByTestItem[H2_FAMILY_ID][0].rows[0].h2?.ringing).toBe("intermittent");
  });

  it("leaves blank or invalid inputs without a calculated current", () => {
    expect(currentMilliampExact("")).toBeUndefined();
    expect(currentMilliampExact("12abc")).toBeUndefined();
    expect(currentMilliampExact("-0.0005")).toBe("-0.0001");
  });

  it("rounds displayed IDC, IP and IPP upward without changing their exact calculation inputs", () => {
    expect(["615", "61.5", "6.15", "617", "61.7", "6.17", "0.617"].map(displayMilliamp)).toEqual(["123", "12.3", "1.23", "124", "12.4", "1.24", "0.13"]);
    expect(displayMilliamp("66.4")).toBe("13.3");
    expect(currentMilliampExact("66.4")).toBe("13.28");
    expect(displayMilliamp("")).toBe("");
    expect(displayMilliamp("bad")).toBe("");
  });

  it("formats millisecond results at and above 1000 using upward hundredth-second rounding", () => {
    expect(formatH2Time("999.999")).toBe("999.999");
    expect(formatH2Time("1000")).toBe("1 s");
    expect(formatH2Time("1500")).toBe("1.5 s");
    expect(formatH2Time("1520")).toBe("1.52 s");
    expect(formatH2Time("1555")).toBe("1.56 s");
    expect(formatH2Time("1000.001")).toBe("1.01 s");
    expect(displayedH2TimeMs("1000.001")).toBe("1010");
    expect(displayedH2TimeMs("999.999")).toBe("999.999");
    expect(formatH2Time("bad")).toBe("");
  });

  it("keeps both ITS cells blank when ringing form is not selected", () => {
    render(<Harness />);
    fireEvent.change(screen.getByLabelText("Test Run 條件"), { target: { value: "normal" } });
    fireEvent.click(screen.getByRole("button", { name: "切換頁面" }));
    const table = screen.getByRole("table", { name: "Annex H.2 計算結果" });
    const row = within(table).getAllByRole("row")[2] as HTMLTableRowElement;
    expect(row.cells[6].textContent).toBe("");
    expect(row.cells[7].textContent).toBe("");
    expect(row.cells[6].getAttribute("aria-label")).toContain("響鈴形式");
  });

  it("shows one detailed warning per changed failure and clears the red cell after correction", () => {
    render(<Harness />);
    fireEvent.change(screen.getByLabelText("Test Run 條件"), { target: { value: "normal" } });
    fireEvent.change(screen.getByLabelText("Tip to Ring Vp"), { target: { value: "500" } });
    fireEvent.change(screen.getByLabelText("Tip to Ring t1 (ms)"), { target: { value: "100" } });
    fireEvent.change(screen.getByLabelText("Tip to Ring 響鈴形式"), { target: { value: "intermittent" } });
    fireEvent.click(screen.getByRole("button", { name: "切換頁面" }));
    const warning = screen.getByRole("alertdialog", { name: "ITS1 超限警示" });
    expect(warning.textContent).toContain("Normal");
    expect(warning.textContent).toContain("間歇性");
    expect(warning.textContent).toContain("ITS1 = Ip / √2");
    expect(warning.textContent).toContain("ITS1_Limit = Curve_Limit");
    expect(warning.textContent).toContain("超限差值");
    const table = screen.getByRole("table", { name: "Annex H.2 計算結果" });
    expect((within(table).getAllByRole("row")[2] as HTMLTableRowElement).cells[6].classList.contains("h2-its1-fail")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "關閉警示" }));
    fireEvent.click(screen.getByRole("button", { name: "切換頁面" }));
    fireEvent.click(screen.getByRole("button", { name: "切換頁面" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "切換頁面" }));
    fireEvent.change(screen.getByLabelText("Tip to Ring Vp"), { target: { value: "100" } });
    fireEvent.click(screen.getByRole("button", { name: "切換頁面" }));
    expect((within(screen.getByRole("table", { name: "Annex H.2 計算結果" })).getAllByRole("row")[2] as HTMLTableRowElement).cells[6].classList.contains("h2-its1-fail")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "切換頁面" }));
    fireEvent.change(screen.getByLabelText("Tip to Ring Vp"), { target: { value: "500" } });
    fireEvent.click(screen.getByRole("button", { name: "切換頁面" }));
    expect(screen.getByRole("alertdialog", { name: "ITS1 超限警示" })).toBeTruthy();
  });

  it("keeps Test Runs independent and includes the Single-fault MAX details", () => {
    const project = newProject();
    const firstRows = createInitialH2Rows();
    firstRows[0].h2 = { ...firstRows[0].h2!, vp: "500", t1Ms: "100", ringing: "continuous" };
    const secondRows = createInitialH2Rows();
    secondRows[0].h2 = { ...secondRows[0].h2!, vp: "100", t1Ms: "100", ringing: "continuous" };
    project.groupsByTestItem[H2_FAMILY_ID] = [
      { id: uid(), name: "Single-fault: U7 short", h2Condition: "single-fault", h2FaultDescription: "U7 short", sortOrder: 0, rows: firstRows },
      { id: uid(), name: "Normal", h2Condition: "normal", sortOrder: 1, rows: secondRows },
    ];
    render(<Harness initial={project} />);
    fireEvent.click(screen.getByRole("button", { name: "切換頁面" }));
    const warning = screen.getByRole("alertdialog", { name: "ITS1 超限警示" });
    expect(warning.textContent).toContain("Single-fault: U7 short");
    expect(warning.textContent).toContain("Figure H.2 Curve_Limit");
    expect(warning.textContent).toContain("固定比較值：20 mA");
    expect(warning.textContent).toContain("MAX(Curve_Limit, 20)");
    expect(warning.textContent).toContain("Curve_Limit = 60 mA");
    const table = screen.getByRole("table", { name: "Annex H.2 計算結果" });
    const resultRows = within(table).getAllByRole("row") as HTMLTableRowElement[];
    expect(resultRows[2].cells[6].classList.contains("h2-its1-fail")).toBe(true);
    expect(resultRows[6].cells[6].classList.contains("h2-its1-fail")).toBe(false);
    expect(resultRows[6].cells[6].textContent).not.toContain("PASS");
    expect(resultRows[6].cells[6].textContent).not.toBe("");
  });

  it("warns once for an ITS2 failure, clears it after correction, and uses the selected condition limit", () => {
    render(<Harness />);
    fireEvent.change(screen.getByLabelText("Test Run 條件"), { target: { value: "normal" } });
    fireEvent.change(screen.getByLabelText("Tip to Ring Vp"), { target: { value: "0" } });
    fireEvent.change(screen.getByLabelText("Tip to Ring Vdc"), { target: { value: "500" } });
    fireEvent.change(screen.getByLabelText("Tip to Ring t1 (ms)"), { target: { value: "100" } });
    fireEvent.change(screen.getByLabelText("Tip to Ring t2 (ms)"), { target: { value: "200" } });
    fireEvent.change(screen.getByLabelText("Tip to Ring 響鈴形式"), { target: { value: "continuous" } });
    fireEvent.click(screen.getByRole("button", { name: "切換頁面" }));
    const warning = screen.getByRole("alertdialog", { name: "ITS2 超限警示" });
    expect(warning.textContent).toContain("Normal");
    expect(warning.textContent).toContain("Limit：16 mA");
    const table = screen.getByRole("table", { name: "Annex H.2 計算結果" });
    expect((within(table).getAllByRole("row")[2] as HTMLTableRowElement).cells[7].classList.contains("h2-its2-fail")).toBe(true);
    expect((within(table).getAllByRole("row")[2] as HTMLTableRowElement).cells[6].textContent).toBe("0");
    fireEvent.click(screen.getByRole("button", { name: "關閉警示" }));
    fireEvent.click(screen.getByRole("button", { name: "切換頁面" }));
    fireEvent.click(screen.getByRole("button", { name: "切換頁面" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "切換頁面" }));
    fireEvent.change(screen.getByLabelText("Test Run 條件"), { target: { value: "single-fault" } });
    fireEvent.click(screen.getByRole("button", { name: "切換頁面" }));
    const result = within(screen.getByRole("table", { name: "Annex H.2 計算結果" })).getAllByRole("row")[2] as HTMLTableRowElement;
    expect(result.cells[7].classList.contains("h2-its2-fail")).toBe(false);
    expect(result.cells[7].textContent).toBe("18.9");
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("calculates ITS2 separately for each Test Run", () => {
    const project = newProject();
    const firstRows = createInitialH2Rows();
    firstRows[0].h2 = { ...firstRows[0].h2!, vdc: "500", vp: "0", t1Ms: "100", t2Ms: "200", ringing: "continuous" };
    const secondRows = createInitialH2Rows();
    secondRows[0].h2 = { ...secondRows[0].h2!, vdc: "50", vp: "0", t1Ms: "100", t2Ms: "200", ringing: "continuous" };
    project.groupsByTestItem[H2_FAMILY_ID] = [
      { id: uid(), name: "Normal", h2Condition: "normal", sortOrder: 0, rows: firstRows },
      { id: uid(), name: "Normal", h2Condition: "normal", sortOrder: 1, rows: secondRows },
    ];
    render(<Harness initial={project} />);
    fireEvent.click(screen.getByRole("button", { name: "切換頁面" }));
    const rows = within(screen.getByRole("table", { name: "Annex H.2 計算結果" })).getAllByRole("row") as HTMLTableRowElement[];
    expect(rows[2].cells[7].textContent).toContain("FAIL");
    expect(rows[6].cells[7].textContent).toBe("1.89");
    expect(rows[6].cells[7].classList.contains("h2-its2-fail")).toBe(false);
  });
});
