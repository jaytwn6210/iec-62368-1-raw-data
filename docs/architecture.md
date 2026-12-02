# 架構設計

## 邊界

- `src/domain`：不依賴 UI 或儲存媒介的案件、版本、測項與資料組模型。
- `src/data`：專案狀態持久化介面。瀏覽器開發模式使用 localStorage；Tauri 模式改由 Rust command + SQLite 實作。
- `src/features`：版本選擇、測項選擇、工作區與資料組管理。
- `src/templates/<template>`：各測試章節可獨立完成的編輯器／結果元件；由 `templates/registry.ts` 掛入共用工作區。
- `src/components`：採 shadcn Sidebar-09 的雙層 sidebar/inset 結構與共用 UI primitive。
- `src/layouts/MainPageTemplate.tsx`：整合專案工具列、雙側欄、測項標題與固定工作頁籤的主頁模板；測項模板只注入內容。
- `src-tauri/src`：檔案對話框、SQLite migration、原子存檔、完整性檢查、匯入雜湊及稽核邊界。
- `src/word-export`：共用 Word 設定介面與依 family 註冊的欄位 mapping；測項模板不直接存取 Word。
- `src-tauri/src` 的 Word 邊界只接受已解析的寫入操作，負責 DOCX package 驗證、鎖定檢查與未來的原子替換。

## 跨版本模型

`TestItemFamily` 是穩定的概念識別，不以條款號碼命名。每個 `TestItemRevision` 綁定 edition，保存條款、欄位、單位、規則與適用條件。`sharing_mode`：

1. `shared_method`：方法與規則共用。
2. `shared_raw_separate_evaluation`：共用原始數據，各版本獨立計算與判定。
3. `edition_specific`：方法或資料結構不同，記錄亦分離。

未經審核的限制值只允許 `rule_status = demo`，UI 必須明示不可作合規用途。

## 資料組操作

所有測項的 Test Run 或其它資料組共用 `App.tsx` 的 `GroupSidebar`。選單點擊外部或按 Escape 即關閉；刪除先顯示確認對話框，無須輸入原因。確認後從有效清單移除，並以「使用者確認刪除」記錄作廢原因、操作者與時間，同時保留原始內容及稽核事件；取消不變更資料。對話框依測項的 `groupLabel` 顯示 Test Run、Sample、Fault Case 等名稱。

## Word 匯出

右上角「匯出 Word」是獨立的計算結果文件匯出：共用轉換器依目前結果頁的所有 Test Run 表格順序建立 `.docx`，讀取畫面欄寬並等比例縮放到橫式 Word 頁面。桌面版先讓使用者選擇儲存位置；瀏覽器預覽若不支援另存 API，改由瀏覽器下載；沒有結果表的測項停用此按鈕。此流程不需要既有 Word 模板或欄位 mapping。

Word 路徑屬專案層級設定，所有測項共用。各測項以 `familyId` 在 mapping registry 註冊資料轉換，不得把測項欄位判斷放入共用寫入器。沒有 mapping 時前後端均拒絕寫入；詳細契約與安全限制見 `docs/word-export.md`。

## 儲存與鎖定

案件以 UUID 識別。簽核後的 revision immutable；後續修改複製成新 revision。所有新增、修改、軟刪除、匯入、簽核與輸出都寫入 append-only audit log。顯示名稱與排序只屬可變屬性。
