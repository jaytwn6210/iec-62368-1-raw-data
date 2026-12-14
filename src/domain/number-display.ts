/** Format only the visible value. Callers must retain the original string for calculations. */
export function formatDisplayNumber(raw: string): string {
  const value = parseExactNumber(raw);
  if (!value) return raw;
  if (value.numerator === 0n) return "0";

  const negative = value.numerator < 0n;
  const absolute = negative ? -value.numerator : value.numerator;
  const order = decimalOrder(absolute, value.denominator);
  const significantDigits = absolute >= value.denominator ? 3 : 2;
  const places = significantDigits - 1 - order;
  let display: string;

  if (places < 0) {
    const step = 10n ** BigInt(-places);
    display = (ceilDiv(absolute, value.denominator * step) * step).toString();
  } else {
    const scale = 10n ** BigInt(places);
    const rounded = ceilDiv(absolute * scale, value.denominator);
    const digits = rounded.toString().padStart(places + 1, "0");
    const whole = places ? digits.slice(0, -places) : digits;
    const fraction = places ? digits.slice(-places).replace(/0+$/, "") : "";
    display = fraction ? `${whole}.${fraction}` : whole;
  }
  return negative ? `-${display}` : display;
}

/** Ceiling display for the power-source and Q.1 numeric output fields. */
export function formatPowerOutputNumber(raw: string): string {
  const value = parseExactNumber(raw);
  if (!value || value.numerator < 0n) return raw;
  if (value.numerator === 0n) return "0";
  const places = value.numerator >= 100n * value.denominator ? 0
    : value.numerator >= 10n * value.denominator ? 1 : 2;
  const scale = 10n ** BigInt(places);
  const rounded = ceilDiv(value.numerator * scale, value.denominator);
  if (places === 0 || (places === 1 && rounded >= 1000n) || (places === 2 && rounded >= 1000n)) {
    return (rounded / scale).toString();
  }
  const whole = rounded / scale;
  const fraction = (rounded % scale).toString().padStart(places, "0");
  if (places === 1) return `${whole}.${fraction}`;
  const trimmedFraction = fraction.replace(/0+$/, "");
  return trimmedFraction ? `${whole}.${trimmedFraction}` : whole.toString();
}

/** Show result-table power in kW from 1000 W upward, ceiling to two decimal places. */
export function formatPowerOutputWatts(raw: string): string {
  const value = parseExactNumber(raw);
  if (!value || value.numerator < 1000n * value.denominator) return formatPowerOutputNumber(raw);
  const hundredths = ceilDiv(value.numerator * 100n, value.denominator * 1000n);
  const fraction = (hundredths % 100n).toString().padStart(2, "0").replace(/0+$/, "");
  return `${hundredths / 100n}${fraction ? `.${fraction}` : ""} kW`;
}

function ceilDiv(numerator: bigint, denominator: bigint): bigint {
  return (numerator + denominator - 1n) / denominator;
}

function decimalOrder(numerator: bigint, denominator: bigint): number {
  if (numerator >= denominator) return (numerator / denominator).toString().length - 1;
  let order = -1;
  let scaled = numerator * 10n;
  while (scaled < denominator) {
    scaled *= 10n;
    order -= 1;
  }
  return order;
}

function parseExactNumber(raw: string): { numerator: bigint; denominator: bigint } | undefined {
  const fraction = /^([+-]?\d+)\/(\d+)$/.exec(raw.trim());
  if (fraction) {
    const denominator = BigInt(fraction[2]);
    return denominator ? { numerator: BigInt(fraction[1]), denominator } : undefined;
  }
  const decimal = /^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))$/.exec(raw.trim());
  if (!decimal) return undefined;
  const fractionalDigits = decimal[3] ?? decimal[4] ?? "";
  const coefficient = BigInt(`${decimal[2] ?? "0"}${fractionalDigits}`);
  return { numerator: decimal[1] === "-" ? -coefficient : coefficient, denominator: 10n ** BigInt(fractionalDigits.length) };
}
