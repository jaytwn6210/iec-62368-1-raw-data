# Y.4.3 計算結果表格版面

依使用者提供的 `Annex Y.docx` 表格建立 HTML 預覽，來源文件保持原狀。

## 表格結構

- 單一 8 欄表格，原始表格寬度 10858 twips；八欄幾乎等寬，HTML 預覽使用 724 px 總寬、每欄 90.5 px。
- 全部儲存格採黑色細格線；兩段表頭為淺灰底，資料格為白底，文字以 Arial 10 pt 置中。
- 上段：tensile strength 表頭，接三筆樣品資料。下段：elongation 表頭，接三筆樣品資料。
- 第 1 欄的 `Manufacturer / Model` 表頭下方是一個跨上下兩段的資料格。兩段中的 average 與 variation 資料格各跨三筆樣品列。
- 兩段各自依序呈現 before aged 的 Sample No.、Measured、Average，再呈現 after aged 的 Sample No.、Measured、Average，最後是 variation (%)。
- 來源表格是空白模板；HTML 預覽也保持空白，不寫入使用者提供的樣品數據。
- 結果頁每個有效 Test Run 各顯示一張完整表格，依 Test Run 排序；新增 Test Run 時增加一張獨立表格，不把多組資料合併進同一張表。HTML 預覽的「新增 Test Run」按鈕用於檢查多張表格的呈現，不保存資料。

## 計算邊界

四個 average 的來源與計算方式已在 `docs/y43-pdf-import.md` 記錄。附件另外提供 `The tensile strength variation (%)` 與 `The elongation variation (%)` 的欄位名稱，但沒有公式、分母、正負方向、顯示位數或判定限制；目前只復刻版面，不推測其數值或 PASS／FAIL。
