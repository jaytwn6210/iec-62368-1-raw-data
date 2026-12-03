// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { deserializeProject, serializeProject } from "../../data/project-store";
import { newProject, uid, type ProjectState } from "../../domain/model";
import { AnnexH2Editor, AnnexH2Results } from "./AnnexH2";
import { createInitialH2Rows, currentMilliampExact, H2_FAMILY_ID } from "./calculations";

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
  it("keeps three fixed locations, synchronizes the run name, and displays mapped results", () => {
    render(<Harness />);
    const dataTable = screen.getByRole("table", { name: "Annex H.2 測試資料" });
    expect(within(dataTable).getAllByRole("row")).toHaveLength(4);
    fireEvent.change(screen.getByLabelText("Test Run 條件"), { target: { value: "single-fault" } });
    fireEvent.change(screen.getByLabelText("Single-fault 故障說明"), { target: { value: "U7 pin 2 to 1 short" } });
    expect(screen.getByTestId("run-name").textContent).toBe("Single-fault U7 pin 2 to 1 short");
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
    expect(within(table).getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual(["Condition", "IDC (mA)", "IP(mA)", "IPP(mA)", "t1(ms)", "t2(ms)", "ITS1(mA)", "ITS2(mA)"]);
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(5);
    expect(rows[1].textContent).toBe("Single-fault U7 pin 2 to 1 short");
    expect(Array.from((rows[2] as HTMLTableRowElement).cells).map((cell) => cell.textContent)).toEqual(["Tip-Ring", "0.0246913578", "0.5", "2", "1.25", "2.5", "", ""]);
    expect(reopened.groupsByTestItem[H2_FAMILY_ID][0].rows).toHaveLength(3);
    expect(reopened.groupsByTestItem[H2_FAMILY_ID][0].rows[0].h2?.ringing).toBe("intermittent");
  });

  it("leaves blank or invalid inputs without a calculated current", () => {
    expect(currentMilliampExact("")).toBeUndefined();
    expect(currentMilliampExact("12abc")).toBeUndefined();
    expect(currentMilliampExact("-0.0005")).toBe("-0.0001");
  });
});
