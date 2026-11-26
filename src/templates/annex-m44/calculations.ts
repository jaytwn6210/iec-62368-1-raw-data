import type { M44Result } from "../../domain/model";

type Rational = { n: bigint; d: bigint };

export interface M44ImportedPoint {
  time: string;
  value: string;
  sourceRow?: number;
}

export type M44Calculation = { result: M44Result; error?: never } | { result?: never; error: string };
export const M44_RULE_VERSION = "m44-stable-before-pair-0p1-v7";
const DAY_SECONDS = 86400;

export function calculateM44Result(dropped: M44ImportedPoint[], reference: M44ImportedPoint[], generatedAt: string): M44Calculation {
  const left = normalize(dropped, "第一份 Excel");
  if ("error" in left) return left;
  const right = normalize(reference, "第二份 Excel");
  if ("error" in right) return right;

  const leftCandidates = stableCandidates(left.points);
  const rightCandidates = stableCandidates(right.points);
  const commonTimes = [...left.points.keys()].filter((time) => right.points.has(time)).sort((a, b) => a - b);
  if (!commonTimes.length) return { error: "兩份檔案不存在相同的 Time，已停止計算。" };
  const t0Ms = commonTimes.find(time => leftCandidates.has(time) && rightCandidates.has(time));
  if (t0Ms === undefined) return { error: "找不到兩檔穩定候選筆中 Time 相同的共同起算點（每檔至少需要 10 筆原始資料）。" };
  const t1Ms = t0Ms + DAY_SECONDS;
  const validTimes = commonTimes.filter((time) => time >= t0Ms && time <= t1Ms);
  const droppedBaseline = left.points.get(t0Ms)!;
  const referenceBaseline = right.points.get(t0Ms)!;
  let maximumPair: { percent: Rational; dropped: Rational; reference: Rational; time: number } | undefined;
  for (const time of validTimes) {
    const droppedValue = left.points.get(time)!;
    const referenceValue = right.points.get(time)!;
    if (referenceValue.n === 0n) return { error: `Time ${formatTime(time)} 的 Reference Battery 電壓為 0，無法計算 Voltage difference (%)。` };
    const percent = divide(multiply(absolute(subtract(droppedValue, referenceValue)), { n: 100n, d: 1n }), referenceValue);
    if (!maximumPair || compare(percent, maximumPair.percent) > 0) maximumPair = { percent, dropped: droppedValue, reference: referenceValue, time };
  }
  const { percent, dropped: droppedVoltage, reference: referenceVoltage, time: maximumTime } = maximumPair!;

  return { result: {
    ruleVersion: M44_RULE_VERSION,
    generatedAt,
    t0: formatTime(t0Ms),
    t1: formatTime(t1Ms),
    validPairCount: validTimes.length,
    initialDroppedV: exact(droppedBaseline),
    initialReferenceV: exact(referenceBaseline),
    maximumPairDroppedV: exact(droppedVoltage),
    maximumPairReferenceV: exact(referenceVoltage),
    maximumPairTime: formatTime(maximumTime),
    initialDroppedSourceRow: left.sourceRows.get(t0Ms),
    initialReferenceSourceRow: right.sourceRows.get(t0Ms),
    maximumPairDroppedSourceRow: left.sourceRows.get(maximumTime),
    maximumPairReferenceSourceRow: right.sourceRows.get(maximumTime),
    voltageDifferencePercent: exact(percent),
    verdict: compare(percent, { n: 5n, d: 1n }) > 0 ? "FAIL" : "PASS",
  } };
}

function stableCandidates(points: Map<number, Rational>): Set<number> {
  const times = [...points.keys()].sort((a, b) => a - b);
  const candidates = new Set<number>();
  for (let index = 0; index + 9 < times.length; index++) {
    const baseline = points.get(times[index])!;
    if (baseline.n !== 0n && times.slice(index + 1, index + 10).every(time =>
      compare(multiply(absolute(subtract(points.get(time)!, baseline)), { n: 1000n, d: 1n }), absolute(baseline)) <= 0)) candidates.add(times[index]);
  }
  return candidates;
}

export function formatM44Percent(raw: string): string {
  const value = parseExact(raw);
  if (!value) return raw;
  const scaled = value.n * 1000n;
  const ceiling = scaled / value.d + (scaled % value.d > 0n ? 1n : 0n);
  return exact(reduce({ n: ceiling, d: 1000n }));
}

export function formatM44Value(raw: string): string {
  const value = parseExact(raw);
  if (!value) return raw;
  const finite = finiteDecimal(value);
  if (finite !== undefined) return finite;
  const negative = value.n < 0n;
  let remainder = negative ? -value.n : value.n;
  const integer = remainder / value.d;
  remainder %= value.d;
  let fraction = "";
  for (let index = 0; index < 6 && remainder; index++) {
    remainder *= 10n;
    fraction += (remainder / value.d).toString();
    remainder %= value.d;
  }
  return `${negative ? "-" : ""}${integer}${fraction ? `.${fraction}` : ""}${remainder ? "…" : ""}`;
}

