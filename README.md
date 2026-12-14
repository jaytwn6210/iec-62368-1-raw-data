# IEC 62368-1 測試資料管理系統

Windows 單機的 IEC 62368-1 測試資料管理桌面程式，測試資料保存在本機；正式簽章版啟動時須連線確認是否有新版。使用者先複選 IEC 62368-1 第 2、3、4 版，再選擇適用測項，最後在每個測項中管理任意數量的 Test Run、Sample、Fault Case、Load Condition 或其他資料組。

> [!WARNING]
> 目前內建測項、欄位與規則均為**架構示範資料**，不得用於 IEC 合規判定。正式條款、限制值、公式及跨版本對照必須由經授權且已審核的資料匯入。

## 目前功能

- 每次啟動先顯示 IEC 版本確認畫面，已載入案件的版本會預先勾選；確認後進入測項選擇與工作區。工作區頁首顯示小尺寸的博翰國際公司抬頭，不寫入測試資料或 Word 報告。
- Annex G.15 主測項：G.15.3.3（E2）與 G.15.2.3（E3／E4）共用五筆拉伸強度資料；G.15.3.4（E4 modular LFC）沿用版面與示範計算，但 Test Run 和 PDF 擷取值獨立保存。桌面版可匯入 before／after 固定版型單頁 PDF；詳細保存與驗證規則見 `docs/annex-g15.md`。

