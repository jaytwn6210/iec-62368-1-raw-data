import type { TestTemplateModule } from "./types";
import { PlugTorqueEditor } from "./plug-torque/PlugTorqueEditor";
import { createPlugTorqueRow } from "./plug-torque/calculations";
import { TemperatureEditor, TemperatureResults } from "./temperature/TemperatureEditor";

// 各章節可在獨立目錄完成後，僅於此處註冊到共用工作區。
export const TEMPLATE_REGISTRY: Record<string, TestTemplateModule> = {
  "family-temperature-rise": {
    familyId: "family-temperature-rise",
    editor: TemperatureEditor,
    resultEditor: TemperatureResults,
    createInitialRows: () => [],
  },
  "family-plug-torque": {
    familyId: "family-plug-torque",
    editor: PlugTorqueEditor,
    createInitialRows: () => [createPlugTorqueRow(1)],
  },
};
