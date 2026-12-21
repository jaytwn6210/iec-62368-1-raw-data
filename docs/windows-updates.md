# Windows 安裝與更新

此程式使用 Tauri NSIS 安裝與 Tauri Updater。自 1.0.5 版起，簽章版啟動時必須完成更新檢查；有新版時只能下載並安裝，離線或更新服務失敗時只能重試，完成檢查前不能操作舊版。更新安裝前先保存案件資料；案件自動儲存在 Windows AppData，與安裝目錄分開。1.0.4 及更早版本的可關閉更新面板已寫入舊安裝檔，須先安裝新版才能使用此強制更新流程。

下載面板使用 Tauri Updater 的 Started／Progress／Finished 事件累計實際位元組，顯示百分比、已下載容量、總容量、下載速度與預估剩餘時間；畫面更新節流至每 100 ms，進度條只在實際位元組變動時前進。若伺服器未提供總容量，百分比與剩餘時間顯示未知，不模擬進度。下載完成後，依序顯示簽章驗證與安裝狀態。

## 本機建置

- 結案備用密碼由本機 Git 忽略的 `.env.local` 中 `VITE_CASE_RECOVERY_PASSWORD` 提供，或由同名環境變數提供；簽章建置腳本會拒絕缺少此設定的版本。不要將密碼加入 Git 或 Release 說明。該密碼會嵌入安裝程式，僅適合作業流程備援。

- 版本號須同步調整 `package.json`、`package-lock.json`、`src-tauri/Cargo.toml`、`src-tauri/Cargo.lock` 與 `src-tauri/tauri.conf.json`。
- 首次在本機生成簽章金鑰：`npx tauri signer generate --ci -w local-data/updater/signing.key`。私鑰與 `.pub` 都位於 Git 忽略的 `local-data/`。必須安全備份私鑰；若遺失，舊安裝版無法信任新簽章。
- 將 `.pub` 內容寫入 `src-tauri/tauri.conf.json` 的 `plugins.updater.pubkey`，再執行 `npm run setup:windows`。腳本只從本機金鑰路徑讀取私鑰，不寫入專案設定或 Git。
- 正式發佈產物位於 `src-tauri/target/release/bundle/nsis/`，命名固定為 `IEC 62368-1 rawdatat-Setup-v<版本號>.exe` 與對應的 `.exe.sig`；1.0.1 版產物為 `IEC 62368-1 rawdatat-Setup-v1.0.1.exe`。只有尾端版本號隨改版變動。腳本驗證正式檔案及簽章與 Tauri 原始產物一致後，會移除該版原始產物，只留下正式檔名；`-Config` 隔離測試建置不套用正式檔名。執行 `scripts/new-update-manifest.ps1 -Version <版本號>` 會自動選擇正式檔名並產生 `latest.json`。
- `npm run setup:windows` 成功產生並驗證正式 Setup 與簽章後，會清理上述 NSIS 目錄中本產品的舊版安裝包與對應簽章，只保留版本號最高的兩版。若本機 `local-data/updater/latest.json` 仍指向更舊版本，該版也會保留，以免中斷更新；清單缺失或無效時不清理。建置失敗、`-Config` 隔離測試建置、其他產品及無法辨識的檔案均不觸發刪除。

## 發佈流程

更新來源是公開 GitHub 儲存庫 `jaytwn6210/iec-62368-1-raw-data` 的 Releases。未來發佈 `v<版本號>` 時，需上傳 Setup、Setup 的 `.sig` 及 `latest.json`。`latest.json` 內的 URL 必須指向同一 Release 的 Setup，signature 必須來自該 Setup 的 `.sig`。新安裝版應與前一版使用相同的識別碼、簽章公鑰與私鑰。

GitHub Releases 會把附件檔名中的空格改成句點，因此本機正式檔名保留空格，公開附件顯示為 `IEC.62368-1.rawdatat-Setup-v<版本號>.exe`。產生 `latest.json` 時腳本會套用這個檔名變換；上傳後仍須核對 Release 的實際附件名稱與下載網址。

