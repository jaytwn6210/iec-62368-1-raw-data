import { useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { open } from "@tauri-apps/plugin-dialog";
import { Archive, ChevronLeft, ChevronRight, Copy, FlaskConical, GripVertical, MoreHorizontal, Plus, Search, Trash2 } from "lucide-react";
import { getTestItemDefinition, LEGACY_TEST_CATALOG, TEST_CATALOG } from "./domain/catalog";
import { dataFamilyId } from "./domain/catalog";
import { audit, duplicateMeasurementGroup, newProject, previewProject, uid, type Edition, type MeasurementGroup, type ProjectState, type TestItemDefinition } from "./domain/model";
import { emptyTestDataHistory, recordTestDataChange, stepTestDataHistory, testDataScope } from "./domain/test-data-history";
import { deserializeProject, loadProject } from "./data/project-store";
import { exportProjectFile, exportWordFile } from "./data/file-export";
import { exportSealedProjectFile, writeUnlockedSealedFile } from "./data/file-export";
import { parseSealedEnvelope, resealProject, sealProject, unlockProject, type SealedEnvelope } from "./data/sealed-project";
import { Badge, Button, EmptyState, Input } from "./components/ui";
import { PasswordField } from "./components/PasswordField";
import { CompanyBrand } from "./components/CompanyBrand";
import { UpdateControl } from "./components/UpdateControl";
import { ProjectToolbarActions, type ProjectToolbarActionsProps } from "./components/ProjectToolbarActions";
import { TEMPLATE_REGISTRY } from "./templates/registry";
import { MainPageTemplate, type WorkspaceTab } from "./layouts/MainPageTemplate";
import { createResultWordDocument } from "./word-export/result-document";
import { collectProjectResultSections } from "./word-export/project-results";
import { RACK_MOUNTING_ID, emptyRackMountingData, reconcileRackMountingEditions, updateRackMountingData, upgradeRackMountingRules } from "./domain/rack-mounting";
import { applyTemperatureEditions, createTemperatureData, createTemperatureDataWithPointSetup, duplicateTemperatureData, TEMPERATURE_ITEM_ID, DEFAULT_TEMPERATURE_SETTINGS, upgradeTemperatureResultRules } from "./templates/temperature/calculations";
import { temperatureRunLabel } from "./templates/temperature/calculations";
import { createInitialH2Rows, H2_FAMILY_ID, h2RunName } from "./templates/annex-h2/calculations";
import { defaultInputTestSettings, inheritInputTestFuseDefaults } from "./templates/input-test/calculations";

const EDITIONS: Edition[] = ["2", "3", "4"];
const INPUT_TEST_VERIFICATION_ID = "family-input-test-verification";
type View = "editions" | "items" | "workspace";
const DEFAULT_TEST_RUN_ITEMS = new Set([
  H2_FAMILY_ID,
  "family-plug-torque",
  "family-blade-securement",
  "family-input-contact-security",
  "family-power-source-circuit-classification",
  "family-annex-q1",
  "family-mechanical-energy-fan-blades",
  RACK_MOUNTING_ID,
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
  const reconciled = reconcileRackMountingEditions(applyTemperatureEditions(state, selectedEditions), selectedEditions, activeRackEdition);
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

export function previewH2Project(): ProjectState {
  const project = newProject();
  const groupId = uid();
  return {
    ...project,
    fileName: "IEC-62368-1-H.2-預覽.iecproj",
    selectedEditions: ["2", "3", "4"],
    selectedTestItemIds: [H2_FAMILY_ID],
    activeTestItemId: H2_FAMILY_ID,
    activeGroupId: groupId,
    groupsByTestItem: { [H2_FAMILY_ID]: [{ id: groupId, name: "Test Run 1", sortOrder: 0, rows: createInitialH2Rows() }] },
  };
}

export function selectTestItem(state: ProjectState, item: TestItemDefinition): ProjectState {
  const storageId = dataFamilyId(item.id);
  const existing = state.groupsByTestItem[storageId];
  const createDefault = DEFAULT_TEST_RUN_ITEMS.has(item.id) && (!existing || existing.length === 0);
  const firstRun: MeasurementGroup | undefined = createDefault ? {
    id: uid(), name: "Test Run 1", sortOrder: 0,
    rows: TEMPLATE_REGISTRY[item.id]?.createInitialRows?.() ?? [],
    ...(item.id === RACK_MOUNTING_ID ? { rackMounting: emptyRackMountingData() } : {}),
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
  const [dirty, setDirty] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [closePromptOpen, setClosePromptOpen] = useState(false);
  const [closeBusy, setCloseBusy] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [sealOpen, setSealOpen] = useState(false);
  const [sealPassword, setSealPassword] = useState("");
  const [sealConfirm, setSealConfirm] = useState("");
  const [sealBusy, setSealBusy] = useState(false);
  const [unlockRequest, setUnlockRequest] = useState<{ path: string; envelope: SealedEnvelope } | null>(null);
  const [unlockPassword, setUnlockPassword] = useState("");
  const [unlockBusy, setUnlockBusy] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);
  const projectRef = useRef(project);
  const testDataHistoryRef = useRef(emptyTestDataHistory());
  const closeBusyRef = useRef(false);
  const plainSaveRef = useRef<Promise<unknown>>(Promise.resolve());
  const sealedWriteRef = useRef<Promise<unknown>>(Promise.resolve());
  const sealedSessionRef = useRef<{ path: string; envelope: SealedEnvelope; key: CryptoKey } | null>(null);
  const sourcePathRef = useRef<string | null>(null);
  const suspendPlainSaveRef = useRef(false);
  projectRef.current = project;

  useEffect(() => {
    void loadProject().then((stored) => {
      if (["b.2", "b.2.5"].includes(new URLSearchParams(window.location.search).get("preview") ?? "")) {
        setProject(previewInputTestProject());
        setView("workspace");
        return;
      }
      if (new URLSearchParams(window.location.search).get("preview") === "h.2") {
        setProject(previewH2Project());
        setView("workspace");
        return;
      }
      if (new URLSearchParams(window.location.search).get("preview") === "8.11") {
        setProject(previewRackMountingProject());
        setView("workspace");
        return;
      }
      if (new URLSearchParams(window.location.search).get("preview") === "4.7") {
        const item = getTestItemDefinition("family-plug-torque");
        if (item) {
          setProject(selectTestItem({ ...previewProject(), selectedTestItemIds: [item.id] }, item));
          setTab("results");
          setView("workspace");
          return;
        }
      }
      if (new URLSearchParams(window.location.search).get("preview") === "4.7ul-1") {
        const item = getTestItemDefinition("family-blade-securement");
        if (item) {
          setProject(selectTestItem({ ...previewProject(), selectedTestItemIds: [item.id] }, item));
          setTab(new URLSearchParams(window.location.search).get("tab") === "data" ? "data" : "results");
          setView("workspace");
          return;
        }
      }
      if (new URLSearchParams(window.location.search).get("preview") === "4.7ul-2") {
        const item = getTestItemDefinition("family-input-contact-security");
        if (item) {
          setProject(selectTestItem({ ...previewProject(), selectedTestItemIds: [item.id] }, item));
          setTab(new URLSearchParams(window.location.search).get("tab") === "data" ? "data" : "results");
          setView("workspace");
          return;
        }
      }
      if (new URLSearchParams(window.location.search).get("preview") === "main") {
        setProject(previewProject());
        setView("workspace");
        return;
      }
      if (!stored) { setHydrated(true); return; }
      const upgraded = upgradeTemperatureResultRules(upgradeRackMountingRules(stored));
      setProject(upgraded);
      if (upgraded !== stored) setDirty(true);
      setRackEdition(upgraded.selectedEditions[0] ?? "2");
      setView("editions");
      setHydrated(true);
    }).catch(() => window.alert("自動儲存資料讀取失敗；請先檢查或匯入原有案件，程式不會覆寫資料。"));
  }, []);

  useEffect(() => {
    if (!hydrated || !("__TAURI_INTERNALS__" in window) || new URLSearchParams(window.location.search).has("preview")) return;
    const timer = window.setTimeout(() => {
      if (projectRef.current.id !== project.id) return;
      if (sealedSessionRef.current?.envelope.projectId === project.id) {
        void persistSealed(project).catch(() => window.alert("加密案件自動儲存失敗；請勿關閉程式。"));
      } else if (!suspendPlainSaveRef.current) {
        plainSaveRef.current = invoke("save_project_snapshot", { snapshot: project }).catch(() => {
          window.alert("自動儲存失敗；請立即匯出案件檔。" );
        });
      }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [project, hydrated]);

  async function persistSealed(snapshot: ProjectState): Promise<void> {
    const session = sealedSessionRef.current;
    if (!session || session.envelope.projectId !== snapshot.id) return;
    const writing = sealedWriteRef.current.then(async () => {
      const next = await resealProject(session.envelope, session.key, snapshot);
      await writeUnlockedSealedFile(session.path, next);
      session.envelope = next;
    });
    sealedWriteRef.current = writing.catch(() => undefined);
    await writing;
  }

  async function prepareForUpdate(): Promise<void> {
    await plainSaveRef.current;
    const snapshot = projectRef.current;
    if (sealedSessionRef.current?.envelope.projectId === snapshot.id) {
      await persistSealed(snapshot);
    } else {
      await invoke("save_project_snapshot", { snapshot });
    }
  }

  useEffect(() => {
    if (!("__TAURI_INTERNALS__" in window)) return;
    let disposed = false;
    let unlisten: (() => void) | undefined;
    void getCurrentWindow().onCloseRequested((event) => {
      event.preventDefault();
      if (!closeBusyRef.current) setClosePromptOpen(true);
    }).then((stop) => {
      if (disposed) stop();
      else unlisten = stop;
    }).catch(() => window.alert("無法啟用關閉前提醒；請先匯出案件資料。"));
    return () => { disposed = true; unlisten?.(); };
  }, []);

  async function closeDesktop(exportFirst: boolean) {
    if (closeBusyRef.current) return;
    closeBusyRef.current = true;
    setCloseBusy(true);
    try {
      if (sealedSessionRef.current) await persistSealed(projectRef.current);
      if (exportFirst) {
        const snapshot = projectRef.current;
        if (!await exportProjectFile(snapshot)) {
          setClosePromptOpen(false);
          return;
        }
        if (projectRef.current === snapshot) setDirty(false);
      }
      if (sealedSessionRef.current?.envelope.projectId === projectRef.current.id) {
        await invoke("clear_case_autosave", { projectId: projectRef.current.id });
      }
      await getCurrentWindow().destroy();
    } catch (error) {
      window.alert(error instanceof Error ? error.message : exportFirst ? "案件匯出失敗，程式仍保持開啟。" : "無法關閉程式。");
    } finally {
      closeBusyRef.current = false;
      setCloseBusy(false);
    }
  }

  function update(mutator: (current: ProjectState) => ProjectState) {
    const current = projectRef.current;
    const next = mutator(current);
    if (next === current) return;
    if (view === "workspace" && tab === "data" && next.audit.at(-1)?.action !== "measurement.rows-initialized") {
      const focused = document.activeElement;
      const inputToken = focused instanceof HTMLInputElement && focused.type !== "checkbox" && focused.type !== "radio"
        ? focused : focused instanceof HTMLTextAreaElement ? focused : undefined;
      testDataHistoryRef.current = recordTestDataChange(testDataHistoryRef.current, current, next, inputToken);
    } else if (current.groupsByTestItem !== next.groupsByTestItem || testDataScope(current) !== testDataScope(next)) {
      testDataHistoryRef.current = emptyTestDataHistory();
    }
    projectRef.current = next;
    setProject(next);
    setDirty(true);
  }

  function stepTestData(direction: "undo" | "redo") {
    const focused = document.activeElement;
    const input = focused instanceof HTMLInputElement || focused instanceof HTMLTextAreaElement ? focused : null;
    if (input) input.blur(); // Cancel a pending delayed jump before restoring the value.
    const result = stepTestDataHistory(testDataHistoryRef.current, projectRef.current, direction);
    if (!result) return;
    testDataHistoryRef.current = result.history;
    projectRef.current = result.project;
    setProject(result.project);
    setDirty(true);
    if (input) window.setTimeout(() => { if (input.isConnected) input.focus(); }, 0);
  }

  async function resetCase() {
    if (resetBusy) return;
    setResetBusy(true);
    suspendPlainSaveRef.current = true;
    try {
      await plainSaveRef.current;
      await sealedWriteRef.current;
      const previous = projectRef.current;
      const next = audit(newProject(), "project.reset", previous.id, "使用者確認重置案件");
      if ("__TAURI_INTERNALS__" in window) {
        await invoke("reset_project_snapshot", { previousProjectId: previous.id, snapshot: next });
      } else {
        localStorage.removeItem("iec62368.mvp.project.v1");
        localStorage.removeItem("iec62368.sealed.autosave.v1");
      }
      sealedSessionRef.current = null;
      sourcePathRef.current = null;
      if (new URLSearchParams(window.location.search).has("preview")) {
        const url = new URL(window.location.href);
        url.searchParams.delete("preview");
        url.searchParams.delete("tab");
        window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
      }
      projectRef.current = next;
      testDataHistoryRef.current = emptyTestDataHistory();
      setProject(next);
      setView("editions");
      setTab("data");
      setRackEdition("2");
      setDirty(false);
      setResetOpen(false);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "重置失敗；原案件資料仍保留。");
    } finally {
      suspendPlainSaveRef.current = false;
      setResetBusy(false);
    }
  }

  async function exportSnapshot() {
    try {
      if (sealedSessionRef.current) await persistSealed(project);
      if (await exportProjectFile(project)) {
        if (projectRef.current === project) setDirty(false);
      }
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "案件匯出失敗，資料未變更。");
    }
  }

  async function finishSeal() {
    if (sealBusy) return;
    if (!sealPassword || sealPassword !== sealConfirm) {
      window.alert("請輸入相同的案件密碼兩次。");
      return;
    }
    setSealBusy(true);
    suspendPlainSaveRef.current = true;
    try {
      await plainSaveRef.current;
      await persistSealed(projectRef.current);
      const snapshot = projectRef.current;
      const sealed = await sealProject(snapshot, sealPassword);
      const path = await exportSealedProjectFile(snapshot, sealed.envelope);
      if (!path) return;
      if ("__TAURI_INTERNALS__" in window) {
        const written = await invoke<string>("read_sealed_project_file", { path });
        const envelope = parseSealedEnvelope(written);
        if (!envelope || (await unlockProject(envelope, sealPassword)).project.id !== snapshot.id) {
          throw new Error("結案檔重新開啟驗證失敗；原案件資料仍保留。");
        }
        await invoke("clear_case_autosave", { projectId: snapshot.id });
        const source = sourcePathRef.current;
        if (source && source.toLowerCase() !== path.toLowerCase()) {
          await invoke("delete_plain_project_source", { path: source, projectId: snapshot.id });
        }
      } else {
        localStorage.removeItem("iec62368.mvp.project.v1");
      }
      sealedSessionRef.current = { path, envelope: sealed.envelope, key: sealed.key };
      sourcePathRef.current = null;
      setDirty(false);
      setSealOpen(false);
      setSealPassword("");
      setSealConfirm("");
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "結案失敗；原案件資料仍保留。");
    } finally {
      suspendPlainSaveRef.current = false;
      setSealBusy(false);
    }
  }

  async function exportAllResultsWord() {
    if (!project.selectedTestItemIds.length) return;
    const name = `${project.fileName.replace(/\.iecproj$/i, "")}-所有測試項目-計算結果`.replace(/[<>:"/\\|?*]/g, "_") + ".docx";
    try {
      await exportWordFile(name, () => createResultWordDocument("IEC 62368-1 所有測試項目計算結果", collectProjectResultSections(project)));
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "Word 匯出失敗，資料未變更。");
    }
  }

  async function importDesktopProject() {
    try {
      const path = await open({ multiple: false, directory: false, filters: [{ name: "IEC 案件", extensions: ["iecproj"] }] });
      if (typeof path !== "string") return;
      await persistSealed(projectRef.current);
      const raw = await invoke<string>("read_sealed_project_file", { path }).catch(() => null);
      const envelope = raw ? parseSealedEnvelope(raw) : null;
      if (envelope) {
        setUnlockRequest({ path, envelope });
        setUnlockPassword("");
        return;
      }
      const loaded = upgradeTemperatureResultRules(upgradeRackMountingRules(await invoke<ProjectState>("open_project", { path })));
      sealedSessionRef.current = null;
      sourcePathRef.current = path;
      setProject(loaded);
      testDataHistoryRef.current = emptyTestDataHistory();
      setView(loaded.selectedTestItemIds.length ? "workspace" : loaded.selectedEditions.length ? "items" : "editions");
      setDirty(false);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "案件匯入失敗，原有資料未變更。");
    }
  }

  async function finishUnlock() {
    if (!unlockRequest || unlockBusy) return;
    setUnlockBusy(true);
    try {
      const unlocked = await unlockProject(unlockRequest.envelope, unlockPassword);
      await persistSealed(projectRef.current);
      if ("__TAURI_INTERNALS__" in window) await invoke("clear_case_autosave", { projectId: unlocked.project.id });
      const loaded = upgradeTemperatureResultRules(upgradeRackMountingRules(unlocked.project));
      sealedSessionRef.current = { path: unlockRequest.path, envelope: unlocked.envelope, key: unlocked.key };
      sourcePathRef.current = null;
      setProject(loaded);
      testDataHistoryRef.current = emptyTestDataHistory();
      setView(loaded.selectedTestItemIds.length ? "workspace" : loaded.selectedEditions.length ? "items" : "editions");
      setDirty(false);
      setUnlockRequest(null);
      setUnlockPassword("");
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "解鎖失敗。");
    } finally {
      setUnlockBusy(false);
    }
  }

  async function importSnapshot(file?: File) {
    if (!file) return;
    const raw = await file.text();
    const envelope = parseSealedEnvelope(raw);
    if (envelope) {
      setUnlockRequest({ path: "browser-download", envelope });
      return;
    }
    const loaded = upgradeTemperatureResultRules(upgradeRackMountingRules(deserializeProject(raw)));
    sealedSessionRef.current = null;
    setProject(loaded);
    testDataHistoryRef.current = emptyTestDataHistory();
    setRackEdition(loaded.selectedEditions[0] ?? "2");
    setView(loaded.selectedTestItemIds.length ? "workspace" : loaded.selectedEditions.length ? "items" : "editions");
    setDirty(true);
  }

  const workspaceCatalog = [...TEST_CATALOG, ...LEGACY_TEST_CATALOG];
  const activeItem = workspaceCatalog.find((item) => item.id === project.activeTestItemId) ?? workspaceCatalog.find((item) => project.selectedTestItemIds.includes(item.id));
  const groups = activeItem ? project.groupsByTestItem[dataFamilyId(activeItem.id)] ?? [] : [];
  const activeRuns = groups.filter((group) => !group.voidedAt).sort((left, right) => left.sortOrder - right.sortOrder);
  const activeGroup = groups.find((group) => group.id === project.activeGroupId && !group.voidedAt) ?? groups.find((group) => !group.voidedAt);
  const activeRackEdition = project.selectedEditions.includes(rackEdition) ? rackEdition : project.selectedEditions[0] ?? "2";
  const toolbarActions: ProjectToolbarActionsProps = {
    onCloseCase: () => setSealOpen(true),
    onReset: () => setResetOpen(true),
    onImport: () => { if ("__TAURI_INTERNALS__" in window) void importDesktopProject(); else importRef.current?.click(); },
    onExport: () => void exportSnapshot(),
    onExportWord: () => void exportAllResultsWord(),
    canExportWord: project.selectedTestItemIds.length > 0,
  };

  return (
    <div className="app-shell">
      {view !== "workspace" && <header className="topbar main-toolbar">
        <CompanyBrand />
        <div className="file-title"><strong>{project.fileName}</strong><span>IEC 62368-1 測試資料</span></div>
        <div className="topbar-editions">{project.selectedEditions.map((edition) => <Badge key={edition}>第 {edition} 版</Badge>)}</div>
        <div className="spacer" />
        <UpdateControl prepareForInstall={prepareForUpdate} />
        <ProjectToolbarActions {...toolbarActions} />
      </header>}
      <input ref={importRef} hidden type="file" accept=".iecproj,.json" onChange={(event) => void importSnapshot(event.target.files?.[0])} />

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
          prepareForUpdate={prepareForUpdate}
          testItems={workspaceCatalog.filter((item) => project.selectedTestItemIds.includes(item.id))}
          activeItem={activeItem}
          activeTab={tab}
          secondarySidebar={<GroupSidebar project={project} activeItemId={activeItem?.id} groups={groups} update={update} />}
          {...toolbarActions}
          onSelectItem={(item) => update((state) => selectTestItem(state, item))}
          canStepBack={testDataHistoryRef.current.scope === testDataScope(project) && testDataHistoryRef.current.undo.length > 0}
          canStepForward={testDataHistoryRef.current.scope === testDataScope(project) && testDataHistoryRef.current.redo.length > 0}
          onStepBack={() => stepTestData("undo")}
          onStepForward={() => stepTestData("redo")}
          onManageItems={() => setView("items")}
          onTabChange={setTab}
        >
          {activeItem && <>
            {tab === "data" && (activeGroup ? (() => { const Editor = TEMPLATE_REGISTRY[activeItem.id]?.editor; return Editor ? <Editor project={project} projectId={project.id} group={activeGroup} activeItemId={activeItem.id} selectedEditions={project.selectedEditions} activeEdition={activeRackEdition} onEditionChange={setRackEdition} update={update} /> : <NoticePanel title="模板尚未實作">此測項已預留資料模型，之後可在獨立模板目錄完成再註冊整合。</NoticePanel>; })() : <EmptyState title="尚無資料組">從第二層側邊欄新增第一個 {activeItem.groupLabel}。</EmptyState>)}
            {tab === "results" && (activeGroup ? (() => { const ResultEditor = TEMPLATE_REGISTRY[activeItem.id]?.resultEditor; return ResultEditor ? activeItem.id === TEMPERATURE_ITEM_ID ? <div className="all-results"><h2>全部 {activeItem.groupLabel} 計算結果</h2>{activeRuns.map((run) => <ResultEditor key={run.id} project={project} projectId={project.id} group={run} groups={groups} activeItemId={activeItem.id} selectedEditions={project.selectedEditions} activeEdition={activeRackEdition} onEditionChange={setRackEdition} update={update} />)}</div> : <ResultEditor project={project} projectId={project.id} group={activeGroup} groups={groups} activeItemId={activeItem.id} selectedEditions={project.selectedEditions} activeEdition={activeRackEdition} onEditionChange={setRackEdition} update={update} /> : <NoticePanel title="計算結果尚未啟用">正式公式與限制值尚未提供。結果會保留完整精度與規則版本，不會只保存畫面四捨五入值。</NoticePanel>; })() : <EmptyState title="尚無資料組">從第二層側邊欄新增第一個 {activeItem.groupLabel}。</EmptyState>)}
          </>}
        </MainPageTemplate>
      )}
      {resetOpen && <div className="temp-customer-overlay" onKeyDown={(event) => { if (event.key === "Escape" && !resetBusy) setResetOpen(false); }}>
        <div className="temp-customer-dialog" role="dialog" aria-modal="true" aria-label="確認重置案件">
          <h2>確定要重置目前案件嗎？</h2>
          <p>確認後將清空所有測試項目的測試資料、計算結果及本機自動儲存，並返回版本選擇頁面。已匯出的案件檔不會變動。</p>
          <div className="temp-customer-actions">
            <Button className="button-ghost" autoFocus disabled={resetBusy} onClick={() => setResetOpen(false)}>取消</Button>
            <Button className="reset-confirm-button" disabled={resetBusy} onClick={() => void resetCase()}>{resetBusy ? "重置中…" : "確認重置"}</Button>
          </div>
        </div>
      </div>}
      {closePromptOpen && <div className="temp-customer-overlay" onKeyDown={(event) => { if (event.key === "Escape" && !closeBusy) setClosePromptOpen(false); }}>
        <div className="temp-customer-dialog" role="dialog" aria-modal="true" aria-label="關閉程式前匯出資料">
          <h2>關閉程式前要先匯出資料嗎？</h2>
          <p>選擇「是」會先匯出目前案件，完成後才關閉程式；選擇「否」會直接關閉。</p>
          <div className="temp-customer-actions">
            <Button className="button-ghost" autoFocus disabled={closeBusy} onClick={() => setClosePromptOpen(false)}>取消關閉</Button>
            <Button className="button-ghost" disabled={closeBusy} onClick={() => void closeDesktop(false)}>否，直接關閉</Button>
            <Button disabled={closeBusy || !hydrated} onClick={() => void closeDesktop(true)}>{closeBusy ? "處理中…" : "是，先匯出"}</Button>
          </div>
        </div>
      </div>}
      {sealOpen && <div className="temp-customer-overlay">
        <div className="temp-customer-dialog" role="dialog" aria-modal="true" aria-label="結案加密">
          <h2>結案</h2>
          <p>設定案件密碼並產生加密案件檔。成功驗證後，清除本機此案件的明文自動儲存。</p>
          <PasswordField label="案件密碼" autoComplete="new-password" value={sealPassword} onChange={(event) => setSealPassword(event.target.value)} />
          <PasswordField label="再次輸入密碼" autoComplete="new-password" value={sealConfirm} onChange={(event) => setSealConfirm(event.target.value)} />
          <div className="temp-customer-actions">
            <Button className="button-ghost" disabled={sealBusy} onClick={() => setSealOpen(false)}>取消</Button>
            <Button disabled={sealBusy || !sealPassword || sealPassword !== sealConfirm} onClick={() => void finishSeal()}>{sealBusy ? "處理中…" : "加密並結案"}</Button>
          </div>
        </div>
      </div>}
      {unlockRequest && <div className="temp-customer-overlay">
        <div className="temp-customer-dialog" role="dialog" aria-modal="true" aria-label="解鎖案件">
          <h2>解鎖案件</h2>
          <p>輸入案件密碼或備用解鎖密碼。</p>
          <PasswordField label="解鎖密碼" autoComplete="current-password" value={unlockPassword} onChange={(event) => setUnlockPassword(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") void finishUnlock(); }} />
          <div className="temp-customer-actions">
            <Button className="button-ghost" disabled={unlockBusy} onClick={() => setUnlockRequest(null)}>取消</Button>
            <Button disabled={unlockBusy || !unlockPassword} onClick={() => void finishUnlock()}>{unlockBusy ? "解鎖中…" : "解鎖"}</Button>
          </div>
        </div>
      </div>}
    </div>
  );
}

function EditionStep({ project, update, activeRackEdition, next }: { project: ProjectState; update: (fn: (p: ProjectState) => ProjectState) => void; activeRackEdition: Edition; next: () => void }) {
  return <main className="setup-page"><div className="stepper"><span className="current">1</span><i /><span>2</span><div><strong>確認 IEC 版本</strong><small>可複選適用版本</small></div></div><div className="setup-card"><div className="eyebrow">版本確認 · 步驟 1 / 2</div><h1>請確認這個案件適用的 IEC 版本</h1><p className="lead">版本是案件的適用條件。之後可針對相同原始資料，使用各版獨立規則計算與判定。</p><div className="edition-grid">{EDITIONS.map((edition) => { const selected = project.selectedEditions.includes(edition); return <button key={edition} className={selected ? "selected" : ""} onClick={() => update((state) => toggleEdition(state, edition, activeRackEdition))}><span className="check">{selected ? "✓" : ""}</span><strong>IEC 62368-1</strong><b>第 {edition} 版</b><small>{edition === "2" ? "Edition 2.0" : edition === "3" ? "Edition 3.0" : "Edition 4.0"}</small></button>; })}</div><div className="demo-warning">目前僅建立資料架構與示範測項，不含正式標準內容或限制值。</div><div className="setup-actions"><Button disabled={!project.selectedEditions.length} onClick={next}>下一步：選擇測試項目 <ChevronRight size={16} /></Button></div></div></main>;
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
  const [choosingCustomer, setChoosingCustomer] = useState(false);
  const [copyStep, setCopyStep] = useState<"names" | "limits" | null>(null);
  const [copyNames, setCopyNames] = useState(false);
  const [customerChoice, setCustomerChoice] = useState<"other" | "advantech">("other");
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [voidTargetId, setVoidTargetId] = useState<string | null>(null);
  const activeItem = TEST_CATALOG.find((item) => item.id === activeItemId);
  const groupLabel = activeItem?.groupLabel ?? "資料組";
  const active = groups.filter((group) => !group.voidedAt);
  const previousRun = [...active].sort((a, b) => a.sortOrder - b.sortOrder).at(-1);
  const voidTarget = groups.find((group) => group.id === voidTargetId);
  useEffect(() => {
    if (!openMenuId) return;
    function closeOutside(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Element) || target.closest("[data-group-menu]")?.getAttribute("data-group-menu") !== openMenuId) setOpenMenuId(null);
    }
    function closeEscape(event: KeyboardEvent) { if (event.key === "Escape") setOpenMenuId(null); }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeEscape);
    return () => { document.removeEventListener("pointerdown", closeOutside); document.removeEventListener("keydown", closeEscape); };
  }, [openMenuId]);
  function replace(next: MeasurementGroup[], action: string, entityId: string, detail: string) { if (!activeItemId) return; update((state) => audit({ ...state, groupsByTestItem: { ...state.groupsByTestItem, [dataFamilyId(activeItemId)]: next }, activeGroupId: state.activeGroupId ?? next.find((g) => !g.voidedAt)?.id }, action, entityId, detail)); }
  function addWithCustomer(customer?: "other" | "advantech", copyPointNames = false, copyLimits = false) {
    if (!activeItemId) return;
    const createInitialRows = TEMPLATE_REGISTRY[activeItemId]?.createInitialRows ?? (() => [{ id: uid(), sequence: 1, torqueNm: "", note: "" }]);
    const start = Math.max(0, ...groups.map((group) => group.sortOrder + 1));
    const amount = Number.isFinite(count) ? Math.max(1, Math.min(50, Math.trunc(count))) : 1;
    const firstRun = [...groups].filter((group) => !group.voidedAt).sort((a, b) => a.sortOrder - b.sortOrder)[0];
    let source = previousRun?.temperature;
    const inheritedTmaC = firstRun?.temperature?.tmaC ?? project.temperatureSettings?.tmaC ?? "";
    const selectedCustomer = customer ?? project.temperatureSettings?.customer;
    const created = Array.from({ length: amount }, (_, index) => {
      const temperature = activeItemId === TEMPERATURE_ITEM_ID ? { ...(source && (copyPointNames || copyLimits) ? createTemperatureDataWithPointSetup(source, selectedCustomer, { names: copyPointNames, limits: copyLimits }) : createTemperatureData(selectedCustomer)), tmaC: inheritedTmaC, tmaInheritedFromFirstRun: Boolean(firstRun) } : undefined;
      const inputTestSettings = activeItemId === INPUT_TEST_VERIFICATION_ID && firstRun
        ? inheritInputTestFuseDefaults(defaultInputTestSettings(), firstRun.inputTestSettings ?? defaultInputTestSettings()) : undefined;
      if (temperature) source = temperature;
      return { id: uid(), name: `${activeItem?.groupLabel ?? "資料組"} ${start + index + 1}`, sortOrder: start + index, rows: createInitialRows(), ...(temperature ? { temperature } : {}), ...(inputTestSettings ? { inputTestSettings } : {}) };
    });
    update((state) => audit({ ...state, temperatureSettings: customer ? { ...(state.temperatureSettings ?? DEFAULT_TEMPERATURE_SETTINGS), customer } : state.temperatureSettings,
      groupsByTestItem: { ...state.groupsByTestItem, [dataFamilyId(activeItemId)]: [...(state.groupsByTestItem[dataFamilyId(activeItemId)] ?? []), ...created] }, activeGroupId: created[0].id }, "group.created", created[0].id, `新增 ${created.length} 組${customer ? `；客戶類型：${customer === "other" ? "其它客戶" : "研華"}` : ""}${activeItemId === TEMPERATURE_ITEM_ID && previousRun ? `；來源：${previousRun.name}；點位：${copyPointNames ? "沿用" : "不沿用"}；限制值：${copyLimits ? "沿用" : "不沿用"}` : ""}`));
  }
  function add() {
    if (activeItemId === TEMPERATURE_ITEM_ID && groups.length === 0) { setCustomerChoice("other"); setChoosingCustomer(true); return; }
    if (activeItemId === TEMPERATURE_ITEM_ID) { setCopyStep("names"); return; }
    addWithCustomer();
  }
  function rename(group: MeasurementGroup) { const value = prompt("資料組名稱", activeItemId === TEMPERATURE_ITEM_ID ? temperatureRunLabel(group.name) : group.name)?.trim(); if (value) replace(groups.map((g) => g.id === group.id ? { ...g, name: value } : g), "group.renamed", group.id, `${group.name} → ${value}`); }
  function duplicate(group: MeasurementGroup) { const copy = { ...duplicateMeasurementGroup(group, `${group.name} 副本`, active.length), temperature: group.temperature ? duplicateTemperatureData(group.temperature) : undefined }; replace([...groups, copy], "group.duplicated", copy.id, `複製自 ${group.id}`); update((state) => ({ ...state, activeGroupId: copy.id })); }
  function move(group: MeasurementGroup, delta: number) { const ordered = [...active].sort((a, b) => a.sortOrder - b.sortOrder); const index = ordered.findIndex((g) => g.id === group.id); const target = ordered[index + delta]; if (!target) return; replace(groups.map((g) => g.id === group.id ? { ...g, sortOrder: target.sortOrder } : g.id === target.id ? { ...g, sortOrder: group.sortOrder } : g), "group.reordered", group.id, delta < 0 ? "上移" : "下移"); }
  function voidGroup(group: MeasurementGroup) {
    if (!activeItemId) return;
    const reason = "使用者確認刪除";
    const now = new Date().toISOString();
    update((state) => {
      const currentGroups = state.groupsByTestItem[dataFamilyId(activeItemId)] ?? [];
      const nextGroups = currentGroups.map((item) => item.id === group.id ? { ...item, voidedAt: now, voidedBy: "目前使用者", voidReason: reason } : item);
      const nextActiveId = state.activeGroupId === group.id ? nextGroups.find((item) => !item.voidedAt)?.id : state.activeGroupId;
      return audit({ ...state, groupsByTestItem: { ...state.groupsByTestItem, [dataFamilyId(activeItemId)]: nextGroups }, activeGroupId: nextActiveId }, "group.voided", group.id, reason);
    });
    setVoidTargetId(null);
  }
  function displayName(group: MeasurementGroup) {
    if (activeItemId === H2_FAMILY_ID && group.h2Condition) return h2RunName(group.h2Condition, group.h2FaultDescription);
    if (activeItemId === "family-y43-tensile-elongation" && group.y43ManufacturerModel?.trim()) return group.y43ManufacturerModel.trim();
    if (activeItemId === "family-m4-drop" && group.m44Type?.trim()) return group.m44Type.trim();
    if (activeItemId === "family-atx-formula") return group.name;
    if (activeItemId === TEMPERATURE_ITEM_ID) return temperatureRunLabel(group.name);
    return group.eutDescription?.trim() || group.name;
  }
  return <aside className="secondary-sidebar"><div className="sidebar-heading"><span>{activeItem?.groupLabel ?? "資料組"}</span><Badge tone="muted">{active.length}</Badge></div><div className="batch-add"><Input type="number" min={1} max={50} value={count} onChange={(e) => setCount(Number(e.target.value))} /><Button onClick={add}><Plus size={15} />新增</Button></div><div className="group-list">{active.sort((a, b) => a.sortOrder - b.sortOrder).map((group) => <div className={`group-row ${project.activeGroupId === group.id ? "active" : ""}`} key={group.id}><button className="group-select" onClick={() => { setOpenMenuId(null); update((state) => ({ ...state, activeGroupId: group.id })); }}><GripVertical size={14} /><span>{displayName(group)}</span><small>{activeItemId === RACK_MOUNTING_ID ? "8.11 資料" : `${measurementRowCount(group)} 列`}</small></button><div data-group-menu={group.id}><button className="group-menu-trigger" aria-label={`${group.name} 更多操作`} aria-expanded={openMenuId === group.id} aria-haspopup="menu" onClick={() => setOpenMenuId(openMenuId === group.id ? null : group.id)}><MoreHorizontal size={15} /></button>{openMenuId === group.id && <div className="context-menu" role="menu"><button role="menuitem" onClick={() => { setOpenMenuId(null); rename(group); }}>重新命名</button><button role="menuitem" onClick={() => { setOpenMenuId(null); duplicate(group); }}><Copy size={13} />複製</button><button role="menuitem" onClick={() => { setOpenMenuId(null); move(group, -1); }}>上移</button><button role="menuitem" onClick={() => { setOpenMenuId(null); move(group, 1); }}>下移</button><button role="menuitem" className="danger" onClick={() => { setOpenMenuId(null); setVoidTargetId(group.id); }}><Trash2 size={13} />刪除</button></div>}</div></div>)}</div>{groups.some((g) => g.voidedAt) && <div className="void-summary"><Archive size={14} />已作廢 {groups.filter((g) => g.voidedAt).length} 組（保留稽核）</div>}
    {voidTarget && <div className="temp-customer-overlay" onKeyDown={(event) => { if (event.key === "Escape") setVoidTargetId(null); }}><div className="temp-customer-dialog" role="dialog" aria-modal="true" aria-label={`刪除 ${groupLabel}`}><h2>刪除 {voidTarget.name}？</h2><p>確認後，此 {groupLabel} 會從清單移除；原始資料與操作紀錄依稽核規範保留。</p><div className="temp-customer-actions"><Button className="button-ghost" onClick={() => setVoidTargetId(null)}>取消</Button><Button autoFocus onClick={() => voidGroup(voidTarget)}>確認刪除</Button></div></div></div>}
    {choosingCustomer && <div className="temp-customer-overlay" onKeyDown={(event) => { if (event.key === "Escape") setChoosingCustomer(false); }}><div className="temp-customer-dialog" role="dialog" aria-modal="true" aria-label="選擇客戶類型"><h2>選擇客戶類型</h2><p>建立第一筆 Test Run 前，請選擇測試資料表格。後續 Test Run 會沿用此設定。</p><div className="temp-customer-options" role="radiogroup" aria-label="客戶類型"><label><input autoFocus type="radio" name="first-run-customer" checked={customerChoice === "other"} onChange={() => setCustomerChoice("other")} />其它客戶</label><label><input type="radio" name="first-run-customer" checked={customerChoice === "advantech"} onChange={() => setCustomerChoice("advantech")} />研華</label></div><div className="temp-customer-actions"><Button className="button-ghost" onClick={() => setChoosingCustomer(false)}>取消</Button><Button onClick={() => { addWithCustomer(customerChoice); setChoosingCustomer(false); }}>建立 Test Run</Button></div></div></div>}
    {copyStep && <div className="temp-customer-overlay" onKeyDown={(event) => { if (event.key === "Escape") setCopyStep(null); }}><div className="temp-customer-dialog" role="dialog" aria-modal="true" aria-label={copyStep === "names" ? "沿用溫升點位" : "沿用限制值"}><h2>沿用上一個 Test Run 的{copyStep === "names" ? "溫升點位" : "限制值"}？</h2><p>來源：{previousRun ? temperatureRunLabel(previousRun.name) : "上一個 Test Run"}。{copyStep === "names" ? "沿用點位名稱與類別。" : "限制值可獨立選擇是否沿用。"}PDF 通道、實測值及計算結果不會帶入。</p><div className="temp-customer-actions"><Button className="button-ghost" onClick={() => setCopyStep(null)}>取消</Button><Button className="button-ghost" onClick={() => { if (copyStep === "names") { setCopyNames(false); setCopyStep("limits"); } else { addWithCustomer(undefined, copyNames, false); setCopyStep(null); } }}>不沿用</Button><Button autoFocus onClick={() => { if (copyStep === "names") { setCopyNames(true); setCopyStep("limits"); } else { addWithCustomer(undefined, copyNames, true); setCopyStep(null); } }}>沿用</Button></div></div></div>}
  </aside>;
}

function measurementRowCount(group: MeasurementGroup) {
  return group.powerSourceTables?.reduce((total, table) => total + table.rows.length, 0) ?? group.rows.length;
}

function NoticePanel({ title, children }: { title: string; children: React.ReactNode }) { return <div className="notice-panel"><FlaskConical size={22} /><div><h2>{title}</h2><p>{children}</p></div></div>; }
