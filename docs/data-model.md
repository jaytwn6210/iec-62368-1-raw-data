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

Limit 欄位缺值時，E2 S Limit 在介面顯示預設值 `100`，其餘 Limit 顯示預設值 `8`；首次修改後保存使用者原始字串。使用者清空欄位會保存空字串，不重新套用預設值。E3／E4 Time 選單只供新輸入選擇 `5` 或 `60`，舊快照的其他值仍顯示為「既有值」供改選。紅色提醒由即時量測值與目前顯示的 Limit 推導，不另存判定結果。
