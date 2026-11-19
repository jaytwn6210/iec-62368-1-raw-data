export type Edition = "2" | "3" | "4";
export type SharingMode = "shared_method" | "shared_raw_separate_evaluation" | "edition_specific";
export type TemplateStatus = "implemented" | "layout_ready" | "awaiting_design";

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
  eutPosition?: string;
  weightN?: string;
  startPositionCm?: string;
  endPositionCm?: string;
  displacementM?: string;
  calculatedMomentNm?: string;
  limitNm?: string;
  plugPin?: string;
  beforeLengthMm?: string;
  afterLengthMm?: string;
  displacementMm?: string;
  limitMm?: string;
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
  voidedAt?: string;
  voidedBy?: string;
  voidReason?: string;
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
  const ulDefaultPlugPins = ["Blade 1", "Blade 2", "Earthing Pin", "Blade 1 and 2"];
  const createUlLayoutRows = () => Array.from({ length: 15 }, (_, index) => ({
    id: uid(),
    sequence: index + 1,
    plugPin: ulDefaultPlugPins[index] ?? "",
    beforeLengthMm: "",
    afterLengthMm: "",
    displacementMm: "",
    limitMm: "2.4",
  }));
  return {
    ...project,
    fileName: "IEC-62368-1-主頁預覽.iecproj",
    selectedEditions: ["2", "3", "4"],
    selectedTestItemIds: ["family-plug-torque", "family-blade-securement", "family-input-contact-security", "family-temperature-rise", "family-power-source-circuit-classification", "family-m4-drop"],
    activeTestItemId: "family-plug-torque",
    activeGroupId: groupId,
    groupsByTestItem: {
      "family-plug-torque": [
        {
          id: groupId,
          name: "Test Run 1",
          sortOrder: 0,
          rows: plugTorqueRows,
        },
        {
          id: uid(),
          name: "Test Run 2",
          sortOrder: 1,
          rows: ["輸出朝下", "輸出朝上", "輸出朝右"].map((eutPosition, index) => ({
            id: uid(), sequence: index + 1, eutPosition, weightN: "1.75", startPositionCm: "", endPositionCm: "", displacementM: "", calculatedMomentNm: "", limitNm: "0.25",
          })),
        },
      ],
      "family-blade-securement": [
        {
          id: bladeSecurementGroupId,
          name: "Test Run 1",
          sortOrder: 0,
          rows: createUlLayoutRows(),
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
