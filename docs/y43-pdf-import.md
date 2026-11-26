# Y.4.3 PDF 匯入欄位對應

## 已確認範圍

- 僅適用 IEC 62368-1 第 3、4 版；第 2 版沒有此測項。
- 每個 Test Run 有使用者輸入的 `Manufacturer / Model`，輸入後直接取代側欄 Test Run 顯示名稱。
- 每組量測有三個由使用者輸入的 `Sample No.`。PDF 的「編號」僅用來確定量測值順序，不覆蓋使用者輸入的 Sample No.。
- 兩個匯入口分別為 `Before aged`、`After aged`，每個角色各讀取一份 PDF。同一份 PDF 同時供該階段的 tensile strength 與 elongation 使用。
- 後續 PDF 採與使用者提供的兩份範例相同的單頁固定表格版型，均含編號 1、2、3 與一列「平均值」。兩份範例都是沒有文字層的影像 PDF，正式匯入須辨識表格影像，不能依賴 PDF 文字擷取。

| 匯入角色 | PDF 欄位（編號 1～3） | 測試資料欄位 |
| --- | --- | --- |
| Before aged | 最大荷重點應力 MPa | Measured tensile strength before aged (MPa) × 3 |
| Before aged | 最大荷重點位移 mm | Measured elongation before aged (mm) × 3 |
| After aged | 最大荷重點應力 MPa | Measured tensile strength after aged (MPa) × 3 |
| After aged | 最大荷重點位移 mm | Measured elongation after aged (mm) × 3 |

四個 `Average ...` 欄位各由對應三筆**已處理的量測值**計算。應力三筆先各自無條件進位至小數第 2 位，延伸量三筆先各自無條件進位至整數；以三筆已處理值計算精確平均，再依相同位數無條件進位顯示。PDF 的「平均值」列不參與計算。原始擷取數值字串保留完整精度，以供追溯與重新計算。

## 匯入與保存約束

1. 唯讀驗證 PDF 格式、單頁表格、兩個來源欄名及編號 1～3；若影像辨識有歧義或缺值，匯入失敗並保留該角色原有有效資料。
2. 每個角色成功擷取六個數值後，依上述順序處理並計算兩個平均值，再一次性取代該角色舊數據；不得累加，也不得改動另一角色或其他 Test Run。
3. 永久資料白名單：`Manufacturer / Model`、十二個 `Sample No.`、十二個指定擷取數值，以及必要的檔名、SHA-256、匯入時間與規則版本。已處理值與精確平均值由保存的十二個數值重算，不另存。不得永久保存 PDF 原檔、頁面影像、OCR 全文或完整 RAW DATA。
4. 原始 PDF 移動、改名、刪除或程式重啟後，已保存的指定數值與平均值仍須可用。需要重新辨識未保存內容時，再請使用者匯入 PDF。

## 待後續提供

- 第 3、4 版除已確認 variation 門檻外的其他正式判定規則，以及報告匯出位置。
- HTML 僅為版面預覽，選取 PDF 時不讀取或保存其內容；「附件數值範例」按鈕僅顯示已提供附件的指定擷取值及處理結果。
