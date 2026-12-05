import { uid, type MeasurementRow } from "../../domain/model";

export const PLUG_TORQUE_WEIGHT_N = "1.75";
export const PLUG_TORQUE_LIMIT_NM = "0.25";
export const PLUG_TORQUE_DEFAULT_POSITIONS = ["輸出朝下", "輸出朝上", "輸出朝右"] as const;
export const UL_DIRECT_PLUG_IN_DEFAULT_ROW_COUNT = 12;
export const UL_PLUG_PIN_LIMIT_MM = "2.4";
export const UL_PLUG_PIN_SEQUENCE = ["Blade 1", "Blade 2", "Blade 1 and 2", "Earthing Pin"] as const;
export const UL_EARTHING_PIN_SEQUENCES = [4, 8, 12] as const;

interface DecimalValue {
  coefficient: bigint;
  scale: number;
}

export interface PlugTorqueCalculation {
  displacementM: string;
  calculatedMomentNm: string;
  verdict?: "PASS" | "FAIL";
  valid: boolean;
}

export interface UlPlugPinCalculation {
  displacementMm: string;
  verdict?: "PASS" | "FAIL";
  valid: boolean;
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

function align(left: DecimalValue, right: DecimalValue): [bigint, bigint, number] {
  const scale = Math.max(left.scale, right.scale);
  return [
    left.coefficient * powerOfTen(scale - left.scale),
    right.coefficient * powerOfTen(scale - right.scale),
    scale,
  ];
}

function formatScaledInteger(coefficient: bigint, scale: number): string {
  const negative = coefficient < 0n;
  const digits = (negative ? -coefficient : coefficient).toString().padStart(scale + 1, "0");
  if (scale === 0) return `${negative ? "-" : ""}${digits}`;
  const integer = digits.slice(0, -scale);
  const fraction = digits.slice(-scale).replace(/0+$/, "");
  return `${negative ? "-" : ""}${integer}${fraction ? `.${fraction}` : ""}`;
}

/** Display only: keep the exact moment string for storage and PASS/FAIL. */
export function displayPlugTorqueMoment(raw: string): string {
  const value = parseDecimal(raw);
  if (!value || value.coefficient < 0n) return "";
  const hundredths = value.scale <= 2
    ? value.coefficient * powerOfTen(2 - value.scale)
    : (value.coefficient + powerOfTen(value.scale - 2) - 1n) / powerOfTen(value.scale - 2);
  return `${hundredths / 100n}.${(hundredths % 100n).toString().padStart(2, "0")}`;
}

export function calculatePlugTorque(startPositionCm: string, endPositionCm: string): PlugTorqueCalculation {
  if (!startPositionCm.trim() || !endPositionCm.trim()) {
    return { displacementM: "", calculatedMomentNm: "", valid: false };
  }
  const start = parseDecimal(startPositionCm);
  const end = parseDecimal(endPositionCm);
  if (!start || !end) return { displacementM: "", calculatedMomentNm: "", valid: false };

  const [startCoefficient, endCoefficient, scale] = align(start, end);
  const delta = endCoefficient - startCoefficient;
  if (delta < 0n) return { displacementM: "", calculatedMomentNm: "", valid: false };

  // displacement = (B - A) / 100; moment = displacement × 1.75.
  const displacementM = formatScaledInteger(delta, scale + 2);
  const momentCoefficient = delta * 175n;
  const momentScale = scale + 4;
  const calculatedMomentNm = formatScaledInteger(momentCoefficient, momentScale);
  const verdict = momentCoefficient * 4n <= powerOfTen(momentScale) ? "PASS" : "FAIL";
  return { displacementM, calculatedMomentNm, verdict, valid: true };
}

export function calculateUlPlugPinDisplacement(beforeLengthMm: string, afterLengthMm: string): UlPlugPinCalculation {
  if (!beforeLengthMm.trim() || !afterLengthMm.trim()) {
    return { displacementMm: "", valid: false };
  }
  const before = parseDecimal(beforeLengthMm);
  const after = parseDecimal(afterLengthMm);
  if (!before || !after) return { displacementMm: "", valid: false };

  const [beforeCoefficient, afterCoefficient, scale] = align(before, after);
  const delta = afterCoefficient - beforeCoefficient;
  const displacementMm = formatScaledInteger(delta, scale);
  const verdict = delta * 10n <= 24n * powerOfTen(scale) ? "PASS" : "FAIL";
  return { displacementMm, verdict, valid: true };
}

export function getUlPlugPinDisplacement(rows: MeasurementRow[], groupNumber: number, pin: string): string | undefined {
  const row = rows.find((candidate) =>
    (candidate.plugPinGroup ?? getUlPlugPinGroup(candidate.sequence)) === groupNumber
    && (candidate.plugPin ?? getUlPlugPinLabel(candidate.sequence)) === pin,
  );
  if (!row) return undefined;
  const result = calculateUlPlugPinDisplacement(
    row.beforeLengthMm ?? row.startPositionCm ?? "",
    row.afterLengthMm ?? row.endPositionCm ?? "",
  );
  return result.valid ? result.displacementMm : undefined;
}

export function recalculatePlugTorqueRow(row: MeasurementRow): MeasurementRow {
  const calculation = calculatePlugTorque(row.startPositionCm ?? "", row.endPositionCm ?? "");
  return {
    ...row,
    weightN: PLUG_TORQUE_WEIGHT_N,
    limitNm: PLUG_TORQUE_LIMIT_NM,
    displacementM: calculation.displacementM,
    calculatedMomentNm: calculation.calculatedMomentNm,
    verdict: calculation.verdict,
  };
}

export function createPlugTorqueRow(sequence: number, eutPosition = ""): MeasurementRow {
  return {
    id: uid(),
    sequence,
    eutPosition,
    weightN: PLUG_TORQUE_WEIGHT_N,
    startPositionCm: "",
    endPositionCm: "",
    displacementM: "",
    calculatedMomentNm: "",
    limitNm: PLUG_TORQUE_LIMIT_NM,
    verdict: undefined,
    note: "",
  };
}

export function createInitialPlugTorqueRows(): MeasurementRow[] {
  return PLUG_TORQUE_DEFAULT_POSITIONS.map((position, index) => createPlugTorqueRow(index + 1, position));
}

export function recalculateUlPlugPinRow(row: MeasurementRow): MeasurementRow {
  const calculation = calculateUlPlugPinDisplacement(row.beforeLengthMm ?? "", row.afterLengthMm ?? "");
  return {
    ...row,
    displacementMm: calculation.displacementMm,
    limitMm: UL_PLUG_PIN_LIMIT_MM,
    verdict: calculation.verdict,
  };
}

export function createUlPlugPinRow(sequence: number, plugPin = "", plugPinGroup: 1 | 2 | 3 = getUlPlugPinGroup(sequence)): MeasurementRow {
  return {
    id: uid(),
    sequence,
    plugPin,
    plugPinGroup,
    beforeLengthMm: "",
    afterLengthMm: "",
    displacementMm: "",
    limitMm: UL_PLUG_PIN_LIMIT_MM,
    verdict: undefined,
    note: "",
  };
}

export function getUlPlugPinLabel(sequence: number): string {
  return UL_PLUG_PIN_SEQUENCE[(sequence - 1) % UL_PLUG_PIN_SEQUENCE.length];
}

export function getUlPlugPinGroup(sequence: number): 1 | 2 | 3 {
  return Math.min(3, Math.floor((sequence - 1) / UL_PLUG_PIN_SEQUENCE.length) + 1) as 1 | 2 | 3;
}

export function getUlPlugPinSequence(group: number | undefined, pin: string | undefined): number | undefined {
  const pinIndex = UL_PLUG_PIN_SEQUENCE.indexOf(pin as (typeof UL_PLUG_PIN_SEQUENCE)[number]);
  return group !== undefined && Number.isInteger(group) && group >= 1 && group <= 3 && pinIndex >= 0
    ? (group - 1) * UL_PLUG_PIN_SEQUENCE.length + pinIndex + 1
    : undefined;
}

export function removeUlEarthingPinRows(rows: MeasurementRow[]): MeasurementRow[] {
  return rows.filter((row) => !(row.plugPin === "Earthing Pin" && UL_EARTHING_PIN_SEQUENCES.includes(row.sequence as (typeof UL_EARTHING_PIN_SEQUENCES)[number])));
}

export function normalizeUlPlugPinRows(rows: MeasurementRow[]): MeasurementRow[] {
  if (!rows.length) return createInitialUlPlugPinRows();
  return rows.slice(0, UL_DIRECT_PLUG_IN_DEFAULT_ROW_COUNT).map((existing, index) => {
    const fixedSequence = getUlPlugPinSequence(existing.plugPinGroup, existing.plugPin);
    const sequence = fixedSequence ?? index + 1;
    const hasFixedIdentity = fixedSequence !== undefined;
    return {
      ...existing,
      sequence,
      plugPin: hasFixedIdentity ? existing.plugPin : getUlPlugPinLabel(sequence),
      plugPinGroup: hasFixedIdentity ? existing.plugPinGroup : getUlPlugPinGroup(sequence),
      limitMm: UL_PLUG_PIN_LIMIT_MM,
    };
  });
}

export function createInitialUlPlugPinRows(): MeasurementRow[] {
  return Array.from({ length: UL_DIRECT_PLUG_IN_DEFAULT_ROW_COUNT }, (_, index) => {
    const sequence = index + 1;
    return createUlPlugPinRow(sequence, getUlPlugPinLabel(sequence), getUlPlugPinGroup(sequence));
  });
}
