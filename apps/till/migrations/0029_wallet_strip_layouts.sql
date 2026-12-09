-- The strip of each person (2026-12-03): the order of the squares of their
-- communities in numinia.com's strip of places, and the folders they keep
-- some of them in (as a chat app's server folders). It follows the person's
-- account: the same order on any browser or device they sign in from.
--
-- One row per wallet, written only by that wallet (numinia.com's route reads
-- the session and passes its wallet; the Worker re-reads every field).
-- `layout` is a JSON array: each entry an account id (one square) or
-- `{ folder, name, items }` (a folder of squares). The shape of each entry is
-- read by the Worker, as untrusted input, before it is written; here only
-- that it is a JSON array. Saving again replaces the row; no history is
-- kept: an order is not money and not an organization's custody.
--
-- The migrations already on main are applied to the live database and never
-- edited; this one only adds a table. The Worker still running during the
-- deploy never reads it.

CREATE TABLE wallet_strip_layouts (
  wallet TEXT NOT NULL PRIMARY KEY CHECK (
    length(wallet) = 42 AND substr(wallet, 1, 2) = '0x'
    AND length(trim(substr(wallet, 3), '0123456789abcdef')) = 0
  ),
  layout TEXT NOT NULL CHECK (json_valid(layout) AND json_type(layout) = 'array'),
  updated_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', updated_at) IS updated_at)
) STRICT;
