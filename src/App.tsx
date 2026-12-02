import { useEffect, useMemo, useRef, useState } from "react";
import { Archive, ChevronLeft, ChevronRight, Copy, FlaskConical, GripVertical, History, MoreHorizontal, Plus, Search, Trash2 } from "lucide-react";
import { getTestItemDefinition, LEGACY_TEST_CATALOG, TEST_CATALOG } from "./domain/catalog";
import { dataFamilyId } from "./domain/catalog";
import { audit, duplicateMeasurementGroup, newProject, previewProject, uid, type Edition, type MeasurementGroup, type ProjectState, type TestItemDefinition } from "./domain/model";
import { deserializeProject, loadProject, saveProject, serializeProject } from "./data/project-store";
import { Badge, Button, EmptyState, Input } from "./components/ui";
import { CompanyBrand } from "./components/CompanyBrand";
import { TEMPLATE_REGISTRY } from "./templates/registry";
import { atxInputError } from "./templates/atx-formula/calculations";
import { MainPageTemplate, type WorkspaceTab } from "./layouts/MainPageTemplate";
import { WordExportPanel } from "./word-export/WordExportPanel";
import { RACK_MOUNTING_ID, emptyRackMountingData, reconcileRackMountingEditions, updateRackMountingData, upgradeRackMountingRules } from "./domain/rack-mounting";

const EDITIONS: Edition[] = ["2", "3", "4"];
const INPUT_TEST_VERIFICATION_ID = "family-input-test-verification";
type View = "editions" | "items" | "workspace";
const DEFAULT_TEST_RUN_ITEMS = new Set([
  "family-annex-q1",
  "family-mechanical-energy-fan-blades",
  "family-insulation-requirements-5-4",
  "family-transformer-construction",
  "family-atx-formula",
  "family-m4-drop",
  "family-input-test-verification",
  "family-y43-tensile-elongation",
  "family-tubing-compatibility-e2",
  "family-tubing-compatibility",
  "family-tubing-compatibility-modular-lfc",
]);

function toggleEdition(state: ProjectState, edition: Edition, activeRackEdition: Edition): ProjectState {
  const selectedEditions = (state.selectedEditions.includes(edition)
    ? state.selectedEditions.filter((value) => value !== edition)
    : [...state.selectedEditions, edition].sort()) as Edition[];
  const selectedTestItemIds = state.selectedTestItemIds.filter((id) =>
    TEST_CATALOG.some((item) => item.id === id && item.editions.some((value) => selectedEditions.includes(value))),
  );
  const reconciled = reconcileRackMountingEditions(state, selectedEditions, activeRackEdition);
  return {
    ...reconciled,
    selectedTestItemIds,
    activeTestItemId: selectedTestItemIds.includes(state.activeTestItemId ?? "") ? state.activeTestItemId : selectedTestItemIds[0],
  };
}

export function previewRackMountingProject(): ProjectState {
  const project = newProject();
  const groupId = uid();
  const rackMounting = updateRackMountingData(emptyRackMountingData(), "weightKg", "2", "100", ["2", "3", "4"]);
  return {
    ...project,
    fileName: "IEC-62368-1-8.11-預覽.iecproj",
    selectedEditions: ["2", "3", "4"],
    selectedTestItemIds: [RACK_MOUNTING_ID],
    activeTestItemId: RACK_MOUNTING_ID,
    activeGroupId: groupId,
    groupsByTestItem: { [RACK_MOUNTING_ID]: [{ id: groupId, name: "Test Run 1", sortOrder: 0, rows: [], rackMounting }] },
  };
}

export function previewInputTestProject(): ProjectState {
  const project = newProject();
  const groupId = uid();
  return {
    ...project,
    fileName: "IEC-62368-1-B.2.5-預覽.iecproj",
    selectedEditions: ["2", "3", "4"],
    selectedTestItemIds: [INPUT_TEST_VERIFICATION_ID],
    activeTestItemId: INPUT_TEST_VERIFICATION_ID,
    activeGroupId: groupId,
    groupsByTestItem: { [INPUT_TEST_VERIFICATION_ID]: [{ id: groupId, name: "Test Run 1", sortOrder: 0, rows: TEMPLATE_REGISTRY[INPUT_TEST_VERIFICATION_ID].createInitialRows?.() ?? [] }] },
  };
}

