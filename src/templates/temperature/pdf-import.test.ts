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

  it("rejects an incomplete B row", () => {
    expect(extractBColumn([item("CH0001[°C]", 221, 81), item("CH0003[°C]", 327, 81), item("值 B", 211, 245), item("值B-值A", 211, 298), item("61.2", 222, 264)])).toBeNull();
  });
});
