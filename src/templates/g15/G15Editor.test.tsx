// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { G15Editor, G15Results } from "./G15Editor";
import type { MeasurementGroup, ProjectState } from "../../domain/model";
import { newProject } from "../../domain/model";

const group: MeasurementGroup = { id: "g15", name: "Test Run 1", sortOrder: 0, rows: [], g15ManufacturerModel: "Model A",
  g15Samples: { before: ["1", "2", "3", "4", "5"], after: ["1", "2", "3", "4", "5"] },
  g15Before: { role: "before", fileName: "before.pdf", byteLength: 20, sha256: "a", importedAt: "2026-01-01", ruleVersion: "v1", tensileStrengthMpa: ["10.000", "10.100", "10.200", "10.300", "10.400"] },
  g15After: { role: "after", fileName: "after.pdf", byteLength: 20, sha256: "b", importedAt: "2026-01-01", ruleVersion: "v1", tensileStrengthMpa: ["8.000", "8.100", "8.200", "8.300", "8.400"] },
};
const props = { group, activeItemId: "family-tubing-compatibility", selectedEditions: ["2", "3", "4"] as ("2" | "3" | "4")[], update: vi.fn() };

describe("G.15 five sample template", () => {
  it("shows only two tensile groups with five sample inputs each", () => {
    const { container } = render(<G15Editor {...props} />);
    expect(container.querySelectorAll(".g15-group")).toHaveLength(2);
    expect(screen.getAllByRole("textbox", { name: /Sample No/ })).toHaveLength(10);
    expect(container.textContent).not.toContain("elongation");
  });
  it("renders the eight column result with five rows and three merged summary cells", () => {
    const { container } = render(<G15Results {...props} groups={[group]} />);
    const table = screen.getByRole("table", { name: "Annex G.15 計算結果" });
    expect(table.querySelectorAll("th")).toHaveLength(8);
    expect(table.querySelectorAll("tbody tr")).toHaveLength(6);
    expect(table.querySelectorAll("td[rowspan='5']")).toHaveLength(4);
    expect(container.textContent).toContain("80");
    expect(container.textContent).not.toContain("elongation");
  });
  it("writes E2 edits to the common G.15 group used by E3/E4", () => {
    const update = vi.fn<(mutator: (project: ProjectState) => ProjectState) => void>();
    const view = render(<G15Editor {...props} activeItemId="family-tubing-compatibility-e2" update={update} />);
    fireEvent.change(view.container.querySelector('input[aria-label="Manufacture / Model"]')!, { target: { value: "Model B" } });
    const project = { ...newProject(), groupsByTestItem: { "family-tubing-compatibility": [group] } };
    const next = update.mock.calls[0][0](project);
    expect(next.groupsByTestItem["family-tubing-compatibility"][0].g15ManufacturerModel).toBe("Model B");
    expect(next.groupsByTestItem["family-tubing-compatibility-e2"]).toBeUndefined();
  });
  it("writes modular LFC edits only to its own Test Run", () => {
    const modular = { ...group, id: "modular", name: "Test Run 1", g15ManufacturerModel: undefined, g15Before: undefined, g15After: undefined };
    const update = vi.fn<(mutator: (project: ProjectState) => ProjectState) => void>();
    const view = render(<G15Editor {...props} group={modular} activeItemId="family-tubing-compatibility-modular-lfc" update={update} />);
    expect(view.container.textContent).toContain("For modular LFC");
    expect(view.container.textContent).toContain("E4");
    fireEvent.change(view.container.querySelector('input[aria-label="Manufacture / Model"]')!, { target: { value: "Modular B" } });
    const project = { ...newProject(), groupsByTestItem: { "family-tubing-compatibility": [group], "family-tubing-compatibility-modular-lfc": [modular] } };
    const next = update.mock.calls[0][0](project);
    expect(next.groupsByTestItem["family-tubing-compatibility-modular-lfc"][0].g15ManufacturerModel).toBe("Modular B");
    expect(next.groupsByTestItem["family-tubing-compatibility"][0].g15ManufacturerModel).toBe("Model A");
  });
});
