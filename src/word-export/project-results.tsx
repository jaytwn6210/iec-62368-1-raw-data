import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { dataFamilyId, LEGACY_TEST_CATALOG, TEST_CATALOG } from "../domain/catalog";
import type { Edition, MeasurementGroup, ProjectState, TestItemDefinition } from "../domain/model";
import { TEMPLATE_REGISTRY } from "../templates/registry";
import { TEMPERATURE_ITEM_ID, temperatureRunLabel } from "../templates/temperature/calculations";
import type { ResultWordSection } from "./result-document";

function renderResultTables(project: ProjectState, item: TestItemDefinition, groups: MeasurementGroup[], edition: Edition): HTMLTableElement[] {
  const ResultEditor = TEMPLATE_REGISTRY[item.id]?.resultEditor;
  if (!ResultEditor || !groups.length) return [];
  const first = groups[0];
  const html = renderToStaticMarkup(createElement(ResultEditor, {
    project,
    projectId: project.id,
    group: first,
    groups,
    activeItemId: item.id,
    selectedEditions: item.id === "family-rack-mounting" ? [edition] : project.selectedEditions,
    activeEdition: edition,
    update: () => undefined,
  }));
  const content = document.createElement("div");
  content.innerHTML = html;
  const marked = Array.from(content.querySelectorAll<HTMLTableElement>("table[data-result-export]"));
  return marked.length ? marked : Array.from(content.querySelectorAll<HTMLTableElement>("table"));
}

export function collectProjectResultSections(project: ProjectState): ResultWordSection[] {
  const catalog = [...TEST_CATALOG, ...LEGACY_TEST_CATALOG];
  const sections: ResultWordSection[] = [];
  for (const id of project.selectedTestItemIds) {
    const item = catalog.find((candidate) => candidate.id === id);
    if (!item) continue;
    const itemTitle = `${item.code} ${item.name}`;
    const groups = [...(project.groupsByTestItem[dataFamilyId(id)] ?? [])].filter((group) => !group.voidedAt).sort((a, b) => a.sortOrder - b.sortOrder);
    const ResultEditor = TEMPLATE_REGISTRY[id]?.resultEditor;
    if (!ResultEditor) {
      sections.push({ title: itemTitle, note: "此測試項目的計算結果頁尚未啟用。" });
      continue;
    }
    if (!groups.length) {
      sections.push({ title: itemTitle, note: "尚無 Test Run，沒有可匯出的計算結果。" });
      continue;
    }
    const perRun = id === TEMPERATURE_ITEM_ID || id === "family-atx-formula";
    const editions = id === "family-rack-mounting" ? project.selectedEditions : [project.selectedEditions[0] ?? "2"];
    for (const edition of editions) {
      for (const run of perRun ? groups : [groups[0]]) {
        const tables = renderResultTables(project, item, perRun ? [run] : groups, edition);
        const context = [id === "family-rack-mounting" ? `E${edition}` : "", perRun ? id === TEMPERATURE_ITEM_ID ? temperatureRunLabel(run.name) : run.name : ""].filter(Boolean).join(" · ");
        if (!tables.length) {
          sections.push({ title: [itemTitle, context].filter(Boolean).join(" · "), note: "目前尚無可匯出的計算結果。" });
          continue;
        }
        tables.forEach((table, index) => {
          const label = table.getAttribute("aria-label") || table.closest("section[aria-label]")?.getAttribute("aria-label") || (tables.length > 1 ? `表格 ${index + 1}` : "");
          sections.push({ title: [itemTitle, context, label].filter(Boolean).join(" · "), table });
        });
      }
    }
  }
  return sections;
}
