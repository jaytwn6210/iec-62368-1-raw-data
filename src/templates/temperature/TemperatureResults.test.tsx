// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { newProject, uid } from "../../domain/model";
import { createTemperatureCondition, createTemperatureData, recalculateTemperatureData, TEMPERATURE_ITEM_ID } from "./calculations";
import { TemperatureResults } from "./TemperatureEditor";

vi.mock("./pdf-import", () => ({ readTemperaturePdf: vi.fn() }));
afterEach(cleanup);

function renderResults(customer: "other" | "advantech", secondCondition = false, legacyName = false, emptyCondition = false) {
  const project = newProject();
  project.temperatureSettings = { customer, tmaC: "35" };
  const data = createTemperatureData();
  data.conditions = [data.conditions[0]];
  data.points = [
    { id: "component", name: "Component A", kind: "component", channel: "CH0001", limitC: "60" },
    { id: "accessible", name: "Cover", kind: "accessible", channel: "CH0002", limitC: "40" },
    { id: "old-tamb", name: "Tamb（元件）", kind: "ambient", ambientTarget: "tma", channel: "CH0003", limitC: "" },
  ];
  data.conditions[0].actualAmbientC = "23.8";
  data.conditions[0].name = legacyName ? "Condition 1" : "Heating 180 V";
  data.conditions[0].measurements = { component: { rawC: "50" }, accessible: { rawC: "30" } };
  if (secondCondition) {
    data.conditions.push({ ...createTemperatureCondition(2), name: "Heating 264 V", actualAmbientC: "24.1", tmaOverrideC: "40", measurements: { component: { rawC: "51" }, accessible: { rawC: "31" } } });
  }
  if (emptyCondition) data.conditions.push(createTemperatureCondition(3));
  const group = { id: uid(), name: "Test Run 1", sortOrder: 0, rows: [], temperature: recalculateTemperatureData(data, project.temperatureSettings) };
  project.groupsByTestItem[TEMPERATURE_ITEM_ID] = [group];
  const { container } = render(<TemperatureResults project={project} group={group} activeItemId={TEMPERATURE_ITEM_ID} update={() => undefined} />);
  return Array.from(container.querySelectorAll("tbody tr"));
}

describe("Temperature results table", () => {
  it("places source values after each point category and marks failures without verdict text", () => {
    const rows = renderResults("other");
    expect(rows.map((row) => row.querySelector("th")?.textContent)).toEqual([
      "Component A", "Tma", "Tamb", "Cover", "Tamb (shift to 25°C)", "Tamb",
    ]);
    expect(rows[0].querySelector("td")?.textContent).toBe("61.2");
    expect(rows[0].querySelector("td")?.classList.contains("temp-fail-cell")).toBe(true);
    expect(rows[1].querySelector("td")?.textContent).toBe("35");
    expect(rows[2].querySelector("td")?.textContent).toBe("23.8");
    expect(rows[3].querySelector("td")?.textContent).toBe("31.2");
    expect(rows[3].querySelector("td")?.classList.contains("temp-fail-cell")).toBe(false);
    expect(rows[4].querySelector("td")?.textContent).toBe("25.0");
    expect(rows[5].querySelector("td")?.textContent).toBe("23.8");
    expect(rows.map((row) => row.textContent).join(" ")).not.toMatch(/PASS|FAIL|Tamb（元件）/);
    expect(document.querySelector(".precision-note")).toBeNull();
  });

  it("keeps the raw column separate and colors only the shifted failure cell for Advantech", () => {
    const rows = renderResults("advantech");
    expect(Array.from(rows[0].querySelectorAll("td")).map((cell) => cell.textContent)).toEqual(["50", "61.2", "60"]);
    expect(rows[0].querySelectorAll("td")[0].classList.contains("temp-fail-cell")).toBe(false);
    expect(rows[0].querySelectorAll("td")[1].classList.contains("temp-fail-cell")).toBe(true);
    expect(Array.from(rows[1].querySelectorAll("td")).map((cell) => cell.textContent)).toEqual(["—", "35", "—"]);
    expect(Array.from(rows[2].querySelectorAll("td")).map((cell) => cell.textContent)).toEqual(["23.8", "—", "—"]);
    expect(Array.from(rows[4].querySelectorAll("td")).map((cell) => cell.textContent)).toEqual(["—", "25.0", "—"]);
  });

  it("uses each condition's own Tamb and Tma override", () => {
    const rows = renderResults("other", true);
    expect(document.querySelectorAll("thead tr")).toHaveLength(1);
    expect(Array.from(document.querySelectorAll("thead tr:first-child th")).map((cell) => cell.textContent)).toEqual(["Maximum measured temperature T of part/at", "Heating 180 V", "Heating 264 V", "Allowed Tmax (°C)／文字"]);
    expect(Array.from(rows[1].querySelectorAll("td")).map((cell) => cell.textContent)).toEqual(["35", "40", "—"]);
    expect(Array.from(rows[2].querySelectorAll("td")).map((cell) => cell.textContent)).toEqual(["23.8", "24.1", "—"]);
    expect(Array.from(rows[4].querySelectorAll("td")).map((cell) => cell.textContent)).toEqual(["25.0", "25.0", "—"]);
    expect(Array.from(rows[5].querySelectorAll("td")).map((cell) => cell.textContent)).toEqual(["23.8", "24.1", "—"]);
  });

  it("shows a white header and dashes in reference rows when the preceding measurement is absent", () => {
    const rows = renderResults("other", false, false, true);
    expect(document.querySelectorAll("thead tr")).toHaveLength(1);
    expect(document.querySelectorAll("thead th")[2].classList.contains("temp-empty-condition")).toBe(true);
    expect(document.querySelectorAll("thead th")[2].textContent).toBe("");
    expect(Array.from(rows[1].querySelectorAll("td")).map((cell) => cell.textContent)).toEqual(["35", "—", "—"]);
    expect(Array.from(rows[4].querySelectorAll("td")).map((cell) => cell.textContent)).toEqual(["25.0", "—", "—"]);
  });

  it("uses an unnamed heading for an old automatically named condition", () => {
    renderResults("other", false, true);
    expect(document.querySelectorAll("thead tr:first-child th")[1].textContent).toBe("未命名條件");
  });
});
