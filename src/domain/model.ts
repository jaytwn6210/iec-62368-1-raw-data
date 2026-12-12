export type Edition = "2" | "3" | "4";
export type SharingMode = "shared_method" | "shared_raw_separate_evaluation" | "edition_specific";
export type TemplateStatus = "implemented" | "layout_ready" | "awaiting_design";

export type AtxRail = "v33" | "v5" | "v12" | "vNeg12" | "v5Vsb";
export type AtxConditionId = "A" | "B" | "C";
export type AtxCurrentOverrides = Partial<Record<AtxConditionId, Partial<Record<AtxRail, string>>>>;

export interface AtxFormulaInputs {
  current33A: string;
  current5A: string;
  current12A: string;
  currentNeg12A: string;
  current5VsbA: string;
  totalPowerW: string;
  combinedPowerW: string;
}

export interface AtxConditionResult {
  id: "A" | "B" | "C";
  primaryRail: AtxRail;
  currentsA: Record<AtxRail, string>;
  exactCurrentsA: Record<AtxRail, string>;
  combinedPowerW: string;
  totalPowerW: string;
  warnings: string[];
}

export interface AtxFormulaResult {
  ruleVersion: string;
  inputSnapshot: AtxFormulaInputs;
  currentOverrides?: AtxCurrentOverrides;
  generatedAt: string;
  conditions: AtxConditionResult[];
}

export interface AtxFormulaData {
  inputs: AtxFormulaInputs;
  currentOverrides?: AtxCurrentOverrides;
  result?: AtxFormulaResult;
}

export interface TestItemRevisionDefinition {
  edition: Edition;
  clause: string;
  displayName: string;
  notes?: string;
  tableVariant?: string;
  needsReview?: boolean;
}

export interface TestItemDefinition {
  id: string;
  code: string;
  name: string;
  chapter: string;
  editions: Edition[];
  sharingMode: SharingMode;
  groupLabel: string;
  revisions: TestItemRevisionDefinition[];
  templateStatus: TemplateStatus;
  isDemo: true;
}

export interface MeasurementRow {
  id: string;
  sequence: number;
  h2?: H2RowData;
  inputTest?: InputTestRowData;
  fanOperatingCondition?: string;
  fanMassG?: string;
  fanRadiusMm?: string;
  fanMassInherited?: boolean;
  fanRadiusInherited?: boolean;
  fanSpeedRpm?: string;
  fanCalculationVersion?: string;
  fanKExact?: string;
  fanScore1Exact?: string;
  fanScore2Exact?: string;
  fanMsClassification?: "MS1" | "MS2" | "MS3";
  clearanceLocation?: string;
  clearanceUpV?: string;
  clearanceUrmsV?: string;
  clearanceFrequencyKhz?: string;
  clearanceRequiredClMm?: string;
  clearanceClMm?: string;
  clearanceRequiredCrMm?: string;
  clearanceCrMm?: string;
  eutPosition?: string;
  weightN?: string;
  startPositionCm?: string;
  endPositionCm?: string;
  displacementM?: string;
  calculatedMomentNm?: string;
  limitNm?: string;
  plugPin?: string;
  plugPinGroup?: 1 | 2 | 3;
  beforeLengthMm?: string;
  afterLengthMm?: string;
  displacementMm?: string;
  limitMm?: string;
  verdict?: "PASS" | "FAIL";
  voltsV?: string;
  loadA?: string;
  apparentPowerVa?: string;
  q1E2CurrentLimitA?: string;
  q1E2PowerLimitVa?: string;
  q1E34TimeS?: string;
  q1E34CurrentLimitA?: string;
  q1E34PowerLimitVa?: string;
  torqueNm?: string;
  note?: string;
}

export interface PowerSourceTable {
  id: string;
  source: string;
  description: string;
  descriptionEdited?: boolean;
  rows: MeasurementRow[];
  rowTemplateV2?: true;
  q1ResultHidden?: boolean;
  q1E2ResultHidden?: boolean;
  q1E34ResultHidden?: boolean;
  q1E2CurrentLimitA?: string;
  q1E2PowerLimitVa?: string;
  q1E34TimeS?: string;
  q1E34CurrentLimitA?: string;
  q1E34PowerLimitVa?: string;
}

export interface MeasurementGroup {
  id: string;
  name: string;
  h2Condition?: "normal" | "single-fault";
  h2FaultDescription?: string;
  inputTestSettings?: InputTestSettings;
  m44Model?: string;
  m44Manufacturer?: string;
  m44Type?: string;
  m44Attachments?: M44AttachmentReference[];
  m44Result?: M44Result;
  y43ManufacturerModel?: string;
  y43Samples?: Record<Y43SampleGroup, [string, string, string]>;
  y43Before?: Y43PdfExtraction;
  y43After?: Y43PdfExtraction;
  g15ManufacturerModel?: string;
  g15Samples?: { before: [string, string, string, string, string]; after: [string, string, string, string, string] };
  g15Before?: G15PdfExtraction;
  g15After?: G15PdfExtraction;
  atxFormula?: AtxFormulaData;
  rackMounting?: RackMountingData;
  fanManufacturer?: string;
  eutDescription?: string;
  description?: string;
  sortOrder: number;
  rows: MeasurementRow[];
  powerSourceTables?: PowerSourceTable[];
  temperature?: TemperatureData;
  voidedAt?: string;
  voidedBy?: string;
  voidReason?: string;
}

