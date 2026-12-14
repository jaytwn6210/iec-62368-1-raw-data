# 2–4 版測試項目錄

本目錄依 `測試項目.xlsx` 的「工作表1」A3:D39 建立。每個測試概念使用固定的 family ID，並在 family 下保存 E2、E3、E4 各自的條款、顯示名稱、表格版本與待確認事項。

測項選單已移除 `Annex B.2.5 Input test`。舊專案若已選取該測項，仍可讀取原有資料；`Input test (驗算)` 保留在選單中。

## 實作狀態

- `6.2.2` 的 Source／Description 與 `Annex Q.1` 的 Output Circuit／Components 不延遲自動跳欄；兩個說明欄預設 `Normal / ???; SC` 並顯示黃底，使用者編輯後轉為白底。舊版預設文字與 Annex Q.1 空白欄位會升級為新預設，已自訂內容保留。

- `4.7`、兩個 `4.7 UL` 與 `6.2.2` 測項首次選取時各自預留一組 `Test Run 1`，使用各模板既有預設量測列；再次選取或重新開啟案件時沿用原組，不重複新增。
- `4.7 Direct plug-in equipment-moment test` 已具備完整 TEST RUN 表格、即時計算、PASS／FAIL 與 Word 欄位映射。
- 兩個 `4.7 UL` 測項各自新增 Test Run，新增時不連動；已有同序 Test Run 的 Model 與 Earthing Pin 操作依排序對應。Input contacts 的 Model 連動 Blade securement 的對應 Test Run，且不能單獨修改。任一測項的 Earthing Pin 刪除按鈕會同步移除兩個測項對應 Test Run 的第 4、8、12 列，不影響其他 Test Run，刪除後保留缺列。各測項使用預設 Plug pin 分組及卡尺量測示意圖，依 `B-A` 自動計算位移。Blade securement 保留 2.4 mm 判定，並依附件五欄三列呈現 Model 與每組 Plug pin 位移，缺資料顯示 `--`；Input contacts 不顯示限制值及判定欄，依第二份附件四欄三列顯示各組位移，Both Blades 與 Earthing Pin 在同一格分別標示，缺資料顯示 `-`。UL 個別 Word 範本 mapping 待提供。
- `6.2.2 Power source circuit classification` 的單一 TEST RUN 可新增多組獨立量測表格；第一組具備 Source，新增組直接從 Description 開始。每組均具備 5 列預設 Volts／Load、動態新增列與 VA 自動計算。VA 保存完整精度，依原始數值區間無條件進位顯示；舊六列表僅第 6 列空白時移除該列，有資料則保留，先前儲存的四列表也保留。計算結果頁依使用者提供的範例呈現 E2 與 E3／E4 輸出表格；依每組最大 VA 帶入 E2 與 E3／E4 欄位，並以使用者提供的門檻示範 PS1／PS2／PS3 判定；正式規則與 Word mapping 待提供。
- `Annex H.2` 計算結果表保留超出 Figure H.2 適用範圍時的未判定狀態，但表格下方不重複顯示逐列逾界提示。
- `Annex Q.1 Limited power source` 選取時建立預設 Test Run 1，沿用 6.2.2 的量測輸入版面，資料頁欄名為 Output Circuit／Components，數值量測欄保留 1000 ms 延遲自動跳欄。資料頁 VA 與結果頁 E2、E3／E4 的量測值均採共用十進位精確的區間進位格式，原始值及完整精度 VA 保留；其他欄位沿用現有顯示規則。結果頁依使用者提供的 Q.1 二版、三四版圖片，分別呈現 E2 與 E3／E4 欄位；每組 Output Circuit 在各版結果表顯示一列。Output Circuit／Components 或 Condition 對應表格來源欄位；Uoc 取非零 Volts 的最大值；Isc Meas. 只取同列 Volts 非零的 Load 最大值；S Meas. 取 VA 的最大有效值。E3／E4 的 Time 為 5／60 秒選單，未選及舊快照的其他值以提示色顯示，選定後恢復白底；舊值保留顯示供改選。E2 與 E3／E4 的 S Limit 預設顯示 100，Isc Limit 預設顯示 8，仍可個別修改。Uoc 大於 60 V，或 Isc／S 的 Meas. 大於目前 Limit 時，對應量測欄標紅；任一可見列標紅時，僅在所屬版本的表格標題顯示 demo Fail 提示，修改數值或 Limit、隱藏失敗列後即時更新。30 V < Uoc ≤ 60 V 時，在該列 Isc Limit 旁顯示 150/Uoc 計算提醒，不自動覆蓋使用者輸入值。刪除只隱藏所選版本的結果列並保留量測資料；新增會先恢復隱藏列，若無隱藏列則新增一組 Output Circuit。這些規則為使用者提供的示範條件，不作正式合規判定；Word mapping 待提供。
- `8.5.1 Mechanical energy source classifications (Plastic Fan)` 已依使用者附件建立 Manufacturer／Model 與量測表格。資料頁預設兩列並在表格下置中顯示新版風扇半徑測量局部放大圖；Operating Condition 為自由輸入文字，停輸後不自動跳欄。資料頁採便於輸入的欄位樣式，刪除欄沿用 4.7 外觀；結果頁按附件原表格的欄位、灰底、邊框與列高呈現，多組 Test Run 僅重複 Manufacturer／Model 表頭，不顯示額外的 Test Run 標題列；第三列起空白佔位列不列入結果，有輸入的追加列仍列入。測試資料頁的 N 顯示原始輸入，結果頁的 N 達千以上沿用三位有效數的 k／M 縮寫；兩頁的 K 與分式結果小於 1 時向上進位至小數第二位，1 至 999 時向上進位至三位有效數，達千以上時以千進位縮寫呈現。原始輸入與完整精度結果均保留。K 依新附件改為 `(6 × 10⁻⁷ × mr²N²) / 1000`。第二列及後續列的 m／r 預設沿用上一列，上一列的最終數值改變時同步更新；手動修改其中一欄後，該欄停止沿用並保留修改值，另一欄仍可繼續沿用。新增列沿用上一列的 m／r，既有專案若有停輸前複製的前綴數值則載入時同步修正。Operating Condition 為 N（不分大小寫）且第一分式完整精度值 ≤ 1 時，第二分式顯示 `--`；其他條件有計算值時顯示數值。提供增刪列及附件指定算式的示範計算。兩個分式可計算時，不論 Operating Condition 是否填寫，依第一式 ≤ 1、第一式 > 1 且第二式 ≤ 1、第二式 > 1 分別判 MS1、MS2、MS3。分類僅為 demo／不可用於合規判定；正式逐版規則與 Word mapping 待提供。
- `Minimum Clearances/Creepage distance` 與 `Transformer Construction` 已依附件建立八欄、28 列的測試資料表格。各欄保存原始文字；支援從 Word 複製單欄或多欄表格，從選取的儲存格貼入，超出現有列數時自動增加行。兩個測項的「增加行」按鈕每次新增十列；計算、判定及 Word 匯出映射待提供。
- `ATX Formula` 選取時預設建立 Test Run 1，固定 3.3 Vdc、5 Vdc、12 V、−12 Vdc、5 Vsb 五路及 3.3 Vdc／5 Vdc 共用瓦數條件。七個輸入完整且有效後才產生 A／B／C 結果與參考值；Condition C 以 5 Vsb、−12 Vdc、3.3 Vdc 順序補足 12 V 不足的總功率。計算電流向上進位至小數第 2 位，再以顯示電流計算瓦數。結果電流可手動覆寫並重算總瓦數及參考值；結果儲存格可圈選複製至 Word 表格。這是 demo 配置計算，正式條款與合規規則待提供。
- `Annex M.4.4 Drop test of equipment containing a secondary lithium battery` 選取時建立 Test Run 1。每組 Test Run 具備獨立 Manufacturer、Type，並以 Type 同步 Test Run 清單名稱。測試資料頁以一致的 Card UI 顯示 Manufacturer／Type 與六個計算結果欄位；Open Circuit Voltage 依 Initial、Max. difference during 24 h period 分組，Voltage difference 與 Pass／Fail 另列摘要。Battery to be Dropped 與 Reference Battery 各有一個單檔 Excel／CSV 匯入口，支援按鈕選檔與桌面拖放。兩份檔案均選妥後才一次驗證、計算並取代舊結果；失敗時保留既有有效資料。已依使用者提供的 CP950 儀器 CSV 實檔，以欄名辨識 `Time` 與 `Voltage`，略過前置儀器資訊列。來源以角色與 SHA-256 去重，只保存必要追溯資訊、計算結果與判定，不保存原始檔或完整 RAW DATA；複製 Test Run 時不帶來源資訊。計算結果頁以八欄表顯示全部未作廢 Test Run 彙總。各檔先從原始資料選出首筆與該檔後續 9 筆誤差皆 ≤ 0.1% 的合格候選，再取兩檔候選 Time 相同的最早者為共同 T0，只計入 T0 至 T0＋24 小時的有效配對資料。Excel 欄位格式尚無實檔可驗證；Word mapping 待提供。
- `Annex B.2.5 Input test (驗算)` 選取時建立 Test Run 1 與八列資料。資料頁依 AC／DC 輸入切換 P (W)：AC 手動輸入，DC 預設為 U × I 並可逐列覆寫；VA = U × I。完整精度值用於 I > 1.1 × I rated 的紅色 FAIL 提示及 P > Rated Output 判定；VA > P 僅在 AC 模式判定，DC 模式顯示 `--`。測試資料表在 U 與 I 間設 Hz 欄，AC 可逐列輸入，ATX 可由頻率設定帶入並逐列覆寫；DC 顯示 `--`。結果頁的 Hz 唯讀對應測試資料，不再於結果頁輸入。支援 Word／Excel 多行及 Hz 整欄貼上與自動擴行；無表頭五欄資料依 U、Hz、I、I rated、P 對應，不略過 Hz。資料頁與結果頁共用列增刪。結果頁只顯示目前選取的 Test Run，切換側欄即切換結果表；各組列維持獨立資料與 Fuse 設定。表格依 `B.2.docx` 的 B.2.5／TABLE: Input test 九欄、灰色表頭與欄寬比例呈現，另加最右刪除欄。Fuse 勾選後可設定共用 Fuse No，U 空白列的 Fuse No 仍空白，逐列可覆寫 Fuse No／I fuse，後者預設等於同列 I (A) 的數值顯示，可逐列手動覆寫；未勾選時兩欄顯示 `--`。Condition/status 可逐列輸入。P rated (W) 改為與資料頁 Rated Output (W) 獨立的逐列手動欄位，預設顯示 `--`；原 P > Rated Output 判定仍使用資料頁 Rated Output。此為驗算 demo，不可用於合規判定；Word 匯出 mapping 待提供。
- `Annex B.2.5 Input test (驗算)` 的測試資料頁可直接修改 Test Run 名稱；左側清單與計算結果頁同步顯示新名稱，名稱留空並離開欄位時恢復預設名稱。
- `Annex B.2.5` 計算結果頁的標題與 Fuse 設定固定顯示於章節頁籤下方。新增 Test Run 時，Fuse 勾選與共用 Fuse No 預設取自 Test Run 1，之後可個別修改；舊版尚未設定的次要 Test Run 首次開啟時補入相同預設值，已有自訂 Fuse 設定者保持原值。
- `Annex B.2.5` 測試資料頁在原有 VA > P (W) 比較欄之後，依序顯示唯讀 `P (W) shift` 與 `VA > P (W) shift`。前者從來源 P 以十進位無條件進位：至少 1000 W 轉成 kW，依轉換後量級顯示至整數／最多一位／最多兩位小數，並移除尾零；例如 1403 W 顯示 1.41 kW，等效值為 1410 W。進位跨過 10、100 或 1000 W 時依新區間顯示，空白與無效值不推定為零。後者以等效 W 與完整精度 VA 比較，shift 大於 VA 時顯示紅色 FAIL 標籤、儲存格保持原背景，否則顯示 PASS；資料不足時暫不判定。結果頁 `P (W)` 欄依目前 Test Run 有適用 VA 比較判定的資料列選擇來源，未判定列（含空白模板列或 AC 表中的 Vdc 標記列）不阻擋其他列：VA > P (W) shift 全列 PASS 時顯示 shift 文字；否則 VA > P (W) 全列 PASS 時顯示原始 P (W)；兩欄各有至少一筆 FAIL 時整欄顯示「數據不合理」並標紅。沒有任何適用判定時留空但不標紅；來源 P 欄不改寫，原有 VA > P 與 P > Rated Output 判定仍採來源 P。舊版結果快照首次開啟時依新版示範規則重新計算。
- `Annex B.2.5` 選 DC 輸入時，資料頁 `VA > P (W) shift` 顯示 `--`、不作判定；結果頁 `P (W)` 直接顯示對應列的 `P (W) shift`。`Rated Output (W)` 可輸入數值或 `--`；為 `--` 時 `P (W) > Rated Output (W)` 不作判定。I (A) 原值獨立保存：10 A 以上無條件進位至最多 1 位小數、1 至 10 A 以下至最多 2 位、0 至 1 A 以下顯示為 mA。先用顯示等效 A 與正數 `I rated × 1.1` 比較；若任一列超過門檻，該 Test Run 整欄顯示原值並以原值重判，最終 FAIL 的輸入框標紅。若有最終紅底，結果頁 I (A) 整欄顯示 FAIL；恢復全欄第一階段通過時，恢復格式化顯示。VA 與自動推導值使用目前顯示的等效 A，既有驗算快照依 v4 示範規則重新計算。
- `I rated (A)` 接受 `--` 作為無額定電流標記；該列不產生 I 與 1.1 × I rated 的 PASS／FAIL，其他具備有效輸入的比較仍照常判定。計算結果表格使用 Arial 字體，目前選取的 Test Run 名稱顯示於表格上方，不顯示行數分隔列。
- 同一 Test Run 的第一行 `Rated Output (W)` 作為後續行的預設值；後續行可個別覆寫，第一行更新時只同步尚未覆寫的行。新增行繼承此預設值；儲存資料保留第一行值及逐行覆寫，計算快照保存各行實際採用值。
- 測試資料頁新增「其它／ATX Power」設備類型；既有資料預設為「其它」，顯示原有 AC／DC 切換。ATX Power 顯示唯讀 `100 - 240 Vac`，並提供輸入額定電流與輸出額定瓦特數欄位。額定電流輸入單值時只帶入 U 為 100 或 240 V 的行；輸入範圍時左值帶入 100 V、右值帶入 240 V，其餘行顯示 `--` 並略過電流判定。額定瓦數帶入各行；兩種預設值均可逐行覆寫，判定與結果頁使用實際採用值。
- 選取 ATX Power 時預設補齊 24 行，U (V) 依 `90、90、100、100、240、240、264、264` 重複三組，不建立 254 V 列。計算結果的 Condition/status 每組首行依序為 `Load condition A`、`Load condition B`、`Load condition C`，其後七行為 `ditto`。開啟舊版 30 行模板時，只移除舊模板位置且 U 仍為 254 V 的列，其餘列的輸入與順序保留；`atxTemplateVersion` 記錄已轉為新版，避免重複轉換。改選「其它」時回到八行、清空 U (V) 並重算結果，前八行其他輸入保留。再次選取 ATX Power 時重新建立 24 行並填入預設電壓。
- ATX Power 額定資料在輸入額定電流與輸出額定瓦特數之間提供頻率 (Hz)。單一正數頻率套用到所有結果行；輸入兩個頻率的範圍（如 `50-60`）時，24 行依每個電壓的前後兩行交替顯示左值與右值。結果頁的 Hz 唯讀對應測試資料頁的逐列輸入，未覆寫行會隨上方頻率更新；DC 模式維持 `--`。結果頁 Condition/status 可從 Word 複製整欄貼入所選起始行，超出行數時只在該 Test Run 新增列。
- 其餘測項已納入版本選擇、測項選擇、左側清單與獨立 TEST RUN 流程。
- 其餘未取得測項欄位、公式、限制值與 Word 寫入位置的項目，編輯區顯示「模板待設計」，只呈現適用版本及來源備註，不建立推測性的計算或判定。

