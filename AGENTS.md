# AGENTS.md

本文件適用於整個 repository。任何人或自動化代理修改本專案前都必須遵守。

## 產品與安全邊界

- 本程式是 Windows 單機、離線優先的 IEC 62368-1 測試資料管理工具。
- 介面以繁體中文為主；條款、測試名稱、欄位與單位可保留英文。
- 未取得正式、授權且已審核的 IEC 對照資料前，不得猜測條款內容、公式、限制值或判定結果。
- 示範規則必須在資料與 UI 中明確標示 `demo`／「不可用於合規判定」。
- 不得提交客戶資料、`.iecproj`、原始匯入檔、附件、報告、SQLite 資料庫、帳密、token、憑證或私鑰。

## 架構規範

- 保留 Tauri + React + TypeScript + SQLite 技術選擇，不因單一功能另建不同框架。
- `src/domain` 不得依賴 React、Tauri 或特定儲存實作。
- `src/data` 隔離持久化；UI 不直接操作 SQLite。
- `src/layouts` 提供共用工作區；測項不得複製整套主頁。
- 每個測試章節放在 `src/templates/<template>`，並經由 template registry 整合。
- `TestItemFamily` 表示跨版本測試概念；每個 IEC edition 使用自己的 `TestItemRevision` 保存條款、欄位、單位、表格、公式、限制值與適用條件。
- 必須支援：完全共用、共用原始資料但分版計算、版本專屬資料結構三種模式。
- 主要記錄使用 UUID；不得以條款號碼、顯示名稱或排序號碼作為永久識別。

## 資料與稽核規範

- 原始輸入、正規化資料與計算結果分層保存；原始字串不得被解析值覆蓋。
- 計算結果保存完整精度、規則版本、輸入快照及產生時間，四捨五入只屬顯示層。
- 刪除資料組採軟刪除，保存作廢人、時間、原因與原始內容。
- 所有新增、修改、匯入、作廢、簽核及輸出都必須可稽核。
- 已簽核 revision 不可原地修改；建立新 revision。
- `.iecproj` 寫入必須使用同磁碟暫存檔、完整性檢查與可復原的原子替換。

## 程式修改規範

- 修改前先閱讀相關 domain model、模板與設計文件；保留使用者既有資料與無關變更。
- 優先重用共用元件與 design tokens，不在測項模板內複製側欄、工具列或頁籤。
- 新增版本差異時建立 revision/schema，不以大量 edition 條件判斷散落 UI。
- 大型測點使用 TanStack Table／Virtual；不得一次渲染無界資料列。
- 所有互動元件需具備鍵盤操作、可見焦點、停用與錯誤狀態。
- 不使用破壞性 Git 指令，不覆寫或刪除不屬於目前工作的檔案。

## 驗證與完成條件

前端修改至少執行：

```powershell
npm run typecheck
npm run test
npm run build
```

Rust／Tauri 修改另執行：

```powershell
cargo check --manifest-path src-tauri/Cargo.toml
```

- 新功能必須涵蓋正常流程、空白狀態、無效輸入及保存／重新開啟。
- 修改資料 schema 時必須提供 migration 與向後相容策略。
- 未實際通過的檢查必須如實回報原因，不得宣稱成功。

## Git 規範

- `main` 保存可建置版本；初始提交後使用 `feat/`、`fix/`、`docs/`、`chore/` 分支並以 Pull Request 合併。
- Commit message 採 Conventional Commits，內容保持單一目的且易於審查。
- 不得 force-push `main`，不得改寫使用者已建立的 commit。
- Commit 前檢查 staged manifest、secret／客戶資料、`git diff --cached --check` 與必要測試。
- 產生物、快取、環境設定及本機資料不得以 `git add -f` 強制加入。
