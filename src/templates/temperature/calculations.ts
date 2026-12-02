import { audit, uid, type Edition, type MeasurementGroup, type ProjectState, type TemperatureCondition, type TemperatureData, type TemperatureMeasurement, type TemperaturePoint, type TemperatureSettings } from "../../domain/model";

const DECIMAL = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/;
export const DEFAULT_TEMPERATURE_SETTINGS: TemperatureSettings = { customer: "other", tmaC: "" };
export const ACCESSIBLE_TARGET_C = "25";
export const TEMPERATURE_ITEM_ID = "family-temperature-rise";
export const MAX_TEMPERATURE_CONDITIONS = 8;
export function temperatureSettingsForGroup(project: ProjectState, group: MeasurementGroup): TemperatureSettings {
  const defaults = project.temperatureSettings ?? DEFAULT_TEMPERATURE_SETTINGS;
  return { ...defaults, tmaC: group.temperature?.tmaC ?? defaults.tmaC };
}
export const TEMPERATURE_RUN_OPTIONS = [
  "5.4.1.4 - Heating Test",
  "B.3 - Abnormal condition",
  "B.4 - Single Fault condition",
  "G.5.3.3 - Transformer overload",
] as const;

export function temperatureRunLabel(name: string): string {
  const previousDefault = /^Heating Test(?: (\d+))?$/i.exec(name.trim());
  return previousDefault ? `Test Run ${previousDefault[1] ?? "1"}` : name || "未命名測試";
}

export function temperatureRunInputValue(name: string): string {
  return /^(?:Test Run \d+|Heating Test(?: \d+)?)$/i.test(name.trim()) ? "" : name;
}

export function editableTemperatureConditionName(name: string): string {
  return /^Condition \d+$/i.test(name.trim()) ? "" : name;
}

export function temperatureConditionLabel(name: string): string {
  return editableTemperatureConditionName(name).trim() || "未命名條件";
}

export function isDecimal(value: string): boolean {
  return DECIMAL.test(value.trim());
}

export function processTemperatureValue(value: string, format: NonNullable<TemperatureData["resultFormat"]>): string {
  const trimmed = value.trim();
  const match = /^(\d{2,3})(?:\.(\d))?$/.exec(trimmed);
  if (!match) return trimmed;
  const [, whole, fraction = "0"] = match;
  if (whole.length === 2) return `${whole}.${fraction}`;
  if (fraction === "0") return whole;
  return format === "default" ? (BigInt(whole) + 1n).toString() : `${whole}.${fraction}`;
}

function decimalParts(value: string): { integer: bigint; scale: number } {
  const trimmed = value.trim();
  if (!isDecimal(trimmed)) throw new Error(`無效數值：${value}`);
  const sign = trimmed.startsWith("-") ? -1n : 1n;
  const unsigned = trimmed.replace(/^[+-]/, "");
  const [whole, fraction = ""] = unsigned.split(".");
  return { integer: sign * BigInt((whole || "0") + fraction), scale: fraction.length };
}

function align(values: string[]): { integers: bigint[]; scale: number } {
  const parts = values.map(decimalParts);
  const scale = Math.max(...parts.map((part) => part.scale));
  return { integers: parts.map((part) => part.integer * 10n ** BigInt(scale - part.scale)), scale };
}

function decimalString(integer: bigint, scale: number): string {
  if (integer === 0n) return "0";
  const negative = integer < 0n;
  const digits = (negative ? -integer : integer).toString().padStart(scale + 1, "0");
  const value = scale ? `${digits.slice(0, -scale)}.${digits.slice(-scale)}`.replace(/\.?0+$/, "") : digits;
  return `${negative ? "-" : ""}${value}`;
}

export function shiftTemperature(rawC: string, actualAmbientC: string, targetAmbientC: string): string {
  const { integers: [raw, actual, target], scale } = align([rawC, actualAmbientC, targetAmbientC]);
  return decimalString(raw + target - actual, scale);
}

export function isAtOrBelow(value: string, limit: string): boolean {
  const { integers: [actual, maximum] } = align([value, limit]);
  return actual <= maximum;
}

export function temperatureEditionRule(editions: Edition[]): "e2" | "e3-e4" {
  return editions.includes("2") || !editions.some((edition) => edition === "3" || edition === "4") ? "e2" : "e3-e4";
}

