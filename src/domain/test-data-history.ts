import { audit, type ProjectState } from "./model";

export const TEST_DATA_HISTORY_LIMIT = 50;
export const TEST_DATA_EDIT_GROUP_MS = 1000;

export type TestDataSnapshot = Pick<ProjectState, "groupsByTestItem" | "temperatureSettings">;

export interface TestDataHistoryEntry {
  before: TestDataSnapshot;
  after: TestDataSnapshot;
  inputToken?: object;
  at: number;
}

export interface TestDataHistory {
  scope: string | null;
  undo: TestDataHistoryEntry[];
  redo: TestDataHistoryEntry[];
}

export function emptyTestDataHistory(): TestDataHistory {
  return { scope: null, undo: [], redo: [] };
}

export function testDataScope(project: ProjectState): string | null {
  return project.activeTestItemId && project.activeGroupId ? `${project.activeTestItemId}:${project.activeGroupId}` : null;
}

export function testDataSnapshot(project: ProjectState): TestDataSnapshot {
  return { groupsByTestItem: project.groupsByTestItem, temperatureSettings: project.temperatureSettings };
}

export function recordTestDataChange(history: TestDataHistory, before: ProjectState, after: ProjectState, inputToken?: object, at = Date.now()): TestDataHistory {
  const scope = testDataScope(before);
  if (!scope || scope !== testDataScope(after)) return emptyTestDataHistory();
  const current = history.scope === scope ? history : { scope, undo: [], redo: [] };
  if (before.groupsByTestItem === after.groupsByTestItem && before.temperatureSettings === after.temperatureSettings) return current;
  const previous = current.undo.at(-1);
  const merge = Boolean(inputToken && previous?.inputToken === inputToken && at - previous.at < TEST_DATA_EDIT_GROUP_MS && at >= previous.at && current.redo.length === 0);
  const entry: TestDataHistoryEntry = { before: merge ? previous!.before : testDataSnapshot(before), after: testDataSnapshot(after), inputToken, at };
  return { scope, undo: [...(merge ? current.undo.slice(0, -1) : current.undo), entry].slice(-TEST_DATA_HISTORY_LIMIT), redo: [] };
}

export function stepTestDataHistory(history: TestDataHistory, project: ProjectState, direction: "undo" | "redo"): { history: TestDataHistory; project: ProjectState } | null {
  if (history.scope !== testDataScope(project)) return null;
  const source = direction === "undo" ? history.undo : history.redo;
  const entry = source.at(-1);
  if (!entry) return null;
  const snapshot = direction === "undo" ? entry.before : entry.after;
  const next = audit({ ...project, groupsByTestItem: snapshot.groupsByTestItem, temperatureSettings: snapshot.temperatureSettings }, `measurement.${direction}`, project.activeGroupId!, direction === "undo" ? "復原目前 Test Run 的上一筆測試資料操作" : "重做目前 Test Run 的測試資料操作");
  return { project: next, history: direction === "undo"
    ? { scope: history.scope, undo: history.undo.slice(0, -1), redo: [...history.redo, entry] }
    : { scope: history.scope, undo: [...history.undo, entry], redo: history.redo.slice(0, -1) } };
}
