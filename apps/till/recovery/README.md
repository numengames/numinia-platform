# Offline till recovery

Use a trusted workstation with Python 3.14, `cryptography` (tested with 50.0.2), local storage supporting hard links and a private, empty recovery directory on encrypted storage. Allow RAM for several copies of the database. Only use trusted local SQLite sources and authenticated archives. This is not a remote client.

From this directory, run `node drill.mjs` with Node 24 and `python3` on PATH for a disposable rehearsal. It creates its own random test keys. No key file is required.

## Operating steps

1. Have the authorized key custodian inject `TILL_BACKUP_KEY` (32 independent random bytes encoded as 64 hex digits) into the process environment. Never pass it on the command line, log it or store it with the archive. Keep a recoverable, versioned key separately; losing it prevents restoration. Disable shell tracing.
2. Use the original local database path, not a file copied without its journal. Take a consistent read transaction. Run the following in a restricted shell, stopping on any failure:

```sh
set -eu
umask 077
archive=$(python3 -B backup.py "$SOURCE_SQLITE" "$PRIVATE_DIRECTORY")
python3 -B restore.py "$archive"
```

3. Retain the UTC-named `.sql.enc` and matching `.sha256` together only after verification. Record the checksum, key reference, source and capture time independently to detect rollback or substitution. Copy the pair to separate protected storage under the approved retention policy and rehearse periodically. A missing sidecar or nonzero exit means no usable backup; preserve the previous verified pair.
4. Check the expected snapshot against that record. To recover to a **new** file in an isolated directory without stale journals, run:

```sh
python3 -B restore.py "$archive" "$NEW_SQLITE"
unset TILL_BACKUP_KEY
```

The SHA-256 sidecar detects accidental changes; AES-256-GCM authenticates the encrypted manifest and SQL before any staging. The in-memory replay checks integrity, foreign keys, schema and sorted per-table row counts and hashes. The staged database must match before a non-replacing hard link exposes it. The restored database is plaintext. Protect and dispose of it accordingly. On error, quarantine the pair and retry a known-good copy with its matching key; do not overwrite the source or edit checksums. Before cutover, reconcile balances, pending refunds and subsequent activity with independent records. Keep writers, jobs and outbound effects disabled until approval. No automatic cutover.

## Erasure delivery and recovery prerequisites

Run the matching worker and schema together. An older finalizer cannot supply the delivery fields required by migration 0039. The nightly run (00:30 UTC) finishes every request that waits for nothing and delivers what an earlier night left in the queue; a consumer by hand must keep its work pending until `finishErasure(wallet)` confirms completion. Without `CLOSURES` the door is closed: the site does not offer the deletion, `requestErasure` records and deletes nothing, `finishErasure` refuses before consuming a request, and the nightly run leaves what is waiting as it is, without failing. A SQL failure, including the last-owner guard, rolls back the erasure and queues nothing.

After SQL commits, `erasure_outbox` contains just the wallet digest and original UTC cutoff until the journal confirms them. Treat both as sensitive. On write failure, lost response, delayed visibility, unreadable page or failed acknowledgement, retry the same work with the same verified wallet; **do not request erasure again**. A retry can confirm an existing record. Otherwise it delivers the same cutoff, never the retry time. Delivery may be attempted more than once. Two distinct erasures cannot overwrite each other; replay accepts the previous single-subject key too and uses the latest confirmed cutoff. If another request is waiting, finishing the earlier delivery alone returns `ok: false`; process the outstanding request separately.

Before freezing the authoritative head, drain deliveries and require `SELECT count(*) FROM erasure_outbox` to return zero. Preserve independent evidence of journal coverage through that freeze. A readable or empty listing cannot establish currency. A restored outbox is **not** a substitute for the live journal. If the head is lost before publication, a previous backup cannot reconstruct the missing operation. If coverage, clock order or either independent source is uncertain, **stay isolated**. Do not edit the queue or synthesize missing records.

Replay checks the inclusive cutoff on personal books, pending requests, dated profile, layout, sign-in, follow, attendance and session rows even without a book. A sign-in row spanning the cutoff has only two instants: the later one is the sole surviving observation. Devices have second precision; generations predating 0039 have no issuance time and are invalidated conservatively. Always reconcile the access epoch independently. Mixed relationships that stop guarded redaction require investigation in isolation, not an ownership transfer or a bypass. Check both raw rows and export for the erased identity, unrelated identities and any subsequent registration.

## Cut-over order after a restore (what a restore must not bring back)

Keep public traffic, writers, jobs and outbound effects off throughout. Stop and drain **both challenge issuance and acceptance** on all instances before taking the final record. Disable old instances; the till cannot stop a site from issuing challenges. Synchronize clocks. Never serve a restored file with its old epoch.

