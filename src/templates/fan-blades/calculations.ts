import { uid, type MeasurementRow } from "../../domain/model";

type Rational = { numerator: bigint; denominator: bigint };
export const FAN_DEMO_RULE_VERSION = "demo-6e-7-div-1000-ms-v4";

function decimal(raw: string): Rational | undefined {
  const match = /^(?:(\d+)(?:\.(\d*))?|\.(\d+))$/.exec(raw.trim());
  if (!match) return undefined;
  const fraction = match[2] ?? match[3] ?? "";
  return { numerator: BigInt((match[1] ?? "0") + fraction), denominator: 10n ** BigInt(fraction.length) };
}

function multiply(a: Rational, b: Rational): Rational {
  return { numerator: a.numerator * b.numerator, denominator: a.denominator * b.denominator };
}

function add(a: Rational, b: Rational): Rational {
  return { numerator: a.numerator * b.denominator + b.numerator * a.denominator, denominator: a.denominator * b.denominator };
}

function divide(a: Rational, divisor: bigint): Rational {
  return { numerator: a.numerator, denominator: a.denominator * divisor };
}

function exact(value: Rational): string {
  let a = value.numerator;
  let b = value.denominator;
  while (b !== 0n) [a, b] = [b, a % b];
  return `${value.numerator / a}/${value.denominator / a}`;
}

function parseExact(raw: string): Rational | undefined {
  const match = /^(\d+)\/(\d+)$/.exec(raw);
  if (!match || match[2] === "0") return undefined;
  return { numerator: BigInt(match[1]), denominator: BigInt(match[2]) };
}

function compact(value: Rational): string {
  const suffixes = ["", "k", "M", "G", "T", "P"];
  if (value.numerator < value.denominator * 1000n) return displayExact(exact(value));
  let index = 1;
  let unit = 1000n;
  while (index < suffixes.length - 1 && value.numerator >= value.denominator * unit * 1000n) {
    index += 1;
    unit *= 1000n;
  }
  for (;;) {
    const digits = (value.numerator / (value.denominator * unit)).toString().length;
    const places = Math.max(0, 3 - digits);
    const scale = 10n ** BigInt(places);
    const divisor = value.denominator * unit;
    const rounded = (value.numerator * scale + divisor - 1n) / divisor;
    if (rounded >= 1000n * scale && index < suffixes.length - 1) {
      index += 1;
      unit *= 1000n;
      continue;
    }
    const text = rounded.toString().padStart(places + 1, "0");
    const formatted = places ? `${text.slice(0, -places)}.${text.slice(-places)}` : text;
    return `${formatted} ${suffixes[index]}`;
  }
}

function formatCalculated(value: Rational): string {
  if (value.numerator >= value.denominator * 1000n) return compact(value);
  if (value.numerator === 0n) return "0";
  const places = value.numerator < value.denominator
    ? 2
    : 3 - (value.numerator / value.denominator).toString().length;
  const scale = 10n ** BigInt(places);
  const rounded = (value.numerator * scale + value.denominator - 1n) / value.denominator;
  const whole = rounded / scale;
  const fraction = (rounded % scale).toString().padStart(places, "0").replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole.toString();
}

export function formatFanSpeed(raw: string): string {
  const value = decimal(raw);
  return value ? value.numerator >= value.denominator * 1000n ? compact(value) : raw : raw;
}

export function formatFanK(raw: string): string {
  const value = parseExact(raw);
  return value ? formatCalculated(value) : "—";
}

export function formatFanScore(raw: string): string {
  const value = parseExact(raw);
  return value ? formatCalculated(value) : "—";
}

export function displayExact(raw: string, places = 6): string {
  const [numerator, denominator] = raw.split("/").map(BigInt);
  if (!denominator) return "—";
  const scale = 10n ** BigInt(places);
  const rounded = (numerator * scale * 2n + denominator) / (2n * denominator);
  const whole = rounded / scale;
  const fraction = (rounded % scale).toString().padStart(places, "0").replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole.toString();
}

export function createFanBladeRow(sequence: number): MeasurementRow {
  return { id: uid(), sequence, fanOperatingCondition: "", fanMassG: "", fanRadiusMm: "", fanMassInherited: sequence > 1, fanRadiusInherited: sequence > 1, fanSpeedRpm: "", fanCalculationVersion: FAN_DEMO_RULE_VERSION };
}

export function synchronizeFanInheritedRows(rows: MeasurementRow[]): MeasurementRow[] {
  let changed = false;
  const next: MeasurementRow[] = [];
  rows.forEach((row, index) => {
    if (index === 0) { next.push(row); return; }
    let updated = row;
    let valuesChanged = false;
    for (const [key, inheritedKey] of [["fanMassG", "fanMassInherited"], ["fanRadiusMm", "fanRadiusInherited"]] as const) {
      const previous = next[index - 1][key] ?? "";
      const current = row[key] ?? "";
      // Older projects did not record inheritance. A shorter prefix can be a
      // value copied while the previous row was still being typed.
      const inherited = row[inheritedKey] ?? (!current.trim() || current === previous || Boolean(current.trim() && previous.startsWith(current)));
      if (row[inheritedKey] === undefined) updated = { ...updated, [inheritedKey]: inherited };
      if (inherited && current !== previous) {
        updated = { ...updated, [key]: previous };
        valuesChanged = true;
      }
    }
    if (updated !== row) changed = true;
    next.push(valuesChanged ? recalculateFanBladeRow(updated) : updated);
  });
  return changed ? next : rows;
}

export function createInitialFanBladeRows(): MeasurementRow[] {
  return Array.from({ length: 2 }, (_, index) => createFanBladeRow(index + 1));
}

export function recalculateFanBladeRow(row: MeasurementRow): MeasurementRow {
  const empty = { ...row, fanCalculationVersion: FAN_DEMO_RULE_VERSION, fanKExact: "", fanScore1Exact: "", fanScore2Exact: "", fanMsClassification: undefined };
  const mass = decimal(row.fanMassG ?? "");
  const radius = decimal(row.fanRadiusMm ?? "");
  const speed = decimal(row.fanSpeedRpm ?? "");
  if (!mass || !radius || !speed) return empty;
  const k = multiply(multiply(multiply(mass, multiply(radius, radius)), multiply(speed, speed)), { numerator: 6n, denominator: 10_000_000_000n });
  const score1 = add(divide(speed, 15000n), divide(k, 2400n));
  const score2 = add(divide(speed, 44000n), divide(k, 7200n));
  const classification = score1.numerator <= score1.denominator ? "MS1"
    : score2.numerator <= score2.denominator ? "MS2" : "MS3";
  return {
    ...empty,
    fanKExact: exact(k),
    fanScore1Exact: exact(score1),
    fanScore2Exact: exact(score2),
    fanMsClassification: classification,
  };
}

export function currentFanBladeRow(row: MeasurementRow): MeasurementRow {
  return row.fanCalculationVersion === FAN_DEMO_RULE_VERSION ? row : recalculateFanBladeRow(row);
}

export function fanScore2Display(row: MeasurementRow): string {
  if (!row.fanScore2Exact) return "—";
  const first = row.fanScore1Exact ? parseExact(row.fanScore1Exact) : undefined;
  return row.fanOperatingCondition?.trim().toUpperCase() === "N" && first && first.numerator <= first.denominator
    ? "--"
    : formatFanScore(row.fanScore2Exact);
}
