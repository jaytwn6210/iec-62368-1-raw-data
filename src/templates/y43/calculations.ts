export function exactAverage(values?: readonly string[]): string {
  if (!values || values.length !== 3 || values.some((value) => !/^\d+(?:\.\d+)?$/.test(value))) return "";
  const places = Math.max(...values.map((value) => value.split(".")[1]?.length ?? 0));
  const scale = 10n ** BigInt(places);
  const sum = values.reduce((total, value) => {
    const [whole, fraction = ""] = value.split(".");
    return total + BigInt(whole) * scale + BigInt(fraction.padEnd(places, "0") || "0");
  }, 0n);
  const denominator = 3n * scale;
  const gcd = (a: bigint, b: bigint): bigint => b === 0n ? a : gcd(b, a % b);
  const divisor = gcd(sum, denominator);
  return `${sum / divisor}/${denominator / divisor}`;
}

export function displayCeiling(value: string | undefined, decimalPlaces: 0 | 2): string {
  if (!value) return "—";
  let numerator: bigint;
  let denominator: bigint;
  if (/^\d+\/\d+$/.test(value)) {
    [numerator, denominator] = value.split("/").map(BigInt);
  } else if (/^\d+(?:\.\d+)?$/.test(value)) {
    const [whole, fraction = ""] = value.split(".");
    denominator = 10n ** BigInt(fraction.length);
    numerator = BigInt(whole) * denominator + BigInt(fraction || "0");
  } else return "—";
  if (denominator === 0n) return "—";
  const scale = 10n ** BigInt(decimalPlaces);
  const roundedUp = (numerator * scale + denominator - 1n) / denominator;
  return decimalPlaces === 0
    ? roundedUp.toString()
    : `${roundedUp / scale}.${String(roundedUp % scale).padStart(decimalPlaces, "0")}`;
}

export function displayAverage(exact: string, decimalPlaces: 0 | 2): string {
  return displayCeiling(exact, decimalPlaces);
}

export function processedAverage(values: readonly string[] | undefined, decimalPlaces: 0 | 2): string {
  if (!values || values.length !== 3) return "";
  const processed = values.map((value) => displayCeiling(value, decimalPlaces));
  return processed.includes("—") ? "" : exactAverage(processed);
}

export function calculateVariation(beforeAverage: string, afterAverage: string, limit: 75 | 60): { percent: string; verdict: "PASS" | "FAIL" } | undefined {
  const parse = (value: string) => {
    if (!/^\d+(?:\.\d+)?$/.test(value)) return undefined;
    const [whole, fraction = ""] = value.split(".");
    const denominator = 10n ** BigInt(fraction.length);
    return { numerator: BigInt(whole) * denominator + BigInt(fraction || "0"), denominator };
  };
  const before = parse(beforeAverage);
  const after = parse(afterAverage);
  if (!before || !after || before.numerator === 0n) return undefined;
  const numerator = after.numerator * before.denominator * 100n;
  const denominator = after.denominator * before.numerator;
  return {
    percent: (numerator / denominator).toString(),
    verdict: numerator < BigInt(limit) * denominator ? "FAIL" : "PASS",
  };
}
