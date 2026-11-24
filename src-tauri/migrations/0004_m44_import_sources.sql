CREATE TABLE IF NOT EXISTS m44_import_sources (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  test_run_id TEXT NOT NULL,
  source_role TEXT NOT NULL CHECK(source_role IN ('dropped', 'reference')),
  source_sha256 TEXT NOT NULL,
  original_name TEXT NOT NULL,
  byte_length INTEGER NOT NULL,
  mime_type TEXT NOT NULL,
  imported_at TEXT NOT NULL,
  UNIQUE(test_run_id, source_role),
  UNIQUE(test_run_id, source_sha256)
);

CREATE INDEX IF NOT EXISTS idx_m44_import_sources_run
  ON m44_import_sources(test_run_id, source_role);

INSERT OR IGNORE INTO schema_migrations
VALUES (4, strftime('%Y-%m-%dT%H:%M:%fZ','now'));