## 已建立的 family

| 測試項目 | 適用版本 | 版本差異 |
| --- | --- | --- |
| Direct plug-in equipment-moment test | E2／E3／E4 | 共用；測試資料與四欄計算結果表已實作。力矩顯示到小數第二位且無條件進位，儲存與判定使用完整精度 |
| Direct plug-in blade securement test (UL ONLY) | E2／E3／E4 | Plug pin、A／B、位移與 2.4 mm 判定已實作 |
| Direct plug-in security of input contacts (UL ONLY) | E2／E3／E4 | Plug pin、A／B 與位移計算已實作；不顯示限制值及判定 |
| Temperature measurements | E2／E3／E4 | E2 與 E3 有一處公式差異；E3／E4 表格相同 |
| Power source circuit classification | E2／E3／E4 | 測試方法相同；E2 輸出格式獨立，E3／E4 輸出格式相同 |
| Mechanical energy source classifications (Plastic Fan) | E2／E3／E4 | 暫以共用版面及 demo 算式實作；正式逐版差異待審核 |
| Mounting means for rack mounted equipment | E2／E3／E4 | 8.11 已實作；結果頁同時顯示 E2 與 E3／E4 表格，各表將測試資料頁選定的施力選項數值格標為黃色；E2 表格與計算獨立，E3／E4 共用一張表及 81.7 kg 封頂；Verdict 待定 |
| Annex G.15.3.3／Annex G.15.2.3 Tubing and fittings compatibility test | E2／E3、E4 | 選擇頁單一入口；共用同一組 Test Run、PDF 擷取值與結果，依版本顯示條款；條款對照待審核 |
| Annex G.15.3.4 Tubing and fittings compatibility test (For modular LFC) | E4 | 沿用 G.15.3.3 五筆資料與結果版型；Test Run、PDF 擷取值獨立保存，不與 G.15.3.3／G.15.2.3 連動 |
| Telephone | E2／E3／E4 | H.2 固定三個 Location，Normal／Single-fault 名稱同步；IDC／IP／IPP 依 Vdc／Vp／Vpp 除以 5；後續欄位引用顯示後電流及時間；ITS1 使用 t1 三段公式與 Figure H.2 近似曲線執行 demo 判定；ITS2 使用 t1、t2、ITS1 與 IDC 計算，Normal／Single-fault 各以 16／20 mA 執行 demo 判定 |
| Drop test of equipment containing a secondary lithium battery | E2／E3／E4 | 共用；Test Run、Excel 附件及結果表格已建立，Excel 欄位對應待提供 |
| Limited power source | E2／E3／E4 | 共用量測資料；E2 與 E3／E4 使用不同輸出表格，規則待提供 |
| Input test (驗算) | E2／E3／E4 | 共用；資料頁與 B.2.5 結果表已實作，規則為 demo |
| Transformer Construction | E2／E3／E4 | 已套用八欄量測表格、28 列及 Word 貼上；來源未提供條款，待確認 |
| Minimum Clearances/Creepage distance | E2／E3／E4 | 八欄量測表格與 Word 貼上已建立；對應 5.4.2.2／5.4.2.4／5.4.3，章節欄位待確認 |
| ATX Formula | E2／E3／E4 | 固定五路輸出與 A／B／C 示範計算已建立；來源未提供條款，待確認 |

