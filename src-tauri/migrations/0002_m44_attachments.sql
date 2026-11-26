CREATE TABLE IF NOT EXISTS test_run_attachments (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  test_run_id TEXT NOT NULL,
  blob_sha256 TEXT NOT NULL REFERENCES content_blobs(sha256),
  original_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  imported_at TEXT NOT NULL,
  UNIQUE(test_run_id, blob_sha256)
);

CREATE INDEX IF NOT EXISTS idx_test_run_attachments_run
  ON test_run_attachments(test_run_id, imported_at);

INSERT OR IGNORE INTO schema_migrations
VALUES (2, strftime('%Y-%m-%dT%H:%M:%fZ','now'));
