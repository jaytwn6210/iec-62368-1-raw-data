# SQLite 關係模型

核心鏈：

Annex G.15 Test Run 以 `g15ManufacturerModel`、`g15Samples`、`g15Before`、`g15After` 保存五筆 before／after 應力和必要 PDF 來源資訊。G.15.3.3 與 G.15.2.3 共用 `family-tubing-compatibility` 鍵；G.15.3.4 使用 `family-tubing-compatibility-modular-lfc` 獨立鍵，不共用 Test Run 或匯入資料。沒有延伸量或完整 PDF／RAW DATA 欄位；結果從必要數值推導，來源檔移除後仍可重新呈現。

`projects → project_editions` 及 `projects → project_test_items → test_runs → measurement_groups → measurement_values`

規則鏈：

`test_item_families → test_item_revisions → measurement_definitions / calculation_rules → evaluation_results`

證據與治理：

`projects → attachments / import_records / audit_logs / signoffs`

所有主要記錄採 UUIDv4；外鍵開啟、時間使用 RFC 3339 UTC、排序採 `sort_order`，作廢採 `voided_at/by/reason`，不做物理刪除。詳見 `src-tauri/migrations/0001_initial.sql`。

前端快照中的 6.2.2 與 Annex Q.1 TEST RUN 可包含多個 `powerSourceTables`。每組表格都有獨立 UUID、Description 與量測列；第一組另外保存 Source，後續新增組的 Source 保持空白且不顯示。舊快照原本位於 TEST RUN 根層的 Source、Description、rows 會在首次開啟編輯器時無損轉換為第一組表格。每組新表預設五列；舊六列表首次開啟時僅在第六列完全空白時移除，並以可選的 `rowTemplateV2` 標記完成轉換，已輸入的列與先前儲存的四列表保留。此欄位為向後相容的可選擴充，快照 schema version 維持 1。

Annex B.2.5 驗算測項在 Test Run 的 `inputTestSettings` 保存 AC／DC 模式、是否考量 Fuse、共用 Fuse No 與可選的 ATX 模板版本。每筆 `MeasurementRow.inputTest` 只保存手動輸入的 U、I、I rated、AC P、Rated Output、Hz、Condition/status、可選的結果頁 P rated／DC P／Fuse No／I fuse 逐列覆寫，以及規則版本、輸入快照、時間與完整精度 VA／P／判定結果。結果頁 Hz 直接讀取測試資料；P rated 預設畫面顯示 `--`，使用者輸入後才保存，與 Rated Output 及既有判定獨立。DC 未覆寫的 P、共用 Fuse No 與預設 I fuse 均即時推導，其中 I fuse 預設取同列 I (A) 的數值顯示，不重複保存；DC 的 VA > P 不判定，畫面顯示 `--`。舊 ATX 30 行模板首次開啟時移除舊模板的 254 V 列並標記新模板版本，其餘行資料保留。結果頁 Word 整欄貼上只保存對應行的 Condition/status 文字，不保存 Word 原始表格。舊快照的可選欄位缺失時，首次進入頁面補上預設設定及八列空白資料；不覆蓋既有列。Word 剪貼簿僅在貼上時解析；schema version 維持 1。

Annex B.2.5 的次要 Test Run 以可選的 `fuseDefaultsInitialized` 標記是否已複製 Test Run 1 的 Fuse 勾選與共用 Fuse No。新建時複製一次；舊快照中兩值皆為預設空值者首次開啟時補入。已有自訂值或完成初始化後的手動修改不再被覆寫。此欄位沿用 schema version 1。

Annex B.2.5 的 `InputTestResult` v2 另保存唯讀 `powerShiftDisplay`、`powerShiftEquivalentW` 與 shift 對 VA 的示範判定。來源 `pAcW`／`pDcOverrideW`、`effectivePowerW` 與完整精度 `vaExact` 均保留，結果頁 P (W) 依目前 Test Run 的整欄判定即時選用 shift 顯示值或原始 P；兩判定欄各有 FAIL 時顯示「數據不合理」並標紅，未完成判定時留空。舊版 v1 快照於開啟測項時依原始輸入重新計算，不覆寫來源欄位；schema version 維持 1。