- IEC 第 2、3、4 版複選與測項篩選。
- 測項選單提供 18 個跨版本測項 family；各版本條款、名稱與表格差異可獨立記錄。已移除的 Annex B.2.5 Input test 僅供舊專案讀取，不再供新案件選取。
- 5.4.1.4 Temperature measurements：每個 Test Run 可設定獨立 Tma、測試名稱、點位與限制值；新增 Test Run 時分別選擇是否沿用上一組的點位名稱及限制值。PDF 唯讀擷取指定通道值，僅保存必要量測值、來源摘要及計算結果；E2／E3／E4 的 Tamb 規則與所有 Test Run 的連續結果表格見 `docs/temperature-measurements.md`。
- Sidebar-09 概念的雙層側欄：測試項目與資料組。
- 資料組單筆／批次新增、複製、改名、排序與保留原因的軟刪除模型。
- 測試資料表格支援有效輸入停止 1000 ms 後循序跳欄、Enter／Tab／Shift+Tab 與既有內容自動全選。
- 4.7、6.2.2／Annex Q.1、8.5.1、8.11、Annex B.2.5（含 ATX 額定資料）、Annex G.15、Annex M.4.4 與 Y.4.3 的指定測試資料輸入欄位，空白時顯示淡黃背景，填入資料後恢復白色；計算與唯讀欄位維持原樣。
- 選擇測試項目依序列出 Annex Q.1、Annex Y.4.3、Annex B.2.5；未定章節的項目歸在「其它」。
- 4.7 Plug torque：EUT Description、獨立 Test Run、A/B 位移、完整精度 moment、PASS/FAIL 與流程圖。計算結果頁依四欄附件表格顯示 EUT position、法碼重量、計算力矩與限制值，依 Test Run 向下接續；力矩畫面與 Word 顯示到小數第二位並無條件進位，儲存與判定仍使用完整精度。
- 兩個 4.7 UL 測項各自新增 Test Run，新增時不連動；已有同序 Test Run 的 Model 與 Earthing Pin 操作仍依排序對應。Input contacts 的 Model 取自 Blade securement 同序 Test Run，該欄唯讀；任一測項刪除 Earthing Pin 時，同步移除兩個測項對應 Test Run 的第 4、8、12 列，其他 Test Run 不受影響。各測項預設 12 列 Plug pin 分組與卡尺量測示意圖，依測試前後插頭長度自動計算 B-A 位移。Blade securement 保留 2.4 mm 與 PASS／FAIL，計算結果頁依附件五欄三列顯示各 Plug pin 位移，缺資料時顯示 `--`；Input contacts 不顯示限制值及判定欄，計算結果頁依附件四欄三列顯示位移，合併欄同一行標示 Both Blades 與 Earthing Pin 各自數值，缺資料時顯示 `-`。
- Annex B.2.5 Input test（驗算）：每組 Test Run 預設八行，AC／DC 可切換；VA 與 DC 預設 P 使用完整精度 U × I，P 可手動覆寫。I 超過 1.1 倍額定電流時顯示紅色 FAIL 原因；VA > P 與 P > Rated Output 分別判定。Word 多行貼上自動擴行，資料與結果頁同步增刪。ATX Power 預設三組、每組八行，共 24 行，不含 254 V。測試資料頁的 U、Hz、I 依序輸入；無表頭五欄 Word 表格依 U、Hz、I、I rated、P 貼入，Hz 亦支援 Word／Excel 整欄貼上。結果頁的 Hz 直接顯示資料頁數值，P (W) 依已填列的 shift／原值整欄 PASS 優先順序顯示，兩欄各有 FAIL 時顯示「數據不合理」並標紅；未判定列不阻擋具有效判定的資料顯示。P rated (W) 逐列獨立手動輸入，預設顯示 `--`。結果頁只顯示目前選取的 Test Run；Fuse No、I fuse 與 Condition/status 仍可輸入，Condition/status 支援從 Word 整欄貼上並自動擴行。所有判定為 demo，不可用於合規判定。
- 6.2.2 Power source circuit classification：單一 TEST RUN 可新增多組獨立量測表格；第一組含 Source，新增組直接從 Description 開始。每組預設 5 列 Volts／Load，支援動態新增列與 VA 自動計算。Source 與 Description 不延遲自動跳欄；Description 預設 `Normal / ???; SC` 並顯示黃底，修改後轉為白底。VA 保存完整精度並依數值區間無條件進位顯示。計算結果頁依使用者提供的範例呈現 E2 與 E3／E4 輸出表格；依使用者提供的 VA 門檻示範 PS1／PS2／PS3 判定，尚不可用於正式合規判定。
- Annex Q.1 Limited power source：選取時自動建立預設 5 列的 Test Run；資料頁使用 Output Circuit／Components、Volts／Load／VA，Components 預設 `Normal / ???; SC` 並顯示黃底，修改後轉為白底；數值量測欄保留 1000 ms 延遲自動跳欄。結果頁依參考圖片分別顯示 E2 與 E3／E4 表格，每組 Output Circuit 各顯示一列，Volts、Load、VA 分別取整欄最大值。Time 提供 5／60 秒選項；E2 S Limit 預設 100，其餘 Limit 預設 8，均可修改。Uoc 大於 60 V、Isc 或 S 量測值大於目前 Limit 時標紅；30 V < Uoc ≤ 60 V 時顯示 150/Uoc 的 Isc 限值提醒。可單獨移除或恢復各版結果列，量測資料仍保留；規則屬示範，仍不可用於正式合規判定。
- ATX Formula：選取測項時預設建立 Test Run 1；固定五路輸出，輸入額定電流、總瓦數與 3.3 Vdc／5 Vdc 共用瓦數後，顯示 A／B／C 三組示範配置。測試資料頁輸入表格上方的型號欄位與側欄 Test Run 名稱連動；所有 Test Run 的結果在同一頁依序呈現，每組結果表格上方顯示對應型號文字，不重複顯示型號輸入欄或操作提示。Condition C 依 5 Vsb、−12 Vdc、3.3 Vdc 順序補足 12 V 不足的功率；結果電流可手動調整，表格可圈選複製至 Word。計算結果不可用於 IEC 合規判定。
- Annex M.4.4 Drop test：每個 Test Run 保存獨立 Manufacturer、Type，並以 Type 同步 Test Run 清單名稱。測試資料頁以一致的 Card UI 顯示 Manufacturer／Type 與六個計算結果欄位；Open Circuit Voltage 依 Initial、Max. difference during 24 h period 分組，百分比與 Pass／Fail 另列摘要，再提供 Battery to be Dropped 與 Reference Battery 兩個單檔 Excel／CSV 匯入口，支援按鈕選檔與桌面拖放。系統只保存檔名、大小、SHA-256 等必要來源資訊，不保存原始檔或完整 RAW DATA。計算結果頁以八欄彙總表顯示全部未作廢 Test Run。已建立使用者提供的 T0／24 小時成對資料與電壓差示範計算核心；工作表與欄位位置待提供，因此目前不解析數據或產生判定，後續需重新匯入來源檔案。
- 8.11 Mounting means for rack mounted equipment：選取測項時預留一組 Test Run；測試資料頁以設備重量、施力選項與計算建議三區卡片呈現；桌面寬度採緊湊雙欄排列，選定選項以琥珀色背景及「已選定」標記顯示。測試資料與結果頁的版本按鈕附有「點選切換版本」提示及清楚的目前版本樣式。實際施力欄位已移除。E2 顯示兩項計算值，E3／E4 另顯示 81.7 kg 封頂選項；任一版本修改 01 設備重量時，E2／E3／E4 重量與各版結果同步更新。E2 取兩選項較大值，E3／E4 再以 81.7 kg 封頂。結果頁單筆 TEST RUN 時依新版附件分別以 6 列與 7 列呈現 Downward force test 表格；多筆時依排序在同一張四欄表格中向下接續每個有效 TEST RUN 的完整資料列，作廢資料組不顯示，不顯示 Verdict；計算仍保存完整十進位精度、規則版本與輸入快照，且不可用於合規判定。既有專案保存過的實際施力值保留於資料中，不再於畫面顯示。
- E2／E3／E4 的第 2 選項依提供的原文為 `0.5 × 設備重量 + min(設備重量, 54.1 kg)`；第 03 區建議額外施力直接等於兩選項較大值，E3／E4 另以 81.7 kg 封頂。舊 E2、E3／E4 計算結果載入後以各版 v2 規則重算並留下稽核紀錄，儲存專案後保存新結果。
- 測試資料頁在施力選項下方顯示 `Formula: 330 N = 33.7 kg; 530 N = 54.1 kg`；E3／E4 另顯示 `800 N = 81.7 kg`，並在第 03 區方框下方依目前版本顯示判定條件。
- 「建議額外施力」在測試資料頁無條件進位至整數顯示；實際保存與後續計算仍使用未進位的完整精度值。結果頁依新版附件保留 `Actual additional force applied downwards through the center of gravity for 1 min (kg):` 的靜態末列，數值格留白且不恢復實際施力輸入。
- 其餘尚未提供欄位、公式與限制值的測項可建立獨立 Test Run，並以「模板待設計」安全提示呈現，不預設合規邏輯。
- 測項工作區提供測試資料與計算結果頁籤；右上角「匯出 Word」仍可匯出全案件計算結果。各測項的匯入來源及稽核資料仍按原有規則保存。
- `.iecproj` 單一 SQLite 專案檔、原子儲存、匯入雜湊及稽核資料表的後端骨架。
- 桌面版「匯出」可選擇 `.iecproj` 儲存路徑；「匯入」可重新開啟。瀏覽器預覽支援另存視窗時可選路徑，否則下載 JSON 快照，並保留舊版本機快照的讀取相容性。
- 「匯出」與「結案」使用相同副檔名：桌面版皆為 `.iecproj`，瀏覽器預覽皆為 `.demo.json`。結案設定密碼與匯入解鎖時，可點擊欄位右側圖示顯示或隱藏輸入內容。
- 桌面版關閉視窗時提醒是否先匯出目前案件；選「是」須待 `.iecproj` 成功寫入才關閉，選「否」直接關閉。取消選檔、匯出失敗或選「取消關閉」時保持程式開啟。
- 版本選擇、測試項目選擇與工作區共用右上角「結案」「重置」「匯入」「匯出」「匯出 Word」操作列。「重置」須再次確認，成功後清空目前案件的測試資料、計算結果及本機自動儲存，並返回版本選擇頁；已匯出的案件檔不受影響。
- 測試資料頁標題提供「上一步」「下一步」，可復原及重做目前 Test Run 的資料操作；同一輸入框連續輸入會合併為一步，最多保留 50 步記憶體內紀錄。切換 Test Run 或測試項目會清除操作紀錄；Alt+↑／Alt+↓ 可在輸入欄位中使用。復原與重做會留下稽核紀錄，操作紀錄不寫入案件檔。
- 右上角「匯出 Word」從任何工作區頁籤彙整案件中所有已選測項的計算結果頁資料，包含有效 Test Run 與 8.11 各選定版本，另存成單一橫式 `.docx`。尚無 Test Run 或未啟用計算結果的測項會在文件中標明。
- 共用 Word DOCX 選擇、檢查、原子寫入與各測項欄位 mapping registry；4.7 已設定 EUT position 與 moment mapping。

