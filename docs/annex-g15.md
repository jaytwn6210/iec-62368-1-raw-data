# Annex G.15 拉伸強度模板

G.15 主測項在選擇頁合併為單一入口；E2 對應 `Annex G.15.3.3`，E3／E4 對應 `Annex G.15.2.3`，三版使用同一組 Test Run、測試資料表與計算結果表。`Annex G.15.3.4`（E4 modular LFC）沿用相同五筆資料頁與結果版型，但使用獨立的 Test Run、PDF 擷取值與儲存鍵，不與前兩項連動。主測項與 modular LFC 測項首次進入時各顯示空白 Test Run 1。既有 `family-tubing-compatibility` 資料鍵保持不變，舊版 E2 選取識別碼於讀取時合併為主測項，資料仍讀寫此鍵，避免舊專案資料遺失。版面依使用者提供的 `ANNEX G.15.3.4.docx`，匯入欄位依兩份單頁儀器 PDF 核對。來源文件不加入 repository。

每個 Test Run 保存獨立的 Manufacture / Model、before／after 各五個 Sample No.，以及每份 PDF 的五筆「最大荷重點應力 MPa」、檔名、大小、SHA-256、匯入時間和擷取規則版本。PDF 只在處理程序記憶體內供 OCR 使用，不保存檔案、頁面影像、其他表格欄位或逐列 RAW DATA。新匯入完整驗證後只取代同一 Test Run 的同一角色；失敗保留舊值。

固定版型驗證單頁 Letter 尺寸、表頭、Before／After aged 頁尾、編號 1～5 與五個有效應力值。Windows OCR 在提供的 After PDF 曾漏辨印刷編號 4；僅當該位置沒有其他編號、其餘四個編號與五筆應力均通過時容許此情況。其他缺失或歧義拒絕匯入。

沿用 Y.4.3 的示範計算：五筆應力各自向上進位至小數第二位，據此計算平均並向上進位至小數第二位；`After 平均 / Before 平均 × 100` 捨去小數顯示整數，低於 75% 標示 FAIL。完整擷取值以字串保存，顯示處理值與原始值分開。此規則未經 IEC 正式審核，不可作合規判定。

結果表為八等寬欄、灰底表頭、五筆樣品列。Manufacture / Model、兩個 Average 與 variation 各跨五列合併，按 Test Run 排序接續顯示。`preview/g15.html` 是不保存資料的互動版面預覽；正式 PDF 匯入只在桌面版執行。
