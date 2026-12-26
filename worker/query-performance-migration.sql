-- Additive, repeatable D1 index for the public comment pagination query.
-- The API reads one article's comments in descending ID order and may use an
-- exclusive before-ID cursor. The composite index supports both the filter and order.
CREATE INDEX IF NOT EXISTS comments_by_article_id_desc
  ON comments(article_id, id DESC);
