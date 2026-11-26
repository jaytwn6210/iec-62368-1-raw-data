// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Y43Results } from "./Y43Editor";
import type { MeasurementGroup } from "../../domain/model";

const makeGroup = (name: string, sortOrder: number): MeasurementGroup => ({
  id: name, name, sortOrder, rows: [], y43ManufacturerModel: name,
  y43Samples: { beforeTensile: ["B1", "B2", "B3"], beforeElongation: ["E1", "E2", "E3"], afterTensile: ["A1", "A2", "A3"], afterElongation: ["F1", "F2", "F3"] },
  y43Before: { role: "before", fileName: "Before age.pdf", byteLength: 1, sha256: "x", importedAt: "2026-01-01", ruleVersion: "v1", tensileStrengthMpa: ["6.400", "6.400", "6.733"], elongationMm: ["390.985", "384.775", "400.983"] },
  y43After: { role: "after", fileName: "After age.pdf", byteLength: 1, sha256: "y", importedAt: "2026-01-01", ruleVersion: "v1", tensileStrengthMpa: ["7.267", "7.000", "7.133"], elongationMm: ["372.423", "368.159", "369.635"] },
});

describe("Y.4.3 result table", () => {
  it("appends every Test Run to one table with the supplied values", () => {
    const group1 = makeGroup("Model 1", 0);
    const group2 = makeGroup("Model 2", 1);
    render(<Y43Results group={group1} groups={[group1, group2]} activeItemId="family-y43-tensile-elongation" selectedEditions={["3"]} update={vi.fn()} />);
    const table = screen.getByRole("table", { name: "Y.4.3 計算結果" });
    expect(table.querySelectorAll("tbody")).toHaveLength(2);
    expect(table.querySelectorAll("tbody tr")).toHaveLength(16);
    expect(within(table).getAllByText("6.400")).toHaveLength(4);
    expect(within(table).getAllByText("392.248")).toHaveLength(2);
    expect(within(table).getAllByText("370.072")).toHaveLength(2);
  });
});