export function selectTestItem(state: ProjectState, item: TestItemDefinition): ProjectState {
  const storageId = dataFamilyId(item.id);
  const existing = state.groupsByTestItem[storageId];
  const createDefault = DEFAULT_TEST_RUN_ITEMS.has(item.id) && (!existing || existing.length === 0);
  const firstRun: MeasurementGroup | undefined = createDefault ? {
    id: uid(), name: "Test Run 1", sortOrder: 0,
    rows: TEMPLATE_REGISTRY[item.id]?.createInitialRows?.() ?? [],
  } : undefined;
  const selected = {
    ...state,
    activeTestItemId: item.id,
    activeGroupId: existing?.find((group) => !group.voidedAt)?.id ?? firstRun?.id,
    groupsByTestItem: firstRun ? { ...state.groupsByTestItem, [storageId]: [firstRun] } : state.groupsByTestItem,
  };
  return firstRun ? audit(selected, "group.created", firstRun.id, `${item.code}：建立預設 Test Run 1`) : selected;
}

export function App() {
  const [project, setProject] = useState<ProjectState>(() => newProject());
  const [view, setView] = useState<View>("editions");
  const [tab, setTab] = useState<WorkspaceTab>("data");
  const [rackEdition, setRackEdition] = useState<Edition>("2");
  const [savedAt, setSavedAt] = useState<string>();
  const [dirty, setDirty] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void loadProject().then((stored) => {
      if (["b.2", "b.2.5"].includes(new URLSearchParams(window.location.search).get("preview") ?? "")) {
        setProject(previewInputTestProject());
        setView("workspace");
        return;
      }
      if (new URLSearchParams(window.location.search).get("preview") === "8.11") {
        setProject(previewRackMountingProject());
        setView("workspace");
        return;
      }
      if (new URLSearchParams(window.location.search).get("preview") === "main") {
        setProject(previewProject());
        setView("workspace");
        return;
      }
      if (!stored) return;
      const upgraded = upgradeRackMountingRules(stored);
      setProject(upgraded);
      if (upgraded !== stored) setDirty(true);
      setRackEdition(stored.selectedEditions[0] ?? "2");
      setView(stored.selectedTestItemIds.length ? "workspace" : stored.selectedEditions.length ? "items" : "editions");
      setSavedAt(stored.updatedAt);
    });
  }, []);

  function update(mutator: (current: ProjectState) => ProjectState) {
    setProject((current) => mutator(current));
    setDirty(true);
  }

  async function persist() {
    await saveProject(project);
    setSavedAt(new Date().toISOString());
    setDirty(false);
  }

  function exportSnapshot() {
    const blob = new Blob([serializeProject(project)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = project.fileName.replace(/\.iecproj$/i, "") + ".demo.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function importSnapshot(file?: File) {
    if (!file) return;
    const loaded = upgradeRackMountingRules(deserializeProject(await file.text()));
    setProject(loaded);
    setRackEdition(loaded.selectedEditions[0] ?? "2");
    setView(loaded.selectedTestItemIds.length ? "workspace" : loaded.selectedEditions.length ? "items" : "editions");
    setDirty(true);
  }

  const workspaceCatalog = [...TEST_CATALOG, ...LEGACY_TEST_CATALOG];
  const activeItem = workspaceCatalog.find((item) => item.id === project.activeTestItemId) ?? workspaceCatalog.find((item) => project.selectedTestItemIds.includes(item.id));
  const groups = activeItem ? project.groupsByTestItem[dataFamilyId(activeItem.id)] ?? [] : [];
  const activeGroup = groups.find((group) => group.id === project.activeGroupId && !group.voidedAt) ?? groups.find((group) => !group.voidedAt);
  const activeRackEdition = project.selectedEditions.includes(rackEdition) ? rackEdition : project.selectedEditions[0] ?? "2";

  return (
    <div className="app-shell">
      {view !== "workspace" && <header className="topbar">
        <CompanyBrand />
        <div className="file-title"><strong>{project.fileName}</strong><span>IEC 62368-1 測試資料</span></div>
        <div className="topbar-editions">{project.selectedEditions.map((edition) => <Badge key={edition}>第 {edition} 版</Badge>)}</div>
        <div className="spacer" />
      </header>}
      <input ref={importRef} hidden type="file" accept="application/json,.json" onChange={(event) => void importSnapshot(event.target.files?.[0])} />

      {view === "editions" && <EditionStep project={project} update={update} activeRackEdition={activeRackEdition} next={() => setView("items")} />}
      {view === "items" && <ItemStep project={project} update={update} back={() => setView("editions")} next={() => {
        const item = getTestItemDefinition(project.activeTestItemId ?? "");
        if (item) update((state) => selectTestItem(state, item));
        setView("workspace");
      }} />}
      {view === "workspace" && (
        <MainPageTemplate
          projectName={project.fileName}
          editions={project.selectedEditions}
          dirty={dirty}
          savedAt={savedAt}
          testItems={workspaceCatalog.filter((item) => project.selectedTestItemIds.includes(item.id))}
          activeItem={activeItem}
          activeTab={tab}
          secondarySidebar={<GroupSidebar project={project} activeItemId={activeItem?.id} groups={groups} update={update} />}
          onImport={() => importRef.current?.click()}
          onExport={exportSnapshot}
          onSave={() => void persist()}
          onSelectItem={(item) => update((state) => selectTestItem(state, item))}
          onManageItems={() => setView("items")}
          onTabChange={setTab}
        >
          {activeItem && <>
            {tab === "data" && (activeGroup ? (() => { const Editor = TEMPLATE_REGISTRY[activeItem.id]?.editor; return Editor ? <Editor projectId={project.id} group={activeGroup} activeItemId={activeItem.id} selectedEditions={project.selectedEditions} activeEdition={activeRackEdition} onEditionChange={setRackEdition} update={update} /> : <NoticePanel title="模板尚未實作">此測項已預留資料模型，之後可在獨立模板目錄完成再註冊整合。</NoticePanel>; })() : <EmptyState title="尚無資料組">從第二層側邊欄新增第一個 {activeItem.groupLabel}。</EmptyState>)}
            {tab === "results" && (activeGroup ? (() => { const ResultEditor = TEMPLATE_REGISTRY[activeItem.id]?.resultEditor; return ResultEditor ? <ResultEditor projectId={project.id} group={activeGroup} groups={groups} activeItemId={activeItem.id} selectedEditions={project.selectedEditions} activeEdition={activeRackEdition} onEditionChange={setRackEdition} update={update} /> : <NoticePanel title="計算結果尚未啟用">正式公式與限制值尚未提供。結果會保留完整精度與規則版本，不會只保存畫面四捨五入值。</NoticePanel>; })() : <EmptyState title="尚無資料組">從第二層側邊欄新增第一個 {activeItem.groupLabel}。</EmptyState>)}
            {tab === "evaluations" && <EditionEvaluations editions={project.selectedEditions} />}
            {tab === "attachments" && <NoticePanel title="附件與原始檔">桌面版將把附件、原始匯入檔及 SHA-256 保存於同一個 .iecproj。MVP UI 尚未接上檔案選擇器。</NoticePanel>}
            {tab === "word-export" && <WordExportPanel familyId={activeItem.id} editions={project.selectedEditions} testRuns={groups.filter((group) => !group.voidedAt)} project={project} update={update} />}
            {tab === "history" && <AuditLog project={project} />}
          </>}
        </MainPageTemplate>
      )}
    </div>
  );
}

function EditionStep({ project, update, activeRackEdition, next }: { project: ProjectState; update: (fn: (p: ProjectState) => ProjectState) => void; activeRackEdition: Edition; next: () => void }) {
  return <main className="setup-page"><div className="stepper"><span className="current">1</span><i /><span>2</span><div><strong>選擇 IEC 版本</strong><small>可複選適用版本</small></div></div><div className="setup-card"><div className="eyebrow">建立案件 · 步驟 1 / 2</div><h1>這個案件適用哪些 IEC 版本？</h1><p className="lead">版本是案件的適用條件。之後可針對相同原始資料，使用各版獨立規則計算與判定。</p><div className="edition-grid">{EDITIONS.map((edition) => { const selected = project.selectedEditions.includes(edition); return <button key={edition} className={selected ? "selected" : ""} onClick={() => update((state) => toggleEdition(state, edition, activeRackEdition))}><span className="check">{selected ? "✓" : ""}</span><strong>IEC 62368-1</strong><b>第 {edition} 版</b><small>{edition === "2" ? "Edition 2.0" : edition === "3" ? "Edition 3.0" : "Edition 4.0"}</small></button>; })}</div><div className="demo-warning">目前僅建立資料架構與示範測項，不含正式標準內容或限制值。</div><div className="setup-actions"><Button disabled={!project.selectedEditions.length} onClick={next}>下一步：選擇測試項目 <ChevronRight size={16} /></Button></div></div></main>;
}

function ItemStep({ project, update, back, next }: { project: ProjectState; update: (fn: (p: ProjectState) => ProjectState) => void; back: () => void; next: () => void }) {
  const [query, setQuery] = useState("");
  const [differencesOnly, setDifferencesOnly] = useState(false);
  const available = useMemo(() => TEST_CATALOG.filter((item) => item.editions.some((e) => project.selectedEditions.includes(e))).filter((item) => !differencesOnly || item.editions.length !== project.selectedEditions.length || item.sharingMode !== "shared_method").filter((item) => `${item.code} ${item.name} ${item.chapter}`.toLowerCase().includes(query.toLowerCase())), [project.selectedEditions, differencesOnly, query]);
  const selected = new Set(project.selectedTestItemIds);
  function commit(ids: string[]) { update((state) => audit({ ...state, selectedTestItemIds: ids, activeTestItemId: ids.includes(state.activeTestItemId ?? "") ? state.activeTestItemId : ids[0] }, "test-items.selected", state.id, `選擇 ${ids.length} 個示範測項`)); }
  const byChapter = available.reduce<Record<string, typeof available>>((result, item) => {
    (result[item.chapter] ??= []).push(item);
    return result;
  }, {});
  return <main className="item-page"><div className="item-page-header"><Button className="button-ghost edition-return" title="返回確認 IEC 版本" onClick={back}><ChevronLeft size={16} />版本</Button><div><div className="eyebrow">建立案件 · 步驟 2 / 2</div><h1>選擇測試項目</h1><p>已選 IEC {project.selectedEditions.map((e) => `第 ${e} 版`).join("、")}</p></div><Button disabled={!selected.size} onClick={next}>進入工作區 <ChevronRight size={16} /></Button></div><div className="filters"><label className="search"><Search size={16} /><Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜尋條款、測試名稱或章節" /></label><label className="toggle"><input type="checkbox" checked={differencesOnly} onChange={(e) => setDifferencesOnly(e.target.checked)} />只顯示版本差異</label><Button className="button-ghost" onClick={() => commit(available.every((i) => selected.has(i.id)) ? project.selectedTestItemIds.filter((id) => !available.some((i) => i.id === id)) : Array.from(new Set([...project.selectedTestItemIds, ...available.map((i) => i.id)])))}>{available.every((i) => selected.has(i.id)) ? "取消全部" : "全選目前結果"}</Button></div><div className="catalog">{Object.entries(byChapter).map(([chapter, items]) => <section key={chapter}><h2>{chapter}<span>{items.length}</span></h2>{items.map((item) => <label className="catalog-row" key={item.id}><input type="checkbox" checked={selected.has(item.id)} onChange={() => commit(selected.has(item.id) ? project.selectedTestItemIds.filter((id) => id !== item.id) : [...project.selectedTestItemIds, item.id])} /><div className="catalog-code" style={{ width: `${Math.max(...TEST_CATALOG.map(entry => entry.code.length))}ch` }}>{item.code}</div><div><strong>{item.name}</strong><small>{item.groupLabel} · {item.sharingMode.replaceAll("_", " ")}{item.templateStatus === "implemented" ? " · 已實作" : item.templateStatus === "layout_ready" ? " · 格式已建立／規則待提供" : " · 模板待設計"}</small></div><div className="edition-badges">{item.editions.filter((e) => project.selectedEditions.includes(e)).map((e) => <Badge key={e}>E{e}</Badge>)}</div></label>)}</section>)}</div></main>;
}

export function GroupSidebar({ project, activeItemId, groups, update }: { project: ProjectState; activeItemId?: string; groups: MeasurementGroup[]; update: (fn: (p: ProjectState) => ProjectState) => void }) {
  const [count, setCount] = useState(1);
  const sidebarRef = useRef<HTMLElement>(null);
  const activeItem = getTestItemDefinition(activeItemId ?? "");
  const active = groups.filter((group) => !group.voidedAt);
  useEffect(() => {
    function closeMenus(event: PointerEvent) {
      sidebarRef.current?.querySelectorAll("details[open]").forEach((menu) => {
        if (!menu.contains(event.target as Node)) (menu as HTMLDetailsElement).open = false;
      });
    }
    function closeMenusOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") sidebarRef.current?.querySelectorAll("details[open]").forEach((menu) => ((menu as HTMLDetailsElement).open = false));
    }
    document.addEventListener("pointerdown", closeMenus);
    document.addEventListener("keydown", closeMenusOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeMenus);
      document.removeEventListener("keydown", closeMenusOnEscape);
    };
  }, []);
  function replace(next: MeasurementGroup[], action: string, entityId: string, detail: string) { if (!activeItemId) return; update((state) => audit({ ...state, groupsByTestItem: { ...state.groupsByTestItem, [dataFamilyId(activeItemId)]: next }, activeGroupId: state.activeGroupId ?? next.find((g) => !g.voidedAt)?.id }, action, entityId, detail)); }
  function add() { if (!activeItemId) return; const createInitialRows = TEMPLATE_REGISTRY[activeItemId]?.createInitialRows ?? (() => [{ id: uid(), sequence: 1, torqueNm: "", note: "" }]); const created = Array.from({ length: Math.max(1, Math.min(50, count)) }, (_, index) => ({ id: uid(), name: `${activeItem?.groupLabel ?? "資料組"} ${active.length + index + 1}`, sortOrder: active.length + index, rows: createInitialRows() })); replace([...groups, ...created], "group.created", created[0].id, `新增 ${created.length} 組`); update((state) => ({ ...state, activeGroupId: created[0].id })); }
  function rename(group: MeasurementGroup) { const value = prompt("資料組名稱", group.name)?.trim(); if (value) replace(groups.map((g) => g.id === group.id ? { ...g, name: value } : g), "group.renamed", group.id, `${group.name} → ${value}`); }
  function duplicate(group: MeasurementGroup) { const copy = duplicateMeasurementGroup(group, `${group.name} 副本`, active.length); replace([...groups, copy], "group.duplicated", copy.id, `複製自 ${group.id}`); update((state) => ({ ...state, activeGroupId: copy.id })); }
  function move(group: MeasurementGroup, delta: number) { const ordered = [...active].sort((a, b) => a.sortOrder - b.sortOrder); const index = ordered.findIndex((g) => g.id === group.id); const target = ordered[index + delta]; if (!target) return; replace(groups.map((g) => g.id === group.id ? { ...g, sortOrder: target.sortOrder } : g.id === target.id ? { ...g, sortOrder: group.sortOrder } : g), "group.reordered", group.id, delta < 0 ? "上移" : "下移"); }
  function deleteGroup(group: MeasurementGroup) { if (!confirm(`確定刪除「${group.eutDescription?.trim() || group.name}」？`)) return; const now = new Date().toISOString(); replace(groups.map((g) => g.id === group.id ? { ...g, voidedAt: now, voidedBy: "目前使用者", voidReason: "使用者刪除" } : g), "group.deleted", group.id, "使用者刪除"); update((state) => ({ ...state, activeGroupId: active.find((g) => g.id !== group.id)?.id })); }
  function displayName(group: MeasurementGroup) {
    const total = group.atxFormula?.inputs.totalPowerW?.trim();
    if (activeItemId === "family-y43-tensile-elongation" && group.y43ManufacturerModel?.trim()) return group.y43ManufacturerModel.trim();
    if (activeItemId === "family-m4-drop" && group.m44Type?.trim()) return group.m44Type.trim();
    return activeItemId === "family-atx-formula" && total && !atxInputError("totalPowerW", total)
      ? `${group.name} · ${total} W`
      : group.eutDescription?.trim() || group.name;
  }
  return <aside ref={sidebarRef} className="secondary-sidebar"><div className="sidebar-heading"><span>{activeItem?.groupLabel ?? "資料組"}</span><Badge tone="muted">{active.length}</Badge></div><div className="batch-add"><Input type="number" min={1} max={50} value={count} onChange={(e) => setCount(Number(e.target.value))} /><Button onClick={add}><Plus size={15} />新增</Button></div><div className="group-list">{active.sort((a, b) => a.sortOrder - b.sortOrder).map((group) => <div className={`group-row ${project.activeGroupId === group.id ? "active" : ""}`} key={group.id}><button className="group-select" onClick={() => update((state) => ({ ...state, activeGroupId: group.id }))}><GripVertical size={14} /><span>{displayName(group)}</span><small>{activeItemId === RACK_MOUNTING_ID ? "8.11 資料" : `${measurementRowCount(group)} 列`}</small></button><details><summary><MoreHorizontal size={15} /></summary><div className="context-menu" onClick={(event) => { if ((event.target as Element).closest("button")) (event.currentTarget.closest("details") as HTMLDetailsElement).open = false; }}><button onClick={() => rename(group)}>重新命名</button><button onClick={() => duplicate(group)}><Copy size={13} />複製</button><button onClick={() => move(group, -1)}>上移</button><button onClick={() => move(group, 1)}>下移</button><button className="danger" onClick={() => deleteGroup(group)}><Trash2 size={13} />刪除</button></div></details></div>)}</div>{groups.some((g) => g.voidedAt) && <div className="void-summary"><Archive size={14} />已刪除 {groups.filter((g) => g.voidedAt).length} 組（保留稽核紀錄）</div>}</aside>;
}

