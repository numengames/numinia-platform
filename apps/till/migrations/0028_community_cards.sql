-- A community's card, kept in the till (house community cards, 2026-12-01).
-- In production the house (an Oracle) creates and edits communities from
-- numinia.com itself, and the cards show at once, without waiting for a new
-- build. The register (the store's `content/communities/*.md`) stays the
-- base: a card here overrides a register community field by field, or adds a
-- community the register does not have. The house alone writes it.
--
-- `community_id` is the register's id — not a foreign key, since the
-- register is not in the till. One row per community: saving again simply
-- replaces it (no log; a card is not money and not an organization's
-- custody, as with 0017's `world_names`). `kind_*` and `summary_*` are the
-- two locales' words; `places` is a JSON array of 1 to 8 place ids and
-- `links` a JSON array of 0 to 8 `{ label, href }` (the shape of each item
-- is read by the Worker, as untrusted input, before it is written).

CREATE TABLE community_cards (
  community_id TEXT NOT NULL PRIMARY KEY CHECK (
    length(community_id) BETWEEN 1 AND 63
    AND length(trim(community_id, 'abcdefghijklmnopqrstuvwxyz0123456789-')) = 0
    AND substr(community_id, 1, 1) <> '-' AND substr(community_id, -1, 1) <> '-'
    AND instr(community_id, '--') = 0
  ),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 80 AND trim(name) = name),
  kind_es TEXT NOT NULL CHECK (length(kind_es) BETWEEN 1 AND 120 AND trim(kind_es) = kind_es),
  kind_en TEXT NOT NULL CHECK (length(kind_en) BETWEEN 1 AND 120 AND trim(kind_en) = kind_en),
  summary_es TEXT NOT NULL CHECK (
    length(summary_es) BETWEEN 1 AND 1200 AND trim(summary_es) = summary_es
  ),
  summary_en TEXT NOT NULL CHECK (
    length(summary_en) BETWEEN 1 AND 1200 AND trim(summary_en) = summary_en
  ),
  places TEXT NOT NULL CHECK (
    json_valid(places) AND json_type(places) = 'array'
    AND json_array_length(places) BETWEEN 1 AND 8
  ),
  links TEXT NOT NULL CHECK (
    json_valid(links) AND json_type(links) = 'array' AND json_array_length(links) <= 8
  ),
  published INTEGER NOT NULL CHECK (published IN (0, 1)),
  edited_by TEXT NOT NULL CHECK (
    length(edited_by) = 42 AND substr(edited_by, 1, 2) = '0x'
    AND length(trim(substr(edited_by, 3), '0123456789abcdef')) = 0
  ),
  edited_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', edited_at) IS edited_at)
) STRICT;