## 架構

```text
React / TypeScript UI
├─ domain：跨版本 family、revision、資料組與稽核模型
├─ layouts：共用主工作區與雙側欄
├─ templates：各測項獨立編輯器，由 registry 掛入
└─ data：瀏覽器 fallback 與 Tauri command 邊界

Tauri / Rust
└─ SQLite：專案快照、必要數值、結果與歷程
```

同一測試概念使用穩定的 `TestItemFamily` 識別；第 2、3、4 版各自擁有 `TestItemRevision`。系統預留完全共用、共用原始資料但分版判定，以及版本專屬表格／紀錄三種模式。

詳細設計位於 [`docs/`](docs/)：

- [`architecture.md`](docs/architecture.md)
- [`data-model.md`](docs/data-model.md)
- [`project-format.md`](docs/project-format.md)
- [`implementation-plan.md`](docs/implementation-plan.md)
- [`word-export.md`](docs/word-export.md)
- [`plug-torque.md`](docs/plug-torque.md)
- [`test-catalog.md`](docs/test-catalog.md)
- [`temperature-measurements.md`](docs/temperature-measurements.md)

## 開發環境

- Windows 10/11
- Node.js 24（目前驗證版本）
- Rust stable MSVC toolchain
- Visual Studio Build Tools：Desktop development with C++
- Microsoft Edge WebView2 Runtime

