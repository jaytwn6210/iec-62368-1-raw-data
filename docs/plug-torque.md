# 4.7 Plug torque 模板

## Test Run

每個 Test Run 保存獨立的 `eutDescription`、測量列、完整精度計算結果與判定。左側清單優先顯示 EUT Description；內容為空時回復 Test Run 預設名稱。新增 Test Run 由 template registry 的 `createInitialRows` 建立正確的 4.7 空白列，不影響其他模板。

兩個 4.7 UL 測項重用相同的 TEST RUN 與資料表版面，但資料依 family ID 完全分離。UL 上方識別欄顯示為 Model；每個新 Test Run 預設 12 列，依序以 `Blade 1`、`Blade 2`、`Blade 1 and 2`、`Earthing Pin` 為一組重複三次。第 1–4、5–8、9–12 列分別使用淡綠、淡黃、淡藍底色區分三組。Plug pin 為唯讀欄位，UL 不提供新增測量列；只有原第 4、8、12 列的 Earthing Pin 提供刪除按鈕，按任一個會連動移除同一 Test Run 的三列。刪除後不補回或重編其他列序號，重開案件亦維持缺列；剩餘列仍保留原 Plug pin 與組別顏色。每列保存測試前長度 A、測試後長度 B 及完整精度位移 `B-A`。Blade securement 保留固定限制值 `2.4 mm` 與 PASS／FAIL；Input contacts 依本測項版面不顯示限制值及判定欄，也不保存判定。A、B 未完成或格式無效時不顯示位移。舊版 UL Test Run 開啟時保留前 12 列量測值並自動校正固定順序。表格下方顯示卡尺精密測量充電器插腳示意圖。Word mapping 尚未設定。

4.7 UL Blade securement 的計算結果依 `4.7ul-1表格.docx` 顯示五欄、三筆資料列。Model 對應每個 Test Run 的 `eutDescription`；其餘欄依 Plug pin 名稱與第 1／2／3 組對應測試資料，以 A、B 的完整精度差值顯示位移 `B-A`（mm）。缺少 Model、測點（包括已刪除的 Earthing Pin）或有效 A／B 時顯示 `--`，不拿其他組的插腳值補入。所有未作廢 Test Run 依順序接續顯示，並納入全案件計算結果 Word 匯出。4.7 一般版結果表的合併列直接顯示 EUT Description；空白時顯示 `--`。本次沒有新增 UL 個別 Word 範本 mapping。

4.7 UL Input contacts 的計算結果依 `4.7ul-2表格.docx` 顯示四欄、兩層表頭與三筆資料列。Model 對應 `eutDescription`；Blade 1 與 Blade 2 各取所屬組的完整精度位移。`Both Blades and Earthing Pin` 同一格分別標示該組 `Blade 1 and 2` 與 `Earthing Pin` 兩筆位移；缺少任一測點或有效 A／B 時，只有該筆值顯示 `-`。所有未作廢 Test Run 依順序接續顯示，並納入全案件計算結果 Word 匯出。

## 資料與計算

每列保存：

- `eutPosition`：原始文字。
- `startPositionCm`、`endPositionCm`：使用者原始輸入字串。
- `weightN`：固定 `1.75`。
- `displacementM`：`(B - A) / 100` 的完整十進位結果。
- `calculatedMomentNm`：`displacementM × 1.75` 的完整十進位結果。
- `limitNm`：固定 `0.25`。
- `verdict`：完整精度 moment 小於等於限制值為 PASS，否則為 FAIL。

計算以 `BigInt` 十進位係數完成，不以畫面四捨五入值判定。A、B 不完整、格式無效或 B 小於 A 時不產生計算結果與判定。

## Word mapping

Mapping ID 為 `family-plug-torque`，版本 `1.0.0`。所有未作廢 Test Run 依 `sortOrder` 排序，各列再依 `sequence` 排序後寫入 DOCX 第 2 個表格：

- EUT position：第 1 欄。
- calculated moment：第 3 欄。

範本原有 4 筆資料列。資料超過 4 筆時複製最後一筆資料列格式並插入 supplementary information 前；資料減少時移除先前擴充列，並清除未使用的原始欄位。任何列缺少 EUT position 或有效 A、B 時，整次匯出在修改 Word 前停止。

Word 範本 Force 欄目前顯示 `17.5`，但本模板依需求使用 `1.75 N` 計算。本次 mapping 僅更新指定的 EUT position 與 calculated moment，不修改 Force 欄。
