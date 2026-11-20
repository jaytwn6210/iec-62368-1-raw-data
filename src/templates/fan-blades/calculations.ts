import { uid, type MeasurementRow } from "../../domain/model";

type Rational = { numerator: bigint; denominator: bigint };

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
  return { id: uid(), sequence, fanOperatingCondition: "", fanMassG: "", fanRadiusMm: "", fanSpeedRpm: "" };
}

export function createInitialFanBladeRows(): MeasurementRow[] {
  return Array.from({ length: 3 }, (_, index) => createFanBladeRow(index + 1));
}

export function recalculateFanBladeRow(row: MeasurementRow): MeasurementRow {
  const empty = { ...row, fanKExact: "", fanScore1Exact: "", fanScore2Exact: "", fanMsClassification: undefined };
  const mass = decimal(row.fanMassG ?? "");
  const radius = decimal(row.fanRadiusMm ?? "");
  const speed = decimal(row.fanSpeedRpm ?? "");
  if (!mass || !radius || !speed) return empty;
  const k = multiply(multiply(mass, multiply(radius, radius)), multiply(speed, speed));
  const score1 = add(divide(speed, 15000n), divide(k, 2400n));
  const score2 = add(divide(speed, 44000n), divide(k, 7200n));
  const classification = score1.numerator <= score1.denominator ? "MS1"
    : score2.numerator <= score2.denominator ? "MS2" : "MS3";
  return {
    ...empty,
    fanKExact: exact(k),
    fanScore1Exact: exact(score1),
    fanScore2Exact: exact(score2),
    fanMsClassification: /^(N|S)$/i.test(row.fanOperatingCondition?.trim() ?? "") ? classification : undefined,
  };
}

export function fanScore2Display(row: MeasurementRow): string {
  if (!row.fanScore2Exact) return "—";
  const [numerator, denominator] = row.fanScore2Exact.split("/").map(BigInt);
  return row.fanOperatingCondition?.trim().toUpperCase() === "N" && numerator <= denominator
    ? "--"
    : displayExact(row.fanScore2Exact);
}
