import type { TestItemDefinition } from "./model";

// 架構驗證用示範 catalog。不得視為正式 IEC 62368-1 測項對照。
export const TEST_CATALOG: TestItemDefinition[] = [
  { id: "family-plug-torque", code: "4.7", name: "Plug torque（插頭扭力）", chapter: "4 一般要求", editions: ["2", "3", "4"], sharingMode: "shared_raw_separate_evaluation", groupLabel: "Test Run", isDemo: true },
  { id: "family-blade-securement", code: "4.7", name: "Blade securement", chapter: "4 一般要求", editions: ["2", "3"], sharingMode: "edition_specific", groupLabel: "Sample", isDemo: true },
  { id: "family-temperature-rise", code: "5.4.1.4", name: "Temperature rise（溫升）", chapter: "5 電氣傷害", editions: ["2", "3", "4"], sharingMode: "shared_raw_separate_evaluation", groupLabel: "Temperature Set", isDemo: true },
  { id: "family-ps-fault", code: "6.2.2.2", name: "PS Fault", chapter: "6 電氣引起火災", editions: ["3", "4"], sharingMode: "edition_specific", groupLabel: "Fault Case", isDemo: true },
  { id: "family-annex-q1", code: "Annex Q.1", name: "Limited power source matrix", chapter: "Annex Q", editions: ["2", "3", "4"], sharingMode: "shared_raw_separate_evaluation", groupLabel: "Load Condition", isDemo: true },
  { id: "family-m4-drop", code: "M.4", name: "Drop test instrument import", chapter: "Annex M", editions: ["2", "3", "4"], sharingMode: "shared_method", groupLabel: "Test Run", isDemo: true },
  { id: "family-y43-tensile-elongation", code: "Y.4.3", name: "Tensile strength and elongation tests", chapter: "Annex Y", editions: ["3", "4"], sharingMode: "edition_specific", groupLabel: "資料組", isDemo: true },
];
