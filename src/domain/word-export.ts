import type { Edition, MeasurementGroup } from "./model";

export interface WordExportSettings {
  documentPath?: string;
  documentName?: string;
  selectedAt?: string;
  lastValidatedAt?: string;
}

export type WordFieldTarget =
  | { kind: "content_control"; tag: string }
  | { kind: "bookmark"; name: string }
  | {
      kind: "table_rows";
      tableIndex: number;
      dataStartRowIndex: number;
      minimumDataRows: number;
      requiredDataRows: number;
      templateRowIndex: number;
      footerRowCount: number;
    }
  | {
      kind: "table_cell";
      tableIndex: number;
      rowIndex: number;
      columnIndex: number;
      expandRows?: { templateRowIndex: number; insertBeforeLastRow: true };
    };

export interface WordWriteOperation {
  fieldKey: string;
  target: WordFieldTarget;
  value: string;
  format?: "text" | "number" | "date";
}

export interface WordMappingContext {
  familyId: string;
  editions: Edition[];
  testRuns: MeasurementGroup[];
}

export interface WordFieldMapping {
  familyId: string;
  mappingVersion: string;
  buildOperations: (context: WordMappingContext) => WordWriteOperation[];
}

export interface WordDocumentInfo {
  path: string;
  fileName: string;
  byteLength: number;
  modifiedAt?: string;
}

export interface WordExportRequest {
  documentPath: string;
  familyId: string;
  mappingVersion: string;
  operations: WordWriteOperation[];
}

export interface WordExportResult {
  documentPath: string;
  updatedFields: number;
  completedAt: string;
}

export type WordExportIssueCode =
  | "desktop_required"
  | "document_not_selected"
  | "mapping_not_configured"
  | "no_test_runs"
  | "invalid_document"
  | "document_locked"
  | "write_failed";

export class WordExportIssue extends Error {
  constructor(public readonly code: WordExportIssueCode, message: string) {
    super(message);
    this.name = "WordExportIssue";
  }
}
