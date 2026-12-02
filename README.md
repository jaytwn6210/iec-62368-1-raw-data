# IEC 62368-1 測試資料管理系統

Windows 單機、離線優先的 IEC 62368-1 測試資料管理桌面程式。使用者先複選 IEC 62368-1 第 2、3、4 版，再選擇適用測項，最後在每個測項中管理任意數量的 Test Run、Sample、Fault Case、Load Condition 或其他資料組。

> [!WARNING]
> 目前內建測項、欄位與規則均為**架構示範資料**，不得用於 IEC 合規判定。正式條款、限制值、公式及跨版本對照必須由經授權且已審核的資料匯入。

## 目前功能

- IEC 第 2、3、4 版複選與測項篩選；選擇頁列出使用者提供的 17 項測項，以及為相容既有案件保留的 PS Fault 示範項。尚無此專案模板的測項標示「待設計」。
- Sidebar-09 概念的雙層側欄：測試項目與資料組。
- 資料組單筆／批次新增、複製、改名、排序與保留原因的軟刪除模型。
- 4.7 Plug torque：EUT Description、獨立 Test Run、A/B 位移、完整精度 moment、PASS/FAIL 與流程圖。
- 5.4.1.4 Temperature measurements：其它客戶／研華表格、多 condition PDF B 欄匯入、通道配對、Tamb shift 與 PASS／FAIL。匯入僅保留必要數值及追溯資訊。
- 測試資料、計算結果、各版本判定、附件及修改歷程頁籤。計算結果頁依序顯示目前測項的所有 Test Run。
- `.iecproj` 單一 SQLite 專案檔、原子儲存、匯入雜湊及稽核資料表的後端骨架。
- 桌面版「匯出」可選擇 `.iecproj` 儲存路徑；「匯入」可重新開啟。瀏覽器預覽支援另存視窗時可選路徑，否則下載 JSON 快照，並保留舊版本機快照的讀取相容性。
- 右上角「匯出 Word」將目前測項計算結果頁的所有 Test Run 表格另存成獨立 `.docx`，依畫面欄寬比例縮放至橫式頁面。
- 共用 Word DOCX 選擇、檢查、原子寫入與各測項欄位 mapping registry；4.7 已設定 EUT position 與 moment mapping。

## 架構

```text
React / TypeScript UI
├─ domain：跨版本 family、revision、資料組與稽核模型
├─ layouts：共用主工作區與雙側欄
├─ templates：各測項獨立編輯器，由 registry 掛入
└─ data：瀏覽器 fallback 與 Tauri command 邊界

Tauri / Rust
└─ SQLite：專案快照、必要數值、結果與歷程
```

同一測試概念使用穩定的 `TestItemFamily` 識別；第 2、3、4 版各自擁有 `TestItemRevision`。系統預留完全共用、共用原始資料但分版判定，以及版本專屬表格／紀錄三種模式。

詳細設計位於 [`docs/`](docs/)：

- [`architecture.md`](docs/architecture.md)
- [`data-model.md`](docs/data-model.md)
- [`project-format.md`](docs/project-format.md)
- [`implementation-plan.md`](docs/implementation-plan.md)
- [`word-export.md`](docs/word-export.md)
- [`plug-torque.md`](docs/plug-torque.md)
- [`temperature-measurements.md`](docs/temperature-measurements.md)

## 開發環境

- Windows 10/11
- Node.js 24（目前驗證版本）
- Rust stable MSVC toolchain
- Visual Studio Build Tools：Desktop development with C++
- Microsoft Edge WebView2 Runtime

目前電腦已安裝 Rust/Cargo，但尚未安裝 MSVC `link.exe` 所需的 Visual Studio C++ Build Tools，因此前端可建置，Tauri/Rust 完整編譯仍待完成。

## 安裝與執行

```powershell
npm install
npm run dev
```

開發伺服器預設位於 `http://127.0.0.1:1420/`。主頁示範資料預覽：

```text
http://127.0.0.1:1420/?preview=main
```

安裝完整 Windows toolchain 後啟動桌面模式：

```powershell
npm run tauri dev
```

## 驗證

```powershell
npm run typecheck
npm run test
npm run build
cargo check --manifest-path src-tauri/Cargo.toml
```

## 資料安全

- `.iecproj`、本機 SQLite、匯入檔、附件、輸出報告、環境檔與憑證不得提交 Git。
- 原始輸入、正規化資料與計算結果分層保存；不得只保存畫面四捨五入值。
- 外部檔案僅唯讀擷取；不得保存完整原始檔或完整 RAW DATA。舊版 SQLite BLOB 表僅為相容保留，新增溫升匯入不寫入該表。
- 主要記錄使用穩定 UUID；顯示名稱與排序號碼不是永久識別。
- 作廢採軟刪除；簽核後資料鎖定，後續修改建立新 revision。
- 正式 IEC 規則必須有來源、版本與審核狀態，不得依印象填入。

## Git 工作流程

- 預設分支：`main`
- 功能：`feat/<short-name>`
- 修正：`fix/<short-name>`
- 文件與維護：`docs/<short-name>`、`chore/<short-name>`
- 初始版本後透過 Pull Request 合併至 `main`。
- Commit message 採 Conventional Commits，例如 `feat: add temperature-rise template`。

更完整的開發規範請見 [`AGENTS.md`](AGENTS.md)。
