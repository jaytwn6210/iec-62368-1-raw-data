ALTER TABLE test_run_attachments ADD COLUMN attachment_role TEXT;

UPDATE test_run_attachments AS current
SET attachment_role = CASE
  WHEN current.id = (
    SELECT candidate.id
    FROM test_run_attachments AS candidate
    WHERE candidate.test_run_id = current.test_run_id
    ORDER BY candidate.imported_at, candidate.id
    LIMIT 1
  ) THEN 'dropped'
  ELSE 'reference'
END
WHERE attachment_role IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_test_run_attachments_role
  ON test_run_attachments(test_run_id, attachment_role);

INSERT OR IGNORE INTO schema_migrations
VALUES (3, strftime('%Y-%m-%dT%H:%M:%fZ','now'));
