import type { AtxConditionResult, AtxFormulaInputs, AtxFormulaResult, AtxRail } from "../../domain/model";

type R = { n: bigint; d: bigint };
export type AtxInputKey = keyof AtxFormulaInputs;
export const ATX_RULE_VERSION = "demo-atx-fixed-five-v1";
export const ATX_RAILS: AtxRail[] = ["v33", "v5", "v12", "vNeg12", "v5Vsb"];
export const ATX_INPUT_ORDER: AtxInputKey[] = ["current33A", "current5A", "current12A", "currentNeg12A", "current5VsbA", "totalPowerW", "combinedPowerW"];
export const ATX_RAIL_LABELS: Record<AtxRail, string> = { v33: "3.3 Vdc", v5: "5 Vdc", v12: "12 V", vNeg12: "-12 Vdc", v5Vsb: "5 Vsb" };
const z: R = { n: 0n, d: 1n };
const volts: Record<AtxRail, R> = { v33: { n: 33n, d: 10n }, v5: { n: 5n, d: 1n }, v12: { n: 12n, d: 1n }, vNeg12: { n: 12n, d: 1n }, v5Vsb: { n: 5n, d: 1n } };
const inputRail: Record<AtxRail, AtxInputKey> = { v33: "current33A", v5: "current5A", v12: "current12A", vNeg12: "currentNeg12A", v5Vsb: "current5VsbA" };

export function emptyAtxInputs(): AtxFormulaInputs {
  return { current33A: "", current5A: "", current12A: "", currentNeg12A: "", current5VsbA: "", totalPowerW: "", combinedPowerW: "" };
}
function parse(raw: string): R | undefined {
  const m = /^(?:(\d+)(?:\.(\d*))?|\.(\d+))$/.exec(raw.trim());
  if (!m) return undefined;
  const fraction = m[2] ?? m[3] ?? "";
  return { n: BigInt(`${m[1] ?? "0"}${fraction}`), d: 10n ** BigInt(fraction.length) };
}
const add = (a: R, b: R): R => ({ n: a.n * b.d + b.n * a.d, d: a.d * b.d });
const sub = (a: R, b: R): R => ({ n: a.n * b.d - b.n * a.d, d: a.d * b.d });
const mul = (a: R, b: R): R => ({ n: a.n * b.n, d: a.d * b.d });
const div = (a: R, b: R): R => ({ n: a.n * b.d, d: a.d * b.n });
const cmp = (a: R, b: R) => a.n * b.d < b.n * a.d ? -1 : a.n * b.d > b.n * a.d ? 1 : 0;
const min = (a: R, b: R): R => cmp(a, b) <= 0 ? a : b;
const nonnegative = (a: R): R => cmp(a, z) < 0 ? z : a;
const ceil2 = (a: R): R => ({ n: (a.n * 100n + a.d - 1n) / a.d, d: 100n });

function exact(a: R): string {
  let x = a.n < 0n ? -a.n : a.n;
  let y = a.d;
  while (y) [x, y] = [y, x % y];
  return `${a.n / x}/${a.d / x}`;
}
function decimal(a: R): string {
  let divisor = a.d;
  let twos = 0;
  let fives = 0;
  while (divisor % 2n === 0n) { divisor /= 2n; twos++; }
  while (divisor % 5n === 0n) { divisor /= 5n; fives++; }
  if (divisor !== 1n) throw new Error("ATX result is not a finite decimal");
  const places = Math.max(twos, fives);
  const scaled = a.n * (10n ** BigInt(places) / a.d);
  const sign = scaled < 0n ? "-" : "";
  const digits = (scaled < 0n ? -scaled : scaled).toString().padStart(places + 1, "0");
  if (!places) return `${sign}${digits}`;
  const fraction = digits.slice(-places).replace(/0+$/, "");
  return fraction ? `${sign}${digits.slice(0, -places)}.${fraction}` : `${sign}${digits.slice(0, -places)}`;
}

export function atxInputError(key: AtxInputKey, value: string): string | undefined {
  if (!value.trim()) return "請輸入數值";
  const parsed = parse(value);
  if (!parsed) return "請輸入非負十進位數字";
  if ((key === "totalPowerW" || key === "combinedPowerW") && parsed.n === 0n) return "瓦數上限需大於 0";
  return undefined;
}
export const atxInputsComplete = (inputs: AtxFormulaInputs) => ATX_INPUT_ORDER.every((key) => !atxInputError(key, inputs[key]));

function condition(id: AtxConditionResult["id"], primaryRail: AtxRail, currents: Record<AtxRail, R>, exactCurrents: Record<AtxRail, R>, combinedLimit: R, totalLimit: R): AtxConditionResult {
  const combined = add(mul(volts.v33, currents.v33), mul(volts.v5, currents.v5));
  const total = ATX_RAILS.reduce((sum, rail) => add(sum, mul(volts[rail], currents[rail])), z);
  const warnings: string[] = [];
  if (cmp(combined, combinedLimit) > 0) warnings.push(`3.3 Vdc + 5 Vdc 超出 ${decimal(sub(combined, combinedLimit))} W`);
  if (cmp(total, totalLimit) > 0) warnings.push(`總輸出超出 ${decimal(sub(total, totalLimit))} W`);
  return {
    id, primaryRail,
    currentsA: Object.fromEntries(ATX_RAILS.map((rail) => [rail, decimal(currents[rail])])) as Record<AtxRail, string>,
    exactCurrentsA: Object.fromEntries(ATX_RAILS.map((rail) => [rail, exact(exactCurrents[rail])])) as Record<AtxRail, string>,
    combinedPowerW: decimal(combined), totalPowerW: decimal(total), warnings,
  };
}

export function calculateAtx(inputs: AtxFormulaInputs, generatedAt: string): AtxFormulaResult | undefined {
  if (!atxInputsComplete(inputs)) return undefined;
  const rated = Object.fromEntries(ATX_RAILS.map((rail) => [rail, parse(inputs[inputRail[rail]])!])) as Record<AtxRail, R>;
  const combinedLimit = parse(inputs.combinedPowerW)!;
  const totalLimit = parse(inputs.totalPowerW)!;
  function paired(primary: "v33" | "v5", id: "A" | "B"): AtxConditionResult {
    const other = primary === "v33" ? "v5" : "v33";
    const otherExact = min(rated[other], nonnegative(div(sub(combinedLimit, mul(volts[primary], rated[primary])), volts[other])));
    const currents: Record<AtxRail, R> = { v33: z, v5: z, v12: z, vNeg12: rated.vNeg12, v5Vsb: rated.v5Vsb };
    currents[primary] = rated[primary];
    currents[other] = min(rated[other], ceil2(otherExact));
    const used = ATX_RAILS.reduce((sum, rail) => add(sum, mul(volts[rail], currents[rail])), z);
    const current12Exact = min(rated.v12, nonnegative(div(sub(totalLimit, used), volts.v12)));
    currents.v12 = min(rated.v12, ceil2(current12Exact));
    return condition(id, primary, currents, { ...currents, [other]: otherExact, v12: current12Exact }, combinedLimit, totalLimit);
  }
  const c: Record<AtxRail, R> = { v33: z, v5: z, v12: rated.v12, vNeg12: z, v5Vsb: z };
  return { ruleVersion: ATX_RULE_VERSION, inputSnapshot: { ...inputs }, generatedAt, conditions: [paired("v33", "A"), paired("v5", "B"), condition("C", "v12", c, c, combinedLimit, totalLimit)] };
}