Annex H.2 在 `MeasurementGroup` 可選欄位保存 Normal／Single-fault 條件與故障說明，並同步更新 Test Run 名稱；Single-fault 顯示名稱包含冒號。每個 Test Run 固定三列 `MeasurementRow.h2`，只保存 Vdc、Vp、Vpp、t1、t2 原始輸入字串及響鈴形式；Location 用固定識別碼對應資料頁與結果頁名稱。IDC、IP、IPP 由各列電壓精確除以 5 即時推導，結果頁依共用數值顯示規則無條件進位（絕對值 ≥ 1 顯示三位有效數字；< 1 顯示兩位），後續欄位引用其顯示後數值；無輸入或無效輸入時結果為空白，不另存重複計算值。t1、t2 的原始毫秒值達 1000 時，結果頁改以秒顯示到小數第二位，下一位無條件進位；後續公式使用顯示值換算回的毫秒數。ITS1 取顯示後的 IP、IPP 與 t1 依三段公式即時計算；Normal 間歇性使用 Figure H.2 曲線，Normal 連續性使用 16 mA，Single-fault 使用 MAX(曲線, 20 mA)。判定使用按目前顯示規則處理後的 ITS1 與完整精度限制值；曲線適用範圍外暫不判定。超限警示只保存在目前執行期間的記憶體，不寫入快照。ITS2 依 `sqrt((t1/t2) × ITS1² + ((t2−t1)/t2) × (IDC²/3.75²))` 即時計算，輸入的 ITS1 與 IDC 均採顯示處理後的值；以顯示處理後 ITS2 對 Normal 16 mA／Single-fault 20 mA 判定，t2 必須大於 0 且 t2 ≥ t1 ≥ 0。響鈴形式未選時兩欄保持空白。這些欄位為向後相容的可選擴充，快照 schema version 維持 1。

Annex Q.1 每組 `powerSourceTables` 保存一列彙總結果。E2 的 `q1E2CurrentLimitA`、`q1E2PowerLimitVa`，以及 E3／E4 共用的 `q1E34TimeS`、`q1E34CurrentLimitA`、`q1E34PowerLimitVa` 保存在表格層，保留原始輸入字串。舊版快照若將這些欄位保存在首筆量測列，結果頁仍會讀取。`q1E2ResultHidden` 與 `q1E34ResultHidden` 分別控制兩種結果表列的顯示，刪除結果列不移除量測表或量測資料；`q1ResultHidden` 僅供舊快照相容。這些可選欄位不覆蓋量測值，也不建立尚未核對的自動判定。

Limit 欄位缺值時，E2 與 E3／E4 的 S Limit 在介面顯示預設值 `100`，兩者的 Isc Limit 顯示預設值 `8`；首次修改後保存使用者原始字串。使用者清空欄位會保存空字串，不重新套用預設值。E3／E4 Time 選單只供新輸入選擇 `5` 或 `60`，未選或舊快照的其他值以提示色顯示，選定後恢復白底；舊值仍顯示為「既有值」供改選。紅色提醒由即時量測值與目前顯示的 Limit 推導，不另存判定結果。Uoc Meas. 顯示同一來源表格所有非零 Volts (V) 的最大值；Isc Meas. 僅在同列 Volts (V) 為有效非零值時，才納入 Load (A) 求最大值。兩者若沒有符合條件的數值則留空。

`src/domain/number-display.ts` 保留原有有效數格式，並新增 6.2.2 與 Annex Q.1 的區間進位格式：零顯示 `0`，至少 100 進位至整數，10 至未滿 100 進位並固定顯示一位小數，正值未滿 10 進位至兩位小數後去除尾端 0；進位跨至 10 或 100 時直接顯示整數。量測原始字串及完整精度 VA 保留，結果頁引用已處理的顯示值進行示範判定。

8.5.1 風扇測項沿用 `MeasurementGroup` 作為 Test Run，`fanManufacturer` 保存製造商，`eutDescription` 保存 Model 並同步顯示於左側 Test Run 清單。每個 Test Run 預設兩列量測資料；Operating Condition 為自由輸入文字，不依內容改變背景色。每一量測列保存 Operating Condition、m (g)、r (mm)、N (r/min) 的原始字串；從第二列起，最左欄由空白開始輸入時，空白的 m／r 欄各自帶入上一列數值，既有輸入不覆寫；K 依使用者新附件計算為 `(6 × 10⁻⁷ × mr²N²) / 1000`，K 與兩個分式結果以最簡分數字串保存精確值，並記錄 `fanCalculationVersion`。舊快照的計算標記與目前版本不同時，資料頁或結果頁依原始輸入重新計算並保存，不沿用舊 K 值。測試資料頁的 N 欄一律顯示原始輸入字串並置中；結果頁的 N 欄達千以上時沿用三位有效數的 k／M 縮寫；兩頁的 K 與分式結果小於 1 時向上進位至小數第二位，1 至 999 時向上進位至三位有效數，達千以上時以千進位縮寫呈現。以上僅影響顯示，保存與判定仍使用完整精度。Operating Condition 為 N（不分大小寫）且第一分式完整精度值 ≤ 1 時，第二分式顯示 `--`；其他條件有計算值時顯示數值。兩個分式可計算時，MS Classification 先依第一式 ≤ 1 判 MS1；第一式 > 1 且第二式 ≤ 1 判 MS2；第二式 > 1 判 MS3，不要求 Operating Condition 有值。此為 demo 規則，不作正式合規判定。計算結果頁讀取所有未作廢 Test Run 的量測列，第三列起的空白佔位列不顯示，有輸入的追加列仍顯示；多組 Test Run 重複 Manufacturer／Model 表頭區分來源，不新增 Test Run 標題列，原量測八欄保持附件格式。快照 schema version 維持 1，新增欄位均為可選欄位。

