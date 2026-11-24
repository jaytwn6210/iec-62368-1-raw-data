// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AnnexM44Results } from "./AnnexM44Editor";

describe("Annex M.4.4 result tables", () => {
  it("shows the current Test Run once and only non-voided Test Runs in the annex summary", () => {
    const current = { id: "run-1", name: "Test Run 1", m44Model: "Model A", m44Manufacturer: "Maker A", m44Type: "Type A", sortOrder: 0, rows: [] };
    const second = { id: "run-2", name: "Test Run 2", m44Manufacturer: "Maker B", m44Type: "Type B", sortOrder: 1, rows: [] };
    const voided = { id: "run-3", name: "Test Run 3", m44Manufacturer: "Maker C", sortOrder: 2, rows: [], voidedAt: "2026-11-24T00:00:00.000Z" };
    render(<AnnexM44Results group={current} groups={[current, second, voided]} activeItemId="family-m4-drop" selectedEditions={["2"]} update={vi.fn()} />);
    expect(screen.getByText("M. 4.4 表格")).toBeTruthy();
    expect(screen.getByText("ANNEX M. 4.4 表格")).toBeTruthy();
    expect(screen.getAllByText("Maker A")).toHaveLength(2);
    expect(screen.getByText("Maker B")).toBeTruthy();
    expect(screen.queryByText("Maker C")).toBeNull();
    expect(screen.getByText("2 筆")).toBeTruthy();
  });
});
