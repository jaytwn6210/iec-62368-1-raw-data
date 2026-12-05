import type { WordFieldMapping, WordWriteOperation } from "../../domain/word-export";
import { WordExportIssue } from "../../domain/word-export";
import { calculatePlugTorque, displayPlugTorqueMoment } from "./calculations";

const TABLE_INDEX = 1;
const FIRST_DATA_ROW_INDEX = 2;
const TEMPLATE_DATA_ROW_INDEX = 5;

export const plugTorqueWordMapping: WordFieldMapping = {
  familyId: "family-plug-torque",
  mappingVersion: "1.0.0",
  buildOperations: ({ testRuns }) => {
    const records: Array<{ testRun: (typeof testRuns)[number]; row: (typeof testRuns)[number]["rows"][number]; eutPosition: string; calculatedMomentNm: string }> = [];

    for (const testRun of [...testRuns].sort((left, right) => left.sortOrder - right.sortOrder)) {
      for (const row of [...testRun.rows].sort((left, right) => left.sequence - right.sequence)) {
        const calculation = calculatePlugTorque(row.startPositionCm ?? "", row.endPositionCm ?? "");
        const eutPosition = row.eutPosition?.trim() ?? "";
        if (!eutPosition || !calculation.valid) {
          throw new WordExportIssue(
            "write_failed",
            `${testRun.eutDescription?.trim() || testRun.name} 第 ${row.sequence} 列資料不完整或無效，Word 文件未被修改。`,
          );
        }
        records.push({ testRun, row, eutPosition, calculatedMomentNm: displayPlugTorqueMoment(calculation.calculatedMomentNm) });
      }
    }

    const operations: WordWriteOperation[] = [{
      fieldKey: "plugTorque.tableRows",
      target: {
        kind: "table_rows",
        tableIndex: TABLE_INDEX,
        dataStartRowIndex: FIRST_DATA_ROW_INDEX,
        minimumDataRows: 4,
        requiredDataRows: records.length,
        templateRowIndex: TEMPLATE_DATA_ROW_INDEX,
        footerRowCount: 1,
      },
      value: String(records.length),
      format: "number",
    }];

    records.forEach(({ testRun, row, eutPosition, calculatedMomentNm }, exportRowIndex) => {
        const rowIndex = FIRST_DATA_ROW_INDEX + exportRowIndex;
        const expandRows = rowIndex > TEMPLATE_DATA_ROW_INDEX
          ? { templateRowIndex: TEMPLATE_DATA_ROW_INDEX, insertBeforeLastRow: true as const }
          : undefined;
        operations.push(
          {
            fieldKey: `plugTorque.${testRun.id}.${row.id}.eutPosition`,
            target: { kind: "table_cell", tableIndex: TABLE_INDEX, rowIndex, columnIndex: 0, expandRows },
            value: eutPosition,
            format: "text",
          },
          {
            fieldKey: `plugTorque.${testRun.id}.${row.id}.calculatedMomentNm`,
            target: { kind: "table_cell", tableIndex: TABLE_INDEX, rowIndex, columnIndex: 2, expandRows },
            value: calculatedMomentNm,
            format: "number",
          },
        );
    });

    // 清除未使用的原始範本列，避免既有內容殘留。
    for (let index = records.length; index < 4; index += 1) {
      const rowIndex = FIRST_DATA_ROW_INDEX + index;
      operations.push(
        { fieldKey: `plugTorque.empty.${index}.eutPosition`, target: { kind: "table_cell", tableIndex: TABLE_INDEX, rowIndex, columnIndex: 0 }, value: "", format: "text" },
        { fieldKey: `plugTorque.empty.${index}.calculatedMomentNm`, target: { kind: "table_cell", tableIndex: TABLE_INDEX, rowIndex, columnIndex: 2 }, value: "", format: "number" },
      );
    }
    return operations;
  },
};
