CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
INSERT OR IGNORE INTO schema_migrations VALUES (1, strftime('%Y-%m-%dT%H:%M:%fZ','now'));

CREATE TABLE IF NOT EXISTS project_manifest (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS app_snapshots (id TEXT PRIMARY KEY, schema_version INTEGER NOT NULL, content_json TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, name TEXT NOT NULL, current_revision_id TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS standard_editions (id TEXT PRIMARY KEY, standard_code TEXT NOT NULL, edition TEXT NOT NULL, UNIQUE(standard_code, edition));
CREATE TABLE IF NOT EXISTS project_editions (project_id TEXT NOT NULL REFERENCES projects(id), edition_id TEXT NOT NULL REFERENCES standard_editions(id), PRIMARY KEY(project_id, edition_id));
CREATE TABLE IF NOT EXISTS test_item_families (id TEXT PRIMARY KEY, stable_key TEXT NOT NULL UNIQUE, display_name TEXT NOT NULL, sharing_mode TEXT NOT NULL CHECK(sharing_mode IN ('shared_method','shared_raw_separate_evaluation','edition_specific')));
CREATE TABLE IF NOT EXISTS test_item_revisions (id TEXT PRIMARY KEY, family_id TEXT NOT NULL REFERENCES test_item_families(id), edition_id TEXT NOT NULL REFERENCES standard_editions(id), clause TEXT, revision_no INTEGER NOT NULL, rule_status TEXT NOT NULL CHECK(rule_status IN ('demo','reviewed','retired')), definition_json TEXT NOT NULL, UNIQUE(family_id, edition_id, revision_no));
CREATE TABLE IF NOT EXISTS project_test_items (id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id), family_id TEXT NOT NULL REFERENCES test_item_families(id), sort_order INTEGER NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS test_runs (id TEXT PRIMARY KEY, project_test_item_id TEXT NOT NULL REFERENCES project_test_items(id), revision_id TEXT, display_name TEXT NOT NULL, sort_order INTEGER NOT NULL, voided_at TEXT, voided_by TEXT, void_reason TEXT, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS measurement_groups (id TEXT PRIMARY KEY, test_run_id TEXT NOT NULL REFERENCES test_runs(id), group_type TEXT NOT NULL, display_name TEXT NOT NULL, sort_order INTEGER NOT NULL, metadata_json TEXT NOT NULL DEFAULT '{}', voided_at TEXT, voided_by TEXT, void_reason TEXT);
CREATE TABLE IF NOT EXISTS measurement_definitions (id TEXT PRIMARY KEY, test_item_revision_id TEXT NOT NULL REFERENCES test_item_revisions(id), stable_key TEXT NOT NULL, label TEXT NOT NULL, data_type TEXT NOT NULL, unit TEXT, sort_order INTEGER NOT NULL, definition_json TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS measurement_values (id TEXT PRIMARY KEY, group_id TEXT NOT NULL REFERENCES measurement_groups(id), definition_id TEXT REFERENCES measurement_definitions(id), raw_text TEXT, normalized_decimal TEXT, normalized_json TEXT, captured_at TEXT, source_import_id TEXT, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS calculation_rules (id TEXT PRIMARY KEY, test_item_revision_id TEXT NOT NULL REFERENCES test_item_revisions(id), version TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('demo','reviewed','retired')), expression_json TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS evaluation_results (id TEXT PRIMARY KEY, test_run_id TEXT NOT NULL REFERENCES test_runs(id), edition_id TEXT NOT NULL REFERENCES standard_editions(id), rule_id TEXT NOT NULL REFERENCES calculation_rules(id), input_snapshot_json TEXT NOT NULL, result_full_precision TEXT, display_value TEXT, verdict TEXT, evaluated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS content_blobs (sha256 TEXT PRIMARY KEY, byte_length INTEGER NOT NULL, content BLOB NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS attachments (id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id), blob_sha256 TEXT NOT NULL REFERENCES content_blobs(sha256), original_name TEXT NOT NULL, mime_type TEXT, source TEXT, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS import_records (id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id), blob_sha256 TEXT NOT NULL REFERENCES content_blobs(sha256), imported_at TEXT NOT NULL, source TEXT, mapping_json TEXT NOT NULL, unknown_fields_json TEXT NOT NULL, UNIQUE(project_id, blob_sha256));
CREATE TABLE IF NOT EXISTS audit_logs (id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id), actor_id TEXT NOT NULL, action TEXT NOT NULL, entity_type TEXT NOT NULL, entity_id TEXT NOT NULL, before_json TEXT, after_json TEXT, reason TEXT, occurred_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS signoffs (id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id), revision_id TEXT NOT NULL, signer_id TEXT NOT NULL, signed_at TEXT NOT NULL, snapshot_sha256 TEXT NOT NULL, revoked_at TEXT, revoke_reason TEXT);

CREATE INDEX IF NOT EXISTS idx_project_test_items_project ON project_test_items(project_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_test_runs_item ON test_runs(project_test_item_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_measurement_values_group ON measurement_values(group_id);
CREATE INDEX IF NOT EXISTS idx_audit_project_time ON audit_logs(project_id, occurred_at);
