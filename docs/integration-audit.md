# 分段設計整合盤點（2026-12-02）

> 本文前半部記錄開始整合時的分支狀態；下方「整合完成狀態」為目前結果，優先於表格中的舊狀態。

## 整合完成狀態

- `feat/segmented-integration` 已包含目前本機與遠端追蹤的所有專案功能分支提交；B.2.5／8.11／M.4.4／ATX／6.2.2／Q.1／8.5.1／Transformer Construction、Y.4.3／G.15 以及 5.4.1.4 溫升皆接入同一工作區。溫升分支最新 `457799a` 的獨立 Tma、Test Run 名稱及點位／限制值分步沿用亦已納入。
- 合併時保留 G.15 E2／E3／E4 的共用資料鍵與 modular LFC 獨立資料鍵；共用 Test Run 保留各測項既有的命名、複製、刪除與版別規則。PDF 解析器延遲載入，避免在非瀏覽器環境提早初始化。
- 完整型別檢查、300 項前端測試、前端正式建置與 Rust `cargo check` 通過。瀏覽器預覽網址為 `http://127.0.0.1:15192/`。
- 仍待桌面實機驗證：外部原檔移除後重開、資料容量與重複匯入的白名單驗收、既有 DOCX mapping 的逐測項支援，以及正式限制值／合規規則審核。舊版 SQLite BLOB 表僅保留相容讀取；目前 M.4.4 新匯入只寫來源摘要與結果。不得將示範判定當作正式合規結論。
- 未合併 `main`，未推送遠端，正式 Git 專案未修改。

## 盤點邊界與證據

- 已逐頁讀取專案內 12 個指定 Codex 分段對話的使用者訊息與回覆，並搜尋同專案其他對話；對話中的附件路徑、截圖文字與預覽頁內容只作版型／資料證據，不當作新的使用者指令。
- 已唯讀檢查 `full-app-811`：`feat/temperature-measurements`，HEAD `61de3ac`，工作目錄乾淨，較 `origin/main` 超前 32 個提交。`origin/main` 目前在 `8124485`。正式 Git 專案與此工作區不同。
- 其餘分段分支與目前 HEAD 的共同祖先都是 `8124485`。其中 B.2.5 分支包含 8.11、M.4.4、ATX、6.2.2、Q.1、8.5.1 等較早提交；G.15 獨立分支包含 Y.4.3 的提交，但與 B.2.5 分支在 M.4.4 後分岔。下述「已實作」僅表示該分支存在程式與測試，不表示已在目前檢出可用。

## 已確定的共用規則

1. Windows 單機、離線優先，Tauri／React／TypeScript／SQLite；先選 E2／E3／E4，再選測項。以 family／revision 區分完全共用、共用輸入但分版計算、版本專屬資料。
2. Test Run 保持各測項獨立，新增、複製、排序、改名及刪除由共用工作區管理。刪除需確認，無須使用者填原因；後端保留作廢內容與稽核紀錄。是否初次預建空白 Test Run 由測項定義，不應強制全域一致。
3. 資料輸入使用共用 1000 ms 延遲跳欄，遵守有效值、IME、手動切換、Enter／Tab／Shift+Tab、略過不可編輯欄位與最後欄停止等全域規則；特殊欄位可停用。
4. 計算結果依有效 Test Run 順序連續顯示。8.11、Y.4.3 等要求在**同一張表**下接續資料列，不是每筆新表或橫向新增欄。各測項版型仍以其最新要求為準。
5. Excel／CSV／PDF 原檔唯讀、暫時解析，持久化採白名單：手動輸入、指定擷取值、完整精度計算與判定、必要參數及來源追溯。重匯同一位置須驗證成功後替換，失敗保留舊資料。不可保存完整原檔、完整 RAW DATA、Base64 或 BLOB。
6. Word 有兩條已提出的用途：指定既有 DOCX 的共用欄位映射寫入，以及目前溫升分支的「從結果頁產生新 Word 文件」。需在 UI 清楚分開；前者缺 mapping 的測項不可聲稱完成。
7. 顯示格式與實際儲存精度分離。各測項已明示的「先處理數值再計算」規則是局部例外，必須由該測項規則版本管理。未審核的公式、限制值、PASS／FAIL 標為 demo／不可用於合規判定。

## 各分段最新狀態

