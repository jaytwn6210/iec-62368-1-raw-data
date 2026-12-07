import { invoke } from "@tauri-apps/api/core";
import type { ProjectState } from "../domain/model";

const DEV_KEY = "iec62368.mvp.project.v1";
const G15_E2 = "family-tubing-compatibility-e2";
const G15_SHARED = "family-tubing-compatibility";

export function normalizeG15Selections(project: ProjectState): ProjectState {
  if (!project.selectedTestItemIds.includes(G15_E2) && project.activeTestItemId !== G15_E2) return project;
  const selectedTestItemIds = [...new Set(project.selectedTestItemIds.map((id) => id === G15_E2 ? G15_SHARED : id))];
  return {
    ...project,
    selectedTestItemIds,
    activeTestItemId: project.activeTestItemId === G15_E2 ? G15_SHARED : project.activeTestItemId,
  };
}

function isTauri() {
  return "__TAURI_INTERNALS__" in window;
}

export async function loadProject(): Promise<ProjectState | null> {
  if (isTauri()) {
    const stored = await invoke<ProjectState | null>("load_project_snapshot");
    return stored ? normalizeG15Selections(stored) : null;
  }
  const raw = localStorage.getItem(DEV_KEY);
  if (!raw) return null;
  const value = JSON.parse(raw) as ProjectState;
  return value.schemaVersion === 1 ? normalizeG15Selections(value) : null;
}

export function serializeProject(project: ProjectState): string {
  return JSON.stringify(project);
}

export function deserializeProject(raw: string): ProjectState {
  const value = JSON.parse(raw) as ProjectState;
  if (value.schemaVersion !== 1 || !value.id || !Array.isArray(value.selectedEditions)) {
    throw new Error("不支援或損壞的專案快照");
  }
  return normalizeG15Selections(value);
}
