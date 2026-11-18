import type { TestTemplateModule } from "./types";
import { PlugTorqueEditor } from "./plug-torque/PlugTorqueEditor";
import { createPlugTorqueRow } from "./plug-torque/calculations";

// 各章節可在獨立目錄完成後，僅於此處註冊到共用工作區。
export const TEMPLATE_REGISTRY: Record<string, TestTemplateModule> = {
  "family-plug-torque": {
    familyId: "family-plug-torque",
    editor: PlugTorqueEditor,
    createInitialRows: () => [createPlugTorqueRow(1)],
  },
};
