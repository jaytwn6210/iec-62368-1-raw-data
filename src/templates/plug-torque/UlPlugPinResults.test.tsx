// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MeasurementGroup } from "../../domain/model";
import { createInitialUlPlugPinRows } from "./calculations";
import { UlPlugPinResults } from "./UlPlugPinResults";

function run(id: string, sortOrder: number): MeasurementGroup {
  return { id, name: `Test Run ${sortOrder + 1}`, sortOrder, rows: createInitialUlPlugPinRows() };
}

afterEach(cleanup);

describe("4.7 UL blade securement result table", () => {
  it("maps the five reference columns and three pin groups to B-A displacement", () => {
    const group = run("first", 0);
    group.eutDescription = "Model A";
    group.rows[0] = { ...group.rows[0], beforeLengthMm: "10", afterLengthMm: "10.5", displacementMm: "stale" };
    group.rows[1] = { ...group.rows[1], beforeLengthMm: "10", afterLengthMm: "11.2" };
    group.rows[2] = { ...group.rows[2], beforeLengthMm: "10", afterLengthMm: "12.5" };
    group.rows[3] = { ...group.rows[3], beforeLengthMm: "10", afterLengthMm: "10" };
    group.rows[4] = { ...group.rows[4], beforeLengthMm: "bad", afterLengthMm: "11" };
    group.rows.splice(5, 1);
    render(<UlPlugPinResults group={group} groups={[group]} activeItemId="family-blade-securement" selectedEditions={["2"]} update={vi.fn()} />);
    const table = screen.getByRole("table", { name: "4.7 UL blade securement 計算結果" }) as HTMLTableElement;
    expect(table.hasAttribute("data-result-export")).toBe(true);
    expect(within(table).getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual([
      "Model", "Blade 1", "Blade 2", "Earthing Pin", "Blade 1 and 2",
    ]);
    expect(table.rows).toHaveLength(4);
    expect(Array.from(table.rows[1].cells, (cell) => cell.textContent)).toEqual(["Model A", "0.5", "1.2", "0", "2.5"]);
    expect(Array.from(table.rows[2].cells, (cell) => cell.textContent)).toEqual(["Model A", "--", "--", "--", "--"]);
    expect(Array.from(table.rows[3].cells, (cell) => cell.textContent)).toEqual(["Model A", "--", "--", "--", "--"]);
  });

  it("continues active Test Runs in order and shows -- when Model is empty", () => {
    const later = run("later", 1);
    later.eutDescription = "Model B";
    const first = run("first", 0);
    const voided = { ...run("voided", 2), voidedAt: "2026-12-05T00:00:00.000Z" };
    render(<UlPlugPinResults group={later} groups={[later, voided, first]} activeItemId="family-blade-securement" selectedEditions={["2"]} update={vi.fn()} />);
    const table = screen.getByRole("table", { name: "4.7 UL blade securement 計算結果" }) as HTMLTableElement;
    expect(table.rows).toHaveLength(7);
    expect(table.rows[1].cells[0].textContent).toBe("--");
    expect(table.rows[4].cells[0].textContent).toBe("Model B");
  });

  it("shows -- only for the group whose Earthing Pin row is missing", () => {
    const group = run("first", 0);
    group.rows[7] = { ...group.rows[7], beforeLengthMm: "10", afterLengthMm: "11" };
    group.rows = group.rows.filter((row) => row.sequence !== 4);
    render(<UlPlugPinResults group={group} groups={[group]} activeItemId="family-blade-securement" selectedEditions={["2"]} update={vi.fn()} />);
    const table = screen.getByRole("table", { name: "4.7 UL blade securement 計算結果" }) as HTMLTableElement;
    expect(table.rows[1].cells[3].textContent).toBe("--");
    expect(table.rows[2].cells[3].textContent).toBe("1");
    expect(table.rows[3].cells[3].textContent).toBe("--");
  });
});
