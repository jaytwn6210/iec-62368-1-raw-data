import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { getVersion } from "@tauri-apps/api/app";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { DownloadProgressTracker, formatDownloadPercent, formatRemainingTime, formatTransferBytes, type DownloadSnapshot } from "./update-progress";

type Status = "checking" | "current" | "available" | "saving" | "downloading" | "verifying" | "installing" | "completed" | "error";

let checkedCurrentThisSession = false;
const PROGRESS_RENDER_INTERVAL_MS = 100;
const EMPTY_PROGRESS: DownloadSnapshot = { downloadedBytes: 0, totalBytes: null, bytesPerSecond: null, remainingSeconds: null, percent: null };

/** Updates are enabled only in a signed desktop build with an updater endpoint. */
export function UpdateControl({ prepareForInstall }: { prepareForInstall: () => Promise<void> }) {
  const [status, setStatus] = useState<Status>(checkedCurrentThisSession ? "current" : "checking");
  const [message, setMessage] = useState("");
  const [version, setVersion] = useState("");
  const [installedVersion, setInstalledVersion] = useState<string | null>(null);
  const [progress, setProgress] = useState<DownloadSnapshot>(EMPTY_PROGRESS);
  const updateRef = useRef<Update | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const checkingRef = useRef(false);
  const trackerRef = useRef(new DownloadProgressTracker());
  const progressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastProgressRenderRef = useRef(0);
  const isDesktop = "__TAURI_INTERNALS__" in window;
  const enabled = import.meta.env.VITE_UPDATES_ENABLED === "true" && isDesktop;

  useEffect(() => {
    if (!isDesktop) return;
    let active = true;
    void getVersion().then((value) => {
      if (active) setInstalledVersion(value);
    }).catch(() => {
      if (active) setInstalledVersion("無法讀取");
    });
    return () => { active = false; };
  }, [isDesktop]);

  const checkForUpdate = useCallback(async () => {
    if (checkingRef.current) return;
    checkingRef.current = true;
    checkedCurrentThisSession = false;
    setStatus("checking");
    try {
      const candidate = await check({ timeout: 5000 });
      if (updateRef.current) await updateRef.current.close();
      updateRef.current = candidate;
      if (candidate) {
        setVersion(candidate.version);
        setMessage(candidate.body ?? "");
        setStatus("available");
      } else {
        checkedCurrentThisSession = true;
        setStatus("current");
        setMessage("目前已是最新版本。");
      }
    } catch {
      setStatus("error");
      setMessage("無法確認是否有新版。請連線後重試，完成版本檢查前無法使用程式。");
    } finally {
      checkingRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    if (!checkedCurrentThisSession) void checkForUpdate();
    return () => {
      if (progressTimerRef.current !== null) clearTimeout(progressTimerRef.current);
      if (updateRef.current) void updateRef.current.close();
    };
  }, [enabled, checkForUpdate]);

  useEffect(() => {
    if (!enabled || status === "current") return;
    const appRoot = document.getElementById("root");
    const wasInert = appRoot?.hasAttribute("inert") ?? false;
    appRoot?.setAttribute("inert", "");
    const dialog = dialogRef.current;
    const focusAction = () => (dialog?.querySelector<HTMLButtonElement>("button") ?? dialog)?.focus();
    focusAction();
    const keepFocus = (event: FocusEvent) => {
      if (dialog && !dialog.contains(event.target as Node)) focusAction();
    };
    const blockKeys = (event: KeyboardEvent) => {
      if (event.key === "Tab" || event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (event.key === "Tab") focusAction();
      }
    };
    document.addEventListener("focusin", keepFocus);
    document.addEventListener("keydown", blockKeys, true);
    return () => {
      if (!wasInert) appRoot?.removeAttribute("inert");
      document.removeEventListener("focusin", keepFocus);
      document.removeEventListener("keydown", blockKeys, true);
    };
  }, [enabled, status]);

  function publishProgress(force = false) {
    const now = performance.now();
    const elapsed = now - lastProgressRenderRef.current;
    if (force || elapsed >= PROGRESS_RENDER_INTERVAL_MS) {
      if (progressTimerRef.current !== null) clearTimeout(progressTimerRef.current);
      progressTimerRef.current = null;
      lastProgressRenderRef.current = now;
      setProgress(trackerRef.current.snapshot());
    } else if (progressTimerRef.current === null) {
      progressTimerRef.current = setTimeout(() => {
        progressTimerRef.current = null;
        lastProgressRenderRef.current = performance.now();
        setProgress(trackerRef.current.snapshot());
      }, PROGRESS_RENDER_INTERVAL_MS - elapsed);
    }
  }

  async function install() {
    const update = updateRef.current;
    if (!update) return;
    setStatus("saving");
    setMessage("正在保存案件資料…");
    trackerRef.current = new DownloadProgressTracker();
    setProgress(EMPTY_PROGRESS);
    try {
      await prepareForInstall();
      setStatus("downloading");
      setMessage("正在從 GitHub 下載更新檔案…");
      await update.download((event) => {
        if (event.event === "Started") {
          trackerRef.current.start(event.data.contentLength, performance.now());
          publishProgress(true);
        } else if (event.event === "Progress") {
          trackerRef.current.add(event.data.chunkLength, performance.now());
          publishProgress();
        } else if (event.event === "Finished") {
          publishProgress(true);
          setStatus("verifying");
          setMessage("下載完成，正在驗證更新檔案…");
        }
      });
      setStatus("installing");
      setMessage("檔案已驗證，正在啟動安裝程序…");
      await update.install();
      setStatus("completed");
      setMessage("安裝程序已啟動，請等待程式重新開啟。");
    } catch {
      setStatus("error");
      setMessage("更新安裝未完成。案件資料仍保留；請重試，完成更新前無法使用程式。");
      if (progressTimerRef.current !== null) clearTimeout(progressTimerRef.current);
      progressTimerRef.current = null;
      await update.close().catch(() => undefined);
      updateRef.current = null;
    }
  }

  if (!isDesktop) return null;
  const downloading = status === "downloading";
  const headline = status === "available" ? `發現新版本 ${version}` : status === "checking" ? "正在確認版本" : status === "saving" ? "正在保護案件資料" : downloading ? "正在下載更新" : status === "verifying" ? "正在驗證檔案" : status === "installing" ? "正在安裝更新" : status === "completed" ? "更新安裝已啟動" : "需要確認版本";
  return <div className="update-control">
    <span className="installed-version" aria-label={installedVersion === "無法讀取" ? "無法讀取已安裝版本" : installedVersion ? `已安裝版本 ${installedVersion}` : "已安裝版本讀取中"} title="已安裝的程式版本">
      {installedVersion === "無法讀取" ? "版本未知" : installedVersion ? `v${installedVersion}` : "版本…"}
    </span>
    {enabled && <button type="button" className="update-trigger" onClick={() => {
      if (status === "current" || status === "error") void checkForUpdate();
    }}>
      {status === "available" ? `有新版本 ${version}` : status === "checking" ? "檢查更新中…" : status === "saving" ? "儲存案件中…" : downloading ? "下載更新中…" : status === "verifying" ? "驗證檔案中…" : status === "installing" ? "安裝更新中…" : status === "completed" ? "等待重新啟動…" : "檢查更新"}
    </button>}
    {enabled && status !== "current" && createPortal(<div className="update-overlay">
      <div ref={dialogRef} className="update-dialog" role="dialog" aria-modal="true" aria-labelledby="update-dialog-title" aria-describedby="update-dialog-description" tabIndex={-1}>
        <div className="update-dialog-top"><span className="update-dialog-mark" aria-hidden="true" /><span className="update-dialog-kicker">IEC 62368-1 · 版本更新</span><span className="update-dialog-version">v{version || installedVersion || "…"}</span></div>
        <strong id="update-dialog-title" aria-live="polite">{headline}</strong>
        <p id="update-dialog-description">{status === "available" ? `目前版本 v${installedVersion ?? "…"} 已停止使用。請更新至 v${version} 後繼續。` : status === "checking" ? "正在檢查是否有新版，請稍候。" : message}</p>
        {(status === "saving" || downloading || status === "verifying" || status === "installing" || status === "completed") && <div className="update-phase-track" aria-label="更新階段">
          <span className={status === "saving" || downloading ? "active" : "done"}>下載</span>
          <span className={status === "verifying" ? "active" : status === "installing" || status === "completed" ? "done" : ""}>驗證</span>
          <span className={status === "installing" || status === "completed" ? "active" : ""}>安裝</span>
        </div>}
        {downloading && <div className="update-progress-panel">
          <div className="update-progress-lead"><span>下載進度</span><strong>{formatDownloadPercent(progress.percent)}</strong></div>
          <div className="update-progress-rail" role="progressbar" aria-label="更新檔案下載進度" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.percent === null ? undefined : progress.percent} aria-valuetext={progress.percent === null ? `已下載 ${formatTransferBytes(progress.downloadedBytes)}，總容量未知` : `已下載 ${formatDownloadPercent(progress.percent)}`}>
            <span className="update-progress-fill" style={{ width: `${progress.percent ?? 0}%` }} />
          </div>
          <div className="update-progress-stats">
            <div><span>已下載</span><strong>{formatTransferBytes(progress.downloadedBytes)}</strong></div>
            <div><span>總容量</span><strong>{progress.totalBytes === null ? "未知" : formatTransferBytes(progress.totalBytes)}</strong></div>
            <div><span>下載速度</span><strong>{progress.bytesPerSecond === null ? "計算中" : `${formatTransferBytes(progress.bytesPerSecond)}/s`}</strong></div>
            <div><span>預估剩餘</span><strong>{formatRemainingTime(progress.remainingSeconds)}</strong></div>
          </div>
        </div>}
        {(status === "verifying" || status === "installing" || status === "completed") && <div className="update-stage-card"><span className={`update-stage-symbol ${status}`} aria-hidden="true" /><span>{status === "verifying" ? "下載已完成，正在檢查更新檔案" : status === "installing" ? "正在啟動 Windows 安裝程式" : "請等待程式重新啟動"}</span></div>}
        {status === "available" && <button type="button" className="update-install-button" autoFocus onClick={() => void install()}>下載並安裝</button>}
        {status === "error" && <button type="button" className="update-install-button" autoFocus onClick={() => void checkForUpdate()}>重試檢查</button>}
      </div>
    </div>, document.body)}
  </div>;
}
