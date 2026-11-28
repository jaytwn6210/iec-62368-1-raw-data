// @vitest-environment jsdom
import { cleanup, render, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { uid, type Edition, type MeasurementGroup } from "../../domain/model";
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
    expect(rows[1].querySelectorAll("th")[1].rowSpan).toBe(3);
    expect(within(table).getByText("建議額外施力:")).toBeTruthy();
    expect(table.textContent).toContain("83.7 kg");
    expect(table.textContent).toContain("104.1 kg");
    expect(table.textContent).toContain("105 kg");
    expect(table.textContent).toContain("50% weight of SRME plus the lesser of SRME weight or 530 N");
    expect(table.textContent).not.toContain("800N");
    expect(table.textContent).not.toContain("Actual additional force");
  });

  it("shows E3/E4's 800 N line and capped suggested force", () => {
    const table = resultFor("3");
    expect(table.textContent).toContain("800N");
    expect(table.textContent).toContain("81.7 kg");
    expect(table.textContent).toContain("-18 kg");
    expect(table.textContent).not.toContain("Actual additional force");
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
    expect(container.querySelector('input[aria-label="Actual additional force (Kg)"]')).toBeNull();
    expect(container.querySelector(".rack-options-grid [data-selected='true']")?.textContent).toContain("第2選項");
    expect(container.querySelectorAll(".rack-options-grid [data-selected='true']")).toHaveLength(1);
    expect(container.querySelector(".rack-formula-reference")?.textContent).toBe("Formula: 330 N = 33.7 Kg; 530 N = 54.1 Kg");
    expect(container.querySelector(".rack-criteria")?.textContent).toContain("E2：滑軌額外施力 = max(0.5 × W + 33.7 kg，0.5 × W + min(W，54.1 kg))");
  });

  it.each(["3", "4"] as Edition[])("shows E%s's 800 N cap on the test data page", (edition) => {
    const container = dataFor(edition);
    const values = Array.from(container.querySelectorAll("output"), (output) => output.textContent);
    expect(values).toEqual(["83.7 kg", "54.1 kg", "81.7 kg", "81.7 kg", "-18 kg"]);
    expect(container.querySelector<HTMLInputElement>('input[aria-label="Weight of equipment (Kg)"]')?.readOnly).toBe(true);
    expect(container.querySelector(".rack-options-grid [data-selected='true']")?.textContent).toContain("第3選項");
    expect(container.querySelector(".rack-criteria")?.textContent).toContain("E3／E4：選定值 = min(max(");
  });

  it("keeps calculated fields blank until weight is valid", () => {
    const container = dataFor("2", "invalid");
    expect(Array.from(container.querySelectorAll("output"), (output) => output.textContent)).toEqual(["—", "—", "—", "—"]);
    expect(container.querySelector(".rack-options-grid [data-selected='true']")).toBeNull();
  });
});
