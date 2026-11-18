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
  torqueNm: string;
  note: string;
}

export interface MeasurementGroup {
  id: string;
  name: string;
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
            { id: uid(), sequence: 1, torqueNm: "0.42", note: "示範原始值" },
            { id: uid(), sequence: 2, torqueNm: "0.45", note: "示範原始值" },
          ],
        },
        {
          id: uid(),
          name: "Test Run 2",
          sortOrder: 1,
          rows: [{ id: uid(), sequence: 1, torqueNm: "", note: "" }],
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
