import { uid, type TemperatureCondition, type TemperatureData, type TemperatureMeasurement, type TemperaturePoint, type TemperatureSettings } from "../../domain/model";

const DECIMAL = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/;
export const DEFAULT_TEMPERATURE_SETTINGS: TemperatureSettings = { customer: "other", tmaC: "" };
export const ACCESSIBLE_TARGET_C = "25";
export const TEMPERATURE_ITEM_ID = "family-temperature-rise";
export const MAX_TEMPERATURE_CONDITIONS = 8;

export function editableTemperatureConditionName(name: string): string {
  return /^Condition \d+$/i.test(name.trim()) ? "" : name;
}

export function temperatureConditionLabel(name: string): string {
  return editableTemperatureConditionName(name).trim() || "未命名條件";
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

export function createTemperatureCondition(_index: number): TemperatureCondition {
  return { id: uid(), name: "", ambientChannel: "", measurements: {} };
}

export function createTemperatureData(customer: TemperatureSettings["customer"] = "other"): TemperatureData {
  return { points: [
    { id: uid(), name: "", kind: "component", channel: "", limitC: "" },
  ], conditions: Array.from({ length: customer === "advantech" ? 2 : 4 }, (_, index) => createTemperatureCondition(index + 1)), resultFormat: "default" };
}

export function duplicateTemperatureData(data: TemperatureData): TemperatureData {
  return {
    resultFormat: data.resultFormat ?? "default",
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
      if (actualAmbientC && isDecimal(actualAmbientC) && isDecimal(measurement.rawC) && isDecimal(targetAmbientC) && (point.kind === "ambient" || point.name.trim())) {
        const shiftedC = shiftTemperature(measurement.rawC, actualAmbientC, targetAmbientC);
        result = { ruleVersion: "temperature-shift-v1", shiftedC, targetAmbientC, actualAmbientC, limitC: point.limitC, verdict: point.kind === "ambient" || !isDecimal(point.limitC) ? undefined : isAtOrBelow(shiftedC, point.limitC) ? "PASS" : "FAIL", calculatedAt };
      }
      measurements[pointId] = { rawC: measurement.rawC, result };
    }
    return { ...condition, measurements };
  }) };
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