Minimum Clearances/Creepage distance 使用獨立的 Test Run，預設 28 列。每列以可選的 clearanceLocation、clearanceUpV、clearanceUrmsV、clearanceFrequencyKhz、clearanceRequiredClMm、clearanceClMm、clearanceRequiredCrMm、clearanceCrMm 保存八欄原始文字。從 Word 表格或單欄複製後可按目前儲存格位置批次貼入；貼上超出現有列數時增加列，未覆蓋的儲存格維持原值。尚無計算與判定規則。

ATX Formula 選取測項時預設建立 Test Run 1；每個 Test Run 可選擇保存 `atxFormula`。`inputs` 保存五路額定電流、產品總瓦數及 3.3 Vdc／5 Vdc 共用瓦數的七個原始字串；`currentOverrides` 保存使用者對各 Condition 電流的手動調整；`result` 保存計算版本、輸入與覆寫快照、產生時間、A／B／C 每路的完整精度與進位後電流、組合瓦數、總瓦數及超額／不足提示。七個規格輸入缺值或無效時不保存當前結果；覆寫電流暫時無效時保留原始字串並暫停該 Condition 的瓦數顯示。左側 Test Run 名稱在有效總瓦數輸入後附加瓦數，原名稱不被覆蓋。快照 schema version 維持 1，舊 Test Run 無此欄位時視為空白輸入。計算為 demo，不產生 IEC 合規判定。

Annex M.4.4 沿用 `MeasurementGroup` 作為 Test Run，快照中的 `m44Manufacturer`、`m44Type` 保存使用者輸入，並以 Type 作為 Test Run 清單顯示名稱。`m44Attachments` 是來源追溯資訊，以 `dropped` 與 `reference` 角色分別保存 UUID、原檔名、來源檔大小、SHA-256 與匯入時間；不含原始檔內容或完整 RAW DATA。按鈕選檔與 Tauri 原生拖放共用同一流程。兩個角色的檔案路徑只在目前畫面暫存；兩份齊全後，桌面端以 CP950 串流解碼 CSV，依欄名取得 `Time` 與 `Voltage`，並在記憶體中完成配對與計算。只有兩份檔案均成功驗證後，才以交易取代 SQLite `m44_import_sources` 的固定大小來源中繼資料，再將必要結果寫入快照；失敗時不變更既有來源或結果。雜湊以 64 KiB 緩衝區串流計算，計算完成即釋放資料物件。新匯入不寫入 `content_blobs`；同一 Test Run 若有舊版完整附件，成功換成新結果後會移除其關聯，僅清除不再被其他功能引用的內容。複製 Test Run 不複製來源資訊或既有結果。

M.4.4 計算以 Time 日期時間配對，不使用 TotalTime；欄位缺失、格式錯誤、重複 Time 或無共同資料時停止匯入。新版起算點、有效範圍及保存規則見下段。

