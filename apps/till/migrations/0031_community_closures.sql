-- Closing a community (decision D-131, Pablo, 2026-12-09): three phases.
--
--   1. Trash: 30 days, reversible. The closure is a row; nothing is erased,
--      and the account takes no top-ups meanwhile.
--   2. The purge, when the trash runs out (the nightly run does it): the
--      page, the people and the content are erased, and the PAID balance is
--      ordered back — one order per top-up lot, for what is left of it, to
--      whoever paid it (Stripe refunds by payment intent to the card that
--      paid). What the house gave (a positive adjustment) is never refunded.
--   3. The books stay locked for the legal term (6 years noted: Código de
--      Comercio art. 30; blocking under LOPDGDD art. 32) and are then
--      destroyed. That last step is manual in this cut: the ledger is
--      append-only by design.
--
-- Every term is a named constant in src/lib/closures.ts (TRASH_DAYS,
-- BOOKS_KEPT_YEARS, REFUND_BUSINESS_DAYS), and every one is a PARAMETER STILL
-- TO BE CONFIRMED with the accountant and the lawyer.
--
-- A community can be closed, restored and closed again, so a closure is a row
-- and the community is not: at most ONE closure of a community is live
-- (restored_at IS NULL), and a purged closure is live for good — final.
-- `account_id` is null for a community that never had a till account.
-- Instants are written as Date#toISOString writes them, checked as in 0001;
-- wallets as in 0003.
--
-- Rows are never deleted. A closure only moves forward: its restoration
-- (before restore_until) or its purge (at or after restore_until) is written
-- once, and nothing else of it changes. A refund order only changes its
-- state. Nothing here calls Stripe: an order stays `due` until a later cut
-- sends it (the minute's poll already books `charge.refunded` as a refund
-- line, so the closure never writes refund lines itself).
--
-- 0001 to 0030 are applied to the live database and never edited.

CREATE TABLE community_closures (
  id TEXT NOT NULL PRIMARY KEY CHECK (
    length(id) = 36 AND substr(id, 1, 4) = 'clo_'
    AND length(trim(substr(id, 5), '0123456789abcdef')) = 0
  ),
  community_id TEXT NOT NULL CHECK (
    length(community_id) BETWEEN 1 AND 63
    AND length(trim(community_id, 'abcdefghijklmnopqrstuvwxyz0123456789-')) = 0
    AND substr(community_id, 1, 1) <> '-'
  ),
  account_id TEXT REFERENCES accounts (id),
  requested_by TEXT NOT NULL CHECK (
    length(requested_by) = 42 AND substr(requested_by, 1, 2) = '0x'
    AND length(trim(substr(requested_by, 3), '0123456789abcdef')) = 0
  ),
  requested_at TEXT NOT NULL CHECK (
    strftime('%Y-%m-%dT%H:%M:%fZ', requested_at) IS requested_at
  ),
  -- requested_at + TRASH_DAYS: the last moment to restore, exclusive.
  restore_until TEXT NOT NULL CHECK (
    strftime('%Y-%m-%dT%H:%M:%fZ', restore_until) IS restore_until
    AND restore_until > requested_at
  ),
  restored_at TEXT CHECK (
    restored_at IS NULL OR (
      strftime('%Y-%m-%dT%H:%M:%fZ', restored_at) IS restored_at
      AND restored_at >= requested_at
    )
  ),
  restored_by TEXT CHECK (
    restored_by IS NULL OR (
      length(restored_by) = 42 AND substr(restored_by, 1, 2) = '0x'
      AND length(trim(substr(restored_by, 3), '0123456789abcdef')) = 0
    )
  ),
  purged_at TEXT CHECK (
    purged_at IS NULL OR (
      strftime('%Y-%m-%dT%H:%M:%fZ', purged_at) IS purged_at
      AND purged_at >= restore_until
    )
  ),
  -- purged_at + BOOKS_KEPT_YEARS: set with the purge, never before it.
  books_locked_until TEXT CHECK (
    books_locked_until IS NULL OR (
      strftime('%Y-%m-%dT%H:%M:%fZ', books_locked_until) IS books_locked_until
      AND books_locked_until > purged_at
    )
  ),
  CHECK ((restored_at IS NULL) = (restored_by IS NULL)),
  CHECK ((purged_at IS NULL) = (books_locked_until IS NULL)),
  -- A community restored in time is never purged.
  CHECK (restored_at IS NULL OR purged_at IS NULL)
) STRICT;

