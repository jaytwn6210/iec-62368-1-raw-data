import { LayoutPanelTop } from "lucide-react";
import { SequentialInput, SequentialInputGroup } from "../../components/SequentialInput";
import { Badge } from "../../components/ui";
import { getTestItemDefinition } from "../../domain/catalog";
import { audit } from "../../domain/model";
import type { TemplateEditorProps } from "../types";

export function PowerSourceCircuitEditor({ group, activeItemId, update }: TemplateEditorProps) {
  const item = getTestItemDefinition(activeItemId);
  if (!item) return null;

  const displayName = group.eutDescription?.trim() || group.name;

  function updateGroup(patch: Partial<typeof group>, action: string, detail: string) {
    update((state) => audit({
      ...state,
      groupsByTestItem: {
        ...state.groupsByTestItem,
        [activeItemId]: (state.groupsByTestItem[activeItemId] ?? []).map((candidate) => candidate.id === group.id ? { ...candidate, ...patch } : candidate),
      },
    }, action, group.id, detail));
  }

  return <div className="power-source-editor">
    <div className="table-title">
      <div><h2>{displayName}</h2><p>{item.code} {item.name}</p></div>
      <Badge tone="warning">欄位待提供</Badge>
    </div>

    <SequentialInputGroup className="power-source-fields">
      <label htmlFor={`power-source-source-${group.id}`}>Source</label>
      <SequentialInput id={`power-source-source-${group.id}`} value={group.eutDescription ?? ""} placeholder={group.name} onChange={(event) => updateGroup({ eutDescription: event.target.value }, "test-run.description-updated", event.target.value.trim() || group.name)} />
      <small>輸入後會即時同步至左側 TEST RUN 清單；清空時恢復原本編號。</small>
      <label htmlFor={`power-source-description-${group.id}`}>Description</label>
      <SequentialInput id={`power-source-description-${group.id}`} value={group.description ?? ""} placeholder="輸入 Description" onChange={(event) => updateGroup({ description: event.target.value }, "test-run.description-detail-updated", event.target.value.trim() || "清空 Description")} />
    </SequentialInputGroup>
  </div>;
}

export function PowerSourceCircuitResults({ group, activeItemId, selectedEditions }: TemplateEditorProps) {
  const item = getTestItemDefinition(activeItemId);
  if (!item) return null;
  const displayName = group.eutDescription?.trim() || group.name;
  const showE2 = selectedEditions.includes("2");
  const sharedEditions = selectedEditions.filter((edition) => edition === "3" || edition === "4");

  return <div className="power-source-results">
    <div className="table-title">
      <div><h2>{displayName}</h2><p>{item.code} {item.name}</p></div>
      <Badge tone="warning">欄位待提供</Badge>
    </div>
    <div className="power-source-layout-grid">
      {showE2 && <OutputLayoutPlaceholder title="E2 輸出格式" editions={["2"]} description="第 2 版使用獨立輸出格式。" />}
      {sharedEditions.length > 0 && <OutputLayoutPlaceholder title="E3／E4 共用輸出格式" editions={sharedEditions} description="第 3、4 版共用相同輸出格式。" />}
    </div>
    <p className="precision-note">目前只建立版面骨架；測試資料欄位、公式、限制值、判定規則及 Word mapping 將於資料提供後另行定義。</p>
  </div>;
}

function OutputLayoutPlaceholder({ title, editions, description }: { title: string; editions: Array<"2" | "3" | "4">; description: string }) {
  return <section className="power-source-layout-card">
    <div className="power-source-layout-heading">
      <div>{editions.map((edition) => <Badge key={edition}>E{edition}</Badge>)}</div>
      <h3>{title}</h3>
      <p>{description}</p>
    </div>
    <div className="power-source-layout-empty">
      <LayoutPanelTop size={24} />
      <div><strong>測試資料欄位待提供</strong><p>不預設量測欄位或合規邏輯。</p></div>
    </div>
  </section>;
}