export function ambientRule(actualAmbientC: string | undefined, editions: Edition[]): "legacy" | "measured" | "invalid" {
  if (temperatureEditionRule(editions) === "e2" || !actualAmbientC || !isDecimal(actualAmbientC)) return "legacy";
  if (!isAtOrBelow(actualAmbientC, "30")) return "invalid";
  return isAtOrBelow("25", actualAmbientC) ? "measured" : "legacy";
}

export function createTemperatureCondition(_index: number): TemperatureCondition {
  return { id: uid(), name: "", ambientChannel: "", measurements: {} };
}

export function createTemperatureData(customer: TemperatureSettings["customer"] = "other"): TemperatureData {
  return { points: [
    { id: uid(), name: "", kind: "component", channel: "", limitC: "" },
  ], conditions: Array.from({ length: customer === "advantech" ? 2 : 4 }, (_, index) => createTemperatureCondition(index + 1)), resultFormat: "default" };
}

export function reserveAdvantechConditions(data: TemperatureData): TemperatureData {
  // More than four conditions indicates a manually expanded or legacy table; leave it intact.
  if (data.conditions.length > 4) return data;
  const isUsed = (condition: TemperatureCondition) => Boolean(
    editableTemperatureConditionName(condition.name).trim() || condition.ambientChannel.trim()
    || condition.actualAmbientC?.trim() || condition.tmaOverrideC?.trim() || condition.source
    || Object.keys(condition.channels ?? {}).length || Object.keys(condition.measurements).length,
  );
  let lastUsed = -1;
  for (let index = data.conditions.length - 1; index >= 0; index -= 1) {
    if (isUsed(data.conditions[index])) { lastUsed = index; break; }
  }
  const count = Math.max(2, lastUsed + 1);
  return { ...data, conditions: Array.from({ length: count }, (_, index) => data.conditions[index] ?? createTemperatureCondition(index + 1)) };
}

export function createTemperatureDataWithPointSetup(source: TemperatureData, customer: TemperatureSettings["customer"] = "other", copy: { names: boolean; limits: boolean } = { names: true, limits: true }): TemperatureData {
  const fresh = createTemperatureData(customer);
  const points = source.points.filter((point) => point.kind !== "ambient").map((point) => ({
    id: uid(), name: copy.names ? point.name : "", kind: point.kind, channel: "", limitC: copy.limits ? point.limitC : "",
  }));
  return { ...fresh, points: points.length ? points : fresh.points };
}

export function duplicateTemperatureData(data: TemperatureData): TemperatureData {
  return {
    resultFormat: data.resultFormat ?? "default",
    tmaC: data.tmaC,
    points: data.points.map((point) => ({ ...point, id: uid() })),
    conditions: data.conditions.map((condition) => ({
      id: uid(), name: condition.name, ambientChannel: "", tmaOverrideC: condition.tmaOverrideC,
      measurements: {},
    })),
  };
}

export function recalculateTemperatureData(data: TemperatureData, settings: TemperatureSettings, calculatedAt = new Date().toISOString(), editions: Edition[] = ["2"]): TemperatureData {
  const points = new Map(data.points.map((point) => [point.id, point]));
  const format = data.resultFormat ?? "default";
  const ruleVersion = temperatureEditionRule(editions) === "e2" ? "temperature-shift-v2" : "temperature-shift-v3";
  return { ...data, conditions: data.conditions.map((condition) => {
    const actualAmbientC = condition.actualAmbientC;
    const conditionRule = ambientRule(actualAmbientC, editions);
    const measurements: Record<string, TemperatureMeasurement> = {};
    for (const [pointId, measurement] of Object.entries(condition.measurements)) {
      const point = points.get(pointId);
      if (!point) continue;
      const targetAmbientC = point.kind === "accessible" || (point.kind === "ambient" && point.ambientTarget === "accessible") ? ACCESSIBLE_TARGET_C : condition.tmaOverrideC?.trim() || settings.tmaC;
      let result: TemperatureMeasurement["result"];
      if (conditionRule !== "invalid" && actualAmbientC && isDecimal(actualAmbientC) && isDecimal(measurement.rawC) && (conditionRule === "measured" || isDecimal(targetAmbientC)) && (point.kind === "ambient" || point.name.trim())) {
        const processedRawC = processTemperatureValue(measurement.rawC, format);
        const processedAmbientC = processTemperatureValue(actualAmbientC, format);
        const processedTargetC = conditionRule === "measured" ? isDecimal(targetAmbientC) ? processTemperatureValue(targetAmbientC, format) : "" : processTemperatureValue(targetAmbientC, format);
        const shiftedC = conditionRule === "measured" ? processedRawC : processTemperatureValue(shiftTemperature(processedRawC, processedAmbientC, processedTargetC), format);
        result = { ruleVersion, resultFormat: format, shiftedC, targetAmbientC: processedTargetC, actualAmbientC: processedAmbientC, limitC: point.limitC, verdict: point.kind === "ambient" || !isDecimal(point.limitC) ? undefined : isAtOrBelow(shiftedC, point.limitC) ? "PASS" : "FAIL", calculatedAt };
      }
      measurements[pointId] = { rawC: measurement.rawC, result };
    }
    return { ...condition, measurements };
  }) };
}

