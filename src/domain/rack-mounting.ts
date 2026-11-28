import { audit, type Edition, type ProjectState, type RackMountingData, type RackMountingResult } from "./model";

export const RACK_MOUNTING_ID = "family-rack-mounting";

export function emptyRackMountingData(): RackMountingData {
  return { weightKgE2: "", weightKgE34: "", actualAdditionalForceKgE2: "", actualAdditionalForceKgE34: "" };
}

function parsePositiveDecimal(value: string, allowZero: boolean): { coefficient: bigint; digits: number } | undefined {
  const match = /^(?:(\d+)(?:\.(\d+))?|\.(\d+))$/.exec(value.trim());
  if (!match) return undefined;
  const fraction = match[2] ?? match[3] ?? "";
  const coefficient = BigInt(`${match[1] ?? "0"}${fraction}`);
  if (!allowZero && coefficient === 0n) return undefined;
  return { coefficient, digits: fraction.length };
}

export function isValidRackWeight(value: string): boolean { return parsePositiveDecimal(value, false) !== undefined; }
export function isValidRackActualForce(value: string): boolean { return parsePositiveDecimal(value, true) !== undefined; }

function decimalString(units: bigint, scale: number): string {
  const negative = units < 0n;
  const absolute = negative ? -units : units;
  const denominator = 10n ** BigInt(scale);
  const whole = absolute / denominator;
  const fraction = (absolute % denominator).toString().padStart(scale, "0").replace(/0+$/, "");
  return `${negative ? "-" : ""}${whole}${fraction ? `.${fraction}` : ""}`;
}

export function calculateRackMounting(weightKg: string, edition: Edition, actualAdditionalForceKg = "", generatedAt = new Date().toISOString()): RackMountingResult | undefined {
  const weight = parsePositiveDecimal(weightKg, false);
  if (!weight) return undefined;
  const constantScale = 10n ** BigInt(weight.digits);
  const scale = weight.digits + 1;
  const weightUnits = weight.coefficient * 10n;
  const option1Units = weight.coefficient * 5n + 337n * constantScale;
  const option2Units = edition === "2"
    ? weight.coefficient * 5n + (weightUnits < 541n * constantScale ? weightUnits : 541n * constantScale)
    : weight.coefficient * 15n < 541n * constantScale ? weight.coefficient * 15n : 541n * constantScale;
  const larger = option1Units > option2Units ? option1Units : option2Units;
  const selectedUnits = edition === "2" ? larger : larger < 817n * constantScale ? larger : 817n * constantScale;
  const selectedOption = edition !== "2" && larger > 817n * constantScale ? 3 : option1Units >= option2Units ? 1 : 2;
  return {
    ruleVersion: edition === "2" ? "rack-811-e2-v2" : "rack-811-e34-v1",
    inputSnapshot: { weightKg, actualAdditionalForceKg }, generatedAt,
    option1Kg: decimalString(option1Units, scale),
    option2Kg: decimalString(option2Units, scale),
    selectedOption,
    selectedKg: decimalString(selectedUnits, scale),
    suggestedAdditionalForceKg: decimalString(edition === "2" ? selectedUnits : selectedUnits - weightUnits, scale),
  };
}

export function upgradeRackMountingE2Rule(project: ProjectState): ProjectState {
  const groups = project.groupsByTestItem[RACK_MOUNTING_ID];
  if (!groups?.length) return project;
  let changed = false;
  const upgraded = groups.map((group) => {
    const data = group.rackMounting;
    if (!data || !isValidRackWeight(data.weightKgE2) || data.resultE2?.ruleVersion === "rack-811-e2-v2") return group;
    const resultE2 = calculateRackMounting(data.weightKgE2, "2", data.actualAdditionalForceKgE2);
    changed = true;
    return { ...group, rackMounting: { ...data, resultE2 } };
  });
  if (!changed) return project;
  return audit({ ...project, groupsByTestItem: { ...project.groupsByTestItem, [RACK_MOUNTING_ID]: upgraded } }, "calculation.rule-updated", RACK_MOUNTING_ID, "8.11 E2 規則更新至 rack-811-e2-v2；請儲存專案");
}

