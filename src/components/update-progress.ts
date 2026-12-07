export interface DownloadSnapshot {
  downloadedBytes: number;
  totalBytes: number | null;
  bytesPerSecond: number | null;
  remainingSeconds: number | null;
  percent: number | null;
}

const SPEED_SAMPLE_MS = 350;

/** Uses only byte counts reported by the updater; no estimated or simulated progress. */
export class DownloadProgressTracker {
  private downloadedBytes = 0;
  private totalBytes: number | null = null;
  private bytesPerSecond: number | null = null;
  private sampleAt = 0;
  private sampleBytes = 0;

  start(contentLength: number | undefined, now: number): void {
    this.downloadedBytes = 0;
    this.totalBytes = typeof contentLength === "number" && Number.isFinite(contentLength) && contentLength > 0 ? contentLength : null;
    this.bytesPerSecond = null;
    this.sampleAt = now;
    this.sampleBytes = 0;
  }

  add(chunkLength: number, now: number): void {
    if (!Number.isFinite(chunkLength) || chunkLength <= 0) return;
    this.downloadedBytes += chunkLength;
    const elapsed = now - this.sampleAt;
    if (elapsed < SPEED_SAMPLE_MS) return;
    const measured = ((this.downloadedBytes - this.sampleBytes) * 1000) / elapsed;
    if (Number.isFinite(measured) && measured > 0) {
      this.bytesPerSecond = this.bytesPerSecond === null ? measured : this.bytesPerSecond * 0.45 + measured * 0.55;
    }
    this.sampleAt = now;
    this.sampleBytes = this.downloadedBytes;
  }

  snapshot(): DownloadSnapshot {
    const percent = this.totalBytes === null ? null : Math.min(100, (this.downloadedBytes / this.totalBytes) * 100);
    const remainingBytes = this.totalBytes === null ? null : Math.max(0, this.totalBytes - this.downloadedBytes);
    const remainingSeconds = remainingBytes === null || this.bytesPerSecond === null ? null : remainingBytes / this.bytesPerSecond;
    return { downloadedBytes: this.downloadedBytes, totalBytes: this.totalBytes, bytesPerSecond: this.bytesPerSecond, remainingSeconds, percent };
  }
}

export function formatTransferBytes(bytes: number): string {
  if (bytes < 1000) return `${Math.floor(bytes)} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes;
  let unit = 0;
  do { value /= 1000; unit += 1; } while (value >= 1000 && unit < units.length);
  return `${value.toFixed(1)} ${units[unit - 1]}`;
}

export function formatDownloadPercent(percent: number | null): string {
  if (percent === null) return "—";
  return `${(Math.floor(percent * 10) / 10).toFixed(1)}%`;
}

export function formatRemainingTime(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return "計算中";
  const rounded = Math.ceil(Math.max(0, seconds));
  if (rounded < 60) return `約 ${rounded} 秒`;
  const minutes = Math.floor(rounded / 60);
  const remainder = rounded % 60;
  return `約 ${minutes} 分 ${remainder} 秒`;
}
