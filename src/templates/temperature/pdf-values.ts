import { isDecimal } from "./calculations";

export interface PdfTextItem { str: string; transform: number[] }
export interface TemperaturePdfValues { pageNumber: number; channels: string[]; values: Record<string, string> }

export function isTextItem(value: unknown): value is PdfTextItem {
  return typeof value === "object" && value !== null && "str" in value && "transform" in value
    && typeof (value as PdfTextItem).str === "string" && Array.isArray((value as PdfTextItem).transform);
}

export function extractBColumn(items: PdfTextItem[], pageNumber = 1): TemperaturePdfValues | null {
  const allChannelItems = items.filter((item) => /^CH\d{4}\s*\[/i.test(item.str.trim()));
  const rows = new Map<number, PdfTextItem[]>();
  for (const item of allChannelItems) {
    const y = Math.round(item.transform[5]);
    rows.set(y, [...(rows.get(y) ?? []), item]);
  }
  const headerItems = [...rows.values()].sort((a, b) => b.length - a.length)[0] ?? [];
  const channels = headerItems.map((item) => ({ channel: item.str.trim().match(/^CH\d{4}/i)![0].toUpperCase(), x: item.transform[4] }));
  if (!channels.length || new Set(channels.map((item) => item.channel)).size !== channels.length) return null;
  const bHeading = items.find((item) => /^值\s*B$/i.test(item.str.trim()));
  const diffHeading = items.find((item) => /^值\s*B\s*[-−]\s*值\s*A$/i.test(item.str.trim()));
  if (!bHeading || !diffHeading) return null;
  const minY = Math.min(bHeading.transform[5], diffHeading.transform[5]);
  const maxY = Math.max(bHeading.transform[5], diffHeading.transform[5]);
  const candidates = items.filter((item) => isDecimal(item.str) && item.transform[5] > minY && item.transform[5] < maxY);
  const values: Record<string, string> = {};
  for (const { channel, x } of channels) {
    const matches = candidates.filter((item) => Math.abs(item.transform[4] - x) < 5);
    if (matches.length !== 1) return null;
    values[channel] = matches[0].str.trim();
  }
  return { pageNumber, channels: [...channels].sort((a, b) => a.x - b.x).map((item) => item.channel), values };
}