export interface H2RowData {
  location: "tip-ring" | "tip-earth" | "ring-earth";
  vdc: string;
  vp: string;
  vpp: string;
  t1Ms: string;
  t2Ms: string;
  ringing: "" | "intermittent" | "continuous";
}

export interface InputTestSettings {
  inputCategory?: "other" | "atx";
  atxTemplateInitialized?: boolean;
  atxTemplateVersion?: 2;
  mode: "ac" | "dc";
  atxRatedInputCurrentA?: string;
  atxFrequencyHz?: string;
  atxRatedOutputW?: string;
  considerFuse: boolean;
  commonFuseNo: string;
  fuseDefaultsInitialized?: true;
}

export interface InputTestRowData {
  uV: string;
  iA: string;
  iRatedA: string;
  pAcW: string;
  pDcOverrideW?: string;
  ratedOutputW: string;
  hz: string;
  pRatedW?: string;
  fuseNoOverride?: string;
  iFuseOverrideA?: string;
  conditionStatus: string;
  result?: InputTestResult;
}

export interface InputTestResult {
  ruleVersion: "annex-b25-verification-demo-v1" | "annex-b25-verification-demo-v2" | "annex-b25-verification-demo-v3" | "annex-b25-verification-demo-v4";
  generatedAt: string;
  inputSnapshot: {
    mode: "ac" | "dc";
    uV: string;
    iA: string;
    iRatedA: string;
    currentColumnMode?: "formatted" | "raw";
    pAcW: string;
    pDcOverrideW?: string;
    ratedOutputW: string;
  };
  vaExact: string;
  effectivePowerW: string;
  powerShiftDisplay?: string;
  powerShiftEquivalentW?: string;
  shiftVaVerdict?: "PASS" | "FAIL";
  currentVerdict?: "PASS" | "FAIL";
  currentDisplay?: string;
  currentEquivalentA?: string;
  vaPowerVerdict?: "PASS" | "FAIL";
  powerRatedVerdict?: "PASS" | "FAIL";
}

export interface RackMountingResult {
  ruleVersion: "rack-811-e2-v1" | "rack-811-e2-v2" | "rack-811-e34-v1" | "rack-811-e34-v2";
  inputSnapshot: { weightKg: string; actualAdditionalForceKg: string };
  generatedAt: string;
  option1Kg: string;
  option2Kg: string;
  selectedOption?: 1 | 2 | 3;
  selectedKg: string;
  suggestedAdditionalForceKg: string;
}

export interface RackMountingData {
  weightKgE2: string;
  weightKgE34: string;
  actualAdditionalForceKgE2: string;
  actualAdditionalForceKgE34: string;
  resultE2?: RackMountingResult;
  resultE34?: RackMountingResult;
}

export type Y43SampleGroup = "beforeTensile" | "beforeElongation" | "afterTensile" | "afterElongation";

export interface Y43PdfExtraction {
  role: "before" | "after";
  fileName: string;
  byteLength: number;
  sha256: string;
  importedAt: string;
  ruleVersion: string;
  tensileStrengthMpa: [string, string, string];
  elongationMm: [string, string, string];
}

export interface G15PdfExtraction {
  role: "before" | "after";
  fileName: string;
  byteLength: number;
  sha256: string;
  importedAt: string;
  ruleVersion: string;
  tensileStrengthMpa: [string, string, string, string, string];
}

export interface M44AttachmentReference {
  id: string;
  role?: "dropped" | "reference";
  fileName: string;
  byteLength: number;
  sha256: string;
  importedAt: string;
}

export interface M44Result {
  ruleVersion: string;
  generatedAt: string;
  t0: string;
  t1: string;
  validPairCount: number;
  initialDroppedV: string;
  initialReferenceV: string;
  maximumDifferenceDroppedV?: string;
  maximumDifferenceReferenceV?: string;
  maximumPairDroppedV?: string;
  maximumPairReferenceV?: string;
  maximumPairTotalTime?: string;
  maximumPairTime?: string;
  initialDroppedSourceRow?: number;
  initialReferenceSourceRow?: number;
  maximumPairDroppedSourceRow?: number;
  maximumPairReferenceSourceRow?: number;
  voltageDifferencePercent: string;
  verdict: "PASS" | "FAIL";
}

export function duplicateMeasurementGroup(group: MeasurementGroup, name: string, sortOrder: number): MeasurementGroup {
  return {
    ...structuredClone(group),
    id: uid(),
    name,
    sortOrder,
    m44Attachments: undefined,
    m44Result: undefined,
    y43Before: undefined,
    y43After: undefined,
    rows: group.rows.map((row) => ({ ...row, id: uid() })),
    powerSourceTables: group.powerSourceTables?.map((table) => ({
      ...table,
      id: uid(),
      rows: table.rows.map((row) => ({ ...row, id: uid() })),
    })),
  };
}