export function formatRackKg(value: string | undefined): string {
  if (value === undefined || value.trim() === "") return "—";
  const match = /^(-?)(?:(\d+)(?:\.(\d+))?|\.(\d+))$/.exec(value.trim());
  if (!match) return "—";
  const fraction = match[3] ?? match[4] ?? "";
  const coefficient = BigInt(`${match[2] ?? "0"}${fraction}`);
  const denominator = 10n ** BigInt(fraction.length);
  const tenths = (coefficient * 10n + denominator / 2n) / denominator;
  return `${match[1] && tenths !== 0n ? "-" : ""}${tenths / 10n}.${tenths % 10n}`;
}

export function formatRackSuggestedForceKg(value: string | undefined): string {
  if (value === undefined || value.trim() === "") return "—";
  const match = /^(-?)(?:(\d+)(?:\.(\d+))?|\.(\d+))$/.exec(value.trim());
  if (!match) return "—";
  const fraction = match[3] ?? match[4] ?? "";
  const coefficient = BigInt(`${match[2] ?? "0"}${fraction}`);
  const denominator = 10n ** BigInt(fraction.length);
  return (match[1] ? -(coefficient / denominator) : (coefficient + denominator - 1n) / denominator).toString();
}

function withResults(data: RackMountingData, generatedAt: string): RackMountingData {
  const { resultE2: _oldE2, resultE34: _oldE34, ...inputs } = data;
  return {
    ...inputs,
    resultE2: calculateRackMounting(data.weightKgE2, "2", data.actualAdditionalForceKgE2, generatedAt),
    resultE34: calculateRackMounting(data.weightKgE34, "3", data.actualAdditionalForceKgE34, generatedAt),
  };
}

export type RackMountingField = "weightKg" | "actualAdditionalForceKg";

export function updateRackMountingData(data: RackMountingData, field: RackMountingField, edition: Edition, value: string, selectedEditions: Edition[], at = new Date().toISOString()): RackMountingData {
  const linkedToE2 = selectedEditions.includes("2") && (selectedEditions.includes("3") || selectedEditions.includes("4"));
  if (field === "weightKg") {
    if (linkedToE2 && edition === "2") return withResults({ ...data, weightKgE2: value, weightKgE34: value }, at);
    if (linkedToE2 && isValidRackWeight(data.weightKgE2)) return data;
    return withResults({ ...data, [edition === "2" ? "weightKgE2" : "weightKgE34"]: value }, at);
  }
  return withResults({ ...data, [edition === "2" ? "actualAdditionalForceKgE2" : "actualAdditionalForceKgE34"]: value }, at);
}

export function reconcileRackMountingEditions(project: ProjectState, nextEditions: Edition[], activeEdition: Edition): ProjectState {
  const wasLinked = project.selectedEditions.includes("2") && project.selectedEditions.some((edition) => edition !== "2");
  const nowLinked = nextEditions.includes("2") && nextEditions.some((edition) => edition !== "2");
  if (wasLinked || !nowLinked) return { ...project, selectedEditions: nextEditions };
  const groups = project.groupsByTestItem[RACK_MOUNTING_ID];
  if (!groups) return { ...project, selectedEditions: nextEditions };
  return {
    ...project, selectedEditions: nextEditions,
    groupsByTestItem: {
      ...project.groupsByTestItem,
      [RACK_MOUNTING_ID]: groups.map((group) => {
        if (!group.rackMounting) return group;
        const source = activeEdition === "2" ? group.rackMounting.weightKgE2 : group.rackMounting.weightKgE34;
        return { ...group, rackMounting: withResults({ ...group.rackMounting, weightKgE2: source, weightKgE34: source }, new Date().toISOString()) };
      }),
    },
  };
}
