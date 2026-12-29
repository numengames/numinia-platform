-- The house's words over a community of the register, while it has no titular:
-- its name, its summary or both. NULL leaves the register's own. `edited_by`
-- takes both shapes of a person number, as 0046 does.

CREATE TABLE community_fields (
  community_id TEXT NOT NULL PRIMARY KEY CHECK (
    length(community_id) BETWEEN 1 AND 63
    AND length(trim(community_id, 'abcdefghijklmnopqrstuvwxyz0123456789-')) = 0
    AND substr(community_id, 1, 1) <> '-' AND substr(community_id, -1, 1) <> '-'
    AND instr(community_id, '--') = 0
  ),
  name TEXT CHECK (name IS NULL OR (length(name) BETWEEN 1 AND 80 AND trim(name) = name)),
  summary TEXT CHECK (
    summary IS NULL OR (length(summary) BETWEEN 1 AND 600 AND trim(summary) = summary)
  ),
  edited_by TEXT NOT NULL CHECK (
    (length(edited_by) = 42 AND substr(edited_by, 1, 2) = '0x'
    AND length(trim(substr(edited_by, 3), '0123456789abcdef')) = 0)
    OR (length(edited_by) = 36 AND substr(edited_by, 1, 4) = 'per_' AND length(trim(substr(edited_by, 5), '0123456789abcdef')) = 0)
  ),
  edited_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', edited_at) IS edited_at),
  CHECK (name IS NOT NULL OR summary IS NOT NULL)
) STRICT;

-- An erased person leaves the words and not their number. A trigger of its own, so that
-- `finish_erasure` stays as 0048 wrote it.
CREATE TRIGGER erase_community_fields AFTER DELETE ON personal_erasure_requests
WHEN OLD.alias IS NOT NULL
BEGIN
  UPDATE community_fields SET edited_by = OLD.alias WHERE edited_by = OLD.wallet;
END;
