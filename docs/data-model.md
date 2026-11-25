# SQLite 關係模型

核心鏈：

`projects → project_editions` 及 `projects → project_test_items → test_runs → measurement_groups → measurement_values`

規則鏈：

`test_item_families → test_item_revisions → measurement_definitions / calculation_rules → evaluation_results`

證據與治理：

`projects → attachments / import_records / audit_logs / signoffs`

所有主要記錄採 UUIDv4；外鍵開啟、時間使用 RFC 3339 UTC、排序採 `sort_order`，作廢採 `voided_at/by/reason`，不做物理刪除。詳見 `src-tauri/migrations/0001_initial.sql`。

前端快照中的 6.2.2 與 Annex Q.1 TEST RUN 可包含多個 `powerSourceTables`。每組表格都有獨立 UUID、Description 與量測列；第一組另外保存 Source，後續新增組的 Source 保持空白且不顯示。舊快照原本位於 TEST RUN 根層的 Source、Description、rows 會在首次開啟編輯器時無損轉換為第一組表格。此欄位為向後相容的可選擴充，快照 schema version 維持 1。

Annex Q.1 每組 `powerSourceTables` 保存一列彙總結果。E2 的 `q1E2CurrentLimitA`、`q1E2PowerLimitVa`，以及 E3／E4 共用的 `q1E34TimeS`、`q1E34CurrentLimitA`、`q1E34PowerLimitVa` 保存在表格層，保留原始輸入字串。舊版快照若將這些欄位保存在首筆量測列，結果頁仍會讀取。`q1E2ResultHidden` 與 `q1E34ResultHidden` 分別控制兩種結果表列的顯示，刪除結果列不移除量測表或量測資料；`q1ResultHidden` 僅供舊快照相容。這些可選欄位不覆蓋量測值，也不建立尚未核對的自動判定。

Limit 欄位缺值時，E2 與 E3／E4 的 S Limit 在介面顯示預設值 `100`，兩者的 Isc Limit 顯示預設值 `8`；首次修改後保存使用者原始字串。使用者清空欄位會保存空字串，不重新套用預設值。E3／E4 Time 選單只供新輸入選擇 `5` 或 `60`，未選或舊快照的其他值以提示色顯示，選定後恢復白底；舊值仍顯示為「既有值」供改選。紅色提醒由即時量測值與目前顯示的 Limit 推導，不另存判定結果。

`src/domain/number-display.ts` 提供十進位精確的共用顯示格式：絕對值至少 1 時最多 3 位有效數，介於 0 與 1 時最多 2 位，無條件進位並移除小數尾端 0。目前只套用 Annex Q.1 測試資料頁的 VA 顯示欄；原始 Volts、Load 與完整精度 VA 不變，結果頁及其他測項仍沿用各自現有顯示規則。

8.5.1 風扇測項沿用 `MeasurementGroup` 作為 Test Run，`fanManufacturer` 保存製造商，`eutDescription` 保存 Model 並同步顯示於左側 Test Run 清單。每個 Test Run 預設兩列量測資料；Operating Condition 為自由輸入文字，不依內容改變背景色。每一量測列保存 Operating Condition、m (g)、r (mm)、N (r/min) 的原始字串；從第二列起，最左欄由空白開始輸入時，空白的 m／r 欄各自帶入上一列數值，既有輸入不覆寫；K 依使用者新附件計算為 `(6 × 10⁻⁷ × mr²N²) / 1000`，K 與兩個分式結果以最簡分數字串保存精確值，並記錄 `fanCalculationVersion`。舊快照的計算標記與目前版本不同時，資料頁或結果頁依原始輸入重新計算並保存，不沿用舊 K 值。測試資料頁的 N 欄一律顯示原始輸入字串並置中；結果頁的 N 欄達千以上時沿用三位有效數的 k／M 縮寫；兩頁的 K 與分式結果小於 1 時向上進位至小數第二位，1 至 999 時向上進位至三位有效數，達千以上時以千進位縮寫呈現。以上僅影響顯示，保存與判定仍使用完整精度。Operating Condition 為 N（不分大小寫）且第一分式完整精度值 ≤ 1 時，第二分式顯示 `--`；其他條件有計算值時顯示數值。兩個分式可計算時，MS Classification 先依第一式 ≤ 1 判 MS1；第一式 > 1 且第二式 ≤ 1 判 MS2；第二式 > 1 判 MS3，不要求 Operating Condition 有值。此為 demo 規則，不作正式合規判定。計算結果頁讀取所有未作廢 Test Run 的量測列，第三列起的空白佔位列不顯示，有輸入的追加列仍顯示；多組 Test Run 重複 Manufacturer／Model 表頭區分來源，不新增 Test Run 標題列，原量測八欄保持附件格式。快照 schema version 維持 1，新增欄位均為可選欄位。

