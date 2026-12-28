-- Apply once to an existing public D1 database after worker/studio-features-migration.sql.
-- New installations should include studio_draft_id in the articles table definition.
-- This key lets a retry after a network/DB interruption update the same public article.
ALTER TABLE articles ADD COLUMN studio_draft_id TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS articles_studio_draft_id ON articles(studio_draft_id);
