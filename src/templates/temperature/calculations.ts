import { audit, uid, type ProjectState, type TemperatureCondition, type TemperatureData, type TemperatureMeasurement, type TemperaturePoint, type TemperatureSettings } from "../../domain/model";

const DECIMAL = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/;
export const DEFAULT_TEMPERATURE_SETTINGS: TemperatureSettings = { customer: "other", tmaC: "" };
export const ACCESSIBLE_TARGET_C = "25";
export const TEMPERATURE_ITEM_ID = "family-temperature-rise";

export function ensureInitialTemperatureRun(project: ProjectState): ProjectState {
  if (!project.selectedTestItemIds.includes(TEMPERATURE_ITEM_ID) || (project.groupsByTestItem[TEMPERATURE_ITEM_ID]?.length ?? 0) > 0) return project;
  const id = uid();
  return audit({
    ...project,
    activeGroupId: id,
    groupsByTestItem: {
      ...project.groupsByTestItem,
      [TEMPERATURE_ITEM_ID]: [{ id, name: "Test Run 1", sortOrder: 0, rows: [], temperature: createTemperatureData() }],
    },
  }, "temperature.test-run-created", id, "預留 Test Run 1");
}

export function isDecimal(value: string): boolean {
  return DECIMAL.test(value.trim());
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

export function createTemperatureCondition(index: number): TemperatureCondition {
  return { id: uid(), name: `Condition ${index}`, ambientChannel: "", measurements: {} };
}

export function createTemperatureData(): TemperatureData {
  return { points: [
    { id: uid(), name: "Tamb（元件）", kind: "ambient", ambientTarget: "tma", channel: "", limitC: "" },
    { id: uid(), name: "Tamb（可碰觸）", kind: "ambient", ambientTarget: "accessible", channel: "", limitC: "" },
  ], conditions: [createTemperatureCondition(1)] };
}

export function duplicateTemperatureData(data: TemperatureData): TemperatureData {
  return {
    points: data.points.map((point) => ({ ...point, id: uid() })),
    conditions: data.conditions.map((condition) => ({
      id: uid(), name: condition.name, ambientChannel: "", tmaOverrideC: condition.tmaOverrideC,
      measurements: {},
    })),
  };
}

export function recalculateTemperatureData(data: TemperatureData, settings: TemperatureSettings, calculatedAt = new Date().toISOString()): TemperatureData {
  const points = new Map(data.points.map((point) => [point.id, point]));
  return { ...data, conditions: data.conditions.map((condition) => {
    const actualAmbientC = condition.actualAmbientC;
    const measurements: Record<string, TemperatureMeasurement> = {};
    for (const [pointId, measurement] of Object.entries(condition.measurements)) {
      const point = points.get(pointId);
      if (!point) continue;
      const targetAmbientC = point.kind === "accessible" || (point.kind === "ambient" && point.ambientTarget === "accessible") ? ACCESSIBLE_TARGET_C : condition.tmaOverrideC?.trim() || settings.tmaC;
      let result: TemperatureMeasurement["result"];
      if (actualAmbientC && isDecimal(actualAmbientC) && isDecimal(measurement.rawC) && isDecimal(targetAmbientC) && (point.kind === "ambient" || isDecimal(point.limitC))) {
        const shiftedC = shiftTemperature(measurement.rawC, actualAmbientC, targetAmbientC);
        result = { ruleVersion: "temperature-shift-v1", shiftedC, targetAmbientC, actualAmbientC, limitC: point.limitC, verdict: point.kind === "ambient" ? undefined : isAtOrBelow(shiftedC, point.limitC) ? "PASS" : "FAIL", calculatedAt };
      }
      measurements[pointId] = { rawC: measurement.rawC, result };
    }
    return { ...condition, measurements };
  }) };
}

export function parsePointPaste(text: string): Array<Pick<TemperaturePoint, "name" | "limitC">> {
  return text.replace(/\r\n?/g, "\n").split("\n").map((line) => line.split("\t").map((cell) => cell.trim())).filter((cells) => cells.some(Boolean)).map((cells) => ({ name: cells[0] ?? "", limitC: cells[1] ?? "" }));
}

export function replacePointCategory(
  data: TemperatureData,
  kind: "component" | "accessible",
  pasted: Array<Pick<TemperaturePoint, "name" | "limitC">>,
): TemperatureData {
  const existing = data.points.filter((point) => point.kind === kind);
  const byName = new Map<string, TemperaturePoint[]>();
  for (const point of existing) byName.set(point.name.trim(), [...(byName.get(point.name.trim()) ?? []), point]);
  const replacement = pasted.map(({ name, limitC }) => {
    const previous = byName.get(name)?.shift();
    return { id: previous?.id ?? uid(), name, kind, channel: previous?.channel ?? "", limitC };
  });
  const retainedIds = new Set(replacement.map((point) => point.id));
  const removedIds = new Set(existing.filter((point) => !retainedIds.has(point.id)).map((point) => point.id));
  const category = (target: "component" | "accessible") => target === kind ? replacement : data.points.filter((point) => point.kind === target);
  const points = [
    ...category("component"),
    ...data.points.filter((point) => point.kind === "ambient" && point.ambientTarget === "tma"),
    ...category("accessible"),
    ...data.points.filter((point) => point.kind === "ambient" && point.ambientTarget === "accessible"),
  ];
  return {
    points,
    conditions: data.conditions.map((condition) => ({
      ...condition,
      measurements: Object.fromEntries(Object.entries(condition.measurements).filter(([id]) => !removedIds.has(id))),
      channels: condition.channels && Object.fromEntries(Object.entries(condition.channels).filter(([id]) => !removedIds.has(id))),
    })),
  };
}