-- One live closure per community: trash, due or purged. A restored one is over.
CREATE UNIQUE INDEX community_closures_one_live ON community_closures (community_id)
  WHERE restored_at IS NULL;
CREATE INDEX community_closures_by_account ON community_closures (account_id)
  WHERE account_id IS NOT NULL;

CREATE TRIGGER community_closures_kept_on_delete BEFORE DELETE ON community_closures
BEGIN
  SELECT RAISE(ABORT, 'a closure is kept');
END;

-- Only forward: restored once, before the trash runs out; or purged once, at
-- or after it; never both, and nothing else of the row changes.
CREATE TRIGGER community_closures_only_forward BEFORE UPDATE ON community_closures
WHEN NEW.id IS NOT OLD.id OR NEW.community_id IS NOT OLD.community_id
  OR NEW.account_id IS NOT OLD.account_id OR NEW.requested_by IS NOT OLD.requested_by
  OR NEW.requested_at IS NOT OLD.requested_at OR NEW.restore_until IS NOT OLD.restore_until
  OR OLD.restored_at IS NOT NULL OR OLD.purged_at IS NOT NULL
  OR (NEW.restored_at IS NOT NULL AND NEW.restored_at >= OLD.restore_until)
BEGIN
  SELECT RAISE(ABORT, 'a closure only moves forward: restored in time, or purged once');
END;

-- The refund orders of the purge: one per top-up lot with a remainder.
-- `due`: to send to Stripe by `stripe_payment_id`; `sent` and `failed`: what
-- the sender will say later; `manual`: the top-up carries no payment intent,
-- so an Oracle pays it back by hand. In this cut only `due` and `manual`
-- are ever written.
CREATE TABLE closure_refunds (
  closure_id TEXT NOT NULL REFERENCES community_closures (id),
  lot_line_id TEXT NOT NULL REFERENCES ledger_lines (id),
  stripe_payment_id TEXT CHECK (stripe_payment_id IS NULL OR stripe_payment_id <> ''),
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  state TEXT NOT NULL CHECK (state IN ('due', 'sent', 'failed', 'manual')),
  created_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', created_at) IS created_at),
  PRIMARY KEY (closure_id, lot_line_id),
  -- Without a payment intent there is nothing to send: only a manual order.
  CHECK (stripe_payment_id IS NOT NULL OR state = 'manual')
) STRICT;

CREATE TRIGGER closure_refunds_kept_on_delete BEFORE DELETE ON closure_refunds
BEGIN
  SELECT RAISE(ABORT, 'a refund order is kept');
END;

CREATE TRIGGER closure_refunds_only_state_changes BEFORE UPDATE ON closure_refunds
WHEN NEW.closure_id IS NOT OLD.closure_id OR NEW.lot_line_id IS NOT OLD.lot_line_id
  OR NEW.stripe_payment_id IS NOT OLD.stripe_payment_id
  OR NEW.amount_cents IS NOT OLD.amount_cents OR NEW.created_at IS NOT OLD.created_at
BEGIN
  SELECT RAISE(ABORT, 'a refund order changes only its state');
END;

-- The purge erases what two triggers kept, for ONE case: an account whose
-- closure is purged (the purge writes `purged_at` first, in the same batch,
-- then deletes). In every other case they stay exactly as they were.
--
--  * 0024: a published version of the terms is kept.
--  * 0004: an organization keeps at least one owner (the backstop of the
--    desk's guarded writes) — the purge removes every member, the last owner
--    too.
DROP TRIGGER community_terms_kept_on_delete;
CREATE TRIGGER community_terms_kept_on_delete BEFORE DELETE ON community_terms
WHEN NOT EXISTS (
  SELECT 1 FROM community_closures
   WHERE account_id = OLD.account_id AND purged_at IS NOT NULL
)
BEGIN
  SELECT RAISE(ABORT, 'a published version of the terms is kept');
END;

DROP TRIGGER team_members_keep_an_owner_on_delete;
CREATE TRIGGER team_members_keep_an_owner_on_delete AFTER DELETE ON team_members
WHEN OLD.owner = 1 AND NOT EXISTS (
  SELECT 1 FROM team_members WHERE account_id = OLD.account_id AND owner = 1
) AND NOT EXISTS (
  SELECT 1 FROM community_closures
   WHERE account_id = OLD.account_id AND purged_at IS NOT NULL
)
BEGIN
  SELECT RAISE(ABORT, 'an organization keeps at least one owner');
END;