function measurementRowCount(group: MeasurementGroup) {
  return group.powerSourceTables?.reduce((total, table) => total + table.rows.length, 0) ?? group.rows.length;
}

function NoticePanel({ title, children }: { title: string; children: React.ReactNode }) { return <div className="notice-panel"><FlaskConical size={22} /><div><h2>{title}</h2><p>{children}</p></div></div>; }
function EditionEvaluations({ editions }: { editions: Edition[] }) { return <div className="evaluation-grid">{editions.map((edition) => <div key={edition}><Badge>IEC 第 {edition} 版</Badge><h3>尚無判定</h3><p>等待正式規則 revision 與必要量測資料。</p></div>)}</div>; }
function AuditLog({ project }: { project: ProjectState }) { return <div><div className="table-title"><div><h2>修改歷程</h2><p>此 MVP 以 append-only 事件呈現；桌面版會寫入 SQLite audit_logs。</p></div><History size={20} /></div><div className="audit-list">{[...project.audit].reverse().map((event) => <div key={event.id}><time>{new Date(event.at).toLocaleString("zh-TW")}</time><strong>{event.action}</strong><span>{event.detail}</span><code>{event.entityId.slice(0, 8)}</code></div>)}{!project.audit.length && <p className="muted">尚無事件。</p>}</div></div>; }
