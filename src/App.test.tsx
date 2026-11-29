// @vitest-environment jsdom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GroupSidebar, previewInputTestProject, previewRackMountingProject, selectTestItem } from "./App";
import { previewProject } from "./domain/model";
import { getTestItemDefinition } from "./domain/catalog";

afterEach(cleanup);

describe("B.2.5 verification preview", () => {
  it("opens the verification data page with Test Run 1 and eight rows on reload", () => {
    const project = previewInputTestProject();
    expect(project.activeTestItemId).toBe("family-input-test-verification");
    expect(project.selectedTestItemIds).toEqual(["family-input-test-verification"]);
    expect(project.groupsByTestItem["family-input-test-verification"][0].name).toBe("Test Run 1");
    expect(project.groupsByTestItem["family-input-test-verification"][0].rows).toHaveLength(8);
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

describe("GroupSidebar Test Run menu", () => {
  it("closes an open menu when clicking outside or pressing Escape", () => {
    const project = previewProject();
    const groups = project.groupsByTestItem["family-plug-torque"];
    const view = render(<GroupSidebar project={project} activeItemId="family-plug-torque" groups={groups} update={vi.fn()} />);
    const menu = view.container.querySelector("details") as HTMLDetailsElement;

    menu.open = true;
    fireEvent.pointerDown(document.body);
    expect(menu.open).toBe(false);

    menu.open = true;
    fireEvent.keyDown(document, { key: "Escape" });
    expect(menu.open).toBe(false);
  });
});

describe("Annex Q.1 selection", () => {
  it("creates one default six-row Test Run on first selection", () => {
    const item = getTestItemDefinition("family-annex-q1")!;
    const selected = selectTestItem(previewProject(), item);
    expect(selected.groupsByTestItem[item.id]).toHaveLength(1);
    expect(selected.groupsByTestItem[item.id][0].rows).toHaveLength(6);
    expect(selected.activeGroupId).toBe(selected.groupsByTestItem[item.id][0].id);
    expect(selectTestItem(selected, item).groupsByTestItem[item.id]).toHaveLength(1);
  });
});

describe("Annex M.4.4 Test Run label", () => {
  it("uses Type in the sidebar and falls back to the Test Run name when Type is blank", () => {
    const project = previewProject();
    const typed = { id: "m44-1", name: "Test Run 1", m44Type: "Type 123", sortOrder: 0, rows: [] };
    const blank = { id: "m44-2", name: "Test Run 2", m44Type: "", sortOrder: 1, rows: [] };
    const view = render(<GroupSidebar project={project} activeItemId="family-m4-drop" groups={[typed, blank]} update={vi.fn()} />);
    expect(view.getByRole("button", { name: /Type 123/ })).toBeTruthy();
    expect(view.getByRole("button", { name: /Test Run 2/ })).toBeTruthy();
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
  it("creates Test Run 1 by default and shows its total wattage in the sidebar", () => {
    const item = getTestItemDefinition("family-atx-formula")!;
    const selected = selectTestItem(previewProject(), item);
    expect(selected.groupsByTestItem[item.id]).toHaveLength(1);
    expect(selected.groupsByTestItem[item.id][0].name).toBe("Test Run 1");
    expect(selectTestItem(selected, item).groupsByTestItem[item.id]).toHaveLength(1);
    selected.groupsByTestItem[item.id][0].atxFormula = {
      inputs: { current33A: "", current5A: "", current12A: "", currentNeg12A: "", current5VsbA: "", totalPowerW: "180", combinedPowerW: "" },
    };
    const view = render(<GroupSidebar project={selected} activeItemId={item.id} groups={selected.groupsByTestItem[item.id]} update={vi.fn()} />);
    expect(view.getByRole("button", { name: /Test Run 1 · 180 W/ })).toBeTruthy();
  });
});
