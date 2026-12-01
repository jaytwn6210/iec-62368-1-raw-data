import type { MeasurementGroup, ProjectState } from "../domain/model";

export interface TemplateEditorProps {
  project: ProjectState;
  group: MeasurementGroup;
  activeItemId: string;
  update: (mutator: (project: ProjectState) => ProjectState) => void;
}

export interface TestTemplateModule {
  familyId: string;
  editor: React.ComponentType<TemplateEditorProps>;
  resultEditor?: React.ComponentType<TemplateEditorProps>;
  createInitialRows?: () => MeasurementGroup["rows"];
}
