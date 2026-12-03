import { formatDisplayNumber } from "../../domain/number-display";
import type { H2RowData, MeasurementGroup } from "../../domain/model";
import { displayedH2TimeMs, displayMilliamp, isValidH2Number } from "./calculations";

export type ITS1Formula = "ip" | "transition" | "ipp";
export type ITS1Status = "inactive" | "incomplete" | "out-of-range" | "PASS" | "FAIL";

export interface ITS1Calculation {
  rawMa: number;
  displayMa: string;
  comparedMa: number;
  formula: ITS1Formula;
  formulaText: string;
}

export interface ITS1Evaluation {
  status: ITS1Status;
  calculation?: ITS1Calculation;
  curveLimitMa?: number;
  limitMa?: number;
  limitFormula?: string;
  curveFormula?: string;
  overageMa?: number;
}

const FORMULAS: Record<ITS1Formula, string> = {
  ip: "ITS1 = Ip / √2",
  transition: "ITS1 = ((t1 − 600) / 600) × (Ipp / (2 × √2)) + ((1200 − t1) / 600) × (Ip / √2)",
  ipp: "ITS1 = Ipp / (2 × √2)",
};

function validNonnegative(value: number | undefined): value is number {
  return value !== undefined && Number.isFinite(value) && value >= 0;
}

function compareTime(t1Ms: number | string, boundary: number): number {
  if (typeof t1Ms === "number") return Math.sign(t1Ms - boundary);
  if (!isValidH2Number(t1Ms)) return Number.NaN;
  const match = /^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))$/.exec(t1Ms.trim())!;
  const fraction = match[3] ?? match[4] ?? "";
  const coefficient = BigInt(`${match[2] ?? "0"}${fraction}`) * (match[1] === "-" ? -1n : 1n);
  const difference = coefficient - BigInt(boundary) * 10n ** BigInt(fraction.length);
  return difference < 0n ? -1 : difference > 0n ? 1 : 0;
}

/** Only the branch-selected current inputs are required. */
export function calculateITS1(t1Ms: number | string, ipMa?: number, ippMa?: number): ITS1Calculation | undefined {
  const numericTime = Number(t1Ms);
  if (!validNonnegative(numericTime)) return undefined;
  let formula: ITS1Formula;
  let rawMa: number;
  if (compareTime(t1Ms, 600) <= 0) {
    if (!validNonnegative(ipMa)) return undefined;
    formula = "ip";
    rawMa = ipMa / Math.SQRT2;
  } else if (compareTime(t1Ms, 1200) < 0) {
    if (!validNonnegative(ipMa) || !validNonnegative(ippMa)) return undefined;
    formula = "transition";
    rawMa = ((numericTime - 600) / 600) * (ippMa / (2 * Math.SQRT2)) + ((1200 - numericTime) / 600) * (ipMa / Math.SQRT2);
  } else {
    if (!validNonnegative(ippMa)) return undefined;
    formula = "ipp";
    rawMa = ippMa / (2 * Math.SQRT2);
  }
  if (!Number.isFinite(rawMa)) return undefined;
  const displayMa = formatDisplayNumber(String(rawMa));
  const comparedMa = Number(displayMa);
  return Number.isFinite(comparedMa) ? { rawMa, displayMa, comparedMa, formula, formulaText: FORMULAS[formula] } : undefined;
}

/** Figure H.2 red curve approximation; undefined means outside its stated domain. */
export function calculateITS1CurveLimit(t1Ms: number | string): number | undefined {
  const numericTime = Number(t1Ms);
  if (!Number.isFinite(numericTime) || compareTime(t1Ms, 10) < 0 || compareTime(t1Ms, 10000) > 0) return undefined;
  if (compareTime(t1Ms, 200) <= 0) return 60;
  if (compareTime(t1Ms, 500) <= 0) return 60 * (200 / numericTime) ** 0.72069;
  if (compareTime(t1Ms, 1000) <= 0) return 31 * (500 / numericTime) ** 0.63227;
  if (compareTime(t1Ms, 2000) <= 0) return 20 * (1000 / numericTime) ** 0.32193;
  return 16;
}

/** Warning text avoids binary floating-point tails; comparisons keep the original number. */
export function formatITS1WarningNumber(value: number | undefined): string {
  return value === undefined ? "--" : Number(value.toPrecision(12)).toString();
}

function curveFormula(t1Ms: string): string {
  if (compareTime(t1Ms, 200) <= 0) return "Curve_Limit = 60 mA";
  if (compareTime(t1Ms, 500) <= 0) return "Curve_Limit = 60 × (200 / t1)^0.72069";
  if (compareTime(t1Ms, 1000) <= 0) return "Curve_Limit = 31 × (500 / t1)^0.63227";
  if (compareTime(t1Ms, 2000) <= 0) return "Curve_Limit = 20 × (1000 / t1)^0.32193";
  return "Curve_Limit = 16 mA";
}

export function evaluateITS1(run: Pick<MeasurementGroup, "h2Condition">, data: H2RowData): ITS1Evaluation {
  const condition = run.h2Condition;
  if (!condition || !data.ringing) return { status: "inactive" };
  const t1Ms = displayedH2TimeMs(data.t1Ms);
  if (t1Ms === undefined) return { status: "incomplete" };
  const ipDisplayed = displayMilliamp(data.vp);
  const ippDisplayed = displayMilliamp(data.vpp);
  const calculation = calculateITS1(t1Ms, ipDisplayed === "" ? undefined : Number(ipDisplayed), ippDisplayed === "" ? undefined : Number(ippDisplayed));
  if (!calculation) return { status: "incomplete" };

  if (condition === "normal" && data.ringing === "continuous") {
    const limitMa = 16;
    return { status: calculation.comparedMa <= limitMa ? "PASS" : "FAIL", calculation, limitMa, limitFormula: "Normal／連續性：ITS1_Limit = 16 mA", overageMa: calculation.comparedMa - limitMa };
  }

  const curveLimitMa = calculateITS1CurveLimit(t1Ms);
  if (curveLimitMa === undefined) return { status: "out-of-range", calculation };
  const curveFormulaText = curveFormula(t1Ms);
  const limitMa = condition === "single-fault" ? Math.max(curveLimitMa, 20) : curveLimitMa;
  const limitFormula = condition === "single-fault"
    ? "Single-fault：ITS1_Limit = MAX(Curve_Limit, 20 mA)"
    : "Normal／間歇性：ITS1_Limit = Curve_Limit";
  return { status: calculation.comparedMa <= limitMa ? "PASS" : "FAIL", calculation, curveLimitMa, limitMa, limitFormula, curveFormula: curveFormulaText, overageMa: calculation.comparedMa - limitMa };
}
