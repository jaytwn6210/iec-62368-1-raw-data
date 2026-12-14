import { describe, expect, it } from "vitest";
import { formatDisplayNumber, formatPowerOutputNumber, formatPowerOutputWatts } from "./number-display";

describe("shared numeric display", () => {
  it.each([
    ["0012.23", "12.3"], ["3.40", "3.4"], ["123.3", "124"],
    ["0.123", "0.13"], ["3.0222", "3.03"], ["3.22222", "3.23"],
    ["123.0123", "124"], ["0.001234", "0.0013"], ["0.9991", "1"],
    ["99.99", "100"], ["999.9", "1000"], ["1000", "1000"],
    ["1.010", "1.01"], ["0.1001", "0.11"], ["-12.23", "-12.3"],
    ["-0.123", "-0.13"], ["-123.3", "-124"], ["0", "0"],
    ["409.1", "410"], ["32.12", "32.2"], ["1.234", "1.24"],
    ["0.4121", "0.42"], ["1001", "1010"], ["1/3", "0.34"],
    ["9999/10000", "1"], ["--", "--"], ["See below", "See below"],
  ])("formats %s as %s", (raw, expected) => {
    expect(formatDisplayNumber(raw)).toBe(expected);
  });

  it("never mutates the original value", () => {
    const raw = "8.001";
    expect(formatDisplayNumber(raw)).toBe("8.01");
    expect(raw).toBe("8.001");
  });
});

describe("power output magnitude display", () => {
  it.each([
    ["0", "0"], ["0.0000", "0"], ["00.00", "0"],
    ["100", "100"], ["100.001", "101"], ["999.1", "1000"],
    ["10", "10.0"], ["10.001", "10.1"], ["99.01", "99.1"],
    ["9.999", "10"], ["99.91", "100"], ["9.100", "9.1"],
    ["0.001", "0.01"], ["0.101", "0.11"], ["1.001", "1.01"],
    ["", ""], ["bad", "bad"], ["--", "--"],
  ])("ceil-displays %s as %s", (input, expected) => {
    expect(formatPowerOutputNumber(input)).toBe(expected);
  });
});

describe("result power in watts or kilowatts", () => {
  it.each([
    ["999", "999"], ["1000", "1 kW"], ["1111", "1.12 kW"],
    ["1110", "1.11 kW"], ["1100", "1.1 kW"], ["1000.001", "1.01 kW"],
    ["", ""], ["bad", "bad"],
  ])("formats %s as %s", (raw, expected) => {
    expect(formatPowerOutputWatts(raw)).toBe(expected);
  });
});
