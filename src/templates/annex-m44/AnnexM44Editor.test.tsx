// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AnnexM44Editor, AnnexM44Results } from "./AnnexM44Editor";

afterEach(cleanup);

describe("Annex M.4.4 editor", () => {
  it("shows both voltages from the maximum percentage pair and renders the formula as text", () => {
    const group = { id: "new-run", name: "Test Run 1", sortOrder: 0, rows: [], m44Result: {
      ruleVersion: "m44-stable-before-pair-0p1-v7", generatedAt: "test", t0: "00:00:01", t1: "24:00:00", validPairCount: 2,
      initialDroppedV: "10", initialReferenceV: "10", maximumPairDroppedV: "10.50000001", maximumPairReferenceV: "10", maximumPairTime: "2026-01-01T00:00:02", voltageDifferencePercent: "5.0000001", verdict: "FAIL" as const,
      initialDroppedSourceRow: 16, initialReferenceSourceRow: 14, maximumPairDroppedSourceRow: 123, maximumPairReferenceSourceRow: 121,
    } };
    render(<AnnexM44Editor projectId="project-1" group={group} activeItemId="family-m4-drop" selectedEditions={["2"]} update={vi.fn()} />);
    const card = screen.getByRole("region", { name: "M. 4.4 結果欄位" });
    expect([...card.querySelectorAll("output")].map(output => output.textContent)).toEqual(["10", "10", "10.50000001", "10", "5.001", "FAIL"]);
    expect(screen.getByLabelText("Voltage Difference (%) = |V dropped − V reference| / V reference × 100%").textContent).toContain("reference");
    expect(card.querySelector("img")).toBeNull();
    expect(card.textContent).toContain("最大值 Time：2026-01-01 00:00:02");
    expect([...card.querySelectorAll(".m44-source-row")].map(row => row.textContent)).toEqual(["來源檔第 16 行", "來源檔第 14 行", "來源檔第 123 行", "來源檔第 121 行"]);
  });

  it("shows Type without Model and provides one role-specific Excel entry per slot", () => {
    const group = {
      id: "run-1", name: "Test Run 1", m44Manufacturer: "Maker A", m44Type: "Type A", sortOrder: 0, rows: [],
      m44Attachments: [{ id: "file-1", role: "dropped" as const, fileName: "drop.xlsx", byteLength: 1024, sha256: "abc", importedAt: "2026-11-24T00:00:00.000Z" }],
      m44Result: { ruleVersion: "m44-user-supplied-v1", generatedAt: "2026-11-24T00:00:00.000Z", t0: "2026-11-23T00:00:00.000Z", t1: "2026-11-24T00:00:00.000Z", validPairCount: 2, initialDroppedV: "10", initialReferenceV: "11", maximumDifferenceDroppedV: "1", maximumDifferenceReferenceV: "2", voltageDifferencePercent: "50", verdict: "FAIL" as const },
    };
    const view = render(<AnnexM44Editor projectId="project-1" group={group} activeItemId="family-m4-drop" selectedEditions={["2"]} update={vi.fn()} />);
    expect(screen.queryByRole("textbox", { name: "Model" })).toBeNull();
    expect(screen.getByRole("textbox", { name: "Type" })).toBeTruthy();
    expect(screen.getByText("Battery to be Dropped 匯入口")).toBeTruthy();
    expect(screen.getByText("Reference Battery 匯入口")).toBeTruthy();
    const currentCard = screen.getByRole("region", { name: "M. 4.4 結果欄位" });
    const importTitle = screen.getByText("Excel／CSV 資料匯入");
    expect(currentCard.compareDocumentPosition(importTitle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText("M. 4.4 表格", { exact: true })).toBeNull();
    expect(screen.queryByRole("table", { name: "M. 4.4 表格" })).toBeNull();
    expect(currentCard.textContent).toContain("Open Circuit Voltage, V");
    expect(currentCard.textContent).toContain("Initial");
    expect(currentCard.textContent).toContain("Max. difference during 24 h period");
    expect(currentCard.querySelectorAll(".m44-result-field")).toHaveLength(6);
    const outputs = [...currentCard.querySelectorAll("output")];
    expect(outputs.map((output) => output.textContent)).toEqual(["10", "11", "11", "13", "50", "FAIL"]);
    expect(outputs[5].classList.contains("m44-fail")).toBe(true);
    expect(currentCard.querySelectorAll(".m44-source-row")).toHaveLength(4);
    expect(currentCard.textContent).toContain("來源行號：—（重新匯入可取得）");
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
    expect(headerRows[0].cells[0].textContent).toBe("Battery source");
    expect(headerRows[0].cells[0].rowSpan).toBe(2);
    expect(headerRows[0].cells[0].colSpan).toBe(2);
    expect(headerRows[1].cells[0].textContent).toBe("Initial");
    const columnWidths = [...summaryTable.querySelectorAll("col")].map(col => col.style.width);
    const sourceWidths = [1872, 2410, 992, 992, 993, 992, 1239, 1239];
    const totalWidth = sourceWidths.reduce((sum, width) => sum + width, 0);
    expect(columnWidths).toHaveLength(sourceWidths.length);
    columnWidths.forEach((width, index) => {
      expect(width.endsWith("%")).toBe(true);
      expect(parseFloat(width)).toBeCloseTo(sourceWidths[index] / totalWidth * 100, 4);
    });
    expect(screen.queryByText("M. 4.4 表格", { exact: true })).toBeNull();
    expect(screen.getAllByText("Maker A")).toHaveLength(1);
    expect(screen.getByText("Maker B")).toBeTruthy();
    expect(screen.queryByText("Maker C")).toBeNull();
    expect(screen.getByText("2 筆")).toBeTruthy();
  });
});