目前整合版可建立 Windows x64 Setup 安裝程式；桌面實機匯入／重開仍須另行驗證。

## 安裝與執行

```powershell
npm install
npm run dev
```

開發伺服器預設位於 `http://127.0.0.1:1420/`。主頁示範資料預覽：

```text
http://127.0.0.1:1420/?preview=main
```

8.11 已填入示範重量的獨立預覽：

```text
http://127.0.0.1:1420/?preview=8.11
```

Annex B.2.5 Input test（驗算）獨立預覽，重新整理後仍停留在該測項的測試資料頁：

```text
http://127.0.0.1:1420/?preview=b.2.5
```

Annex H.2 獨立預覽（三個固定 Location；衍生欄位取用顯示後數值；ITS1 分段計算與限制值 demo 判定；ITS2 依 t1／t2、ITS1 與 IDC 計算，Normal 16 mA／Single-fault 20 mA 限制值 demo 判定）：

```text
http://127.0.0.1:1420/?preview=h.2
```

安裝完整 Windows toolchain 後啟動桌面模式：

```powershell
npm run tauri dev
```

建立繁體中文優先的 Windows Setup（NSIS，x64）：

```powershell
npm run setup:windows
```

正式產物位於 `src-tauri/target/release/bundle/nsis/`，名稱為 `IEC 62368-1 rawdatat-Setup-v<版本號>.exe` 與對應 `.sig`。Setup 以目前使用者權限安裝，建立「博翰國際」開始功能表捷徑，並包含 WebView2 離線安裝元件，因此無網路的電腦也可安裝，但檔案較大。既有應用程式識別未變更；專案自動儲存在使用者的應用程式資料目錄，`.iecproj` 另存路徑仍由使用者選擇。安裝包目前未簽署程式碼憑證，正式對外發佈前需由公司簽署並測試安裝、升級、移除與資料重開。

正式簽章版每次啟動先檢查 GitHub 更新。發現新版時，畫面中央顯示不可關閉的更新對話框，保存目前案件資料後才下載並安裝；更新完成前不能操作舊版。檢查失敗或網路中斷時只能重試，無法繼續使用。此限制只能由含有這項功能的新安裝版執行，已發佈的舊安裝版無法事後變更其行為。

## 驗證

```powershell
npm run typecheck
npm run test
npm run build
cargo check --manifest-path src-tauri/Cargo.toml
```

## 資料安全

- `.iecproj`、本機 SQLite、匯入檔、附件、輸出報告、環境檔與憑證不得提交 Git。
- 原始輸入、正規化資料與計算結果分層保存；不得只保存畫面四捨五入值。
- 外部檔案僅唯讀擷取；不得保存完整原始檔或完整 RAW DATA。舊版 SQLite BLOB 表僅為相容保留，新增溫升匯入不寫入該表。
- 主要記錄使用穩定 UUID；顯示名稱與排序號碼不是永久識別。
- 作廢採軟刪除；簽核後資料鎖定，後續修改建立新 revision。
- 正式 IEC 規則必須有來源、版本與審核狀態，不得依印象填入。

## Git 工作流程

- 預設分支：`main`
- 功能：`feat/<short-name>`
- 修正：`fix/<short-name>`
- 文件與維護：`docs/<short-name>`、`chore/<short-name>`
- 初始版本後透過 Pull Request 合併至 `main`。
- Commit message 採 Conventional Commits，例如 `feat: add temperature-rise template`。

更完整的開發規範請見 [`AGENTS.md`](AGENTS.md)。
