-- A private world (Pablo, 2026-12-16): a world may be public or private.
-- A private one does not show in the city's «Mundos» and only the people of
-- its community enter it. Who changes it: the community's administrators
-- (`manage-organization`) and the house.
--
--  1. `world_placements.private`: 0 (public, every world so far) or 1. It
--     belongs to the placement because «its community» is the organization the
--     world is placed in; a world nobody placed has no community and stays
--     public. A world moved to another organization keeps its setting.
--  2. `world_privacy_log`: every change, append-only, with who made it and
--     whether as the house. The organization's own log is not used: its acts
--     are a CHECK that only a rebuild of `team_log` could lengthen.
--
-- 0001 to 0032 are applied to the live database and never edited. The Worker
-- still running during the deploy never reads this column or this table.

ALTER TABLE world_placements ADD COLUMN private INTEGER NOT NULL DEFAULT 0 CHECK (private IN (0, 1));

CREATE TABLE world_privacy_log (
  seq INTEGER NOT NULL PRIMARY KEY,
  world_id TEXT NOT NULL REFERENCES world_placements (world_id),
  private INTEGER NOT NULL CHECK (private IN (0, 1)),
  changed_by TEXT NOT NULL CHECK (
    length(changed_by) = 42 AND substr(changed_by, 1, 2) = '0x'
    AND length(trim(substr(changed_by, 3), '0123456789abcdef')) = 0
  ),
  as_house INTEGER NOT NULL CHECK (as_house IN (0, 1)),
  changed_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', changed_at) IS changed_at)
) STRICT;

CREATE TRIGGER world_privacy_log_no_update
BEFORE UPDATE ON world_privacy_log
BEGIN
  SELECT RAISE(ABORT, 'world_privacy_log is append-only');
END;

CREATE TRIGGER world_privacy_log_no_delete
BEFORE DELETE ON world_privacy_log
BEGIN
  SELECT RAISE(ABORT, 'world_privacy_log is append-only');
END;
