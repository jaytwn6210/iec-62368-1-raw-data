// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { deserializeProject, serializeProject } from "../../data/project-store";
import { newProject, uid, type ProjectState } from "../../domain/model";
import { AtxFormulaEditor, AtxFormulaResults } from "./AtxFormulaEditor";
import { calculateAtx, emptyAtxInputs } from "./calculations";

const familyId = "family-atx-formula";
afterEach(cleanup);

function Harness() {
  const [project, setProject] = useState<ProjectState>(() => {
    const state = newProject();
    state.groupsByTestItem[familyId] = [{ id: uid(), name: "Test Run 1", sortOrder: 0, rows: [] }];
    return state;
  });
  return <><AtxFormulaEditor group={project.groupsByTestItem[familyId][0]} activeItemId={familyId} selectedEditions={["2", "3", "4"]} update={setProject} />
    <output data-testid="snapshot">{serializeProject(project)}</output></>;
}

function fillExample() {
  const fields = [
    ["3.3 Vdc 額定電流 (A)", "25"], ["5 Vdc 額定電流 (A)", "25"], ["12 V 額定電流 (A)", "83.34"],
    ["-12 Vdc 額定電流 (A)", "0.3"], ["5 Vsb 額定電流 (A)", "2.5"], ["產品總輸出瓦數 (W)", "1000"],
    ["3.3 Vdc 與 5 Vdc 共用瓦數上限 (W)", "150"],
  ];
  fields.forEach(([name, value]) => fireEvent.change(screen.getByRole("textbox", { name }), { target: { value } }));
}

describe("ATX Formula editor", () => {
  it("shows all Test Runs together without duplicate model fields", () => {
    function ResultsHarness() {
      const [project, setProject] = useState<ProjectState>(() => {
        const state = newProject();
        const inputs = { ...emptyAtxInputs(), current33A: "25", current5A: "25", current12A: "83.34", currentNeg12A: "0.3", current5VsbA: "2.5", totalPowerW: "1000", combinedPowerW: "150" };
        state.groupsByTestItem[familyId] = [
          { id: uid(), name: "Test Run 1", sortOrder: 0, rows: [], atxFormula: { inputs, result: calculateAtx(inputs, "2026-01-01T00:00:00Z") } },
          { id: uid(), name: "Test Run 2", sortOrder: 1, rows: [], atxFormula: { inputs, result: calculateAtx(inputs, "2026-01-01T00:00:00Z") } },
          { id: uid(), name: "Test Run 3", sortOrder: 2, rows: [] },
        ];
        return state;
      });
      const groups = project.groupsByTestItem[familyId];
      return <><AtxFormulaResults group={groups[0]} groups={groups} activeItemId={familyId} selectedEditions={["2"]} update={setProject} />
        <output data-testid="snapshot">{serializeProject(project)}</output></>;
    }
    render(<ResultsHarness />);
    expect(screen.getAllByRole("table", { name: /ATX 輸出配置規格 Test Run/ })).toHaveLength(2);
    expect(screen.queryByRole("textbox", { name: "型號 3" })).toBeNull();
    expect(screen.getByText(/請先在「測試資料」填完 Test Run 3/)).toBeTruthy();
    const resultTable = screen.getByRole("table", { name: "ATX 輸出配置規格 Test Run 1" });
    expect(resultTable.querySelector("tbody tr td")?.textContent).toBe("Load condition A (A)\u00a0");
    expect(screen.queryByRole("textbox", { name: "型號 1" })).toBeNull();
    expect(screen.queryByRole("textbox", { name: "型號 2" })).toBeNull();
    expect(screen.queryByText(/電流可手動調整；圈選儲存格/)).toBeNull();
    const saved = deserializeProject(screen.getByTestId("snapshot").textContent!);
    expect(saved.groupsByTestItem[familyId].map(group => group.name)).toEqual(["Test Run 1", "Test Run 2", "Test Run 3"]);
    expect(screen.getByRole("region", { name: "Test Run 2" })).toBeTruthy();
    for (const name of ["Test Run 1", "Test Run 2", "Test Run 3"]) {
      expect(screen.getByRole("region", { name }).querySelector(".atx-result-model")?.textContent).toBe(`型號：${name}`);
    }
  });

  it("shows results only after all inputs are valid and saves the snapshot", () => {
    render(<Harness />);
    expect(screen.getByRole("heading", { name: "ATX Formula" })).toBeTruthy();
    expect(screen.getByRole("textbox", { name: "型號 1" }).compareDocumentPosition(document.querySelector(".atx-spec-table")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByRole("table", { name: "ATX 輸出配置規格" })).toBeNull();
    fillExample();
    expect(screen.getByRole("table", { name: "ATX 輸出配置規格" })).toBeTruthy();
    const project = deserializeProject(screen.getByTestId("snapshot").textContent!);
    const atx = project.groupsByTestItem[familyId][0].atxFormula!;
    expect(atx.inputs.combinedPowerW).toBe("150");
    expect(atx.result?.conditions[1].totalPowerW).toBe("1000.114");
    fireEvent.change(screen.getByRole("textbox", { name: "5 Vsb 額定電流 (A)" }), { target: { value: "" } });
    expect(screen.queryByRole("table", { name: "ATX 輸出配置規格" })).toBeNull();
  });

  it("copies a selected rectangle in Word-friendly row and column order", () => {
    render(<Harness />);
    fillExample();
    const table = screen.getByRole("table", { name: "ATX 輸出配置規格" });
    const start = table.querySelector<HTMLElement>("[data-atx-row='1'][data-atx-column='1']")!;
    const end = table.querySelector<HTMLElement>("[data-atx-row='2'][data-atx-column='3']")!;
    fireEvent.mouseDown(start);
    fireEvent.mouseEnter(end);
    const data: Record<string, string> = {};
    fireEvent.copy(table, { clipboardData: { setData: (type: string, value: string) => { data[type] = value; } } });
    expect(data["text/plain"]).toBe("25\t13.5\t69.5\r\n7.58\t25\t69.5");
    expect(data["text/html"]).toContain("<table>");
  });

  it("lets users adjust calculated currents and restore a selected formula", () => {
    render(<Harness />);
    fillExample();
    const current = screen.getByRole("textbox", { name: "Condition B 3.3 Vdc 電流 (A)" });
    fireEvent.change(current, { target: { value: "7.5" } });
    let saved = deserializeProject(screen.getByTestId("snapshot").textContent!).groupsByTestItem[familyId][0].atxFormula!;
    expect(saved.currentOverrides?.B?.v33).toBe("7.5");
    expect(saved.result?.conditions[1].combinedPowerW).toBe("149.75");
    expect(saved.result?.conditions[1].totalPowerW).toBe("999.85");
    fireEvent.mouseDown(current.closest("td")!);
    fireEvent.click(screen.getByRole("button", { name: "恢復所選電流的公式" }));
    saved = deserializeProject(screen.getByTestId("snapshot").textContent!).groupsByTestItem[familyId][0].atxFormula!;
    expect(saved.currentOverrides?.B?.v33).toBeUndefined();
    expect(saved.result?.conditions[1].currentsA.v33).toBe("7.58");
  });
});
