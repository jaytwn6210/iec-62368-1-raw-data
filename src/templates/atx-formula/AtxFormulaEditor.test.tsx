// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { deserializeProject, serializeProject } from "../../data/project-store";
import { newProject, uid, type ProjectState } from "../../domain/model";
import { AtxFormulaEditor } from "./AtxFormulaEditor";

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
  it("shows results only after all inputs are valid and saves the snapshot", () => {
    render(<Harness />);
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
