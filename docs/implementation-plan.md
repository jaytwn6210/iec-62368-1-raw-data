# 分階段實作計畫

## M0 基礎（本次）

- Tauri + React + TypeScript 骨架與 shadcn Sidebar-09 雙側欄版型。
- IEC 第 2/3/4 版複選與測項搜尋、章節、全選、版本標籤、差異篩選。
- 任意數量資料組：單筆／批次新增、複製、改名、排序、軟刪除與理由。
- 4.7 插頭扭力示範模板；只收原始值，不提供正式限制或判定。
- SQLite schema、單檔格式與 Rust command 邊界。

## M1 持久化與匯入

- 完成原子 save-as/open/recovery 與端到端 reopen 測試。
- Excel/CSV/儀器檔解析、欄位 mapping、未知欄位提示、SHA-256 去重。
- 唯讀解析外部檔案；以白名單保存指定數據、必要來源資訊與計算輸入快照，不保存完整原始檔或 RAW DATA。

## M2 模板與規則

- Blade securement、溫升虛擬化測點、PS Fault/Annex Q.1 條件矩陣、M.4 Drop 匯入模板。
- 受審核的 edition revision、版本別公式與判定引擎。
- 隨各測項定義並驗證獨立 Word field mapping；完成 Content Control、bookmark 與表格儲存格定位器。

## M3 稽核與輸出

- 簽核鎖定、修訂分支、稽核檢視。
- Excel/PDF 必要數據與來源摘要；移除來源檔後仍可使用已保存結果，不封存完整附件。
- Word DOCX 在同目錄暫存副本完成局部更新及驗證後原子替換，並記錄 mapping 版本與匯出結果。

## 仍缺資料

- 三版正式測項清單與 family 對照。
- 各版條款、欄位、單位、公式、限制值、例外與適用條件。
- 既有 Raw Data Excel、CSV、儀器檔實例與期望輸出。
- 組織的簽核角色、報告範本、保存年限與時區規則。