1. **Freeze the authoritative head.** With Node 24, run `node access.mjs inspect "$FROZEN_LIVE_SQLITE"` against the known-current, trusted till after the last decision. Independently retain the exact `epoch:count:sha256` output (`EXPECTED`), installation identity, cut time and proof of currency. Preserve a consistent independent SQLite snapshot of that head (`CURRENT_SQLITE`), including all `account_blocks` rows, **both** outcomes and erased wallets. Keep it private: reasons may contain personal data. This can also be a previously secured final snapshot with independently verified coverage through the freeze. This is not a continuous replica. A digest checks equality, not provenance or freshness. Never generate the expected value from the candidate during recovery. No proven complete head, even for an allegedly empty register: **stop, do not reopen**.
2. **Restore** the older backup to `NEW_SQLITE` in isolation and apply missing migrations through 0042. Check the recorded epoch against the last external `RESTORE_EPOCH`; set `NEXT` to that value plus one, never the older backup's epoch plus one. Set the till's external `RESTORE_EPOCH` to `NEXT` before serving the copy. Never lower or reuse it; stop on overflow (maximum 2147483647). Earlier sessions and agent tokens are invalid. The new epoch alone does **not** authorize sign-in. Only a genuinely new installation starts immediately at epoch zero.
3. **Reconcile access offline** (from this directory; no bindings, keys or network needed):

```sh
set -eu
node access.mjs apply "$CURRENT_SQLITE" "$NEW_SQLITE" "$NEXT" "$EXPECTED"
node access.mjs apply "$CURRENT_SQLITE" "$NEW_SQLITE" "$NEXT" "$EXPECTED"
```

Expect `applied=1`, then `applied=0` with the **same** `opens_at` (Unix seconds). Check `node access.mjs inspect "$NEW_SQLITE"`: epoch `NEXT`, count and digest matching `EXPECTED`. The transaction replaces decisions, clears both kinds of session and records the gate together. Wallet revisions order decisions even within one second. A missing wallet, older revision, contradictory tie, failed check or write is a stop, never an invitation to edit the marker. Never use a copy of the old backup as the independent head. The access procedure does not read or enable KV.

4. **Mandatory quarantine:** keep issuance **and** acceptance off for at least **five minutes plus one minute of margin** from reconciliation and the last possible issuance, whichever is later. Wait until `opens_at` as well. If a node was still issuing, drain it and restart the full wait. Stop if clock uncertainty is not bounded by the margin. Lost challenge consumptions are not reconstructed: all old challenges must expire. The till refuses consumption and session issuance until the gate opens and rejects earlier issuance times afterwards. Use only newly issued challenges.
5. **Replay other closures** separately before public traffic. Where the existing closure log is used, an isolated authorized Oracle session calls `AccountDesk.reapplyClosures(wallet, true)` (only the house may). It answers `{ ok: true, read, applied }`. A refusal `no closure log is configured` means the `CLOSURES` binding is missing: stop that procedure, the epoch and access reconciliation do not close members, erasures or invitations. Run it a second time: `applied` must be `0`.
6. **Check** the configured `restoreEpoch` in local `/health` (not proof of reconciliation), the last block and unblock, failed old sessions and successful fresh sign-in for an allowed wallet. Verify the separate closure checks: an erased wallet has no account; a revoked token is not found by `agentByToken`; a removed member is not in `team_members`; no withdrawn invitation is open. Only after all checks and approval enable traffic, writers, jobs and outbound effects.

What the log keeps: one record per closure, with no personal data in the clear (wallets as SHA-256), no token and no token hash. What it cannot do: an invitation accepted after the copy is closed again as withdrawn, but the ownership it granted is **not** re-granted (the house invites again); without the log, the epoch and offline access recovery protect sign-in but do not recover those separate closures. The log's namespace is created by hand in the Cloudflare panel (deployment step, see `wrangler.jsonc`); back it up with the database, but never restore it from the same old copy: it must always be the live one.

## Hosted boundary — reference only, NOT executed

The hosted source would require a separately authorized export from `apps/till`: `wrangler d1 export TILL_DB --remote --output=<protected-export.sql>`. Import would require `wrangler d1 execute <new-isolated-database> --remote --file=<reviewed-import.sql>`. These are **not** steps in the local scripts. The export is plaintext SQL, not the SQLite file expected by `backup.py`; first validate conversion in isolation and reconcile the hosted schema and metadata. Never pass ciphertext or a SQLite binary to `--file`. A compatible SQL re-export, remote limits, migration metadata, permissions, retention, scheduled runs, key custody and service cutover remain untested.
