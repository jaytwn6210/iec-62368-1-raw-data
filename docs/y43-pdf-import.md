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

四個 `Average ...` 欄位各由對應三筆擷取數值重新計算。PDF 的「平均值」列只可用於核對或提示，不作為儲存的平均結果。計算使用擷取到的原始數值字串與完整精度；顯示位數另外處理。

## 匯入與保存約束

1. 唯讀驗證 PDF 格式、單頁表格、兩個來源欄名及編號 1～3；若影像辨識有歧義或缺值，匯入失敗並保留該角色原有有效資料。
2. 每個角色成功擷取六個數值後，計算兩個平均值，再一次性取代該角色舊數據；不得累加，也不得改動另一角色或其他 Test Run。
3. 永久資料白名單：`Manufacturer / Model`、十二個 `Sample No.`、十二個指定擷取數值、四個完整精度平均結果，以及必要的檔名、SHA-256、匯入時間與規則版本。不得永久保存 PDF 原檔、頁面影像、OCR 全文或完整 RAW DATA。
4. 原始 PDF 移動、改名、刪除或程式重啟後，已保存的指定數值與平均值仍須可用。需要重新辨識未保存內容時，再請使用者匯入 PDF。

## 待後續提供

- 第 3、4 版各自的判定規則、限制值與報告匯出位置。
- 固定版型 PDF 的影像辨識實作與誤讀處理策略。現有 HTML 僅為版面預覽，選取 PDF 時不讀取或保存其內容。
