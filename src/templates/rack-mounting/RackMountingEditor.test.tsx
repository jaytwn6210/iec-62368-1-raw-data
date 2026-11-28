// @vitest-environment jsdom
import { cleanup, fireEvent, render, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { newProject, uid, type Edition, type MeasurementGroup } from "../../domain/model";
import { RackMountingEditor, RackMountingResults } from "./RackMountingEditor";

afterEach(cleanup);

function resultFor(edition: Edition) {
  const group: MeasurementGroup = {
    id: uid(), name: "Test Run 1", sortOrder: 0, rows: [],
    rackMounting: { weightKgE2: "100", weightKgE34: "100", actualAdditionalForceKgE2: "12", actualAdditionalForceKgE34: "14" },
  };
  const view = render(<RackMountingResults group={group} activeItemId="family-rack-mounting" update={vi.fn()} selectedEditions={["2", "3", "4"]} activeEdition={edition} onEditionChange={vi.fn()} />);
  return view.container.querySelector("table")!;
}

describe("8.11 result table", () => {
  it("keeps the supplied merges and E2 content without an 800 N cap", () => {
    const table = resultFor("2");
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(4);
    expect(rows[0].querySelector("th")?.colSpan).toBe(4);
    expect(rows[1].querySelector("td")?.colSpan).toBe(2);
    expect(rows[1].querySelectorAll("th")[1].rowSpan).toBe(2);
    expect(rows[3].querySelector("th")?.colSpan).toBe(2);
    expect(rows[3].querySelectorAll("td")).toHaveLength(2);
    expect(within(table).getByText("Actual additional force applied downwards through the center of gravity for 1 min (kg):")).toBeTruthy();
    expect(table.textContent).toContain("83.7 kg");
    expect(table.textContent).toContain("104.1 kg");
    expect(rows[3].querySelectorAll("td")[0].textContent).toBe("");
    expect(rows[3].querySelectorAll("td")[1].textContent).toBe("");
    expect(table.textContent).toContain("50% weight of SRME plus the lesser of SRME weight or 530 N");
    expect(table.textContent).not.toContain("800N");
  });

  it("shows E3/E4's 800 N line and capped suggested force", () => {
    const table = resultFor("3");
    expect(table.textContent).toContain("800N");
    expect(table.textContent).toContain("81.7 kg");
    expect(within(table).getAllByRole("row")[3].querySelectorAll("td")[1].textContent).toBe("-");
    expect(table.textContent).toContain("104.1 kg");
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
