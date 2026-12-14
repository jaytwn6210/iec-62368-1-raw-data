# Word 測試數據匯出架構

## 範圍

專案層級只指定一次共用 `.docx` 文件。所有測試項目透過各自的 `WordFieldMapping`，把 Test Run 資料轉換成共用寫入操作；測項模板不得自行讀寫檔案。

目前已完成檔案選擇、路徑保存、重設、DOCX 結構及可寫性檢查、mapping registry、表格儲存格定位、動態資料列、同目錄暫存 DOCX、重新驗證、原子替換、結果／錯誤 UI 與稽核事件。Content Control 與 bookmark 定位型別已預留，但在個別定位器完成測試前會由後端拒絕使用。

## 分層

工具列「匯出 Word」產生的計算結果 DOCX 使用直式頁面，表格寬度與頁面左右邊界一致；左右各距頁緣 1.76 cm（OOXML 最接近的 998 twips）。

計算結果 DOCX 依已選測試項目及 Test Run 排序，逐一匯出所有未作廢 Test Run 的結果表格；有多個 Test Run 的測項不只輸出第一組。此流程與下述寫入既有 Word 範本的欄位 mapping 分開。

```text
測項模板
└─ WordFieldMapping：Test Run → WordWriteOperation[]
   └─ mapping registry：依 familyId 查找 mapping
      └─ data/word-export：桌面能力與 Tauri command
         └─ Rust：路徑、DOCX package、鎖定狀態與安全寫入
```

- `src/domain/word-export.ts`：不依賴 React 或 Tauri 的 mapping、target、request、result 型別。
- `src/word-export/mapping-registry.ts`：唯一的 mapping 登錄點。沒有 mapping 時必須在寫檔前停止。
- `src/data/word-export.ts`：檔案選擇與 Tauri command adapter。
- `src/word-export/WordExportPanel.tsx`：共用設定、檢查、重設與結果介面。
- `src-tauri/src/lib.rs`：DOCX package 驗證、表格儲存格局部更新與原子寫入邊界。

## Mapping 契約

每個 mapping 必須使用穩定的 `familyId` 和 `mappingVersion`。支援的目標型別已預留：

- Word Content Control tag。
- Word bookmark name。
- 表格、列、欄索引。

`buildOperations` 負責依 Test Run 排序、欄位格式及測項資料結構產生操作；共用寫入器不得包含測項判斷。

## 安全原則

- 僅支援 `.docx`，不使用 Word COM 或舊版 `.doc`。
- 瀏覽器預覽不得取得或模擬本機完整路徑；選檔與寫入只在 Tauri 桌面版啟用。
- 沒有 mapping、沒有 Test Run、文件無效或不可寫入時不得修改文件。
- 寫入器在同目錄暫存副本上更新，驗證 ZIP／OOXML 後再替換目標；失敗時還原或保留原檔。
- 寫入只能觸及 mapping 指定節點，不得以全文件文字取代或重建整份 DOCX。
- 稽核只記錄動作、測項、mapping 版本及結果；不得把 Word 文件提交至 Git。

## 新增測項 Mapping

1. 在測項模板目錄建立 mapping 與資料轉換測試。
2. 使用不含客戶資料的人工 DOCX fixture 驗證定位器。
3. 覆蓋單一 Test Run、多 Test Run、空值、格式化、定位失敗及文件鎖定。
4. 在 `WORD_FIELD_MAPPINGS` 登錄 `familyId`。
5. 驗證只變更預期 OOXML 節點，其他 package parts 的位元內容保持不變。
