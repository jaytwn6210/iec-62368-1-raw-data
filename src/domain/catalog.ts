import type { TestItemDefinition } from "./model";

// 測項名稱與適用版本依使用者提供的正式專案清單整理；本專案仍是示範實作，
// 未完成的測項不得視為已具備 IEC 合規判定規則。
export const TEST_CATALOG: TestItemDefinition[] = [
  { id: "family-plug-torque", code: "4.7", name: "Plug torque（插頭扭力）", chapter: "4 一般要求", editions: ["2", "3", "4"], sharingMode: "shared_raw_separate_evaluation", groupLabel: "Test Run", isDemo: true },
  { id: "family-blade-securement", code: "4.7 UL", name: "Direct plug-in blade securement test (UL ONLY)", chapter: "4.7 (UL only)", editions: ["2", "3", "4"], sharingMode: "shared_method", groupLabel: "Test Run", isDemo: true },
  { id: "family-input-contact-security", code: "4.7 UL", name: "Direct plug-in security of input contacts (UL ONLY)", chapter: "4.7 (UL only)", editions: ["2", "3", "4"], sharingMode: "shared_method", groupLabel: "Test Run", isDemo: true },
  { id: "family-temperature-rise", code: "5.4.1.4", name: "Temperature measurements", chapter: "5 電氣傷害", editions: ["2", "3", "4"], sharingMode: "shared_raw_separate_evaluation", groupLabel: "Test Run", isDemo: true },
  { id: "family-power-source-circuit-classification", code: "6.2.2", name: "Power source circuit classification", chapter: "6.2.2", editions: ["2", "3", "4"], sharingMode: "edition_specific", groupLabel: "Test Run", isDemo: true },
  { id: "family-ps-fault", code: "6.2.2.2", name: "PS Fault", chapter: "6 電氣引起火災", editions: ["3", "4"], sharingMode: "edition_specific", groupLabel: "Fault Case", isDemo: true },
  { id: "family-mechanical-energy-fan-blades", code: "8.5.1", name: "Mechanical energy source classifications (Plastic Fan)", chapter: "8.5.1", editions: ["2", "3", "4"], sharingMode: "shared_method", groupLabel: "Test Run", isDemo: true },
  { id: "family-rack-mounting", code: "8.11", name: "Mounting means for rack mounted equipment", chapter: "8.11", editions: ["2", "3", "4"], sharingMode: "edition_specific", groupLabel: "Test Run", isDemo: true },
  { id: "family-input-test", code: "Annex B.2.5", name: "Input test", chapter: "Annex B.2.5", editions: ["2", "3", "4"], sharingMode: "shared_method", groupLabel: "Test Run", isDemo: true },
  { id: "family-input-test-verification", code: "Annex B.2.5", name: "Input test (驗算)", chapter: "Annex B.2.5", editions: ["2", "3", "4"], sharingMode: "shared_method", groupLabel: "Test Run", isDemo: true },
  { id: "family-tubing-compatibility", code: "Annex G.15", name: "Tubing and fittings compatibility test", chapter: "Annex G.15", editions: ["2", "3", "4"], sharingMode: "edition_specific", groupLabel: "Test Run", isDemo: true },
  { id: "family-tubing-compatibility-modular-lfc", code: "Annex G.15.3.4", name: "Tubing and fittings compatibility test (For modular LFC)", chapter: "Annex G.15.3.4", editions: ["4"], sharingMode: "edition_specific", groupLabel: "Test Run", isDemo: true },
  { id: "family-ringing-signal-method-a-europe", code: "Annex H.2", name: "Criteria for telephone ringing signals - Method A Europe", chapter: "Annex H.2", editions: ["2", "3", "4"], sharingMode: "shared_method", groupLabel: "Test Run", isDemo: true },
  { id: "family-annex-q1", code: "Annex Q.1", name: "Limited power source matrix", chapter: "Annex Q", editions: ["2", "3", "4"], sharingMode: "shared_raw_separate_evaluation", groupLabel: "Load Condition", isDemo: true },
  { id: "family-m4-drop", code: "Annex M.4.4", name: "Drop test of equipment containing a secondary lithium battery", chapter: "Annex M.4.4", editions: ["2", "3", "4"], sharingMode: "shared_method", groupLabel: "Test Run", isDemo: true },
  { id: "family-transformer-construction", code: "--", name: "Transformer Construction", chapter: "章節待確認", editions: ["2", "3", "4"], sharingMode: "shared_method", groupLabel: "Test Run", isDemo: true },
  { id: "family-insulation-requirements-5-4", code: "--", name: "Minimum Clearances/Creepage distance", chapter: "章節待確認", editions: ["2", "3", "4"], sharingMode: "shared_method", groupLabel: "Test Run", isDemo: true },
  { id: "family-atx-formula", code: "--", name: "ATX Formula", chapter: "章節待確認", editions: ["2", "3", "4"], sharingMode: "shared_method", groupLabel: "Test Run", isDemo: true },
];
