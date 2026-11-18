import { describe, expect, it } from "vitest";
import type { MeasurementGroup } from "../../domain/model";
import { plugTorqueWordMapping } from "./word-mapping";

function run(rows: MeasurementGroup["rows"]): MeasurementGroup {
  return { id: "run-1", name: "Test Run 1", eutDescription: "Type A", sortOrder: 0, rows };
}

describe("plug torque Word mapping", () => {
  it("maps EUT position and calculated moment to the supplied table", () => {
    const operations = plugTorqueWordMapping.buildOperations({
      familyId: "family-plug-torque",
      editions: ["2", "3", "4"],
      testRuns: [run([{ id: "row-1", sequence: 1, eutPosition: "Vertical", startPositionCm: "10", endPositionCm: "20" }])],
    });
    expect(operations.find((operation) => operation.fieldKey.endsWith("eutPosition"))).toMatchObject({ target: { kind: "table_cell", tableIndex: 1, rowIndex: 2, columnIndex: 0 }, value: "Vertical" });
    expect(operations.find((operation) => operation.fieldKey.endsWith("calculatedMomentNm"))).toMatchObject({ target: { kind: "table_cell", tableIndex: 1, rowIndex: 2, columnIndex: 2 }, value: "0.175" });
  });

  it("requests row expansion after the four template rows", () => {
    const rows = Array.from({ length: 5 }, (_, index) => ({ id: `row-${index}`, sequence: index + 1, eutPosition: `P${index + 1}`, startPositionCm: "0", endPositionCm: "10" }));
    const operations = plugTorqueWordMapping.buildOperations({ familyId: "family-plug-torque", editions: ["2"], testRuns: [run(rows)] });
    expect(operations.find((operation) => operation.target.kind === "table_cell" && operation.target.rowIndex === 6)?.target).toMatchObject({ expandRows: { templateRowIndex: 5, insertBeforeLastRow: true } });
  });

  it("rejects incomplete data before Word writing", () => {
    expect(() => plugTorqueWordMapping.buildOperations({
      familyId: "family-plug-torque",
      editions: ["2"],
      testRuns: [run([{ id: "row-1", sequence: 1, eutPosition: "", startPositionCm: "10", endPositionCm: "20" }])],
    })).toThrow(/資料不完整/);
  });
});
