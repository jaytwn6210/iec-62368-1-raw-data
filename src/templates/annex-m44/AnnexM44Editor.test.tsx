// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AnnexM44Editor, AnnexM44Results } from "./AnnexM44Editor";

afterEach(cleanup);

describe("Annex M.4.4 editor", () => {
  it("shows Type without Model and provides one role-specific Excel entry per slot", () => {
    const group = {
      id: "run-1", name: "Test Run 1", m44Manufacturer: "Maker A", m44Type: "Type A", sortOrder: 0, rows: [],
      m44Attachments: [{ id: "file-1", role: "dropped" as const, fileName: "drop.xlsx", byteLength: 1024, sha256: "abc", importedAt: "2026-11-24T00:00:00.000Z" }],
    };
    const view = render(<AnnexM44Editor projectId="project-1" group={group} activeItemId="family-m4-drop" selectedEditions={["2"]} update={vi.fn()} />);
    expect(screen.queryByRole("textbox", { name: "Model" })).toBeNull();
    expect(screen.getByRole("textbox", { name: "Type" })).toBeTruthy();
    expect(screen.getByText("Battery to be Dropped 匯入口")).toBeTruthy();
    expect(screen.getByText("Reference Battery 匯入口")).toBeTruthy();
    const currentTable = screen.getByRole("table", { name: "M. 4.4 表格" });
    const importTitle = screen.getByText("Excel／CSV 資料匯入");
    expect(currentTable.compareDocumentPosition(importTitle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText("M. 4.4 表格", { exact: true })).toBeNull();
    expect(currentTable.textContent).not.toContain("Battery source");
    expect(currentTable.textContent).not.toContain("Manufacturer");
    expect(currentTable.textContent).not.toContain("Type");
    expect(currentTable.textContent).toContain("Open Circuit Voltage, V");
    expect(currentTable.querySelectorAll("tbody td")).toHaveLength(6);
    expect(screen.getAllByRole("button", { name: "匯入 Excel／CSV" })).toHaveLength(1);
    expect(screen.getByText(/拖放 Excel／CSV 至此/)).toBeTruthy();
    expect(screen.getAllByText(/未保存原始檔/).length).toBeGreaterThan(0);
    expect(screen.getByText("drop.xlsx").closest("article")?.classList.contains("is-imported")).toBe(true);
    expect(view.container.querySelectorAll(".m44-upload-slot")).toHaveLength(2);
  });
});

describe("Annex M.4.4 result tables", () => {
  it("shows the current Test Run once and only non-voided Test Runs in the annex summary", () => {
    const current = { id: "run-1", name: "Test Run 1", m44Manufacturer: "Maker A", m44Type: "Type A", sortOrder: 0, rows: [] };
    const second = { id: "run-2", name: "Test Run 2", m44Manufacturer: "Maker B", m44Type: "Type B", sortOrder: 1, rows: [] };
    const voided = { id: "run-3", name: "Test Run 3", m44Manufacturer: "Maker C", sortOrder: 2, rows: [], voidedAt: "2026-11-24T00:00:00.000Z" };
    render(<AnnexM44Results group={current} groups={[current, second, voided]} activeItemId="family-m4-drop" selectedEditions={["2"]} update={vi.fn()} />);
    expect(screen.getByText("ANNEX M. 4.4 表格")).toBeTruthy();
    const summaryTable = screen.getByRole("table", { name: "ANNEX M. 4.4 表格" });
    const headerRows = summaryTable.querySelectorAll<HTMLTableRowElement>("thead tr");
    expect(headerRows[0].cells[0].textContent).toBe("");
    expect(headerRows[1].cells[0].textContent).toBe("Battery source");
    expect(screen.queryByText("M. 4.4 表格", { exact: true })).toBeNull();
    expect(screen.getAllByText("Maker A")).toHaveLength(1);
    expect(screen.getByText("Maker B")).toBeTruthy();
    expect(screen.queryByText("Maker C")).toBeNull();
    expect(screen.getByText("2 筆")).toBeTruthy();
  });
});