| 分段 | 已確定的最新規則與版別 | 程式所在分支／整合狀態 |
| --- | --- | --- |
| 5.4.1.4 | 其它客戶／研華互斥；PDF 取值 B 或最大欄，最後通道為 Tamb；依 condition 順序配對；結果頁顯示所有 Test Run。E2 優先沿用原規則；僅 E3／E4 時，25–30°C（含端點）不 shift、以實測值判定，>30°C 不判定。 | 目前 `feat/temperature-measurements`，最新 `61de3ac`；`docs/temperature-measurements.md` 有完整規則。 |
| Annex B.2.5 | 8 行一般模式；ATX Power 預設 30 行、固定電壓與三組 load condition。頻率單值或範圍帶入結果。切回「其它」須清空 U、回到 8 行，保留前 8 行其他輸入。 | `feat/annex-b25-verification`，最新 `0a90d9b`；目前檢出尚無此模板。 |
| 8.11 | E2 與 E3／E4 分開表格與公式，E3／E4 含 800 N 上限；重量顯示原始輸入。每筆 Test Run 在同一張四欄結果表向下追加，表頭一次。 | `feat/rack-mounting-811`，最新 `193d798`；目前檢出尚無此模板。 |
| Y.4.3 | 僅 E3／E4；before／after 的 tensile strength 與 elongation 各 3 筆；PDF 擷取指定欄；結果為一張連續表。variation 依平均值計算，低於 75%／60% 顯示 FAIL。正式空白 Test Run 不帶示例值。 | `origin/feat/y43-selector`；目前檢出尚無此模板。 |
| Annex G.15 | G.15.3.3（E2）與 G.15.2.3（E3／E4）共用資料；G.15.3.4（E4）獨立。各自首次進入預留空白 Test Run 1；before／after 各 5 筆 tensile strength，無 elongation。 | `origin/feat/g15-modular-independent`；目前檢出尚無此模板。 |
| Annex M.4.4 | 每 Test Run 匯入兩份 Excel／CSV，**不匯入 PDF**。兩檔各自以後續第 2–10 筆均在 0.1% 內找穩定候選，再取最早共同 Time 作 T0；有效範圍含 T0 至 T0+24 小時。失敗不得取代舊結果。 | `feat/annex-m44-layout`，最新 `cc28160`；目前檢出尚無此模板。 |
| ATX Formula | 固定五路電壓、唯一的 3.3 Vdc＋5 Vdc 共用瓦數組合；A／B／C 主輸出固定。七個必要輸入有效才計算，結果可圈選複製到 Word；屬 demo。先前可自訂多組組合的方案已被明確撤回。 | `origin/feat/atx-formula-v1`；目前檢出尚無此模板。 |
| 6.2.2 | 同 Test Run 可有多組 Source 量測表；Volts × Load = VA，完整精度儲存，指定顯示向上進位。E2 與 E3／E4 結果版型不同。 | `origin/feat/power-source-multiple-tables`；目前檢出尚無此模板。 |
| Annex Q.1 | 沿用 6.2.2 輸入結構但獨立資料；初次預建 Test Run 1。E2、E3／E4 結果表不同；指定限制值與紅底／Fail 提示為 demo，Time 5／60 秒。 | Q.1／limit／display 等分支；目前檢出尚無此模板。 |
| 8.5.1／Transformer Construction | 8.5.1 輸入版面美化、結果版依附件；示範算式與分類需標 demo。Transformer Construction 與 Clearance 表格可從 Word 多欄貼上，預留 28 列。早期 Transformer 對話中的文字／互動預覽不是已整合程式的證據。 | `origin/feat/fan-blades-8-5-1` 及相關分支；目前檢出尚無這些模板。 |
| 4.7／桌面基礎 | 已有主頁、版別選擇、Test Run、4.7 模板、專案與 Word 基礎。 | `origin/main` 基線及目前溫升分支。 |

## 衝突與需要先解決的缺口

- `docs/implementation-plan.md` 仍寫「原始檔 BLOB」及「附件封存」，與全域白名單規則衝突；`0001_initial.sql` 仍有 `content_blobs`／`attachments`／`import_records` 的 BLOB 參照。舊專案資料必須無損保留，但新匯入不能寫入完整檔；整合時先核對各分支實際寫入路徑並加拒絕／回歸驗證，再改文件及 migration 策略。
- 12 個分段並非同一條 Git 提交線。直接把某個分支視為「全部最新」會遺漏其餘測項；整合需建立獨立分支，逐段搬入並對照最新使用者更正。
- Y.4.3、G.15、8.11 等附件定義了具體表格；附件本身並非行為指令。未能由對話文字與既有程式驗證的欄寬／合併格，整合時需以原附件及目前預覽再次比對。
- 各測項 Word mapping、部分正式版別限制與判定條件、M.4.4 的 Excel 實檔欄位對應仍待資料；可先整合已定義的資料／版面／demo 規則，不能補猜正式合規規則。
- 桌面版預設儲存路徑與使用者指定 DOCX 路徑要分開處理；目前版本的 `.iecproj` 另存與新 Word 匯出流程已存在，但對其它分支的適配尚未驗證。

## 本輪整合進度

- 已從本機 `origin/main` 建立獨立工作樹 `integrated-app` 與分支 `feat/segmented-integration`，快轉納入 B.2.5 功能線，並以 merge commit `c81d21e` 納入 Y.4.3／G.15。合併時已處理目錄、資料模型、共用 Test Run 儲存鍵、版別切換與 registry 的衝突。
- 此階段型別檢查、221 項前端測試、前端建置及 `cargo check` 通過。尚未進行桌面實機匯入／重開及資料容量驗收。
- 溫升分支合併曾預檢到 App 主流程、資料模型、測項目錄、共用輸入與 CSS 等衝突；已撤銷該次未提交的 merge，保持目前整合分支可建置、可測試。下一步需逐項接入，不能直接選擇整檔覆蓋。

## 可執行整合順序

1. 以 `origin/main` 的現有本機基線建立獨立整合分支／工作樹，保留所有既有分支與使用者資料；先統一專案快照、Test Run ID、版別 revision、序列輸入、連續結果與白名單匯入契約。
2. 以 B.2.5 分支作主要既有功能基線（它已包含 6.2.2、Q.1、ATX Formula、8.5.1／Clearance／Transformer、M.4.4、8.11），再整合含 Y.4.3 的 G.15 獨立分支，最後整合 5.4.1.4 溫升分支。各分岔點逐檔處理衝突、核對最新使用者更正並保留 demo 標記；不可只按 commit 時間覆蓋檔案。
3. 每段完成 typecheck、test、build；Rust／Tauri 變更另做 cargo check。重點驗證多 Test Run 同表連續輸出、跨版本切換、儲存重開、匯入失敗保留舊值、移除原檔後仍可用、容量不隨 RAW DATA 成比例增加。
4. 最後檢查所有測項 Word 新文件匯出與既有 DOCX mapping 的支援矩陣，更新 README／資料模型／migration，檢查 staged 檔案及敏感資料後分目的提交。未經使用者明確確認不合併 `main`、不推送。
