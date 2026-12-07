import { isDecimal } from "./calculations";

export interface PdfTextItem { str: string; transform: number[] }
export interface TemperaturePdfValues { pageNumber: number; channels: string[]; values: Record<string, string> }

type PdfTableKind = "b" | "maximum";

export function isTextItem(value: unknown): value is PdfTextItem {
  return typeof value === "object" && value !== null && "str" in value && "transform" in value
    && typeof (value as PdfTextItem).str === "string" && Array.isArray((value as PdfTextItem).transform);
}

export function extractTemperatureValues(items: PdfTextItem[], pageNumber = 1): TemperaturePdfValues | null {
  const headings = items.map((item) => item.str.trim().replace(/\s+/g, "").toLowerCase());
  const hasB = headings.includes("值b") && headings.some((heading) => /^值b[-−]值a$/.test(heading));
  const hasMaximum = ["最小", "最大", "p-p", "mean", "rms"].every((heading) => headings.includes(heading));
  if (hasB === hasMaximum) return null;
  return extractTableColumn(items, hasB ? "b" : "maximum", pageNumber);
}

function extractTableColumn(items: PdfTextItem[], kind: PdfTableKind, pageNumber: number): TemperaturePdfValues | null {
  const allChannelItems = items.filter((item) => /^CH\d{4}\s*\[/i.test(item.str.trim()));
  const rows = new Map<number, PdfTextItem[]>();
  for (const item of allChannelItems) {
    const y = Math.round(item.transform[5]);
    rows.set(y, [...(rows.get(y) ?? []), item]);
  }
  const largestHeaderRow = [...rows.values()].sort((a, b) => b.length - a.length)[0] ?? [];
  if (largestHeaderRow.length < 2) return extractVerticalColumn(items, allChannelItems, kind, pageNumber);
  // The ambient channel in some horizontal exports sits a few points below the other headers.
  const headerY = largestHeaderRow[0].transform[5];
  const headerItems = allChannelItems.filter((item) => Math.abs(item.transform[5] - headerY) < 4);
  const channels = headerItems.map((item) => ({ channel: item.str.trim().match(/^CH\d{4}/i)![0].toUpperCase(), x: item.transform[4] }));
  if (!channels.length || new Set(channels.map((item) => item.channel)).size !== channels.length) return null;
  const selectedHeading = items.find((item) => kind === "b"
    ? /^值\s*B$/i.test(item.str.trim())
    : item.str.trim() === "最大");
  const nextHeading = items.find((item) => kind === "b"
    ? /^值\s*B\s*[-−]\s*值\s*A$/i.test(item.str.trim())
    : /^P\s*[-−]\s*P$/i.test(item.str.trim()));
  if (!selectedHeading || !nextHeading) return null;
  const minY = Math.min(selectedHeading.transform[5], nextHeading.transform[5]);
  const maxY = Math.max(selectedHeading.transform[5], nextHeading.transform[5]);
  const candidates = items.filter((item) => isDecimal(item.str) && item.transform[5] > minY && item.transform[5] < maxY);
  const values: Record<string, string> = {};
  for (const { channel, x } of channels) {
    const matches = candidates.filter((item) => Math.abs(item.transform[4] - x) < 5);
    if (matches.length !== 1) return null;
    values[channel] = matches[0].str.trim();
  }
  return { pageNumber, channels: [...channels].sort((a, b) => a.x - b.x).map((item) => item.channel), values };
}

function extractVerticalColumn(items: PdfTextItem[], channelItems: PdfTextItem[], kind: PdfTableKind, pageNumber: number): TemperaturePdfValues | null {
  const columnCount = kind === "b" ? 3 : 5;
  const candidates = channelItems.map((item) => {
    const numbers = items.filter((candidate) => isDecimal(candidate.str)
      && candidate.transform[4] > item.transform[4]
      && Math.abs(candidate.transform[5] - item.transform[5]) < 2.5)
      .sort((a, b) => a.transform[4] - b.transform[4]);
    return { item, numbers };
  });
  const firstRow = candidates.find((row) => row.numbers.length >= columnCount);
  if (!firstRow) return null;
  const tableRows = candidates.filter((row) => Math.abs(row.item.transform[4] - firstRow.item.transform[4]) < 5)
    .sort((a, b) => b.item.transform[5] - a.item.transform[5]);
  if (tableRows.length < 2) return null;
  if (tableRows.some((row) => row.numbers.length < columnCount)) return null;

  const expectedColumns = tableRows[0].numbers.slice(0, columnCount).map((number) => number.transform[4]);
  const values: Record<string, string> = {};
  const channels: string[] = [];
  for (const { item, numbers } of tableRows) {
    if (expectedColumns.some((x, index) => Math.abs(numbers[index].transform[4] - x) > 5)) return null;
    const channel = item.str.trim().match(/^CH\d{4}/i)![0].toUpperCase();
    const value = numbers[1].str.trim();
    if (values[channel] !== undefined) {
      if (values[channel] !== value) return null;
      continue;
    }
    values[channel] = value;
    channels.push(channel);
  }
  return { pageNumber, channels, values };
}
