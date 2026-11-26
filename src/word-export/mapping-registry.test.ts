import { describe, expect, it } from "vitest";
import type { WordMappingContext } from "../domain/word-export";
import { createWordExportRequest } from "./mapping-registry";

const context: WordMappingContext = {
  familyId: "family-without-mapping",
  editions: ["2", "3", "4"],
  testRuns: [{ id: "run-1", name: "Test Run 1", sortOrder: 0, rows: [] }],
};

describe("Word field mapping registry", () => {
  it("requires a shared Word document before export", () => {
    expect(() => createWordExportRequest(undefined, context)).toThrow("尚未指定共用 Word DOCX 檔案");
  });

  it("stops before file writing when a test item has no mapping", () => {
    expect(() => createWordExportRequest("C:\\reports\\result.docx", context)).toThrow("尚未設定 Word 欄位映射");
  });

  it("keeps both UL direct plug-in layouts without a Word mapping", () => {
    for (const familyId of ["family-blade-securement", "family-input-contact-security"]) {
      expect(() => createWordExportRequest("C:\\reports\\result.docx", { ...context, familyId })).toThrow("尚未設定 Word 欄位映射");
    }
  });

  it("requires at least one Test Run", () => {
    expect(() => createWordExportRequest("C:\\reports\\result.docx", { ...context, testRuns: [] })).toThrow("沒有可匯出的 Test Run");
  });
});
