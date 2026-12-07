// @vitest-environment jsdom
import { cleanup, fireEvent, render, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { newProject, uid, type Edition, type MeasurementGroup } from "../../domain/model";
import { RackMountingEditor, RackMountingResults } from "./RackMountingEditor";

afterEach(cleanup);

function resultFor(edition: Edition, weight = "100") {
  const group: MeasurementGroup = {
    id: uid(), name: "Test Run 1", sortOrder: 0, rows: [],
    rackMounting: { weightKgE2: weight, weightKgE34: weight, actualAdditionalForceKgE2: "12", actualAdditionalForceKgE34: "14" },
  };
  const view = render(<RackMountingResults group={group} activeItemId="family-rack-mounting" update={vi.fn()} selectedEditions={[edition]} activeEdition={edition} onEditionChange={vi.fn()} />);
  return view.container.querySelector("table")!;
}

describe("8.11 result table", () => {
  it.each([
    ["2", "20", "43.7"],
    ["2", "66", "87.1"],
    ["3", "20", "43.7"],
    ["3", "50", "75.0"],
    ["3", "66", "81.7"],
    ["4", "66", "81.7"],
  ] as [Edition, string, string][])("highlights only the selected E%s force value at %s kg", (edition, weight, selectedValue) => {
    const highlighted = resultFor(edition, weight).querySelectorAll(".rack-result-value.rack-selected-force");
    expect(highlighted).toHaveLength(1);
    expect(highlighted[0].textContent).toBe(selectedValue);
  });

  it("does not highlight a force option before a valid weight is entered", () => {
    expect(resultFor("2", "").querySelectorAll(".rack-selected-force")).toHaveLength(0);
    expect(resultFor("3", "56.").querySelectorAll(".rack-selected-force")).toHaveLength(0);
  });

  it("shows E2 and the shared E3/E4 table together for a three-edition project", () => {
    const group: MeasurementGroup = { id: uid(), name: "Test Run 1", sortOrder: 0, rows: [], rackMounting: { weightKgE2: "100", weightKgE34: "100", actualAdditionalForceKgE2: "", actualAdditionalForceKgE34: "" } };
    const view = render(<RackMountingResults group={group} activeItemId="family-rack-mounting" update={vi.fn()} selectedEditions={["2", "3", "4"]} activeEdition="2" />);
    const tables = view.getAllByRole("table");
    expect(tables).toHaveLength(2);
    expect(tables[0].getAttribute("aria-label")).toContain("E2");
    expect(tables[1].getAttribute("aria-label")).toContain("E3 / E4");
    expect(tables[0].textContent).not.toContain("800 N");
    expect(tables[1].textContent).toContain("800 N");
    expect(view.queryByRole("group", { name: "切換測試版本" })).toBeNull();
  });

  it("matches the revised E2 six-row, four-column table", () => {
    const table = resultFor("2");
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(6);
    expect(table.querySelectorAll("col")).toHaveLength(4);
    expect(rows[0].querySelector("th")?.colSpan).toBe(4);
    expect(rows[1].querySelector("td")?.colSpan).toBe(3);
    expect(rows[2].querySelector("th")?.colSpan).toBe(4);
    expect(rows[3].querySelector("th")?.colSpan).toBe(2);
    expect(rows[3].querySelector("td")?.colSpan).toBe(2);
    expect(rows[4].querySelector("th")?.colSpan).toBe(2);
    expect(rows[5].querySelector("th")?.colSpan).toBe(3);
    expect(rows[5].querySelector("td")?.textContent).toBe("");
    expect(within(table).getByText("Actual additional force applied downwards through the center of gravity for 1 min (kg):")).toBeTruthy();
    expect(rows[3].querySelector("td")?.textContent).toBe("83.7");
    expect(rows[4].querySelector("td")?.textContent).toBe("104.1");
    expect(rows[4].textContent).toContain("50% weight of SRME plus the lesser of SRME weight or 530 N");
    expect(table.textContent).not.toContain("Verdict");
    expect(table.textContent).not.toContain("800 N");
  });

  it.each(["3", "4"] as Edition[])("matches the revised E%s seven-row table and 800 N limit", (edition) => {
    const table = resultFor(edition);
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(7);
    expect(rows[5].querySelector("th")?.colSpan).toBe(2);
    expect(rows[5].querySelector("td")?.colSpan).toBe(2);
    expect(rows[5].querySelector("td")?.textContent).toBe("81.7");
    expect(rows[6].querySelector("th")?.colSpan).toBe(3);
    expect(rows[6].querySelector("td")?.textContent).toBe("");
    expect(rows[2].textContent).toContain("but not more than 800 N");
    expect(rows[4].querySelector("td")?.textContent).toBe("104.1");
    expect(table.textContent).not.toContain("Verdict");
  });

  it("leaves calculated values blank when no equipment weight is entered", () => {
    const rows = within(resultFor("2", "")).getAllByRole("row");
    expect(rows[1].querySelector("td")?.textContent).toBe("");
    expect(rows[3].querySelector("td")?.textContent).toBe("");
    expect(rows[4].querySelector("td")?.textContent).toBe("");
  });

  it.each(["2", "3", "4"] as Edition[])("shows E%s equipment weight exactly as entered", (edition) => {
    const rows = within(resultFor(edition, "56.200")).getAllByRole("row");
    expect(rows[1].querySelector("td")?.textContent).toBe("56.200");
    expect(rows[3].querySelector("td")?.textContent).toBe("61.8");
    const incompleteRows = within(resultFor(edition, "56.")).getAllByRole("row");
    expect(incompleteRows[1].querySelector("td")?.textContent).toBe("56.");
    expect(incompleteRows[3].querySelector("td")?.textContent).toBe("");
  });

  it("appends each active TEST RUN as another row block in the same four-column table", () => {
    const first: MeasurementGroup = { id: uid(), name: "Test Run 1", sortOrder: 0, rows: [], rackMounting: { weightKgE2: "100", weightKgE34: "100", actualAdditionalForceKgE2: "", actualAdditionalForceKgE34: "" } };
    const second: MeasurementGroup = { id: uid(), name: "Test Run 2", sortOrder: 1, rows: [], rackMounting: { weightKgE2: "50.00", weightKgE34: "50.00", actualAdditionalForceKgE2: "", actualAdditionalForceKgE34: "" } };
    const third: MeasurementGroup = { id: uid(), name: "Test Run 3", sortOrder: 2, rows: [] };
    const editor = (groups: MeasurementGroup[], edition: Edition = "2") => <RackMountingResults group={first} groups={groups} activeItemId="family-rack-mounting" update={vi.fn()} selectedEditions={[edition]} activeEdition={edition} onEditionChange={vi.fn()} />;
    const view = render(editor([first, second]));
    let table = view.getByRole("table");
    let rows = within(table).getAllByRole("row");
    expect(table.querySelectorAll("col")).toHaveLength(4);
    expect(rows).toHaveLength(11);
    expect(rows[0].textContent).toBe("Downward force test");
    expect(rows[1].querySelector("td")?.textContent).toBe("100");
    expect(rows[6].querySelector("td")?.textContent).toBe("50.00");
    expect(rows[4].querySelector("td")?.textContent).toBe("104.1");
    expect(rows[9].querySelector("td")?.textContent).toBe("75.0");
    expect(rows[6].getAttribute("aria-label")).toContain("Test Run 2");

    view.rerender(editor([first, second, third]));
    rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(16);
    expect(rows[11].querySelector("td")?.textContent).toBe("");
    expect(rows[13].querySelector("td")?.textContent).toBe("");

    view.rerender(editor([third, { ...second, voidedAt: "2026-01-01" }, first], "3"));
    table = view.getByRole("table");
    rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(13);
    expect(rows[1].querySelector("td")?.textContent).toBe("100");
    expect(rows[7].querySelector("td")?.textContent).toBe("");
    expect(rows[5].querySelector("td")?.textContent).toBe("81.7");
    expect(rows[11].querySelector("td")?.textContent).toBe("81.7");
    expect(table.querySelector('[aria-label^="Test Run 2"]')).toBeNull();
  });
});

describe("8.11 test data fields", () => {
  function dataFor(edition: Edition, weight = "100") {
    const group: MeasurementGroup = {
      id: uid(), name: "Test Run 1", sortOrder: 0, rows: [],
      rackMounting: { weightKgE2: weight, weightKgE34: weight, actualAdditionalForceKgE2: "", actualAdditionalForceKgE34: "" },
    };
    return render(<RackMountingEditor group={group} activeItemId="family-rack-mounting" update={vi.fn()} selectedEditions={["2", "3", "4"]} activeEdition={edition} onEditionChange={vi.fn()} />).container;
  }

  it("shows E2's two calculated options, larger selection, and suggested force", () => {
    const container = dataFor("2");
    const values = Array.from(container.querySelectorAll("output"), (output) => output.textContent);
    expect(values).toEqual(["83.7 kg", "104.1 kg", "104.1 kg", "105 kg"]);
    expect(container.textContent).not.toContain("第3選項");
    expect(container.querySelector('input[aria-label="Actual additional force (kg)"]')).toBeNull();
    expect(container.querySelector(".rack-options-grid [data-selected='true']")?.textContent).toContain("第2選項");
    expect(container.querySelectorAll(".rack-options-grid [data-selected='true']")).toHaveLength(1);
    expect(container.querySelector(".rack-formula-reference")?.textContent).toBe("Formula: 330 N = 33.7 kg; 530 N = 54.1 kg");
    expect(container.querySelector(".rack-criteria")?.textContent).toContain("E2：滑軌額外施力 = max(0.5 × W + 33.7 kg，0.5 × W + min(W，54.1 kg))");
  });

  it.each(["3", "4"] as Edition[])("shows E%s's 800 N cap on the test data page", (edition) => {
    const container = dataFor(edition);
    const values = Array.from(container.querySelectorAll("output"), (output) => output.textContent);
    expect(values).toEqual(["83.7 kg", "104.1 kg", "81.7 kg", "81.7 kg", "82 kg"]);
    expect(container.querySelector<HTMLInputElement>('input[aria-label="Weight of equipment (kg)"]')?.readOnly).toBe(false);
    expect(container.querySelector(".rack-formula-reference")?.textContent).toBe("Formula: 330 N = 33.7 kg; 530 N = 54.1 kg; 800 N = 81.7 kg");
    expect(container.textContent).toContain("任一版本修改，E2／E3／E4 同步更新");
    expect(container.querySelector(".rack-options-grid [data-selected='true']")?.textContent).toContain("第3選項");
    expect(container.querySelector(".rack-criteria")?.textContent).toContain("E3／E4：建議額外施力 = min(max(0.5 × W + 33.7 kg，0.5 × W + min(W，54.1 kg))，81.7 kg)");
  });

  it("keeps calculated fields blank until weight is valid", () => {
    const container = dataFor("2", "invalid");
    expect(Array.from(container.querySelectorAll("output"), (output) => output.textContent)).toEqual(["—", "—", "—", "—"]);
    expect(container.querySelector(".rack-options-grid [data-selected='true']")).toBeNull();
  });

  it("makes version switching explicit and activates the selected edition", () => {
    const onEditionChange = vi.fn();
    const group: MeasurementGroup = {
      id: uid(), name: "Test Run 1", sortOrder: 0, rows: [],
      rackMounting: { weightKgE2: "100", weightKgE34: "100", actualAdditionalForceKgE2: "", actualAdditionalForceKgE34: "" },
    };
    const view = render(<RackMountingEditor group={group} activeItemId="family-rack-mounting" update={vi.fn()} selectedEditions={["2", "3", "4"]} activeEdition="2" onEditionChange={onEditionChange} />);
    expect(view.getByText("點選切換版本")).toBeTruthy();
    expect(view.getByRole("group", { name: "切換測試版本" })).toBeTruthy();
    expect(view.getByRole("button", { name: "切換至 E2" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(view.getByRole("button", { name: "切換至 E3" }));
    expect(onEditionChange).toHaveBeenCalledWith("3");
  });

  it("updates the weight shown in E2 and E4 after editing E3", () => {
    let project = newProject();
    project.selectedEditions = ["2", "3", "4"];
    const group: MeasurementGroup = {
      id: uid(), name: "Test Run 1", sortOrder: 0, rows: [],
      rackMounting: { weightKgE2: "100", weightKgE34: "100", actualAdditionalForceKgE2: "", actualAdditionalForceKgE34: "" },
    };
    project.groupsByTestItem["family-rack-mounting"] = [group];
    let view: ReturnType<typeof render>;
    const editor = (edition: Edition) => <RackMountingEditor
      group={project.groupsByTestItem["family-rack-mounting"][0]}
      activeItemId="family-rack-mounting" selectedEditions={project.selectedEditions}
      activeEdition={edition} onEditionChange={vi.fn()}
      update={(fn) => { project = fn(project); view.rerender(editor(edition)); }}
    />;
    view = render(editor("3"));
    fireEvent.change(within(view.container).getByRole("textbox", { name: "Weight of equipment (kg)" }), { target: { value: "80" } });
    expect(project.groupsByTestItem["family-rack-mounting"][0].rackMounting).toMatchObject({ weightKgE2: "80", weightKgE34: "80" });
    view.rerender(editor("2"));
    expect(within(view.container).getByRole("textbox", { name: "Weight of equipment (kg)" }).getAttribute("value")).toBe("80");
    view.rerender(editor("4"));
    expect(within(view.container).getByRole("textbox", { name: "Weight of equipment (kg)" }).getAttribute("value")).toBe("80");
  });
});
