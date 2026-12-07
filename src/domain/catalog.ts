import type { Edition, TestItemDefinition, TestItemRevisionDefinition } from "./model";

const shared = (clause: string, displayName: string, notes = "E2、E3、E4 完全相同"): TestItemRevisionDefinition[] => (["2", "3", "4"] as Edition[]).map((edition) => ({ edition, clause, displayName, notes }));

// 來源為使用者提供的測項清單。未取得規則的項目維持 awaiting_design；僅完成操作與版面的項目使用 layout_ready。
export const TEST_CATALOG: TestItemDefinition[] = [
  {
    id: "family-plug-torque", code: "4.7", name: "Direct plug-in equipment-moment test", chapter: "4.7",
    editions: ["2", "3", "4"], sharingMode: "shared_method", groupLabel: "Test Run", templateStatus: "implemented", isDemo: true,
    revisions: shared("4.7", "Direct plug-in equipment-moment test"),
  },
  {
    id: "family-blade-securement", code: "4.7 UL", name: "Direct plug-in blade securement test (UL ONLY)", chapter: "4.7 (UL only)",
    editions: ["2", "3", "4"], sharingMode: "shared_method", groupLabel: "Test Run", templateStatus: "implemented", isDemo: true,
    revisions: shared("4.7 (UL only)", "Direct plug-in blade securement test (UL ONLY)"),
  },
  {
    id: "family-input-contact-security", code: "4.7 UL", name: "Direct plug-in security of input contacts (UL ONLY)", chapter: "4.7 (UL only)",
    editions: ["2", "3", "4"], sharingMode: "shared_method", groupLabel: "Test Run", templateStatus: "implemented", isDemo: true,
    revisions: shared("4.7 (UL only)", "Direct plug-in security of input contacts (UL ONLY)"),
  },
  {
    id: "family-temperature-rise", code: "5.4.1.4", name: "Temperature measurements", chapter: "5.4.1.4 / 6.3.2 / 9 / Annex",
    editions: ["2", "3", "4"], sharingMode: "shared_raw_separate_evaluation", groupLabel: "Test Run", templateStatus: "implemented", isDemo: true,
    revisions: [
      { edition: "2", clause: "5.4.1.4, 6.3.2, 9, B.2.6, E.1, E.2", displayName: "Temperature measurements", tableVariant: "E2", notes: "表格設計與 E3、E4 相同；與 E3 有一處公式差異" },
      { edition: "3", clause: "5.4.1.4, 6.3.2, 9.3.2, B.2.6, E2, E3", displayName: "Temperature measurements", tableVariant: "E3-E4", notes: "與 E4 設計相同；來源中的 E2、E3 標點待確認", needsReview: true },
      { edition: "4", clause: "5.4.1.4, 6.3.2, 9.3.2, B.2.6, E.3.1, E.3.3", displayName: "Temperature measurements", tableVariant: "E3-E4", notes: "與 E3 設計相同" },
    ],
  },
  {
    id: "family-power-source-circuit-classification", code: "6.2.2", name: "Power source circuit classification", chapter: "6.2.2",
    editions: ["2", "3", "4"], sharingMode: "edition_specific", groupLabel: "Test Run", templateStatus: "layout_ready", isDemo: true,
    revisions: [
      { edition: "2", clause: "6.2.2", displayName: "Power source circuit classification", tableVariant: "E2", notes: "測試方法與 E3、E4 相同；輸出格式不同" },
      { edition: "3", clause: "6.2.2", displayName: "Power source circuit classification", tableVariant: "E3-E4", notes: "測試方法相同；與 E4 使用相同輸出格式" },
      { edition: "4", clause: "6.2.2", displayName: "Power source circuit classification", tableVariant: "E3-E4", notes: "測試方法相同；與 E3 使用相同輸出格式" },
    ],
  },
  {
    id: "family-mechanical-energy-fan-blades", code: "8.5.1", name: "Mechanical energy source classifications (Plastic Fan)", chapter: "8.5.1",
    editions: ["2", "3", "4"], sharingMode: "shared_method", groupLabel: "Test Run", templateStatus: "layout_ready", isDemo: true,
    revisions: shared("8.5.1", "Mechanical energy source classifications (Plastic Fan)", "附件提供表格與示範公式；未取得正式審核規則，不可用於合規判定"),
  },
  {
    id: "family-rack-mounting", code: "8.11", name: "Mounting means for rack mounted equipment", chapter: "8.11",
    editions: ["2", "3", "4"], sharingMode: "shared_raw_separate_evaluation", groupLabel: "Test Run", templateStatus: "implemented", isDemo: true,
    revisions: [
      { edition: "2", clause: "8.11", displayName: "Mounting means for rack mounted equipment", tableVariant: "E2", notes: "E2 表格與 E3、E4 不同" },
      { edition: "3", clause: "8.11", displayName: "Mounting means for rack mounted equipment", tableVariant: "E3-E4", notes: "E3、E4 表格相同" },
      { edition: "4", clause: "8.11", displayName: "Mounting means for rack mounted equipment", tableVariant: "E3-E4", notes: "E3、E4 表格相同" },
    ],
  },
  {
    id: "family-tubing-compatibility", code: "Annex G.15", name: "Tubing and fittings compatibility test", chapter: "Annex G.15",
    editions: ["2", "3", "4"], sharingMode: "shared_method", groupLabel: "Test Run", templateStatus: "layout_ready", isDemo: true,
    revisions: [
      { edition: "2", clause: "Annex G.15.3.3", displayName: "Tubing and fittings compatibility test", tableVariant: "G15-five-tensile", notes: "五筆資料與結果版面共用；正式條款對照待審核" },
      { edition: "3", clause: "Annex G.15.2.3", displayName: "Tubing and fittings compatibility test", tableVariant: "G15-five-tensile", notes: "五筆資料與結果版面共用；正式條款對照待審核" },
      { edition: "4", clause: "Annex G.15.2.3", displayName: "Tubing and fittings compatibility test", tableVariant: "G15-five-tensile", notes: "五筆資料與結果版面共用；正式條款對照待審核" },
    ],
  },
  {
    id: "family-tubing-compatibility-modular-lfc", code: "Annex G.15.3.4", name: "Tubing and fittings compatibility test (For modular LFC)", chapter: "Annex G.15.3.4",
    editions: ["4"], sharingMode: "edition_specific", groupLabel: "Test Run", templateStatus: "layout_ready", isDemo: true,
    revisions: [{ edition: "4", clause: "Annex G.15.3.4", displayName: "Tubing and fittings compatibility test (For modular LFC)", tableVariant: "G15-five-tensile", notes: "僅 E4 適用；沿用 G.15.3.3 示範版面與計算，Test Run 獨立保存，正式條款對照待審核" }],
  },
  {
    id: "family-ringing-signal-method-a-europe", code: "Annex H.2", name: "Telephone", chapter: "Annex H.2",
    editions: ["2", "3", "4"], sharingMode: "shared_method", groupLabel: "Test Run", templateStatus: "layout_ready", isDemo: true,
    revisions: shared("Annex H.2", "Telephone"),
  },
  {
    id: "family-m4-drop", code: "Annex M.4.4", name: "Drop test of equipment containing a secondary lithium battery", chapter: "Annex M.4.4",
    editions: ["2", "3", "4"], sharingMode: "shared_method", groupLabel: "Test Run", templateStatus: "layout_ready", isDemo: true,
    revisions: shared("Annex M.4.4", "Drop test of equipment containing a secondary lithium battery", "欄位版面、Excel 附件與使用者提供的示範公式已建立；Excel 欄位對應待提供"),
  },
  {
    id: "family-annex-q1", code: "Annex Q.1", name: "Limited power source", chapter: "Annex Q.1",
    editions: ["2", "3", "4"], sharingMode: "shared_method", groupLabel: "Test Run", templateStatus: "layout_ready", isDemo: true,
    revisions: (["2", "3", "4"] as Edition[]).map((edition) => ({ edition, clause: "Annex Q.1", displayName: "Limited power source", tableVariant: edition === "2" ? "E2" : "E3-E4", notes: edition === "2" ? "E2 使用獨立輸出表格" : "E3、E4 共用輸出表格" })),
  },
  {
    id: "family-y43-tensile-elongation", code: "Annex Y.4.3", name: "Tensile strength and elongation tests", chapter: "Annex Y.4.3",
    editions: ["3", "4"], sharingMode: "edition_specific", groupLabel: "Test Run", templateStatus: "layout_ready", isDemo: true,
    revisions: (["3", "4"] as Edition[]).map((edition) => ({ edition, clause: "Y.4.3", displayName: "Tensile strength and elongation tests", notes: "PDF 量測與 variation 公式及門檻已提供；報告匯出位置待提供" })),
  },
  {
    id: "family-input-test-verification", code: "Annex B.2.5", name: "Input test (驗算)", chapter: "Annex B.2.5",
    editions: ["2", "3", "4"], sharingMode: "shared_method", groupLabel: "Test Run", templateStatus: "implemented", isDemo: true,
    revisions: shared("Annex B.2.5", "Input test (驗算)"),
  },
  {
    id: "family-transformer-construction", code: "--", name: "Transformer Construction", chapter: "其它",
    editions: ["2", "3", "4"], sharingMode: "shared_method", groupLabel: "Test Run", templateStatus: "layout_ready", isDemo: true,
    revisions: shared("", "Transformer Construction", "來源未提供章節；已套用八欄量測表格與 Word 貼上操作，E2、E3、E4 完全相同").map((revision) => ({ ...revision, needsReview: true })),
  },
  {
    id: "family-insulation-requirements-5-4", code: "--", name: "Minimum Clearances/Creepage distance", chapter: "其它",
    editions: ["2", "3", "4"], sharingMode: "shared_method", groupLabel: "Test Run", templateStatus: "layout_ready", isDemo: true,
    revisions: shared("", "Minimum Clearances/Creepage distance", "來源文字含 5.4.2.2、5.4.2.4、5.4.3；已建立量測表格與 Word 貼上操作，章節及計算規則仍待確認").map((revision) => ({ ...revision, needsReview: true })),
  },
  {
    id: "family-atx-formula", code: "--", name: "ATX Formula", chapter: "其它",
    editions: ["2", "3", "4"], sharingMode: "shared_method", groupLabel: "Test Run", templateStatus: "layout_ready", isDemo: true,
    revisions: shared("", "ATX Formula", "來源未提供章節；固定五路輸出與示範計算，E2、E3、E4 完全相同").map((revision) => ({ ...revision, needsReview: true })),
  },
];

