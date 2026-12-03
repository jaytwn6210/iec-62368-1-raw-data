import { uid, type H2RowData, type MeasurementRow } from "../../domain/model";
import { formatDisplayNumber } from "../../domain/number-display";

export const H2_FAMILY_ID = "family-ringing-signal-method-a-europe";

export const H2_LOCATIONS = [
  { id: "tip-ring", dataLabel: "Tip to Ring", resultLabel: "Tip-Ring" },
  { id: "tip-earth", dataLabel: "Tip to Earth", resultLabel: "Tip-Earth" },
  { id: "ring-earth", dataLabel: "Ring to Earth", resultLabel: "Ring-Earth" },
] as const;

export function createInitialH2Rows(): MeasurementRow[] {
  return H2_LOCATIONS.map((location, index) => ({
    id: uid(), sequence: index + 1,
    h2: { location: location.id, vdc: "", vp: "", vpp: "", t1Ms: "", t2Ms: "", ringing: "" },
  }));
}

export function isValidH2Number(value: string): boolean {
  return /^[+-]?(?:(?:\d+(?:\.\d*)?)|(?:\.\d+))$/.test(value.trim());
}

/** Dividing a decimal voltage by five always yields a terminating decimal. */
export function currentMilliampExact(voltage: string): string | undefined {
  if (!isValidH2Number(voltage)) return undefined;
  const match = /^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))$/.exec(voltage.trim())!;
  const fraction = match[3] ?? match[4] ?? "";
  const coefficient = BigInt(`${match[2] ?? "0"}${fraction}`);
  const doubled = (coefficient * 2n).toString().padStart(fraction.length + 2, "0");
  const places = fraction.length + 1;
  const whole = doubled.slice(0, -places);
  const fractional = doubled.slice(-places).replace(/0+$/, "");
  const result = fractional ? `${whole}.${fractional}` : whole;
  return match[1] === "-" && coefficient !== 0n ? `-${result}` : result;
}

/** Round the visible current only; calculations keep currentMilliampExact. */
export function displayMilliamp(voltage: string): string {
  const exact = currentMilliampExact(voltage);
  return exact === undefined ? "" : formatDisplayNumber(exact);
}

export function h2RunName(condition: "normal" | "single-fault", description = ""): string {
  return condition === "normal" ? "Normal" : `Single-fault:${description.trim() ? ` ${description.trim()}` : ""}`;
}

/** Keep the saved millisecond input intact; abbreviate only the result display. */
export function formatH2Time(milliseconds: string): string {
  if (!isValidH2Number(milliseconds)) return "";
  const raw = milliseconds.trim();
  const match = /^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))$/.exec(raw)!;
  const fraction = match[3] ?? match[4] ?? "";
  const coefficient = BigInt(`${match[2] ?? "0"}${fraction}`);
  const scale = 10n ** BigInt(fraction.length);
  if (match[1] === "-" || coefficient < 1000n * scale) return raw;
  const hundredths = (coefficient + 10n * scale - 1n) / (10n * scale);
  const whole = hundredths / 100n;
  const decimals = (hundredths % 100n).toString().padStart(2, "0").replace(/0+$/, "");
  return `${whole}${decimals ? `.${decimals}` : ""} s`;
}

/** Convert the visible time back to milliseconds for downstream formulas. */
export function displayedH2TimeMs(milliseconds: string): string | undefined {
  const visible = formatH2Time(milliseconds);
  if (!visible) return undefined;
  if (!visible.endsWith(" s")) return visible;
  const [whole, fraction = ""] = visible.slice(0, -2).split(".");
  return (BigInt(whole) * 1000n + BigInt(fraction.padEnd(3, "0"))).toString();
}

export function h2RowData(row: MeasurementRow | undefined, location: H2RowData["location"]): H2RowData {
  return row?.h2 ?? { location, vdc: "", vp: "", vpp: "", t1Ms: "", t2Ms: "", ringing: "" };
}
