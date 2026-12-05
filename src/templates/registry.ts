import type { TestTemplateModule } from "./types";
import { LEGACY_TEST_CATALOG, TEST_CATALOG } from "../domain/catalog";
import { PendingTestEditor } from "./pending/PendingTestEditor";
import { PlugTorqueEditor, UlDirectPlugInEditor } from "./plug-torque/PlugTorqueEditor";
import { PlugTorqueResults } from "./plug-torque/PlugTorqueResults";
import { UlPlugPinResults } from "./plug-torque/UlPlugPinResults";
import { UlInputContactResults } from "./plug-torque/UlInputContactResults";
import { createInitialPlugTorqueRows, createInitialUlPlugPinRows } from "./plug-torque/calculations";
import { PowerSourceCircuitEditor, PowerSourceCircuitResults } from "./power-source-circuit/PowerSourceCircuitEditor";
import { AnnexQ1Results } from "./annex-q1/AnnexQ1Results";
import { createInitialPowerSourceRows } from "./power-source-circuit/calculations";
import { FanBladesEditor, FanBladesResults } from "./fan-blades/FanBladesEditor";
import { createInitialFanBladeRows } from "./fan-blades/calculations";
import { ClearanceEditor } from "./clearance/ClearanceEditor";
import { createInitialClearanceRows } from "./clearance/table-data";
import { AtxFormulaEditor, AtxFormulaResults } from "./atx-formula/AtxFormulaEditor";
import { AnnexM44Editor, AnnexM44Results } from "./annex-m44/AnnexM44Editor";
import { RackMountingEditor, RackMountingResults } from "./rack-mounting/RackMountingEditor";
import { InputTestEditor, InputTestResults } from "./input-test/InputTestEditor";
import { createInitialInputTestRows } from "./input-test/calculations";
import { G15Editor, G15Results } from "./g15/G15Editor";
import { Y43Editor, Y43Results } from "./y43/Y43Editor";
import { TemperatureEditor, TemperatureResults } from "./temperature/TemperatureEditor";
import { AnnexH2Editor, AnnexH2Results } from "./annex-h2/AnnexH2";
import { createInitialH2Rows, H2_FAMILY_ID } from "./annex-h2/calculations";

// 各章節可在獨立目錄完成後，僅於此處註冊到共用工作區。
export const TEMPLATE_REGISTRY: Record<string, TestTemplateModule> = {
  [H2_FAMILY_ID]: {
    familyId: H2_FAMILY_ID,
    editor: AnnexH2Editor,
    resultEditor: AnnexH2Results,
    createInitialRows: createInitialH2Rows,
  },
  "family-temperature-rise": {
    familyId: "family-temperature-rise",
    editor: TemperatureEditor,
    resultEditor: TemperatureResults,
    createInitialRows: () => [],
  },
  "family-rack-mounting": {
    familyId: "family-rack-mounting",
    editor: RackMountingEditor,
    resultEditor: RackMountingResults,
    createInitialRows: () => [],
  },
  ...Object.fromEntries([...TEST_CATALOG, ...LEGACY_TEST_CATALOG].filter((item) => item.templateStatus === "awaiting_design").map((item) => [item.id, {
    familyId: item.id,
    editor: PendingTestEditor,
    createInitialRows: () => [],
  }])),
  "family-input-test-verification": {
    familyId: "family-input-test-verification",
    editor: InputTestEditor,
    resultEditor: InputTestResults,
    createInitialRows: createInitialInputTestRows,
  },
  "family-plug-torque": {
    familyId: "family-plug-torque",
    editor: PlugTorqueEditor,
    resultEditor: PlugTorqueResults,
    createInitialRows: createInitialPlugTorqueRows,
  },
  "family-blade-securement": {
    familyId: "family-blade-securement",
    editor: UlDirectPlugInEditor,
    resultEditor: UlPlugPinResults,
    createInitialRows: createInitialUlPlugPinRows,
  },
  "family-input-contact-security": {
    familyId: "family-input-contact-security",
    editor: UlDirectPlugInEditor,
    resultEditor: UlInputContactResults,
    createInitialRows: () => createInitialUlPlugPinRows().map((row) => ({ ...row, limitMm: undefined, verdict: undefined })),
  },
  "family-power-source-circuit-classification": {
    familyId: "family-power-source-circuit-classification",
    editor: PowerSourceCircuitEditor,
    resultEditor: PowerSourceCircuitResults,
    createInitialRows: createInitialPowerSourceRows,
  },
  "family-annex-q1": {
    familyId: "family-annex-q1",
    editor: PowerSourceCircuitEditor,
    resultEditor: AnnexQ1Results,
    createInitialRows: createInitialPowerSourceRows,
  },
  "family-mechanical-energy-fan-blades": {
    familyId: "family-mechanical-energy-fan-blades",
    editor: FanBladesEditor,
    resultEditor: FanBladesResults,
    createInitialRows: createInitialFanBladeRows,
  },
  "family-insulation-requirements-5-4": {
    familyId: "family-insulation-requirements-5-4",
    editor: ClearanceEditor,
    createInitialRows: createInitialClearanceRows,
  },
  "family-transformer-construction": {
    familyId: "family-transformer-construction",
    editor: ClearanceEditor,
    createInitialRows: createInitialClearanceRows,
  },
  "family-atx-formula": {
    familyId: "family-atx-formula",
    editor: AtxFormulaEditor,
    resultEditor: AtxFormulaResults,
    createInitialRows: () => [],
  },
  "family-m4-drop": {
    familyId: "family-m4-drop",
    editor: AnnexM44Editor,
    resultEditor: AnnexM44Results,
    createInitialRows: () => [],
  },
  "family-y43-tensile-elongation": {
    familyId: "family-y43-tensile-elongation",
    editor: Y43Editor,
    resultEditor: Y43Results,
    createInitialRows: () => [],
  },
  "family-tubing-compatibility": {
    familyId: "family-tubing-compatibility",
    editor: G15Editor,
    resultEditor: G15Results,
    createInitialRows: () => [],
  },
  "family-tubing-compatibility-e2": {
    familyId: "family-tubing-compatibility-e2",
    editor: G15Editor,
    resultEditor: G15Results,
    createInitialRows: () => [],
  },
  "family-tubing-compatibility-modular-lfc": {
    familyId: "family-tubing-compatibility-modular-lfc",
    editor: G15Editor,
    resultEditor: G15Results,
    createInitialRows: () => [],
  },
};
