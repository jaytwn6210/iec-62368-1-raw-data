// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Y43Editor, Y43Results } from "./Y43Editor";
import type { MeasurementGroup } from "../../domain/model";

const makeGroup = (name: string, sortOrder: number): MeasurementGroup => ({
  id: name, name, sortOrder, rows: [], y43ManufacturerModel: name,
  y43Samples: { beforeTensile: ["B1", "B2", "B3"], beforeElongation: ["E1", "E2", "E3"], afterTensile: ["A1", "A2", "A3"], afterElongation: ["F1", "F2", "F3"] },
  y43Before: { role: "before", fileName: "Before age.pdf", byteLength: 1, sha256: "x", importedAt: "2026-01-01", ruleVersion: "v1", tensileStrengthMpa: ["6.400", "6.400", "6.733"], elongationMm: ["390.985", "384.775", "400.983"] },
  y43After: { role: "after", fileName: "After age.pdf", byteLength: 1, sha256: "y", importedAt: "2026-01-01", ruleVersion: "v1", tensileStrengthMpa: ["7.267", "7.000", "7.133"], elongationMm: ["372.423", "368.159", "369.635"] },
});

describe("Y.4.3 result table", () => {
  it("places before and after fields in reading order and marks empty sample inputs", () => {
    const group = makeGroup("Model 1", 0);
    group.y43Samples!.beforeTensile[0] = "";
    const { container } = render(<Y43Editor group={group} activeItemId="family-y43-tensile-elongation" selectedEditions={["3"]} update={vi.fn()} />);
    expect([...container.querySelectorAll(".y43-group")].map((node) => node.classList.contains("y43-group-before"))).toEqual([true, false, true, false]);
    expect(screen.getByRole("textbox", { name: "beforeTensile Sample No. 1" }).className).toContain("is-empty");
    expect(screen.getByRole("textbox", { name: "beforeTensile Sample No. 2" }).className).toContain("is-filled");
  });

  it("appends every Test Run to one table with the supplied values", () => {
    const group1 = makeGroup("Model 1", 0);
    const group2 = makeGroup("Model 2", 1);
    render(<Y43Results group={group1} groups={[group1, group2]} activeItemId="family-y43-tensile-elongation" selectedEditions={["3"]} update={vi.fn()} />);
    const table = screen.getByRole("table", { name: "Y.4.3 計算結果" });
    expect(table.querySelectorAll("tbody")).toHaveLength(2);
    expect(table.querySelectorAll("tbody tr")).toHaveLength(16);
    expect(within(table).getAllByText("6.40")).toHaveLength(4);
    expect(within(table).getAllByText("6.74")).toHaveLength(2);
    expect(within(table).getAllByText("393")).toHaveLength(2);
    expect(within(table).getAllByText("371")).toHaveLength(2);
    expect(within(table).getAllByLabelText("109% PASS")).toHaveLength(2);
    expect(within(table).getAllByLabelText("94% PASS")).toHaveLength(2);
  });

  it("shows prominent FAIL cells below the two limits", () => {
    const group = makeGroup("Low result", 0);
    group.y43Before!.tensileStrengthMpa = ["10.000", "10.000", "10.000"];
    group.y43After!.tensileStrengthMpa = ["7.400", "7.400", "7.400"];
    group.y43Before!.elongationMm = ["100.000", "100.000", "100.000"];
    group.y43After!.elongationMm = ["59.000", "59.000", "59.000"];
    render(<Y43Results group={group} groups={[group]} activeItemId="family-y43-tensile-elongation" selectedEditions={["3"]} update={vi.fn()} />);
    for (const label of ["74% FAIL", "59% FAIL"]) {
      const cell = screen.getByLabelText(label);
      expect(cell.className).toContain("y43-variation-fail");
      expect(within(cell).getByText("FAIL")).toBeTruthy();
    }
  });
});
