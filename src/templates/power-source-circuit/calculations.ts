import { uid, type MeasurementRow, type PowerSourceTable } from "../../domain/model";

export const POWER_SOURCE_DEFAULT_ROW_COUNT = 6;
export const POWER_SOURCE_DEFAULT_DESCRIPTION = "Normal / ??? short";

interface DecimalValue {
  coefficient: bigint;
  scale: number;
}

export interface ApparentPowerCalculation {
  exactVa: string;
  displayVa: string;
  valid: boolean;
}

export function calculateApparentPower(voltsV: string, loadA: string): ApparentPowerCalculation {
  if (!voltsV.trim() || !loadA.trim()) return { exactVa: "", displayVa: "", valid: false };
  const volts = parseDecimal(voltsV);
  const load = parseDecimal(loadA);
  if (!volts || !load) return { exactVa: "", displayVa: "", valid: false };

  const coefficient = volts.coefficient * load.coefficient;
  const scale = volts.scale + load.scale;
  return {
    exactVa: formatScaledInteger(coefficient, scale),
    displayVa: roundUpToTwoDecimals(coefficient, scale),
    valid: true,
  };
}

export function recalculatePowerSourceRow(row: MeasurementRow): MeasurementRow {
  const calculation = calculateApparentPower(row.voltsV ?? "", row.loadA ?? "");
  return { ...row, apparentPowerVa: calculation.exactVa };
}

export function createPowerSourceRow(sequence: number): MeasurementRow {
  return { id: uid(), sequence, voltsV: "", loadA: "", apparentPowerVa: "" };
}

export function createInitialPowerSourceRows(): MeasurementRow[] {
  return Array.from({ length: POWER_SOURCE_DEFAULT_ROW_COUNT }, (_, index) => createPowerSourceRow(index + 1));
}

export function createPowerSourceTable(source = "", description = POWER_SOURCE_DEFAULT_DESCRIPTION, rows = createInitialPowerSourceRows()): PowerSourceTable {
  return { id: uid(), source, description, rows };
}

function parseDecimal(raw: string): DecimalValue | undefined {
  const value = raw.trim();
  const match = /^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))$/.exec(value);
  if (!match) return undefined;
  const fraction = match[3] ?? match[4] ?? "";
  const integer = match[2] ?? "0";
  const sign = match[1] === "-" ? -1n : 1n;
  return { coefficient: sign * BigInt(`${integer}${fraction}`), scale: fraction.length };
}

function powerOfTen(exponent: number): bigint {
  return 10n ** BigInt(exponent);
}

function formatScaledInteger(coefficient: bigint, scale: number): string {
  const negative = coefficient < 0n;
  const digits = (negative ? -coefficient : coefficient).toString().padStart(scale + 1, "0");
  if (scale === 0) return `${negative ? "-" : ""}${digits}`;
  const integer = digits.slice(0, -scale);
  const fraction = digits.slice(-scale).replace(/0+$/, "");
  return `${negative ? "-" : ""}${integer}${fraction ? `.${fraction}` : ""}`;
}

function roundUpToTwoDecimals(coefficient: bigint, scale: number): string {
  const negative = coefficient < 0n;
  const absolute = negative ? -coefficient : coefficient;
  let scaledHundredths: bigint;
  if (scale <= 2) {
    scaledHundredths = absolute * powerOfTen(2 - scale);
  } else {
    const divisor = powerOfTen(scale - 2);
    scaledHundredths = absolute / divisor + (absolute % divisor === 0n ? 0n : 1n);
  }
  const digits = scaledHundredths.toString().padStart(3, "0");
  return `${negative && scaledHundredths !== 0n ? "-" : ""}${digits.slice(0, -2)}.${digits.slice(-2)}`;
}
