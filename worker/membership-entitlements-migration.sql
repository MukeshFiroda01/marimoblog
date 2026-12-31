-- Additive, repeatable membership and identity entitlement storage.
-- Apply only after reviewing the matching Worker deployment.
CREATE TABLE IF NOT EXISTS reader_entitlements (
  user_id TEXT NOT NULL,
  entitlement TEXT NOT NULL CHECK(entitlement IN ('premium','creator_tools','verified_badge')),
  status TEXT NOT NULL CHECK(status IN ('active','revoked')),
  source TEXT NOT NULL CHECK(source IN ('manual','complimentary','payment','creator_approval','identity_review')),
  starts_at INTEGER NOT NULL,
  expires_at INTEGER,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY(user_id,entitlement),
  CHECK(expires_at IS NULL OR expires_at > starts_at)
);
CREATE INDEX IF NOT EXISTS reader_entitlements_active ON reader_entitlements(user_id,status,starts_at,expires_at);