export function upgradeTemperatureResultRules(project: ProjectState): ProjectState {
  const groups = project.groupsByTestItem[TEMPERATURE_ITEM_ID];
  if (!groups?.length) return project;
  let changed = false;
  const ruleVersion = temperatureEditionRule(project.selectedEditions) === "e2" ? "temperature-shift-v2" : "temperature-shift-v3";
  const updated = groups.map((group) => {
    const data = group.temperature;
    if (!data) return group;
    const format = data.resultFormat ?? "default";
    const needsUpgrade = data.conditions.some((condition) => Object.values(condition.measurements).some((measurement) => measurement.result && (measurement.result.ruleVersion !== ruleVersion || measurement.result.resultFormat !== format || ambientRule(condition.actualAmbientC, project.selectedEditions) === "invalid")));
    if (!needsUpgrade) return group;
    changed = true;
    return { ...group, temperature: recalculateTemperatureData(data, temperatureSettingsForGroup(project, group), undefined, project.selectedEditions) };
  });
  return changed ? audit({ ...project, groupsByTestItem: { ...project.groupsByTestItem, [TEMPERATURE_ITEM_ID]: updated } }, "temperature.results-upgraded", project.id, "以保留的原始數值更新溫升版本規則") : project;
}

export function applyTemperatureEditions(project: ProjectState, selectedEditions: Edition[]): ProjectState {
  const groups = project.groupsByTestItem[TEMPERATURE_ITEM_ID];
  if (!groups?.length) return { ...project, selectedEditions };
  return { ...project, selectedEditions, groupsByTestItem: { ...project.groupsByTestItem,
    [TEMPERATURE_ITEM_ID]: groups.map((group) => group.temperature ? { ...group, temperature: recalculateTemperatureData(group.temperature, temperatureSettingsForGroup(project, group), undefined, selectedEditions) } : group),
  } };
}

export function parseWordCells(text: string): string[] {
  return text.replace(/\r\n?|\u000b/g, "\n").split(/[\t\n]/).map((cell) => cell.trim()).filter(Boolean);
}

export function pastePointColumn(
  data: TemperatureData,
  kind: "component" | "accessible",
  startPointId: string,
  column: "name" | "limitC",
  values: string[],
): TemperatureData {
  if (!values.length) return data;
  const categoryPoints = data.points.filter((point) => point.kind === kind);
  const startPoint = data.points.find((point) => point.id === startPointId);
  const start = categoryPoints.findIndex((point) => point.id === startPointId);
  const startIndex = start >= 0 ? start : startPoint?.kind === "ambient" && startPoint.ambientTarget === (kind === "component" ? "tma" : "accessible") ? categoryPoints.length : -1;
  if (startIndex < 0) return data;
  const updated = [...categoryPoints];
  values.forEach((value, offset) => {
    const index = startIndex + offset;
    const point = updated[index] ?? { id: uid(), name: "", kind, channel: "", limitC: "" };
    updated[index] = { ...point, [column]: value };
  });
  const category = (target: "component" | "accessible") => target === kind ? updated : data.points.filter((point) => point.kind === target);
  const points = [
    ...category("component"),
    ...data.points.filter((point) => point.kind === "ambient" && point.ambientTarget === "tma"),
    ...category("accessible"),
    ...data.points.filter((point) => point.kind === "ambient" && point.ambientTarget === "accessible"),
  ];
  return { ...data, points };
}
