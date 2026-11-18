import { invoke } from "@tauri-apps/api/core";
import type { ProjectState } from "../domain/model";

const DEV_KEY = "iec62368.mvp.project.v1";

function isTauri() {
  return "__TAURI_INTERNALS__" in window;
}

export async function saveProject(project: ProjectState): Promise<void> {
  if (isTauri()) {
    await invoke("save_project_snapshot", { snapshot: project });
    return;
  }
  localStorage.setItem(DEV_KEY, JSON.stringify(project));
}

export async function loadProject(): Promise<ProjectState | null> {
  if (isTauri()) {
    return invoke<ProjectState | null>("load_project_snapshot");
  }
  const raw = localStorage.getItem(DEV_KEY);
  if (!raw) return null;
  const value = JSON.parse(raw) as ProjectState;
  return value.schemaVersion === 1 ? value : null;
}

export function serializeProject(project: ProjectState): string {
  return JSON.stringify(project);
}

export function deserializeProject(raw: string): ProjectState {
  const value = JSON.parse(raw) as ProjectState;
  if (value.schemaVersion !== 1 || !value.id || !Array.isArray(value.selectedEditions)) {
    throw new Error("不支援或損壞的專案快照");
  }
  return value;
}
