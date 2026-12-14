import { useEffect, useState, type ReactNode } from "react";
import {
  ChevronLeft,
  ChevronRight,
  HardDrive,
  Settings2,
} from "lucide-react";
import type { Edition, TestItemDefinition } from "../domain/model";
import { Badge, Button, EmptyState } from "../components/ui";
import { CompanyBrand } from "../components/CompanyBrand";
import { UpdateControl } from "../components/UpdateControl";
import { ProjectToolbarActions, type ProjectToolbarActionsProps } from "../components/ProjectToolbarActions";

export type WorkspaceTab = "data" | "results";

const WORKSPACE_TABS: Array<{ id: WorkspaceTab; label: string }> = [
  { id: "data", label: "測試資料" },
  { id: "results", label: "計算結果" },
];

export interface MainPageTemplateProps extends ProjectToolbarActionsProps {
  projectName: string;
  editions: Edition[];
  dirty: boolean;
  prepareForUpdate: () => Promise<void>;
  testItems: TestItemDefinition[];
  activeItem?: TestItemDefinition;
  activeTab: WorkspaceTab;
  secondarySidebar: ReactNode;
  children: ReactNode;
  onSelectItem: (item: TestItemDefinition) => void;
  canStepBack?: boolean;
  canStepForward?: boolean;
  onStepBack?: () => void;
  onStepForward?: () => void;
  onManageItems: () => void;
  onTabChange: (tab: WorkspaceTab) => void;
}

export function MainPageTemplate({
  projectName,
  editions,
  dirty,
  prepareForUpdate,
  testItems,
  activeItem,
  activeTab,
  secondarySidebar,
  children,
  onImport,
  onCloseCase,
  onReset,
  onExport,
  onExportWord,
  canExportWord,
  onSelectItem,
  canStepBack = false,
  canStepForward = false,
  onStepBack,
  onStepForward,
  onManageItems,
  onTabChange,
}: MainPageTemplateProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  useEffect(() => {
    function handleStepShortcut(event: globalThis.KeyboardEvent) {
      if (activeTab !== "data" || !event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing) return;
      if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
      const target = event.target;
      if (target instanceof Element && target.closest("[contenteditable], [role='dialog']")) return;
      const available = event.key === "ArrowUp" ? canStepBack : canStepForward;
      if (!available) return;
      event.preventDefault();
      if (event.key === "ArrowUp") onStepBack?.();
      else onStepForward?.();
    }
    document.addEventListener("keydown", handleStepShortcut);
    return () => document.removeEventListener("keydown", handleStepShortcut);
  }, [activeTab, canStepBack, canStepForward, onStepBack, onStepForward]);

  return <div className="main-page-template">
    <header className="topbar main-toolbar">
      <CompanyBrand />
      <div className="file-title"><strong>{projectName}</strong><span>IEC 62368-1 測試資料</span></div>
      <div className="topbar-editions">{editions.map((edition) => <Badge key={edition}>第 {edition} 版</Badge>)}</div>
      <div className="offline-indicator"><HardDrive size={13} /><span>本機離線專案</span></div>
      <div className="spacer" />
      <UpdateControl prepareForInstall={prepareForUpdate} />
      <ProjectToolbarActions onCloseCase={onCloseCase} onReset={onReset} onImport={onImport} onExport={onExport} onExportWord={onExportWord} canExportWord={canExportWord} />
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
            <div className="content-header-actions"><div className="header-tags"><Badge tone="warning">{activeItem.templateStatus === "layout_ready" ? "格式示範" : "示範規則"}</Badge>{activeItem.templateStatus === "awaiting_design" && <Badge tone="warning">模板待設計</Badge>}{activeItem.templateStatus === "layout_ready" && <Badge tone="warning">格式已建立／規則待提供</Badge>}<Badge tone="muted">{activeItem.sharingMode.replaceAll("_", " ")}</Badge></div>{activeTab === "data" && <nav className="test-item-step-nav" aria-label="測試資料操作紀錄"><Button className="button-ghost" disabled={!canStepBack} aria-keyshortcuts="Alt+ArrowUp" title="復原上一筆測試資料操作（Alt+↑）" onClick={onStepBack}><ChevronLeft size={15} />上一步</Button><Button className="button-ghost" disabled={!canStepForward} aria-keyshortcuts="Alt+ArrowDown" title="重做已復原的測試資料操作（Alt+↓）" onClick={onStepForward}>下一步<ChevronRight size={15} /></Button></nav>}</div>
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
