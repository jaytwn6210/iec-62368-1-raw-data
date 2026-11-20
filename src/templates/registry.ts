import type { TestTemplateModule } from "./types";
import { TEST_CATALOG } from "../domain/catalog";
import { PendingTestEditor } from "./pending/PendingTestEditor";
import { PlugTorqueEditor, UlDirectPlugInEditor } from "./plug-torque/PlugTorqueEditor";
import { createInitialPlugTorqueRows, createInitialUlPlugPinRows } from "./plug-torque/calculations";
import { PowerSourceCircuitEditor, PowerSourceCircuitResults } from "./power-source-circuit/PowerSourceCircuitEditor";
import { AnnexQ1Results } from "./annex-q1/AnnexQ1Results";
import { createInitialPowerSourceRows } from "./power-source-circuit/calculations";

// 各章節可在獨立目錄完成後，僅於此處註冊到共用工作區。
export const TEMPLATE_REGISTRY: Record<string, TestTemplateModule> = {
  ...Object.fromEntries(TEST_CATALOG.filter((item) => item.templateStatus === "awaiting_design").map((item) => [item.id, {
    familyId: item.id,
    editor: PendingTestEditor,
    createInitialRows: () => [],
  }])),
  "family-plug-torque": {
    familyId: "family-plug-torque",
    editor: PlugTorqueEditor,
    createInitialRows: createInitialPlugTorqueRows,
  },
  "family-blade-securement": {
    familyId: "family-blade-securement",
    editor: UlDirectPlugInEditor,
    createInitialRows: createInitialUlPlugPinRows,
  },
  "family-input-contact-security": {
    familyId: "family-input-contact-security",
    editor: UlDirectPlugInEditor,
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
};
