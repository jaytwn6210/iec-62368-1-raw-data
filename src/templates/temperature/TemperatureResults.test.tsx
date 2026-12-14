// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { newProject, uid } from "../../domain/model";
import { deserializeProject, serializeProject } from "../../data/project-store";
import { createTemperatureCondition, createTemperatureData, recalculateTemperatureData, TEMPERATURE_ITEM_ID } from "./calculations";
import { TemperatureResults } from "./TemperatureEditor";

vi.mock("./pdf-import", () => ({ readTemperaturePdf: vi.fn() }));
afterEach(cleanup);

function renderResults(customer: "other" | "advantech", secondCondition = false, legacyName = false, emptyCondition = false, runName = "Test Run 1") {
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
  const group = { id: uid(), name: runName, sortOrder: 0, rows: [], temperature: recalculateTemperatureData(data, project.temperatureSettings) };
  project.groupsByTestItem[TEMPERATURE_ITEM_ID] = [group];
  const { container } = render(<TemperatureResults project={project} selectedEditions={project.selectedEditions} group={group} activeItemId={TEMPERATURE_ITEM_ID} update={() => undefined} />);
  return Array.from(container.querySelectorAll("tbody tr"));
}

describe("Temperature results table", () => {
  it("omits accessible points and their reference rows for G.5.3.3", () => {
    for (const customer of ["other", "advantech"] as const) {
      const rows = renderResults(customer, false, false, false, "G.5.3.3 - Transformer overload");
      expect(rows.map((row) => row.querySelector("th")?.textContent)).toEqual(customer === "advantech"
        ? ["Component A", "Tamb"] : ["Component A", "Tma", "Tamb"]);
      cleanup();
    }
  });

  it("shows component and accessible rows for B.4 like other test names", () => {
    for (const customer of ["other", "advantech"] as const) {
      const rows = renderResults(customer, false, false, false, "B.4 - Single Fault condition");
      expect(rows.map((row) => row.querySelector("th")?.textContent)).toEqual(customer === "advantech"
        ? ["Component A", "Tamb", "Cover", "Tamb"]
        : ["Component A", "Tma", "Tamb", "Cover", "Tamb (shift to 25°C)", "Tamb"]);
      expect(rows[0].querySelectorAll("td")).toHaveLength(customer === "advantech" ? 3 : 2);
      expect(rows.at(-1)?.querySelector("td")?.textContent).toBe("23.8");
      cleanup();
    }
  });

  it("shows measured values and -- for the accessible reference in E3, then blocks an over-limit Tamb", () => {
    const project = newProject();
    project.selectedEditions = ["3"];
    project.temperatureSettings = { customer: "other", tmaC: "35" };
    const data = createTemperatureData();
    data.conditions = [data.conditions[0]];
    data.conditions[0].name = "Heating 180 V";
    data.conditions[0].actualAmbientC = "25";
    data.points = [{ id: "cover", name: "Cover", kind: "accessible", channel: "CH1", limitC: "29" }];
    data.conditions[0].measurements = { cover: { rawC: "30" } };
    const group = { id: uid(), name: "Test Run 1", sortOrder: 0, rows: [], temperature: recalculateTemperatureData(data, project.temperatureSettings, undefined, project.selectedEditions) };
    const view = render(<TemperatureResults project={project} selectedEditions={project.selectedEditions} group={group} activeItemId={TEMPERATURE_ITEM_ID} update={() => undefined} />);
    const rows = Array.from(view.container.querySelectorAll("tbody tr"));
    expect(rows[2].querySelector("td")?.textContent).toBe("30.0");
    expect(rows[2].querySelector("td")?.classList.contains("temp-fail-cell")).toBe(true);
    expect(rows[3].querySelector("td")?.textContent).toBe("--");
    cleanup();
    data.conditions[0].actualAmbientC = "30.1";
    const invalidGroup = { ...group, temperature: recalculateTemperatureData(data, project.temperatureSettings, undefined, project.selectedEditions) };
    const invalid = render(<TemperatureResults project={project} selectedEditions={project.selectedEditions} group={invalidGroup} activeItemId={TEMPERATURE_ITEM_ID} update={() => undefined} />);
    expect(screen.getByRole("alert").textContent).toContain("超過允許上限 30°C");
    expect(Array.from(invalid.container.querySelectorAll("tbody tr"))[2].querySelector("td")?.textContent).toBe("—");
  });
  it("updates displayed values and FAIL highlighting when the result version changes", () => {
    let project = newProject();
    project.temperatureSettings = { customer: "other", tmaC: "25" };
    const data = createTemperatureData();
    data.points = [{ id: "point", name: "Part A", kind: "component", channel: "CH1", limitC: "123.5" }];
    data.conditions[0].name = "Heating 180 V";
    data.conditions[0].actualAmbientC = "25";
    data.conditions[0].measurements = { point: { rawC: "123.1" } };
    project.groupsByTestItem[TEMPERATURE_ITEM_ID] = [{ id: "run-1", name: "Test Run 1", sortOrder: 0, rows: [], temperature: recalculateTemperatureData(data, project.temperatureSettings) }];
    const update = (change: (state: typeof project) => typeof project) => { project = change(project); view.rerender(renderView()); };
    const renderView = () => <TemperatureResults project={project} selectedEditions={project.selectedEditions} group={project.groupsByTestItem[TEMPERATURE_ITEM_ID][0]} activeItemId={TEMPERATURE_ITEM_ID} update={update} />;
    const view = render(renderView());
    expect(view.container.querySelector("tbody tr td")?.textContent).toBe("124");
    expect(view.container.querySelector("tbody tr td")?.classList.contains("temp-fail-cell")).toBe(true);
    fireEvent.click(screen.getByRole("radio", { name: "TUV/RH 專用" }));
    expect(view.container.querySelector("tbody tr td")?.textContent).toBe("123.1");
    expect(view.container.querySelector("tbody tr td")?.classList.contains("temp-fail-cell")).toBe(false);
    expect(project.groupsByTestItem[TEMPERATURE_ITEM_ID][0].temperature?.conditions[0].measurements.point.rawC).toBe("123.1");
    fireEvent.click(screen.getByRole("radio", { name: "默認" }));
    expect(view.container.querySelector("tbody tr td")?.textContent).toBe("124");
  });

  it("saves an exclusive result version per Test Run without changing the current table", () => {
    let project = newProject();
    const first = { id: uid(), name: "Test Run 1", sortOrder: 0, rows: [], temperature: createTemperatureData() };
    const second = { id: uid(), name: "Test Run 2", sortOrder: 1, rows: [], temperature: createTemperatureData() };
    delete (first.temperature as { resultFormat?: string }).resultFormat;
    project.groupsByTestItem[TEMPERATURE_ITEM_ID] = [first, second];
    const update = (change: (state: typeof project) => typeof project) => { project = change(project); view.rerender(renderView()); };
    const renderView = () => <TemperatureResults project={project} selectedEditions={project.selectedEditions} group={project.groupsByTestItem[TEMPERATURE_ITEM_ID][0]} activeItemId={TEMPERATURE_ITEM_ID} update={update} />;
    const view = render(renderView());
    const before = view.container.querySelector("table")?.innerHTML;
    expect(screen.getByRole("radio", { name: "默認" })).toHaveProperty("checked", true);
    fireEvent.click(screen.getByRole("radio", { name: "TUV/RH 專用" }));
    expect(screen.getByRole("radio", { name: "TUV/RH 專用" })).toHaveProperty("checked", true);
    expect(view.container.querySelector("table")?.innerHTML).toBe(before);
    const saved = deserializeProject(serializeProject(project));
    expect(saved.groupsByTestItem[TEMPERATURE_ITEM_ID][0].temperature?.resultFormat).toBe("tuv-rh");
    expect(saved.groupsByTestItem[TEMPERATURE_ITEM_ID][1].temperature?.resultFormat).toBe("default");
    expect(saved.audit.at(-1)?.action).toBe("temperature.result-format-updated");
    fireEvent.click(screen.getByRole("radio", { name: "默認" }));
    expect(screen.getByRole("radio", { name: "默認" })).toHaveProperty("checked", true);
  });

  it("places source values after each point category and marks failures without verdict text", () => {
    const rows = renderResults("other");
    expect(rows.map((row) => row.querySelector("th")?.textContent)).toEqual([
      "Component A", "Tma", "Tamb", "Cover", "Tamb (shift to 25°C)", "Tamb",
    ]);
    expect(rows[0].querySelector("td")?.textContent).toBe("61.2");
    expect(rows[0].querySelector("td")?.classList.contains("temp-fail-cell")).toBe(true);
    expect(rows[1].querySelector("td")?.textContent).toBe("35.0");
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
    expect(document.querySelector("table")?.classList.contains("temp-results-two-conditions")).toBe(true);
    expect(document.querySelectorAll("thead tr")).toHaveLength(3);
    expect(Array.from(document.querySelectorAll("thead tr:first-child th")).map((cell) => cell.textContent)).toEqual(["Maximum measured temperature T of part/at", "T (°C)", "Allowed Tmax (°C)"]);
    expect(Array.from(document.querySelectorAll("thead tr:nth-child(2) th")).map((cell) => cell.textContent)).toEqual(["供電／測試條件", "Heating 180 V", "—"]);
    expect(Array.from(document.querySelectorAll("thead tr:nth-child(3) th")).map((cell) => cell.textContent)).toEqual(["—", "Measured", "Shifted", "—"]);
    expect(rows.map((row) => row.querySelector("th")?.textContent)).toEqual(["Component A", "Tamb", "Cover", "Tamb"]);
    expect(Array.from(rows[0].querySelectorAll("td")).map((cell) => cell.textContent)).toEqual(["50.0", "61.2", "60"]);
    expect(rows[0].querySelectorAll("td")[0].classList.contains("temp-fail-cell")).toBe(false);
    expect(rows[0].querySelectorAll("td")[1].classList.contains("temp-fail-cell")).toBe(true);
    expect(Array.from(rows[1].querySelectorAll("td")).map((cell) => cell.textContent)).toEqual(["23.8", "35.0", "—"]);
    expect(Array.from(rows[3].querySelectorAll("td")).map((cell) => cell.textContent)).toEqual(["23.8", "25.0", "—"]);
  });

  it("shows a Measured and Shifted pair per Advantech condition and keeps empty pairs blank", () => {
    const rows = renderResults("advantech", true, false, true);
    expect(document.querySelector("table")?.classList.contains("temp-results-two-conditions")).toBe(false);
    expect(document.querySelector("thead tr:first-child th:nth-child(2)")?.getAttribute("colspan")).toBe("6");
    expect(Array.from(document.querySelectorAll("thead tr:nth-child(2) th")).map((cell) => cell.textContent)).toEqual(["供電／測試條件", "Heating 180 V", "Heating 264 V", "", "—"]);
    expect(Array.from(document.querySelectorAll("thead tr:nth-child(3) th")).map((cell) => cell.textContent)).toEqual(["—", "Measured", "Shifted", "Measured", "Shifted", "Measured", "Shifted", "—"]);
    expect(Array.from(rows[1].querySelectorAll("td")).map((cell) => cell.textContent)).toEqual(["23.8", "35.0", "24.1", "40.0", "—", "—", "—"]);
    expect(Array.from(rows[3].querySelectorAll("td")).map((cell) => cell.textContent)).toEqual(["23.8", "25.0", "24.1", "25.0", "—", "—", "—"]);
  });

  it("uses each condition's own Tamb and Tma override", () => {
    const rows = renderResults("other", true);
    expect(document.querySelectorAll("thead tr")).toHaveLength(1);
    expect(Array.from(document.querySelectorAll("thead tr:first-child th")).map((cell) => cell.textContent)).toEqual(["Maximum measured temperature T of part/at", "Heating 180 V", "Heating 264 V", "Allowed Tmax (°C)"]);
    expect(Array.from(rows[1].querySelectorAll("td")).map((cell) => cell.textContent)).toEqual(["35.0", "40.0", "—"]);
    expect(Array.from(rows[2].querySelectorAll("td")).map((cell) => cell.textContent)).toEqual(["23.8", "24.1", "—"]);
    expect(Array.from(rows[4].querySelectorAll("td")).map((cell) => cell.textContent)).toEqual(["25.0", "25.0", "—"]);
    expect(Array.from(rows[5].querySelectorAll("td")).map((cell) => cell.textContent)).toEqual(["23.8", "24.1", "—"]);
  });

  it("shows a white header and dashes in reference rows when the preceding measurement is absent", () => {
    const rows = renderResults("other", false, false, true);
    expect(document.querySelectorAll("thead tr")).toHaveLength(1);
    expect(document.querySelectorAll("thead th")[2].classList.contains("temp-empty-condition")).toBe(true);
    expect(document.querySelectorAll("thead th")[2].textContent).toBe("");
    expect(Array.from(rows[1].querySelectorAll("td")).map((cell) => cell.textContent)).toEqual(["35.0", "—", "—"]);
    expect(Array.from(rows[4].querySelectorAll("td")).map((cell) => cell.textContent)).toEqual(["25.0", "—", "—"]);
  });

  it("uses an unnamed heading for an old automatically named condition", () => {
    renderResults("other", false, true);
    expect(document.querySelectorAll("thead tr:first-child th")[1].textContent).toBe("未命名條件");
  });
});
