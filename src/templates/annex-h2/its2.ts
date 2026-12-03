import { formatDisplayNumber } from "../../domain/number-display";
import type { H2RowData, MeasurementGroup } from "../../domain/model";
import { displayedH2TimeMs, displayMilliamp, isValidH2Number } from "./calculations";
import type { ITS1Evaluation } from "./its1";

export interface ITS2Calculation {
  rawMa: number;
  displayMa: string;
  comparedMa: number;
}

export interface ITS2Evaluation {
  status: "inactive" | "incomplete" | "PASS" | "FAIL";
  calculation?: ITS2Calculation;
  limitMa?: 16 | 20;
  overageMa?: number;
}

/** Compare the saved decimal strings before converting them to floating point. */
function compareDecimals(left: string, right: string): number {
  const parse = (raw: string) => {
    const match = /^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))$/.exec(raw.trim())!;
    const fraction = match[3] ?? match[4] ?? "";
    const coefficient = BigInt(`${match[2] ?? "0"}${fraction}`) * (match[1] === "-" ? -1n : 1n);
    return { coefficient, places: fraction.length };
  };
  const a = parse(left);
  const b = parse(right);
  const difference = a.coefficient * 10n ** BigInt(b.places) - b.coefficient * 10n ** BigInt(a.places);
  return difference < 0n ? -1 : difference > 0n ? 1 : 0;
}

export function calculateITS2(t1Ms: number, t2Ms: number, its1DisplayedMa: number, idcMa: number): ITS2Calculation | undefined {
  if (![t1Ms, t2Ms, its1DisplayedMa, idcMa].every(Number.isFinite) || t1Ms < 0 || t2Ms <= 0 || t2Ms < t1Ms || its1DisplayedMa < 0) return undefined;
  const rawMa = Math.sqrt((t1Ms / t2Ms) * its1DisplayedMa ** 2 + ((t2Ms - t1Ms) / t2Ms) * (idcMa ** 2 / 3.75 ** 2));
  if (!Number.isFinite(rawMa)) return undefined;
  const displayMa = formatDisplayNumber(String(rawMa));
  const comparedMa = Number(displayMa);
  return Number.isFinite(comparedMa) ? { rawMa, displayMa, comparedMa } : undefined;
}

/** ITS1's displayed value is the sole upstream input; its limit verdict is irrelevant here. */
export function evaluateITS2(run: Pick<MeasurementGroup, "h2Condition">, data: H2RowData, its1: ITS1Evaluation): ITS2Evaluation {
  if ((run.h2Condition !== "normal" && run.h2Condition !== "single-fault") || (data.ringing !== "continuous" && data.ringing !== "intermittent")) return { status: "inactive" };
  if (!isValidH2Number(data.t1Ms) || !isValidH2Number(data.t2Ms) || compareDecimals(data.t1Ms, "0") < 0 || compareDecimals(data.t2Ms, "0") <= 0 || compareDecimals(data.t2Ms, data.t1Ms) < 0) return { status: "incomplete" };
  const idcDisplayed = displayMilliamp(data.vdc);
  const t1DisplayedMs = displayedH2TimeMs(data.t1Ms);
  const t2DisplayedMs = displayedH2TimeMs(data.t2Ms);
  if (!its1.calculation || idcDisplayed === "" || t1DisplayedMs === undefined || t2DisplayedMs === undefined) return { status: "incomplete" };
  const calculation = calculateITS2(Number(t1DisplayedMs), Number(t2DisplayedMs), its1.calculation.comparedMa, Number(idcDisplayed));
  if (!calculation) return { status: "incomplete" };
  const limitMa = run.h2Condition === "normal" ? 16 : 20;
  return { status: calculation.comparedMa <= limitMa ? "PASS" : "FAIL", calculation, limitMa, overageMa: calculation.comparedMa - limitMa };
}
