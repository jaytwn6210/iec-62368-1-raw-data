import { ClipboardList } from "lucide-react";
import { Badge } from "../../components/ui";
import { getApplicableRevisions, getTestItemDefinition } from "../../domain/catalog";
import type { TemplateEditorProps } from "../types";

export function PendingTestEditor({ group, activeItemId, selectedEditions }: TemplateEditorProps) {
  const item = getTestItemDefinition(activeItemId);
  if (!item) return null;
  const revisions = getApplicableRevisions(item, selectedEditions);

  return <div className="pending-template">
    <div className="table-title">
      <div><h2>{group.name}</h2><p>{item.name}</p></div>
      <Badge tone="warning">TEST RUN 模板待設計</Badge>
    </div>
    <div className="pending-template-intro">
      <ClipboardList size={22} />
      <div><strong>此 Test Run 已獨立建立</strong><p>目前只保存 Test Run 的新增、切換、命名、排序與作廢狀態。取得表格、欄位、公式、限制值及 Word 範本後，再加入此測項的正式資料頁。</p></div>
    </div>
    <div className="revision-list">
      {revisions.map((revision) => <article key={revision.edition}>
        <div><Badge>E{revision.edition}</Badge>{revision.needsReview && <Badge tone="warning">資料待確認</Badge>}</div>
        <h3>{revision.displayName}</h3>
        <dl><dt>章節</dt><dd>{revision.clause || "待確認"}</dd>{revision.tableVariant && <><dt>表格版本</dt><dd>{revision.tableVariant}</dd></>}{revision.notes && <><dt>備註</dt><dd>{revision.notes}</dd></>}</dl>
      </article>)}
    </div>
  </div>;
}