// 僅供舊專案讀取；不再提供於新案件的測項選單。
export const LEGACY_TEST_CATALOG: TestItemDefinition[] = [{
  id: "family-tubing-compatibility-e2", code: "Annex G.15.3.3", name: "Tubing and fittings compatibility test", chapter: "Annex G.15",
  editions: ["2"], sharingMode: "shared_method", groupLabel: "Test Run", templateStatus: "layout_ready", isDemo: true,
  revisions: [{ edition: "2", clause: "Annex G.15.3.3", displayName: "Tubing and fittings compatibility test", tableVariant: "G15-five-tensile", notes: "舊版測項識別碼；資料仍保存於共用 G.15 Test Run" }],
}, {
  id: "family-input-test", code: "Annex B.2.5", name: "Input test", chapter: "Annex B.2.5",
  editions: ["2", "3", "4"], sharingMode: "shared_method", groupLabel: "Test Run", templateStatus: "awaiting_design", isDemo: true,
  revisions: shared("Annex B.2.5", "Input test"),
}];

export function getTestItemDefinition(familyId: string): TestItemDefinition | undefined {
  return [...TEST_CATALOG, ...LEGACY_TEST_CATALOG].find((item) => item.id === familyId);
}

// Keep the old E2 item ID mapped to the shared G.15 Test Run dataset.
export function dataFamilyId(familyId: string): string {
  return familyId === "family-tubing-compatibility-e2" ? "family-tubing-compatibility" : familyId;
}

export function getApplicableRevisions(item: TestItemDefinition, editions: Edition[]): TestItemRevisionDefinition[] {
  return item.revisions.filter((revision) => editions.includes(revision.edition));
}
