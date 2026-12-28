-- Additive, repeatable index for the authenticated blocked-reader list.
-- The existing primary key supports blocker lookups but requires a temporary sort
-- for ORDER BY created_at DESC, blocked_id.
CREATE INDEX IF NOT EXISTS reader_blocks_blocker_created
  ON reader_blocks(blocker_id, created_at DESC, blocked_id);
