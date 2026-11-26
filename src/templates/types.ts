import type { Edition, MeasurementGroup, ProjectState } from "../domain/model";

export interface TemplateEditorProps {
  projectId?: string;
  group: MeasurementGroup;
  groups?: MeasurementGroup[];
  activeItemId: string;
  selectedEditions: Edition[];
  update: (mutator: (project: ProjectState) => ProjectState) => void;
}

export interface TestTemplateModule {
  familyId: string;
  editor: React.ComponentType<TemplateEditorProps>;
  resultEditor?: React.ComponentType<TemplateEditorProps>;
  createInitialRows?: () => MeasurementGroup["rows"];
}
