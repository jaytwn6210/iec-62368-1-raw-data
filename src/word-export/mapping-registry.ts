import type { WordFieldMapping, WordMappingContext, WordExportRequest } from "../domain/word-export";
import { WordExportIssue } from "../domain/word-export";
import { plugTorqueWordMapping } from "../templates/plug-torque/word-mapping";

// 各測項完成設計後，僅在此註冊自己的 mapping。現階段刻意不放入實際寫入位置。
export const WORD_FIELD_MAPPINGS: Record<string, WordFieldMapping> = {
  [plugTorqueWordMapping.familyId]: plugTorqueWordMapping,
};

export function getWordFieldMapping(familyId: string): WordFieldMapping | undefined {
  return WORD_FIELD_MAPPINGS[familyId];
}

export function createWordExportRequest(documentPath: string | undefined, context: WordMappingContext): WordExportRequest {
  if (!documentPath) {
    throw new WordExportIssue("document_not_selected", "尚未指定共用 Word DOCX 檔案。");
  }
  if (!context.testRuns.length) {
    throw new WordExportIssue("no_test_runs", "目前測試項目沒有可匯出的 Test Run。");
  }
  const mapping = getWordFieldMapping(context.familyId);
  if (!mapping) {
    throw new WordExportIssue("mapping_not_configured", "此測試項目尚未設定 Word 欄位映射，Word 檔案未被修改。");
  }
  const operations = mapping.buildOperations(context);
  if (!operations.length) {
    throw new WordExportIssue("mapping_not_configured", "欄位映射沒有產生任何寫入內容，Word 檔案未被修改。");
  }
  return {
    documentPath,
    familyId: context.familyId,
    mappingVersion: mapping.mappingVersion,
    operations,
  };
}