export type TemperatureCustomer = "other" | "advantech";
export type TemperaturePointKind = "component" | "accessible" | "ambient";

export interface TemperatureSettings {
  customer: TemperatureCustomer;
  tmaC: string;
}

export interface TemperaturePoint {
  id: string;
  name: string;
  kind: TemperaturePointKind;
  ambientTarget?: "tma" | "accessible";
  channel: string;
  limitC: string;
}

export interface TemperatureResult {
  ruleVersion: "temperature-shift-v1" | "temperature-shift-v2" | "temperature-shift-v3";
  resultFormat?: "default" | "tuv-rh";
  shiftedC: string;
  targetAmbientC: string;
  actualAmbientC: string;
  limitC: string;
  verdict?: "PASS" | "FAIL";
  calculatedAt: string;
}

export interface TemperatureMeasurement {
  rawC: string;
  result?: TemperatureResult;
}

export interface TemperatureCondition {
  id: string;
  name: string;
  ambientChannel: string;
  channels?: Record<string, string>;
  actualAmbientC?: string;
  tmaOverrideC?: string;
  source?: { fileName: string; byteLength: number; sha256: string; pageNumber: number; importedAt: string };
  measurements: Record<string, TemperatureMeasurement>;
}

export interface TemperatureData {
  points: TemperaturePoint[];
  conditions: TemperatureCondition[];
  tmaC?: string;
  tmaInheritedFromFirstRun?: boolean;
  resultFormat?: "default" | "tuv-rh";
}

export interface AuditEvent {
  id: string;
  at: string;
  action: string;
  entityId: string;
  detail: string;
}

export interface ProjectState {
  schemaVersion: 1;
  id: string;
  fileName: string;
  selectedEditions: Edition[];
  selectedTestItemIds: string[];
  activeTestItemId?: string;
  activeGroupId?: string;
  groupsByTestItem: Record<string, MeasurementGroup[]>;
  temperatureSettings?: TemperatureSettings;
  wordExport?: import("./word-export").WordExportSettings;
  audit: AuditEvent[];
  updatedAt: string;
}

export const uid = () => crypto.randomUUID();

export function newProject(): ProjectState {
  return {
    schemaVersion: 1,
    id: uid(),
    fileName: "未命名案件.iecproj",
    selectedEditions: [],
    selectedTestItemIds: [],
    groupsByTestItem: {},
    wordExport: {},
    audit: [],
    updatedAt: new Date().toISOString(),
  };
}

export function previewProject(): ProjectState {
  const project = newProject();
  const groupId = uid();
  const pendingGroupId = uid();
  const bladeSecurementGroupId = uid();
  const inputContactSecurityGroupId = uid();
  const powerSourceCircuitGroupId = uid();
  const plugTorqueRows = ["輸出朝下", "輸出朝上", "輸出朝右"].map((eutPosition, index) => ({
    id: uid(),
    sequence: index + 1,
    eutPosition,
    weightN: "1.75",
    startPositionCm: "",
    endPositionCm: "",
    displacementM: "",
    calculatedMomentNm: "",
    limitNm: "0.25",
  }));
  const ulPlugPinSequence = ["Blade 1", "Blade 2", "Blade 1 and 2", "Earthing Pin"];
  const createUlLayoutRows = (withEvaluation = false) => Array.from({ length: 12 }, (_, index) => ({
    id: uid(),
    sequence: index + 1,
    plugPin: ulPlugPinSequence[index % ulPlugPinSequence.length],
    plugPinGroup: (Math.floor(index / ulPlugPinSequence.length) + 1) as 1 | 2 | 3,
    beforeLengthMm: "",
    afterLengthMm: "",
    displacementMm: "",
    limitMm: withEvaluation ? "2.4" : undefined,
  }));
  return {
    ...project,
    fileName: "IEC-62368-1-主頁預覽.iecproj",
    selectedEditions: ["2", "3", "4"],
    selectedTestItemIds: [],
    groupsByTestItem: {
      "family-plug-torque": [
        {
          id: groupId,
          name: "Test Run 1",
          sortOrder: 0,
          rows: plugTorqueRows,
        },
      ],
      "family-blade-securement": [
        {
          id: bladeSecurementGroupId,
          name: "Test Run 1",
          sortOrder: 0,
          rows: createUlLayoutRows(true),
        },
      ],
      "family-input-contact-security": [
        {
          id: inputContactSecurityGroupId,
          name: "Test Run 1",
          sortOrder: 0,
          rows: createUlLayoutRows(),
        },
      ],
      "family-power-source-circuit-classification": [
        {
          id: powerSourceCircuitGroupId,
          name: "Test Run 1",
          sortOrder: 0,
          rows: [],
        },
      ],
      "family-temperature-rise": [
        {
          id: pendingGroupId,
          name: "Test Run 1",
          sortOrder: 0,
          rows: [],
        },
      ],
    },
  };
}

export function audit(state: ProjectState, action: string, entityId: string, detail: string): ProjectState {
  const at = new Date().toISOString();
  return {
    ...state,
    updatedAt: at,
    audit: [...state.audit, { id: uid(), at, action, entityId, detail }],
  };
}
