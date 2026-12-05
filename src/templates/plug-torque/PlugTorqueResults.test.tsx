// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MeasurementGroup } from "../../domain/model";
import { createInitialPlugTorqueRows } from "./calculations";
import { PlugTorqueResults } from "./PlugTorqueResults";

function run(id: string, sortOrder: number): MeasurementGroup {
  return { id, name: `Test Run ${sortOrder + 1}`, sortOrder, rows: createInitialPlugTorqueRows() };
}

afterEach(cleanup);

describe("4.7 calculation result table", () => {
  it("matches the four-column reference layout and reads values from test data", () => {
    const group = run("first", 0);
    group.rows[0] = { ...group.rows[0], startPositionCm: "10", endPositionCm: "20", calculatedMomentNm: "stale" };
    const view = render(<PlugTorqueResults group={group} groups={[group]} activeItemId="family-plug-torque" selectedEditions={["2"]} update={vi.fn()} />);
    const table = screen.getByRole("table", { name: "4.7 計算結果" }) as HTMLTableElement;
    expect(table.hasAttribute("data-result-export")).toBe(true);
    expect(within(table).getAllByRole("columnheader").map((header) => header.textContent)).toEqual([
      "EUT position", "The force required tobalance the test socket(N)", "The calculated moment(Nm)", "Limited(Nm)",
    ]);
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(5);
    expect((rows[1] as HTMLTableRowElement).cells[0].colSpan).toBe(4);
    expect((rows[1] as HTMLTableRowElement).cells[0].textContent).toBe("--");
    expect(Array.from((rows[2] as HTMLTableRowElement).cells, (cell) => cell.textContent)).toEqual(["輸出朝下", "1.75", "0.18", "0.25"]);
    expect((rows[3] as HTMLTableRowElement).cells[2].textContent).toBe("--");
    expect(view.container.querySelectorAll(".plug-torque-result-table col")).toHaveLength(4);
  });

  it("continues all active Test Runs in order and omits voided runs", () => {
    const later = run("later", 2);
    later.eutDescription = "Model B";
    const first = run("first", 0);
    const voided = { ...run("voided", 1), voidedAt: "2026-12-05T00:00:00.000Z" };
    render(<PlugTorqueResults group={later} groups={[later, voided, first]} activeItemId="family-plug-torque" selectedEditions={["2"]} update={vi.fn()} />);
    const table = screen.getByRole("table", { name: "4.7 計算結果" }) as HTMLTableElement;
    expect(table.tBodies).toHaveLength(2);
    expect(table.tBodies[0].rows[0].textContent).toBe("--");
    expect(table.tBodies[1].rows[0].textContent).toContain("Model B");
    expect(table.textContent).not.toContain("Test Run 2");
  });
});
