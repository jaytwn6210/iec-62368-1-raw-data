import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { getVersion } from "@tauri-apps/api/app";
import { check, type Update } from "@tauri-apps/plugin-updater";

type Status = "checking" | "current" | "available" | "installing" | "error";

let checkedCurrentThisSession = false;

/** Updates are enabled only in a signed desktop build with an updater endpoint. */
export function UpdateControl({ prepareForInstall }: { prepareForInstall: () => Promise<void> }) {
  const [status, setStatus] = useState<Status>(checkedCurrentThisSession ? "current" : "checking");
  const [message, setMessage] = useState("");
  const [version, setVersion] = useState("");
  const [installedVersion, setInstalledVersion] = useState<string | null>(null);
  const updateRef = useRef<Update | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const checkingRef = useRef(false);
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
    return () => { if (updateRef.current) void updateRef.current.close(); };
  }, [enabled, checkForUpdate]);

  useEffect(() => {
    if (!enabled || status === "current") return;
    const appRoot = document.getElementById("root");
    const wasInert = appRoot?.hasAttribute("inert") ?? false;
    appRoot?.setAttribute("inert", "");
    const dialog = dialogRef.current;
    const focusTarget = dialog?.querySelector<HTMLButtonElement>("button") ?? dialog;
    focusTarget?.focus();
    const keepFocus = (event: FocusEvent) => {
      if (dialog && !dialog.contains(event.target as Node)) focusTarget?.focus();
    };
    const blockKeys = (event: KeyboardEvent) => {
      if (event.key === "Tab" || event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (event.key === "Tab") focusTarget?.focus();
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

  async function install() {
    const update = updateRef.current;
    if (!update) return;
    setStatus("installing");
    setMessage("正在保存案件資料…");
    try {
      await prepareForInstall();
      setMessage("正在下載更新…");
      await update.downloadAndInstall((event) => {
        if (event.event === "Finished") setMessage("下載完成，正在安裝…");
      });
    } catch {
      setStatus("error");
      setMessage("更新安裝未完成。案件資料仍保留；請重試，完成更新前無法使用程式。");
      await update.close();
      updateRef.current = null;
    }
  }

  if (!isDesktop) return null;
  return <div className="update-control">
    <span className="installed-version" aria-label={installedVersion === "無法讀取" ? "無法讀取已安裝版本" : installedVersion ? `已安裝版本 ${installedVersion}` : "已安裝版本讀取中"} title="已安裝的程式版本">
      {installedVersion === "無法讀取" ? "版本未知" : installedVersion ? `v${installedVersion}` : "版本…"}
    </span>
    {enabled && <button type="button" className="update-trigger" onClick={() => {
      if (status === "current" || status === "error") void checkForUpdate();
    }}>
      {status === "available" ? `有新版本 ${version}` : status === "checking" ? "檢查更新中…" : status === "installing" ? "安裝更新中…" : "檢查更新"}
    </button>}
    {enabled && status !== "current" && createPortal(<div className="update-overlay">
      <div ref={dialogRef} className="update-dialog" role="dialog" aria-modal="true" aria-labelledby="update-dialog-title" aria-describedby="update-dialog-description" tabIndex={-1}>
        <strong id="update-dialog-title">{status === "available" ? `發現新版本 ${version}` : status === "installing" ? "正在更新程式" : status === "checking" ? "正在確認版本" : "需要確認版本"}</strong>
        <p id="update-dialog-description">{status === "available" ? `目前版本 v${installedVersion ?? "…"} 已停止使用。請更新至 v${version} 後繼續。` : status === "checking" ? "正在檢查是否有新版，請稍候。" : message}</p>
        {status === "available" && <button type="button" className="update-install-button" autoFocus onClick={() => void install()}>更新安裝</button>}
        {status === "error" && <button type="button" className="update-install-button" autoFocus onClick={() => void checkForUpdate()}>重試檢查</button>}
      </div>
    </div>, document.body)}
  </div>;
}