## 後續新增單一測項模板

1. 在 `src/templates/<test-item>/` 建立該測項的資料型別、編輯器、計算與測試。
2. 僅完成操作與格式時將 `templateStatus` 改為 `layout_ready`；公式、判定與必要整合都完成後才改為 `implemented`。
3. 在 `src/templates/registry.ts` 將待設計編輯器替換成正式模板。
4. 在 Word mapping registry 新增該測項獨立 mapping；不得修改共用 DOCX 寫入核心。
5. 驗證 E2／E3／E4 的適用範圍、共享方式、公式精度、判定界線與專案重新開啟後的資料保存。

來源清單內標記為待確認的資料，必須由使用者補充或確認後才能改成正式規則。

M.4.4 最新規則為 `m44-stable-before-pair-0p1-v7`，兩個 Initial 的穩定誤差上限統一改為 0.1%，其他規則不變。每檔先按原始 Time 排序，分別檢查每個候選筆及該檔原始後續第 2～10 筆（不可先排除未配對筆）。各自以候選電壓 V1 為基準，後續第 2～10 筆的 `ABS(Vi - V1) / ABS(V1) × 100 ≤ 0.1%` 九筆全部符合者先列為該檔穩定候選；再比對兩檔候選的 Time，取最早共同候選作為唯一 T0，兩個 Initial 同步取該時刻的各自電壓。候選基準為 0 無法通過穩定檢查；任一原始檔不足 10 筆、無合格窗口或兩檔合格候選無共同 Time 時停止匯入並保留舊結果。有效範圍為 `T0 ≤ Time ≤ T0 + 24 小時`，包含兩端；有效筆數是一組 Time 相同的配對計 1 筆，未配對及區間外資料皆排除。有效範圍內每筆計算 `ABS(Dropped voltage - Reference voltage) / Reference voltage × 100`，取最大值並保存當筆兩電壓與 maximumPairTime，並列者取最早一筆；Reference 為 0 時整次失敗。Initial 取 T0 的兩電壓。僅保存必要聚合結果、起訖日期時間、有效筆數、最大配對兩電壓及 Time、完整精度百分比、判定與版本，不保存 RAW DATA。舊 maximumPairTotalTime 與其他舊結果仍可讀取並提示重新匯入，成功後才取代；新結果不產生 TotalTime 結果欄位。超過 5 為 FAIL，否則 PASS；百分比顯示向上進位三位小數且去除尾端 0，判定與保存均用完整精度。HTML 以文字分式顯示公式。Time 以儀器原始本地日期時間精確配對，不進行使用者電腦時區換算，支援中文上午／下午與 24 小時格式；儀器 CSV 只有日期的午夜列正規化為該日 00:00:00（已與相鄰 23:59:59／00:00:01 實檔資料核對）。

M.4.4 結果頁依使用者提供的 ANNEX 表格版型，固定八欄比例為 `1872:2410:992:992:993:992:1239:1239`（OOXML twips），表格採原始實體寬度，不隨容器拉伸，窄視窗提供水平捲動。Battery source 合併前兩列表頭；字型 Arial 10 pt、灰底表頭與黑色框線依原附件呈現。Test Run 列數及排序、資料關聯、計算與判定保持不變；資料頁保留 Card UI。
