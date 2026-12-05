// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MeasurementGroup } from "../../domain/model";
import { createInitialUlPlugPinRows, removeUlEarthingPinRows } from "./calculations";
import { UlInputContactResults } from "./UlInputContactResults";

function run(id: string, sortOrder: number): MeasurementGroup {
  return { id, name: `Test Run ${sortOrder + 1}`, sortOrder, rows: createInitialUlPlugPinRows() };
}

afterEach(cleanup);

describe("4.7 UL input contacts result table", () => {
  it("matches the four-column, two-level reference header and maps all three pin groups", () => {
    const group = run("first", 0);
    group.eutDescription = "Model A";
    group.rows[0] = { ...group.rows[0], beforeLengthMm: "10", afterLengthMm: "10.5", displacementMm: "stale" };
    group.rows[1] = { ...group.rows[1], beforeLengthMm: "10", afterLengthMm: "11.2" };
    group.rows[2] = { ...group.rows[2], beforeLengthMm: "10", afterLengthMm: "11.25" };
    group.rows[3] = { ...group.rows[3], beforeLengthMm: "10", afterLengthMm: "10.8" };
    render(<UlInputContactResults group={group} groups={[group]} activeItemId="family-input-contact-security" selectedEditions={["2"]} update={vi.fn()} />);
    const table = screen.getByRole("table", { name: "4.7 UL input contacts 計算結果" }) as HTMLTableElement;
    expect(table.hasAttribute("data-result-export")).toBe(true);
    expect(table.querySelectorAll("col")).toHaveLength(4);
    expect(table.tHead?.rows).toHaveLength(2);
    expect(table.tHead?.rows[0].cells[0].rowSpan).toBe(2);
    expect(table.tHead?.rows[0].cells[1].colSpan).toBe(3);
    expect(table.tHead?.rows[0].cells[1].textContent).toBe("Displacement (mm)");
    expect(Array.from(table.tHead!.rows[1].cells, (cell) => cell.textContent)).toEqual(["Blade 1", "Blade 2", "Both Blades andEarthing Pin"]);
    expect(table.tBodies[0].rows).toHaveLength(3);
    expect(Array.from(table.tBodies[0].rows[0].cells, (cell) => cell.textContent)).toEqual([
      "Model A", "0.5", "1.2", "Both Blades: 1.25 / Earthing Pin: 0.8",
    ]);
    expect(Array.from(table.tBodies[0].rows[1].cells, (cell) => cell.textContent)).toEqual([
      "Model A", "-", "-", "Both Blades: - / Earthing Pin: -",
    ]);
  });

  it("shows - for every missing Earthing Pin after linked deletion while keeping Both Blades", () => {
    const group = run("first", 0);
    group.rows[2] = { ...group.rows[2], beforeLengthMm: "10", afterLengthMm: "12" };
    group.rows = removeUlEarthingPinRows(group.rows);
    render(<UlInputContactResults group={group} groups={[group]} activeItemId="family-input-contact-security" selectedEditions={["2"]} update={vi.fn()} />);
    const table = screen.getByRole("table", { name: "4.7 UL input contacts 計算結果" }) as HTMLTableElement;
    expect(table.tBodies[0].rows[0].cells[3].textContent).toBe("Both Blades: 2 / Earthing Pin: -");
    expect(table.tBodies[0].rows[1].cells[3].textContent).toBe("Both Blades: - / Earthing Pin: -");
    expect(table.tBodies[0].rows[2].cells[3].textContent).toBe("Both Blades: - / Earthing Pin: -");
    expect(table.tBodies[0].rows[0].cells[0].textContent).toBe("-");
  });

  it("continues active Test Runs in order without voided runs", () => {
    const later = run("later", 1);
    later.eutDescription = "Model B";
    const first = run("first", 0);
    const voided = { ...run("voided", 2), voidedAt: "2026-12-05T00:00:00.000Z" };
    render(<UlInputContactResults group={later} groups={[later, voided, first]} activeItemId="family-input-contact-security" selectedEditions={["2"]} update={vi.fn()} />);
    const table = screen.getByRole("table", { name: "4.7 UL input contacts 計算結果" }) as HTMLTableElement;
    expect(table.tBodies[0].rows).toHaveLength(6);
    expect(table.tBodies[0].rows[0].cells[0].textContent).toBe("-");
    expect(table.tBodies[0].rows[3].cells[0].textContent).toBe("Model B");
  });
});
