# Y.4.3 計算結果表格版面

依使用者提供的 `Annex Y.docx` 表格建立 HTML 預覽，來源文件保持原狀。

## 表格結構

- 單一 8 欄表格，原始表格寬度 10858 twips；八欄幾乎等寬，HTML 預覽使用 724 px 總寬、每欄 90.5 px。
- 全部儲存格採黑色細格線；兩段表頭為淺灰底，資料格為白底，文字以 Arial 10 pt 置中。
- 上段：tensile strength 表頭，接三筆樣品資料。下段：elongation 表頭，接三筆樣品資料。
- 第 1 欄的 `Manufacturer / Model` 表頭下方是一個跨上下兩段的資料格。兩段中的 average 與 variation 資料格各跨三筆樣品列。
- 兩段各自依序呈現 before aged 的 Sample No.、Measured、Average，再呈現 after aged 的 Sample No.、Measured、Average，最後是 variation (%)。
- 來源表格是空白模板；HTML 預覽預設保持空白，按「顯示附件數值範例」才暫時展示兩份已提供 PDF 的處理後數值，不保存預覽資料。
- 結果頁只有一張連續表格。每個有效 Test Run 對應一組完整的 8 列，依 Test Run 排序接續在前一組最後一列下方；共用八欄與格線，不增加卡片間距或斷開邊框。HTML 預覽的「新增 Test Run」按鈕用於檢查連續表格，不保存資料。

## 計算邊界

四個 average 的來源與計算方式已在 `docs/y43-pdf-import.md` 記錄。`The tensile strength variation (%)` = 已顯示的 after aged 應力平均值 ÷ before aged 應力平均值 × 100；`The elongation variation (%)` = 已顯示的 after aged 延伸量平均值 ÷ before aged 延伸量平均值 × 100。兩者顯示為整數並直接捨去小數；前者低於 75%、後者低於 60% 時，結果儲存格顯示紅底 `FAIL`。分母缺值或為 0 時不計算。HTML 預覽提供附件範例及低於門檻的示例按鈕，不儲存示例資料。
