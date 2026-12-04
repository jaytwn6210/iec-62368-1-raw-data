import { useCallback, useEffect, useRef, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { check, type Update } from "@tauri-apps/plugin-updater";

type Status = "idle" | "checking" | "current" | "available" | "installing" | "error";

/** Updates are enabled only in a signed desktop build with an updater endpoint. */
export function UpdateControl({ dirty }: { dirty: boolean }) {
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState("");
  const [version, setVersion] = useState("");
  const [installedVersion, setInstalledVersion] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const updateRef = useRef<Update | null>(null);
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

  const checkForUpdate = useCallback(async (manual: boolean) => {
    if (checkingRef.current) return;
    checkingRef.current = true;
    setStatus("checking");
    if (manual) setOpen(true);
    try {
      const candidate = await check({ timeout: 5000 });
      if (updateRef.current) await updateRef.current.close();
      updateRef.current = candidate;
      if (candidate) {
        setVersion(candidate.version);
        setMessage(candidate.body ?? "");
        setStatus("available");
        setOpen(true);
      } else {
        setStatus("current");
        setMessage("目前已是最新版本。");
      }
    } catch {
      setStatus("error");
      setMessage("目前無法連線檢查更新。仍可繼續離線使用，稍後再試。");
    } finally {
      checkingRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    void checkForUpdate(false);
    return () => { if (updateRef.current) void updateRef.current.close(); };
  }, [enabled, checkForUpdate]);

  async function install() {
    const update = updateRef.current;
    if (!update || dirty) return;
    setStatus("installing");
    setMessage("正在下載更新…");
    try {
      await update.downloadAndInstall((event) => {
        if (event.event === "Finished") setMessage("下載完成，正在安裝…");
      });
    } catch {
      setStatus("error");
      setMessage("更新安裝失敗。案件資料仍保留；請稍後重新檢查更新。");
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
      if (status === "idle" || status === "error" || status === "current") void checkForUpdate(true);
      else setOpen((value) => !value);
    }}>
      {status === "available" ? `有新版本 ${version}` : status === "checking" ? "檢查更新中…" : status === "installing" ? "安裝更新中…" : "檢查更新"}
    </button>}
    {enabled && open && <div className="update-popover" role="status">
      <button type="button" className="update-close" aria-label="關閉更新訊息" onClick={() => setOpen(false)}>×</button>
      <strong>{status === "available" ? `可更新至 ${version}` : status === "installing" ? "正在更新" : "程式更新"}</strong>
      {message && <p>{message}</p>}
      {status === "available" && <>
        {dirty && <p>請先匯出目前案件，再安裝更新。</p>}
        <button type="button" disabled={dirty} onClick={() => void install()}>下載並安裝</button>
        <button type="button" onClick={() => setOpen(false)}>稍後</button>
      </>}
      {status === "error" && <button type="button" onClick={() => void checkForUpdate(true)}>重試</button>}
    </div>}
  </div>;
}
