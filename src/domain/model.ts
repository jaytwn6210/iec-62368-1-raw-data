export type Edition = "2" | "3" | "4";
export type SharingMode = "shared_method" | "shared_raw_separate_evaluation" | "edition_specific";

export interface TestItemDefinition {
  id: string;
  code: string;
  name: string;
  chapter: string;
  editions: Edition[];
  sharingMode: SharingMode;
  groupLabel: string;
  isDemo: true;
}

export interface MeasurementRow {
  id: string;
  sequence: number;
  eutPosition?: string;
  weightN?: string;
  startPositionCm?: string;
  endPositionCm?: string;
  displacementM?: string;
  calculatedMomentNm?: string;
  limitNm?: string;
  verdict?: "PASS" | "FAIL";
  torqueNm?: string;
  note?: string;
}

export interface MeasurementGroup {
  id: string;
  name: string;
  eutDescription?: string;
  sortOrder: number;
  rows: MeasurementRow[];
  temperature?: TemperatureData;
  voidedAt?: string;
  voidedBy?: string;
  voidReason?: string;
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
  return {
    ...project,
    fileName: "IEC-62368-1-主頁預覽.iecproj",
    selectedEditions: ["2", "3", "4"],
    selectedTestItemIds: ["family-plug-torque", "family-temperature-rise", "family-ps-fault", "family-m4-drop"],
    activeTestItemId: "family-plug-torque",
    activeGroupId: groupId,
    groupsByTestItem: {
      "family-plug-torque": [
        {
          id: groupId,
          name: "Test Run 1",
          sortOrder: 0,
          rows: [
            { id: uid(), sequence: 1, eutPosition: "正面朝上", weightN: "1.75", startPositionCm: "10", endPositionCm: "20", displacementM: "0.1", calculatedMomentNm: "0.175", limitNm: "0.25", verdict: "PASS" },
            { id: uid(), sequence: 2, eutPosition: "側面朝上", weightN: "1.75", startPositionCm: "0", endPositionCm: "20", displacementM: "0.2", calculatedMomentNm: "0.35", limitNm: "0.25", verdict: "FAIL" },
          ],
        },
        {
          id: uid(),
          name: "Test Run 2",
          sortOrder: 1,
          rows: [{ id: uid(), sequence: 1, eutPosition: "", weightN: "1.75", startPositionCm: "", endPositionCm: "", displacementM: "", calculatedMomentNm: "", limitNm: "0.25" }],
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
