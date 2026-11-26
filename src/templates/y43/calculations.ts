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

export function displayAverage(exact: string): string {
  if (!exact) return "—";
  const [numerator, denominator] = exact.split("/").map(BigInt);
  const thousandths = (numerator * 1000n * 2n + denominator) / (2n * denominator);
  return `${thousandths / 1000n}.${String(thousandths % 1000n).padStart(3, "0")}`;
}