Minimum Clearances/Creepage distance 使用獨立的 Test Run，預設 28 列。每列以可選的 clearanceLocation、clearanceUpV、clearanceUrmsV、clearanceFrequencyKhz、clearanceRequiredClMm、clearanceClMm、clearanceRequiredCrMm、clearanceCrMm 保存八欄原始文字。從 Word 表格或單欄複製後可按目前儲存格位置批次貼入；貼上超出現有列數時增加列，未覆蓋的儲存格維持原值。尚無計算與判定規則。

ATX Formula 選取測項時預設建立 Test Run 1；每個 Test Run 可選擇保存 `atxFormula`。`inputs` 保存五路額定電流、產品總瓦數及 3.3 Vdc／5 Vdc 共用瓦數的七個原始字串；`currentOverrides` 保存使用者對各 Condition 電流的手動調整；`result` 保存計算版本、輸入與覆寫快照、產生時間、A／B／C 每路的完整精度與進位後電流、組合瓦數、總瓦數及超額／不足提示。七個規格輸入缺值或無效時不保存當前結果；覆寫電流暫時無效時保留原始字串並暫停該 Condition 的瓦數顯示。左側 Test Run 名稱在有效總瓦數輸入後附加瓦數，原名稱不被覆蓋。快照 schema version 維持 1，舊 Test Run 無此欄位時視為空白輸入。計算為 demo，不產生 IEC 合規判定。

Annex M.4.4 沿用 `MeasurementGroup` 作為 Test Run，快照中的 `m44Manufacturer`、`m44Type` 保存使用者輸入，並以 Type 作為 Test Run 清單顯示名稱。`m44Attachments` 是來源追溯資訊，以 `dropped` 與 `reference` 角色分別保存 UUID、原檔名、來源檔大小、SHA-256 與匯入時間；不含原始檔內容或完整 RAW DATA。按鈕選檔與 Tauri 原生拖放共用同一流程。兩個角色的檔案路徑只在目前畫面暫存；兩份齊全後，桌面端以 CP950 串流解碼 CSV，依欄名取得 `TotalTime` 與 `Voltage`，並在記憶體中完成配對與計算。只有兩份檔案均成功驗證後，才以交易取代 SQLite `m44_import_sources` 的固定大小來源中繼資料，再將必要結果寫入快照；失敗時不變更既有來源或結果。雜湊以 64 KiB 緩衝區串流計算，計算完成即釋放資料物件。新匯入不寫入 `content_blobs`；同一 Test Run 若有舊版完整附件，成功換成新結果後會移除其關聯，僅清除不再被其他功能引用的內容。複製 Test Run 不複製來源資訊或既有結果。

M.4.4 計算核心以累計時長 TotalTime 與 Voltage 計算，不讀取 Time。有效範圍固定為 `00:00:01 ≤ TotalTime ≤ 24:00:00`，只保留兩份檔案 TotalTime 相同的成對資料；重複 TotalTime 時停止計算。T0 記錄範圍內最早共同 TotalTime，T1 固定為 24:00:00，有效範圍版本為 m44-totaltime-v2，最新電壓百分比規則版本為 m44-peak-voltage-v3。舊版結果保留原規則版本及數值，重新匯入兩檔後才取代。有效筆數為成對筆數。Initial 取各檔 T0 值；每檔 Max. difference 依使用者附件定義為各成對值減 T0 基準後的最大值；Voltage difference 為 `ABS((Dropped 最大差值時電壓 - Reference 最大差值時電壓) / Reference 最大差值時電壓 × 100)`，大於 5 為 FAIL，否則為 PASS。結果以完整精度十進位或最簡分數保存並記錄規則版本。此規則來源為使用者附件，未作正式 IEC 合規判定；CSV 已可寫入 `m44Result`，Excel 仍需實檔驗證工作表與欄位格式。

M.4.4 顯示修正（m44-peak-voltage-v3）：Max. difference during 24 h period 兩欄顯示各自最大差值時的電壓（Initial 加最大有號差值），不顯示差值本身。Voltage difference 改用這兩個電壓計算 `ABS((Dropped voltage - Reference voltage) / Reference voltage × 100)`，完整精度值大於 5 為 FAIL，否則 PASS。參考電壓為 0 時停止計算。既有快照保存的 Initial 與最大差值可精確還原顯示電壓；舊版百分比及判定保留並提示重新匯入兩檔，成功後才取代。差值欄位仍保留原意與精度，未保存 RAW DATA。Voltage difference (%) 在資料頁及彙總頁以精確分數運算向上進位至小數第 3 位，去除小數尾端的 0；此格式僅用於顯示，保存值與 PASS／FAIL 仍使用完整精度。
