// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App, GroupSidebar, previewInputTestProject, previewRackMountingProject, selectTestItem } from "./App";
import { newProject, previewProject } from "./domain/model";
import { getTestItemDefinition } from "./domain/catalog";
import { deserializeProject, serializeProject } from "./data/project-store";

afterEach(() => { cleanup(); localStorage.clear(); });

describe("startup version confirmation", () => {
  it("shows the shared project actions on edition and test item selection pages", async () => {
    render(<App />);
    await screen.findByRole("heading", { name: "請確認這個案件適用的 IEC 版本" });
    for (const name of ["結案", "重置", "匯入", "匯出", "匯出 Word"]) {
      expect(screen.getByRole("button", { name })).toBeTruthy();
    }
    expect(screen.getByRole("button", { name: "匯出 Word" }).hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /第 2 版/ }));
    fireEvent.click(screen.getByRole("button", { name: /下一步：選擇測試項目/ }));
    expect(screen.getByRole("heading", { name: "選擇測試項目" })).toBeTruthy();
    for (const name of ["結案", "重置", "匯入", "匯出", "匯出 Word"]) {
      expect(screen.getByRole("button", { name })).toBeTruthy();
    }
    fireEvent.click(screen.getByRole("button", { name: "重置" }));
    expect(screen.getByRole("dialog", { name: "確認重置案件" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    expect(screen.getByRole("heading", { name: "選擇測試項目" })).toBeTruthy();
  });

  it("shows saved editions first and opens the saved workspace only after confirmation", async () => {
    const saved = previewRackMountingProject();
    localStorage.setItem("iec62368.mvp.project.v1", serializeProject(saved));
    render(<App />);

    await screen.findByText(saved.fileName);
    expect(screen.getByRole("heading", { name: "請確認這個案件適用的 IEC 版本" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /第 2 版/ }).classList.contains("selected")).toBe(true);
    expect(screen.getByRole("button", { name: /第 3 版/ }).classList.contains("selected")).toBe(true);
    expect(screen.getByRole("button", { name: /第 4 版/ }).classList.contains("selected")).toBe(true);
    expect(screen.queryByRole("tablist", { name: "測項工作區" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /下一步：選擇測試項目/ }));
    expect(screen.getByRole("heading", { name: "選擇測試項目" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /進入工作區/ }));
    expect(screen.getByRole("tablist", { name: "測項工作區" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Test Run 1.*8\.11 資料/ })).toBeTruthy();
    expect(localStorage.getItem("iec62368.mvp.project.v1")).toBe(serializeProject(saved));
  });
});

describe("B.2.5 verification preview", () => {
  it("opens the verification data page with Test Run 1 and eight rows on reload", () => {
    const project = previewInputTestProject();
    expect(project.activeTestItemId).toBe("family-input-test-verification");
    expect(project.selectedTestItemIds).toEqual(["family-input-test-verification"]);
    expect(project.groupsByTestItem["family-input-test-verification"][0].name).toBe("Test Run 1");
    expect(project.groupsByTestItem["family-input-test-verification"][0].rows).toHaveLength(8);
  });

  it("undoes and redoes an input edit without leaving the current test data", async () => {
    window.history.replaceState({}, "", "?preview=b.2.5");
    try {
      render(<App />);
      const input = await screen.findByRole("textbox", { name: "第 1 行 uV" }) as HTMLInputElement;
      fireEvent.change(input, { target: { value: "90" } });
      expect(input.value).toBe("90");
      fireEvent.click(screen.getByRole("button", { name: "上一步" }));
      expect(input.value).toBe("");
      fireEvent.keyDown(input, { key: "ArrowDown", altKey: true });
      expect(input.value).toBe("90");
      expect(screen.getByRole("tab", { name: "測試資料" }).getAttribute("aria-selected")).toBe("true");
    } finally {
      window.history.replaceState({}, "", "/");
    }
  });
});

describe("8.11 full-program preview", () => {
  it("opens a populated Test Run for E2/E3/E4", () => {
    const project = previewRackMountingProject();
    expect(project.activeTestItemId).toBe("family-rack-mounting");
    expect(project.selectedEditions).toEqual(["2", "3", "4"]);
    expect(project.groupsByTestItem["family-rack-mounting"][0].rackMounting?.resultE2?.selectedKg).toBe("104.1");
    expect(project.groupsByTestItem["family-rack-mounting"][0].rackMounting?.resultE34?.selectedKg).toBe("81.7");
  });
});

describe("4.7 result preview", () => {
  it("opens the calculation result table directly", async () => {
    window.history.replaceState({}, "", "?preview=4.7");
    try {
      render(<App />);
      expect(await screen.findByRole("table", { name: "4.7 計算結果" })).toBeTruthy();
      expect(screen.getByRole("tab", { name: "計算結果" }).getAttribute("aria-selected")).toBe("true");
    } finally {
      window.history.replaceState({}, "", "/");
    }
  });
});

describe("4.7 UL blade securement result preview", () => {
  it("opens the five-column calculation result table directly", async () => {
    window.history.replaceState({}, "", "?preview=4.7ul-1");
    try {
      render(<App />);
      expect(await screen.findByRole("table", { name: "4.7 UL blade securement 計算結果" })).toBeTruthy();
      expect(screen.getByRole("tab", { name: "計算結果" }).getAttribute("aria-selected")).toBe("true");
    } finally {
      window.history.replaceState({}, "", "/");
    }
  });

  it("can open the data page for checking the three delete controls", async () => {
    window.history.replaceState({}, "", "?preview=4.7ul-1&tab=data");
    try {
      render(<App />);
      expect(await screen.findByTitle("刪除第 4 列 Earthing Pin")).toBeTruthy();
      expect(screen.getAllByTitle(/^刪除第 \d+ 列 Earthing Pin$/)).toHaveLength(3);
      expect(screen.getByRole("tab", { name: "測試資料" }).getAttribute("aria-selected")).toBe("true");
    } finally {
      window.history.replaceState({}, "", "/");
    }
  });
});

describe("4.7 UL input contacts preview", () => {
  it("opens the four-column result table directly", async () => {
    window.history.replaceState({}, "", "?preview=4.7ul-2");
    try {
      render(<App />);
      expect(await screen.findByRole("table", { name: "4.7 UL input contacts 計算結果" })).toBeTruthy();
      expect(screen.getByRole("tab", { name: "計算結果" }).getAttribute("aria-selected")).toBe("true");
    } finally {
      window.history.replaceState({}, "", "/");
    }
  });
});

describe("GroupSidebar Test Run menu", () => {
  it("closes an open menu when clicking outside or pressing Escape", () => {
    const project = previewProject();
    const groups = project.groupsByTestItem["family-plug-torque"];
    const view = render(<GroupSidebar project={project} activeItemId="family-plug-torque" groups={groups} update={vi.fn()} />);
    const trigger = view.getByRole("button", { name: "Test Run 1 更多操作" });
    fireEvent.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    fireEvent.pointerDown(document.body);
    expect(trigger.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(trigger);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });
});

describe("Annex Q.1 selection", () => {
  it("creates one default five-row Test Run on first selection", () => {
    const item = getTestItemDefinition("family-annex-q1")!;
    const selected = selectTestItem(previewProject(), item);
    expect(selected.groupsByTestItem[item.id]).toHaveLength(1);
    expect(selected.groupsByTestItem[item.id][0].rows).toHaveLength(5);
    expect(selected.activeGroupId).toBe(selected.groupsByTestItem[item.id][0].id);
    expect(selectTestItem(selected, item).groupsByTestItem[item.id]).toHaveLength(1);
  });
});

describe("4.7 and 6.2.2 default Test Runs", () => {
  it("reserves one independent Test Run 1 for each item and preserves it on reselection and reopen", () => {
    const initialRows = new Map([
      ["family-plug-torque", 3],
      ["family-blade-securement", 12],
      ["family-input-contact-security", 12],
      ["family-power-source-circuit-classification", 5],
    ]);
    let project = newProject();
    for (const [id, rowCount] of initialRows) {
      const item = getTestItemDefinition(id)!;
      project = selectTestItem(project, item);
      const run = project.groupsByTestItem[id][0];
      expect(project.groupsByTestItem[id]).toHaveLength(1);
      expect(run.name).toBe("Test Run 1");
      expect(run.rows).toHaveLength(rowCount);
      expect(project.activeGroupId).toBe(run.id);
      expect(selectTestItem(project, item).groupsByTestItem[id][0].id).toBe(run.id);
    }
    const reopened = deserializeProject(serializeProject(project));
    for (const id of initialRows.keys()) {
      const item = getTestItemDefinition(id)!;
      const selected = selectTestItem(reopened, item);
      expect(selected.groupsByTestItem[id]).toHaveLength(1);
      expect(selected.groupsByTestItem[id][0].id).toBe(project.groupsByTestItem[id][0].id);
    }
  });
});

describe("Annex G.15 shared Test Runs", () => {
  it("creates one empty Test Run 1 for either shared clause and keeps it when switching", () => {
    const e2 = getTestItemDefinition("family-tubing-compatibility-e2")!;
    const e34 = getTestItemDefinition("family-tubing-compatibility")!;
    const first = selectTestItem(previewProject(), e2);
    const run = first.groupsByTestItem["family-tubing-compatibility"][0];
    expect(run.name).toBe("Test Run 1");
    expect(run.rows).toEqual([]);
    expect(first.activeGroupId).toBe(run.id);
    const reopened = deserializeProject(serializeProject(first));
    const switched = selectTestItem(reopened, e34);
    expect(switched.groupsByTestItem["family-tubing-compatibility"]).toHaveLength(1);
    expect(switched.activeGroupId).toBe(run.id);
    expect(switched.groupsByTestItem["family-tubing-compatibility-e2"]).toBeUndefined();

    const e34First = selectTestItem(previewProject(), e34);
    expect(e34First.groupsByTestItem["family-tubing-compatibility"][0].name).toBe("Test Run 1");
    expect(e34First.groupsByTestItem["family-tubing-compatibility"][0].rows).toEqual([]);
  });

  it("uses the same saved group when switching between E2 and E3/E4 clauses", () => {
    const e2 = getTestItemDefinition("family-tubing-compatibility-e2")!;
    const e34 = getTestItemDefinition("family-tubing-compatibility")!;
    const run = { id: "g15-run", name: "Model A", sortOrder: 0, rows: [], g15ManufacturerModel: "Model A" };
    const project = { ...previewProject(), selectedEditions: ["2", "3", "4"] as ("2" | "3" | "4")[],
      selectedTestItemIds: [e2.id, e34.id], groupsByTestItem: { "family-tubing-compatibility": [run] } };
    const selectedE2 = selectTestItem(project, e2);
    const selectedE34 = selectTestItem(selectedE2, e34);
    expect(selectedE2.activeGroupId).toBe(run.id);
    expect(selectedE34.activeGroupId).toBe(run.id);
    expect(selectedE34.groupsByTestItem["family-tubing-compatibility"]).toBe(selectedE2.groupsByTestItem["family-tubing-compatibility"]);
    expect(selectedE34.groupsByTestItem["family-tubing-compatibility-e2"]).toBeUndefined();
  });

  it("creates a separate blank modular LFC Test Run and preserves both after reopening", () => {
    const e2 = getTestItemDefinition("family-tubing-compatibility-e2")!;
    const modular = getTestItemDefinition("family-tubing-compatibility-modular-lfc")!;
    const shared = selectTestItem(previewProject(), e2);
    const selected = selectTestItem(shared, modular);
    const sharedRun = selected.groupsByTestItem["family-tubing-compatibility"][0];
    const modularRun = selected.groupsByTestItem[modular.id][0];
    expect(modularRun).toMatchObject({ name: "Test Run 1", rows: [] });
    expect(modularRun.id).not.toBe(sharedRun.id);
    expect(selected.activeGroupId).toBe(modularRun.id);
    const reopened = deserializeProject(serializeProject(selected));
    expect(reopened.groupsByTestItem[modular.id]).toEqual([modularRun]);
    expect(reopened.groupsByTestItem["family-tubing-compatibility"]).toEqual([sharedRun]);
    expect(selectTestItem(reopened, modular).groupsByTestItem[modular.id]).toHaveLength(1);
  });
});

describe("Annex M.4.4 Test Run label", () => {
  it("uses Type in the sidebar and falls back to the Test Run name when Type is blank", () => {
    const project = previewProject();
    const typed = { id: "m44-1", name: "Test Run 1", m44Type: "Type 123", sortOrder: 0, rows: [] };
    const blank = { id: "m44-2", name: "Test Run 2", m44Type: "", sortOrder: 1, rows: [] };
    const view = render(<GroupSidebar project={project} activeItemId="family-m4-drop" groups={[typed, blank]} update={vi.fn()} />);
    expect(view.getByRole("button", { name: /Type 123/ })).toBeTruthy();
    expect(view.getByRole("button", { name: /^Test Run 2\s+0 列$/ })).toBeTruthy();
  });
});

describe("clearance selection", () => {
  it("creates a separate default 28-row Test Run for both table items", () => {
    let selected = previewProject();
    for (const familyId of ["family-insulation-requirements-5-4", "family-transformer-construction"]) {
      const item = getTestItemDefinition(familyId)!;
      selected = selectTestItem(selected, item);
      expect(selected.groupsByTestItem[item.id]).toHaveLength(1);
      expect(selected.groupsByTestItem[item.id][0].rows).toHaveLength(28);
    }
    expect(selected.groupsByTestItem["family-transformer-construction"][0].id).not.toBe(selected.groupsByTestItem["family-insulation-requirements-5-4"][0].id);
  });
});

describe("ATX Formula selection", () => {
  it("creates Test Run 1 by default and shows its model name in the sidebar", () => {
    const item = getTestItemDefinition("family-atx-formula")!;
    const selected = selectTestItem(previewProject(), item);
    expect(selected.groupsByTestItem[item.id]).toHaveLength(1);
    expect(selected.groupsByTestItem[item.id][0].name).toBe("Test Run 1");
    expect(selectTestItem(selected, item).groupsByTestItem[item.id]).toHaveLength(1);
    selected.groupsByTestItem[item.id][0].atxFormula = {
      inputs: { current33A: "", current5A: "", current12A: "", currentNeg12A: "", current5VsbA: "", totalPowerW: "180", combinedPowerW: "" },
    };
    const view = render(<GroupSidebar project={selected} activeItemId={item.id} groups={selected.groupsByTestItem[item.id]} update={vi.fn()} />);
    expect(view.getByRole("button", { name: "Test Run 1 0 列" })).toBeTruthy();
  });
});

describe("8.11 test item selection", () => {
  it("reserves one Test Run with editable rack mounting data", () => {
    const item = getTestItemDefinition("family-rack-mounting")!;
    const selected = selectTestItem(newProject(), item);
    expect(selected.groupsByTestItem[item.id]).toHaveLength(1);
    expect(selected.groupsByTestItem[item.id][0].name).toBe("Test Run 1");
    expect(selected.groupsByTestItem[item.id][0].rackMounting).toBeDefined();
    expect(selectTestItem(selected, item).groupsByTestItem[item.id]).toHaveLength(1);
  });
});

describe("Y.4.3 test item selection", () => {
  it("offers Y.4.3 for editions 3 and 4, and removes it when only edition 2 remains", async () => {
    render(<App />);
    await waitFor(() => expect(screen.getByRole("button", { name: /第 2 版/ })).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: /第 2 版/ }));
    fireEvent.click(screen.getByRole("button", { name: /下一步：選擇測試項目/ }));
    expect(screen.queryByText("Tensile strength and elongation tests")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "版本" }));
    fireEvent.click(screen.getByRole("button", { name: /第 3 版/ }));
    fireEvent.click(screen.getByRole("button", { name: /下一步：選擇測試項目/ }));
    const item = screen.getByText("Tensile strength and elongation tests").closest("label");
    expect(item?.textContent).toContain("E3");
    const codes = Array.from(document.querySelectorAll(".catalog-row .catalog-code"), (node) => node.textContent);
    expect(codes.slice(codes.indexOf("Annex Q.1"), codes.indexOf("Annex B.2.5") + 1)).toEqual(["Annex Q.1", "Annex Y.4.3", "Annex B.2.5"]);
    expect(Array.from(document.querySelectorAll(".catalog section h2"), (node) => node.textContent).some((text) => text?.startsWith("其它"))).toBe(true);
    fireEvent.click(item!.querySelector('input[type="checkbox"]')!);
    fireEvent.click(screen.getByRole("button", { name: "版本" }));
    fireEvent.click(screen.getByRole("button", { name: /第 3 版/ }));
    fireEvent.click(screen.getByRole("button", { name: /下一步：選擇測試項目/ }));
    expect(screen.queryByText("Tensile strength and elongation tests")).toBeNull();
    expect(screen.getByRole("button", { name: /進入工作區/ }).hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "版本" }));
    fireEvent.click(screen.getByRole("button", { name: /第 4 版/ }));
    fireEvent.click(screen.getByRole("button", { name: /下一步：選擇測試項目/ }));
    expect(screen.getByText("Tensile strength and elongation tests").closest("label")?.textContent).toContain("E4");
  });
});
