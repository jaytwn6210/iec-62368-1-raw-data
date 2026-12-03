import { useState, type ReactNode } from "react";
import {
  ChevronLeft,
  ChevronRight,
  FileDown,
  FileUp,
  HardDrive,
  FileText,
  Settings2,
} from "lucide-react";
import type { Edition, TestItemDefinition } from "../domain/model";
import { Badge, Button, EmptyState } from "../components/ui";
import { CompanyBrand } from "../components/CompanyBrand";
import { UpdateControl } from "../components/UpdateControl";

export type WorkspaceTab = "data" | "results" | "evaluations" | "attachments" | "word-export" | "history";

const WORKSPACE_TABS: Array<{ id: WorkspaceTab; label: string }> = [
  { id: "data", label: "測試資料" },
  { id: "results", label: "計算結果" },
  { id: "evaluations", label: "各版本判定" },
  { id: "attachments", label: "附件" },
  { id: "word-export", label: "Word 匯出" },
  { id: "history", label: "修改歷程" },
];

export interface MainPageTemplateProps {
  projectName: string;
  editions: Edition[];
  dirty: boolean;
  exportedAt?: string;
  testItems: TestItemDefinition[];
  activeItem?: TestItemDefinition;
  activeTab: WorkspaceTab;
  secondarySidebar: ReactNode;
  children: ReactNode;
  onImport: () => void;
  onExport: () => void;
  onExportWord: () => void;
  canExportWord: boolean;
  onSelectItem: (item: TestItemDefinition) => void;
  onManageItems: () => void;
  onTabChange: (tab: WorkspaceTab) => void;
}

export function MainPageTemplate({
  projectName,
  editions,
  dirty,
  exportedAt,
  testItems,
  activeItem,
  activeTab,
  secondarySidebar,
  children,
  onImport,
  onExport,
  onExportWord,
  canExportWord,
  onSelectItem,
  onManageItems,
  onTabChange,
}: MainPageTemplateProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  return <div className="main-page-template">
    <header className="topbar main-toolbar">
      <CompanyBrand />
      <div className="file-title"><strong>{projectName}</strong><span>IEC 62368-1 測試資料</span></div>
      <div className="topbar-editions">{editions.map((edition) => <Badge key={edition}>第 {edition} 版</Badge>)}</div>
      <div className="offline-indicator"><HardDrive size={13} /><span>本機離線專案</span></div>
      <div className="spacer" />
      <UpdateControl dirty={dirty} />
      <span className={`save-state ${dirty ? "dirty" : ""}`}>
        <i />{dirty || !exportedAt ? "尚未匯出" : `已匯出 ${new Date(exportedAt).toLocaleTimeString("zh-TW", { hour: "2-digit", minute: "2-digit" })}`}
      </span>
      <Button className="button-ghost" onClick={onImport}><FileUp size={15} />匯入</Button>
      <Button className="button-ghost" onClick={onExport}><FileDown size={15} />匯出</Button>
      <Button disabled={!canExportWord} onClick={onExportWord}><FileText size={15} />匯出 Word</Button>
    </header>

    <div className={`workspace ${sidebarCollapsed ? "left-collapsed" : ""} ${activeItem ? "" : "no-active-item"}`}>
      <aside className="primary-sidebar">
        <div className="sidebar-heading">
          <span>測試項目</span>
          <Button className="icon-button" aria-label={sidebarCollapsed ? "展開測試項目" : "收合測試項目"} title={sidebarCollapsed ? "展開" : "收合"} onClick={() => setSidebarCollapsed((value) => !value)}>
            {sidebarCollapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </Button>
        </div>
        <nav aria-label="案件測試項目">
          {testItems.map((item) => <button
            key={item.id}
            className={`nav-item ${activeItem?.id === item.id ? "active" : ""}`}
            title={item.name}
            onClick={() => onSelectItem(item)}
          >
            <span className="nav-code">{item.code}</span>
            <span className="nav-label">{item.name}</span>
          </button>)}
        </nav>
        <div className={`sidebar-bottom ${testItems.length ? "" : "is-empty"}`}><button onClick={onManageItems}><Settings2 size={16} /><span>管理測試項目</span></button></div>
      </aside>

      {activeItem && secondarySidebar}

      <main className="content-inset">
        {activeItem ? <>
          <div className="content-sticky"><div className="content-header">
            <div className="content-heading">
              <div className="breadcrumb"><span>測試項目</span><ChevronRight size={12} /><span>{activeItem.chapter}</span></div>
              <h1><span>{activeItem.code}</span>{activeItem.name}</h1>
            </div>
            <div className="header-tags"><Badge tone="warning">{activeItem.templateStatus === "layout_ready" ? "格式示範" : "示範規則"}</Badge>{activeItem.templateStatus === "awaiting_design" && <Badge tone="warning">模板待設計</Badge>}{activeItem.templateStatus === "layout_ready" && <Badge tone="warning">格式已建立／規則待提供</Badge>}<Badge tone="muted">{activeItem.sharingMode.replaceAll("_", " ")}</Badge></div>
          </div>
          <div className="tabs" role="tablist" aria-label="測項工作區">
            {WORKSPACE_TABS.map((workspaceTab) => <button
              key={workspaceTab.id}
              role="tab"
              aria-selected={activeTab === workspaceTab.id}
              className={activeTab === workspaceTab.id ? "active" : ""}
              onClick={() => onTabChange(workspaceTab.id)}
            >{workspaceTab.label}</button>)}
          </div></div>
          <section className="content-body" role="tabpanel">{children}</section>
        </> : <EmptyState title="尚未選擇測項">點選左下方「管理測試項目」加入測項。</EmptyState>}
      </main>
    </div>
  </div>;
}
