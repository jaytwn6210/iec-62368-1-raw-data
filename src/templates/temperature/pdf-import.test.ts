import { describe, expect, it } from "vitest";
import { extractBColumn, type PdfTextItem } from "./pdf-values";

const item = (str: string, x: number, y: number): PdfTextItem => ({ str, transform: [1, 0, 0, 1, x, y] });

describe("temperature PDF B column", () => {
  it("matches channel values by position and keeps the last channel as ambient", () => {
    const result = extractBColumn([
      item("CH0001[°C]", 221, 81), item("CH0002[°C]", 288, 81), item("CH0003[°C]", 327, 81),
      item("值 A", 211, 188), item("值 B", 211, 245), item("值B-值A", 211, 298),
      item("22.0", 222, 206), item("22.2", 289, 206), item("22.4", 328, 206),
      item("61.2", 222, 264), item("31.2", 289, 264), item("23.4", 328, 264),
      item("39.2", 222, 322), item("9.0", 289, 322), item("1.0", 328, 322),
      item("CH0001[°C]", 465, 400),
    ]);
    expect(result).toEqual({ pageNumber: 1, channels: ["CH0001", "CH0002", "CH0003"], values: { CH0001: "61.2", CH0002: "31.2", CH0003: "23.4" } });
  });

  it("includes an ambient header slightly below the other horizontal channel headers", () => {
    const result = extractBColumn([
      item("CH0331[C]", 221, 85), item("CH0332[C]", 231, 85), item("CH0120[°C]", 241, 82),
      item("值 B", 211, 245), item("值B-值A", 211, 298),
      item("37.9", 221, 264), item("38.1", 231, 264), item("24.0", 241, 264),
    ]);
    expect(result).toEqual({ pageNumber: 1, channels: ["CH0331", "CH0332", "CH0120"], values: { CH0331: "37.9", CH0332: "38.1", CH0120: "24.0" } });
  });

  it("rejects an incomplete B row", () => {
    expect(extractBColumn([item("CH0001[°C]", 221, 81), item("CH0003[°C]", 327, 81), item("值 B", 211, 245), item("值B-值A", 211, 298), item("61.2", 222, 264)])).toBeNull();
  });

  it("reads the middle numeric column of a vertical table and deduplicates matching channels", () => {
    const result = extractBColumn([
      item("顯示通道", 85, 490), item("值 A", 206, 490), item("值 B", 264, 490), item("值B-值A", 325, 490),
      item("CH0001[C]", 85, 480), item("12.1", 206, 479), item("12.4", 264, 479), item("0.3", 325, 479),
      item("CH0001[C]", 85, 470), item("12.1", 206, 469), item("12.4", 264, 469), item("0.3", 325, 469),
      item("CH0002[C]", 85, 460), item("22.1", 206, 459), item("22.5", 264, 459), item("0.4", 325, 459),
      item("CH0001[C]", 510, 320),
    ]);
    expect(result).toEqual({ pageNumber: 1, channels: ["CH0001", "CH0002"], values: { CH0001: "12.4", CH0002: "22.5" } });
  });

  it("rejects conflicting repeated channel values", () => {
    expect(extractBColumn([
      item("CH0001[C]", 85, 480), item("12.1", 206, 479), item("12.4", 264, 479), item("0.3", 325, 479),
      item("CH0001[C]", 85, 470), item("12.1", 206, 469), item("13.4", 264, 469), item("1.3", 325, 469),
      item("CH0002[C]", 85, 460), item("22.1", 206, 459), item("22.5", 264, 459), item("0.4", 325, 459),
    ])).toBeNull();
  });
});
