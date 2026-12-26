-- Apply once to an existing public MarimoBlog D1 database before enabling Studio publishing.
-- The base worker/schema.sql includes these objects for new databases.
ALTER TABLE articles ADD COLUMN studio_draft_id TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS articles_studio_draft_id ON articles(studio_draft_id);
CREATE TABLE IF NOT EXISTS studio_bridge_nonces (
  nonce TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS studio_bridge_nonces_created ON studio_bridge_nonces(created_at);
