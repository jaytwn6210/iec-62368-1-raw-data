# SQLite 關係模型

核心鏈：

`projects → project_editions` 及 `projects → project_test_items → test_runs → measurement_groups → measurement_values`

規則鏈：

`test_item_families → test_item_revisions → measurement_definitions / calculation_rules → evaluation_results`

證據與治理：

`projects → attachments / import_records / audit_logs / signoffs`

所有主要記錄採 UUIDv4；外鍵開啟、時間使用 RFC 3339 UTC、排序採 `sort_order`，作廢採 `voided_at/by/reason`，不做物理刪除。詳見 `src-tauri/migrations/0001_initial.sql`。

前端快照中的 6.2.2 與 Annex Q.1 TEST RUN 可包含多個 `powerSourceTables`。每組表格都有獨立 UUID、Description 與量測列；第一組另外保存 Source，後續新增組的 Source 保持空白且不顯示。舊快照原本位於 TEST RUN 根層的 Source、Description、rows 會在首次開啟編輯器時無損轉換為第一組表格。此欄位為向後相容的可選擴充，快照 schema version 維持 1。
