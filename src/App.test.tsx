// @vitest-environment jsdom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GroupSidebar, selectTestItem } from "./App";
import { previewProject } from "./domain/model";
import { getTestItemDefinition } from "./domain/catalog";

afterEach(cleanup);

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
