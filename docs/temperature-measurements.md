# 5.4.1.4 Temperature measurements

## 範圍與輸入

每個專案選擇「其它客戶」（預設）或「研華」，並輸入一次客戶定義的 Tma。每個 Test Run 有自己的測點與任意數量的 condition；各 condition 可個別覆寫 Tma。測點名稱與限制值可從 Word 表格以 Tab／換行貼上。元件及可碰觸點位由使用者分類，兩列 Tamb 由系統建立。

每個 condition 匯入一份 PDF。程式唯讀解析含通道名稱與「值 B」的單一表格，讓使用者逐點配對通道；**最後一個通道固定為室溫 Tamb**。兩列 Tamb 共用這個實測值，分別 shift 到 Tma 與 25°C，且不作限制值判定。若 PDF 有多個符合表格、缺少數值、點位未配對或限制值無效，匯入不更新原有資料。

## 計算與顯示

- 元件：`shift = 原始 B 值 + (Tma − 實測 Tamb)`。
- 可碰觸：`shift = 原始 B 值 + (25 − 實測 Tamb)`。
- 以完整十進位數值比較 `shift ≤ 使用者限制值`，得到 PASS／FAIL；顯示精度尚待定義。
- 研華結果表逐 condition 顯示原始 A 與 shift B；其它客戶只顯示 shift 值。兩者均以 shift 值判定。

## 儲存白名單

專案快照只保留使用者設定與點位、每個 condition 配對後的測點原始 B 值、實測 Tamb、完整精度的計算結果與判定，以及檔名、SHA-256、大小、頁碼與匯入時間。PDF 原檔、完整文字內容、未配對通道的數值與圖表資料不進入快照。重匯先讀取、驗證與計算成功後，才整組取代該 condition 的舊數值；其它 condition 不變。複製 Test Run 只複製點位設定，不複製匯入數值。

PDF.js 5.6.205 的離線文字擷取程式與 Apache-2.0 授權位於 `src/templates/temperature/pdfjs/`。目前解析器針對使用者提供的溫升儀器 PDF 版型驗證；其他 PDF 版型若找不到完整的 B 欄，會保留既有資料並回報錯誤。