// Initial + max(value - Initial) recovers the voltage at the maximum signed difference.
export function formatM44PeakVoltage(initial: string, difference?: string): string {
  if (difference === undefined) return "—";
  const baseline = parseExact(initial);
  const delta = parseExact(difference);
  return baseline && delta ? formatM44Value(exact(add(baseline, delta))) : "—";
}

function parseTime(raw: string): number {
  const value = raw.trim().replace(/\s+/g, " ");
  const normalized = /^\d{4}[/-]\d{1,2}[/-]\d{1,2}$/.test(value) ? `${value} 00:00:00` : value;
  const match = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})[ T]+(?:(上午|下午)\s*)?(\d{1,2}):(\d{2}):(\d{2})$/.exec(normalized);
  if (!match) return NaN;
  const [, year, month, day, period, hour, minute, second] = match;
  let h = Number(hour);
  if (period && (h < 1 || h > 12)) return NaN;
  if (period) h = h % 12 + (period === "下午" ? 12 : 0);
  if (h > 23 || Number(minute) > 59 || Number(second) > 59) return NaN;
  const milliseconds = Date.UTC(Number(year), Number(month) - 1, Number(day), h, Number(minute), Number(second));
  const date = new Date(milliseconds);
  if (date.getUTCFullYear() !== Number(year) || date.getUTCMonth() !== Number(month) - 1 || date.getUTCDate() !== Number(day)) return NaN;
  return milliseconds / 1000;
}

function formatTime(seconds: number): string {
  return new Date(seconds * 1000).toISOString().replace(".000Z", "");
}

function normalize(points: M44ImportedPoint[], label: string): { points: Map<number, Rational>; sourceRows: Map<number, number> } | { error: string } {
  const result = new Map<number, Rational>();
  const sourceRows = new Map<number, number>();
  for (const point of points) {
    const time = parseTime(point.time);
    if (!Number.isFinite(time)) return { error: `${label}含有無效的 Time：${point.time || "空白"}` };
    if (result.has(time)) return { error: `${label}含有重複的 Time：${point.time}` };
    const value = parseDecimal(point.value);
    if (!value) return { error: `${label}在 ${point.time} 的數值無效。` };
    result.set(time, value);
    if (point.sourceRow !== undefined) {
      if (!Number.isSafeInteger(point.sourceRow) || point.sourceRow < 1) return { error: `${label}含有無效的來源行號。` };
      sourceRows.set(time, point.sourceRow);
    }
  }
  return { points: result, sourceRows };
}

function parseDecimal(raw: string): Rational | undefined {
  const match = /^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))$/.exec(raw.trim());
  if (!match) return undefined;
  const fraction = match[3] ?? match[4] ?? "";
  const coefficient = BigInt(`${match[2] ?? "0"}${fraction}`) * (match[1] === "-" ? -1n : 1n);
  return reduce({ n: coefficient, d: 10n ** BigInt(fraction.length) });
}

function parseExact(raw: string): Rational | undefined {
  const fraction = /^([+-]?\d+)\/(\d+)$/.exec(raw.trim());
  if (fraction) return BigInt(fraction[2]) ? reduce({ n: BigInt(fraction[1]), d: BigInt(fraction[2]) }) : undefined;
  return parseDecimal(raw);
}

const add = (a: Rational, b: Rational) => reduce({ n: a.n * b.d + b.n * a.d, d: a.d * b.d });
const subtract = (a: Rational, b: Rational) => reduce({ n: a.n * b.d - b.n * a.d, d: a.d * b.d });
const multiply = (a: Rational, b: Rational) => reduce({ n: a.n * b.n, d: a.d * b.d });
const divide = (a: Rational, b: Rational) => reduce({ n: a.n * b.d, d: a.d * b.n });
const absolute = (value: Rational) => ({ n: value.n < 0n ? -value.n : value.n, d: value.d });
const compare = (a: Rational, b: Rational) => a.n * b.d < b.n * a.d ? -1 : a.n * b.d > b.n * a.d ? 1 : 0;

function reduce(value: Rational): Rational {
  let a = value.n < 0n ? -value.n : value.n;
  let b = value.d < 0n ? -value.d : value.d;
  while (b) [a, b] = [b, a % b];
  const divisor = a || 1n;
  const sign = value.d < 0n ? -1n : 1n;
  return { n: value.n / divisor * sign, d: value.d / divisor * sign };
}

function exact(value: Rational): string {
  const finite = finiteDecimal(value);
  return finite ?? `${value.n}/${value.d}`;
}

function finiteDecimal(value: Rational): string | undefined {
  let denominator = value.d;
  let twos = 0;
  let fives = 0;
  while (denominator % 2n === 0n) { denominator /= 2n; twos++; }
  while (denominator % 5n === 0n) { denominator /= 5n; fives++; }
  if (denominator !== 1n) return undefined;
  const places = Math.max(twos, fives);
  const scaled = value.n * (10n ** BigInt(places) / value.d);
  const negative = scaled < 0n;
  const digits = (negative ? -scaled : scaled).toString().padStart(places + 1, "0");
  if (!places) return `${negative ? "-" : ""}${digits}`;
  const fraction = digits.slice(-places).replace(/0+$/, "");
  return `${negative ? "-" : ""}${digits.slice(0, -places)}${fraction ? `.${fraction}` : ""}`;
}