既有 0.1.1 版沒有內建更新器，需先手動安裝一次 0.1.2 或更新版本，之後才可使用程式內更新。正式發佈前須以舊安裝版進行本機升級測試，確認案件資料仍可開啟。

## 本機驗證紀錄

- 0.1.1 Setup 在隔離目錄安裝後，以 0.1.2 Setup 原地升級，安裝程式與版本資訊正常。
- 使用本機 HTTP 更新來源與相同簽章金鑰，0.1.2 程式成功偵測、下載並安裝 0.1.3，重新啟動後仍保有第 2 版的案件選擇。此驗證使用獨立的測試識別碼與 AppData，不影響正式案件。
- 0.1.2 正式 Setup、`.exe.sig` 與 `latest.json` 已發佈於公開 GitHub Release；公開更新清單與安裝檔網址均已驗證。
- 0.1.3 正式 Setup 與更新器簽章已在本機建置。隔離測試識別碼的 0.1.2 Setup 原地升級至 0.1.3 Setup，安裝與執行檔版本一致；更新清單的版本、附件網址與 `.sig` 已核對。此輪未在正式 AppData 執行案件重開測試。
- 1.0.1 正式 Setup 與更新器簽章已在本機建置；新版固定檔名、安裝檔 SHA-256、更新清單附件 URL 與 `.sig` 已核對。TypeScript、前端 329 項測試、前端 build 與 Rust `cargo check` 通過。隔離測試識別碼的 0.1.3 Setup 原地升級至 1.0.1 Setup，安裝路徑與測試 AppData 標記均保留，測試安裝已清理。
- 1.0.3 正式 Setup 與更新器簽章已在本機建置；`latest.json` 的版本、附件 URL 與簽章一致。TypeScript、前端 357 項測試、正式前端 build、Rust `cargo check` 與 17 項 Rust 測試通過。隔離測試識別碼的 1.0.2 安裝原地升級至 1.0.3，既有測試標記仍保留。
- 1.0.10 正式 Setup 與更新器簽章已在本機建置；正式檔案與 Tauri 原始產物的 SHA-256 和簽章相同，`latest.json` 的版本、附件 URL 與簽章一致。TypeScript、前端 409 項測試、正式前端 build 與 Rust `cargo check` 通過。Setup SHA-256：`7871089C4109EFAB285BA4A958510F96448F59E91D3078DD2B98432DA70FA708`。此輪未執行隔離環境的舊版原地升級實測。
- 1.0.11 正式 Setup 與更新器簽章已在本機建置；正式檔案與 Tauri 原始產物的 SHA-256 相同，`latest.json` 的版本、附件 URL 與簽章一致。前端 421 項測試與正式建置通過，Tauri release 編譯完成。Setup SHA-256：`FE224F81AEF56F40178308288DB918588C1F84C53CF6AEA0DC4CC383C717B909`。此輪未執行隔離環境的舊版原地升級實測。
- 1.0.12 正式 Setup 與更新器簽章已在本機建置；正式檔案與 Tauri 原始產物的 SHA-256 和簽章相同，`latest.json` 的版本、附件 URL 與簽章一致。前端 434 項測試、TypeScript、正式前端建置及 Rust `cargo check` 通過。Setup SHA-256：`A305E9F89ADA1EBA790C0E07D0269982D0423CEF521C0A6A3ADF08672B0A9192`。此輪未執行隔離環境的舊版原地升級實測。
- 1.0.13 正式 Setup 與更新器簽章已在本機建置；`latest.json` 的版本、預定附件 URL 與簽章一致。前端 438 項測試、TypeScript、正式前端建置及 Rust `cargo check` 通過。Setup SHA-256：`CE6EEBC818CE6822A8639F36FDE75BC8146649D51D52B962A3C0374ADCEED01E`。此輪未執行隔離環境的舊版原地升級實測。
- 1.0.17 正式 Setup 與更新器簽章已在本機建置；`latest.json` 的版本、預定附件 URL 與簽章一致。TypeScript、前端 463 項測試與正式前端建置通過，Tauri release 編譯完成。Setup SHA-256：`D7486BE0EDA7E4554C46DC22025004F0B28987D8843F642CE703954D506CE57E`。此輪未執行隔離環境的舊版原地升級實測。
