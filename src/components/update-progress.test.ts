import { describe, expect, it } from "vitest";
import { DownloadProgressTracker, formatDownloadPercent, formatRemainingTime, formatTransferBytes } from "./update-progress";

describe("download progress from updater events", () => {
  it("uses reported bytes for percentage, speed and remaining time", () => {
    const tracker = new DownloadProgressTracker();
    tracker.start(1000, 0);
    tracker.add(250, 100);
    expect(tracker.snapshot()).toMatchObject({ downloadedBytes: 250, totalBytes: 1000, percent: 25, bytesPerSecond: null, remainingSeconds: null });

    tracker.add(250, 1000);
    expect(tracker.snapshot()).toMatchObject({ downloadedBytes: 500, percent: 50, bytesPerSecond: 500, remainingSeconds: 1 });

    tracker.add(500, 2000);
    expect(tracker.snapshot()).toMatchObject({ downloadedBytes: 1000, percent: 100, remainingSeconds: 0 });
  });

  it("does not invent a percentage or total when the server omits content length", () => {
    const tracker = new DownloadProgressTracker();
    tracker.start(undefined, 0);
    tracker.add(1024, 1000);
    tracker.add(Number.NaN, 1200);
    tracker.add(-100, 1400);
    expect(tracker.snapshot()).toMatchObject({ downloadedBytes: 1024, totalBytes: null, percent: null, remainingSeconds: null });
    expect(tracker.snapshot().bytesPerSecond).toBe(1024);
  });

  it("formats capacity, speed units and remaining time for display", () => {
    expect(formatTransferBytes(250)).toBe("250 B");
    expect(formatTransferBytes(1000)).toBe("1.0 KB");
    expect(formatTransferBytes(2500000)).toBe("2.5 MB");
    expect(formatDownloadPercent(99.99)).toBe("99.9%");
    expect(formatDownloadPercent(100)).toBe("100.0%");
    expect(formatRemainingTime(null)).toBe("計算中");
    expect(formatRemainingTime(61)).toBe("約 1 分 1 秒");
  });
});
