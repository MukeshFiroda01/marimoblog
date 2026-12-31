-- One-time additive migration for an existing D1 database whose anime_character_relationships
-- table predates source-license tracking. Skip this file on a fresh database created from
-- the updated worker/schema.sql or community-editorial-migration.sql.
ALTER TABLE anime_character_relationships ADD COLUMN source_license TEXT NOT NULL DEFAULT 'unknown' CHECK(source_license IN ('unknown','CC0-1.0','ODbL-1.0'));
ALTER TABLE anime_character_relationships ADD COLUMN source_credit TEXT NOT NULL DEFAULT '' CHECK(length(source_credit)<=300);