M.4.4 最新規則為 `m44-stable-before-pair-0p1-v7`，兩個 Initial 的穩定誤差上限統一改為 0.1%，其他規則不變。每檔先按原始 Time 排序，分別檢查每個候選筆及該檔原始後續第 2～10 筆（不可先排除未配對筆）。各自以候選電壓 V1 為基準，後續第 2～10 筆的 `ABS(Vi - V1) / ABS(V1) × 100 ≤ 0.1%` 九筆全部符合者先列為該檔穩定候選；再比對兩檔候選的 Time，取最早共同候選作為唯一 T0，兩個 Initial 同步取該時刻的各自電壓。候選基準為 0 無法通過穩定檢查；任一原始檔不足 10 筆、無合格窗口或兩檔合格候選無共同 Time 時停止匯入並保留舊結果。有效範圍為 `T0 ≤ Time ≤ T0 + 24 小時`，包含兩端；有效筆數是一組 Time 相同的配對計 1 筆，未配對及區間外資料皆排除。有效範圍內每筆計算 `ABS(Dropped voltage - Reference voltage) / Reference voltage × 100`，取最大值並保存當筆兩電壓與 maximumPairTime，並列者取最早一筆；Reference 為 0 時整次失敗。Initial 取 T0 的兩電壓。僅保存必要聚合結果、起訖日期時間、有效筆數、最大配對兩電壓及 Time、完整精度百分比、判定與版本，不保存 RAW DATA。舊 maximumPairTotalTime 與其他舊結果仍可讀取並提示重新匯入，成功後才取代；新結果不產生 TotalTime 結果欄位。超過 5 為 FAIL，否則 PASS；百分比顯示向上進位三位小數且去除尾端 0，判定與保存均用完整精度。HTML 以文字分式顯示公式。Time 以儀器原始本地日期時間精確配對，不進行使用者電腦時區換算，支援中文上午／下午與 24 小時格式；儀器 CSV 只有日期的午夜列正規化為該日 00:00:00（已與相鄰 23:59:59／00:00:01 實檔資料核對）。

M.4.4 電壓欄位的來源追溯：`initialDroppedSourceRow`、`initialReferenceSourceRow`、`maximumPairDroppedSourceRow`、`maximumPairReferenceSourceRow` 為可選正整數，分別保存兩檔 Initial 與最大百分比當筆的原始來源行號。CSV 行號從第 1 行開始計算，包含表頭、儀器資訊、空白行與引號欄位內換行；不是 No 欄序號、有效筆序或過濾後索引。桌面串流解碼期間暫存每行首個非空白位元組位置及行號，以校正 CSV 解析器的前置換行位置；計算完成只保存四個必要來源行號，所有逐列位置及資料集合均釋放。資料頁於四個電壓值下方分別呈現行號；舊專案無行號時顯示未取得提示，重新匯入成功後補齊，不猜測或覆寫舊資料。快照 schema version 不變，無 SQLite 表結構變動，既有公式及判定版本保持不變。

8.11 每個 Test Run 的 `rackMounting` 保存設備重量原始輸入字串，以及 E2、E3／E4 各自必要的計算結果。結果包含規則版本、輸入快照、產生時間、兩選項值、可選的 `selectedOption`（1／2／3）及建議額外施力的完整十進位數值；結果頁的設備重量直接顯示與測試資料頁相同的原始字串，其他計算值顯示至小數第 1 位。`selectedOption` 使用未經顯示進位的值判定，平手時先選較小編號；E3／E4 僅在超過 81.7 kg 時選第 3 選項。任一版本修改 01 設備重量時，E2 與 E3／E4 的重量原始字串及各自計算結果同步更新；各版公式仍獨立。舊版已保存的實際額外施力原始字串仍保留於可選欄位及輸入快照，但新介面不顯示或新增此資料，避免刪除既有有效資料。舊 Test Run 無 `rackMounting` 時視為空白，快照 schema version 維持 1，不需 SQLite migration；Verdict 無規則，故不儲存判定。

E2 規則 `rack-811-e2-v2`：第 1 選項 `0.5W + 33.7 kg`，第 2 選項 `0.5W + min(W, 54.1 kg)`，選定與建議額外施力均為兩選項較大值。E3／E4 規則 `rack-811-e34-v2` 使用相同兩選項，建議額外施力再以 81.7 kg 封頂。讀取舊專案時，各版重量有效而結果版本不是 v2，僅重算對應版本結果、保留原始輸入，新增稽核紀錄並標示未儲存；使用者儲存後才覆蓋舊快照。

建議額外施力顯示時以完整精度數值取數學上限整數（`ceil`）；正數有小數一律進 1，負數朝正無限方向進位。此為顯示層規則，不修改 `suggestedAdditionalForceKg` 的保存值或其他欄位的顯示精度。

5.4.1.4 新增 Test Run 時，客戶定義 Tma 複製第一組的值，並以可選的 `temperature.tmaInheritedFromFirstRun` 標記仍沿用來源。第一組後續變更會更新仍沿用的 Test Run 及其計算結果；使用者在該組手動修改 Tma 後，標記改為 `false`，不再受第一組影響。舊專案沒有此標記時保留各組原有 Tma，不推測其沿用關係；快照 schema version 維持 1。

6.2.2 的 Description 預留文字 `Normal / ??? short` 在測試資料頁維持待填的黃色背景；使用者改成實際內容後顯示白色。背景只由目前文字判斷，不新增保存欄位，也不改變既有計算與匯出內容。
