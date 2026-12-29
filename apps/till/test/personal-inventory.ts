/**
 * Every column of the till, and what the export and the erasure do with it.
 * A table or a column missing here fails `personal-inventory.test.ts`: whoever
 * adds one decides its treatment first. The same goes for a store bound to
 * any of the Workers.
 */

export interface PersonalTable {
  /** Column → the key it has in the export (an address becomes a yes/no flag). None: not exported. */
  readonly exported: Readonly<Record<string, string>>;
  /** Column → why the export leaves it out. */
  readonly withheld: Readonly<Record<string, string>>;
  /** `deleted`: the person's rows go. `anonymised`: the row stays without the person. */
  readonly erasure: 'deleted' | 'anonymised';
  /** Why an anonymised row stays. */
  readonly kept?: 'accounting' | 'community' | 'security' | 'house';
}

const same = (...names: string[]) => Object.fromEntries(names.map((name) => [name, name]));
const because = (why: string, ...names: string[]) =>
  Object.fromEntries(names.map((name) => [name, why]));

const IDENTITY = 'the address heads the export';
const COMMON = 'content of the community, not of the person';
const CREDENTIAL = 'credential or its digest';
const PROVIDER = 'payment provider reference';
const OTHERS = 'names or may name another person';
const INTERNAL = 'internal marker';

export const PERSONAL: Readonly<Record<string, PersonalTable>> = {
  persons: {
    exported: same('created_at'),
    withheld: because(IDENTITY, 'number'),
    erasure: 'deleted',
  },
  person_keys: {
    exported: same('id', 'method', 'alg', 'key_id', 'created_at', 'revoked_at'),
    withheld: { ...because(IDENTITY, 'person'), ...because(CREDENTIAL, 'data') },
    erasure: 'deleted',
  },
  wallet_profiles: {
    exported: same('name', 'avatar', 'updated_at'),
    withheld: because(IDENTITY, 'wallet'),
    erasure: 'deleted',
  },
  wallet_sign_ins: {
    exported: same('first_seen_at', 'last_seen_at'),
    withheld: because(IDENTITY, 'wallet'),
    erasure: 'deleted',
  },
  wallet_strip_layouts: {
    exported: same('layout', 'updated_at'),
    withheld: because(IDENTITY, 'wallet'),
    erasure: 'deleted',
  },
  wallet_session_epochs: {
    exported: same('issued_at'),
    withheld: { ...because(IDENTITY, 'wallet'), ...because(CREDENTIAL, 'epoch') },
    erasure: 'deleted',
  },
  device_sessions: {
    exported: same('device', 'issued_at', 'expires_at'),
    withheld: {
      ...because(IDENTITY, 'wallet'),
      ...because(CREDENTIAL, 'id', 'sid_hash'),
      ...because(INTERNAL, 'restore_epoch'),
    },
    erasure: 'deleted',
  },
  account_blocks: {
    exported: {
      blocked: 'blocked',
      changed_at: 'changed_at',
      wallet_hash: 'own',
      actor_hash: 'decided',
    },
    withheld: { ...because(OTHERS, 'reason'), ...because(INTERNAL, 'revision') },
    erasure: 'anonymised',
    kept: 'security',
  },
  ritual_rsvps: {
    exported: same('ritual_id', 'created_at'),
    withheld: because(IDENTITY, 'wallet'),
    erasure: 'deleted',
  },
  community_follows: {
    exported: same('community_id', 'created_at'),
    withheld: because(IDENTITY, 'wallet'),
    erasure: 'deleted',
  },
  community_requests: {
    exported: {
      ...same('id', 'community_id', 'kind', 'note', 'state', 'created_at', 'decided_at'),
      wallet: 'own',
      decided_by: 'decided',
    },
    withheld: {},
    erasure: 'deleted',
  },
  community_invitations: {
    exported: {
      ...same('id', 'community_id', 'email', 'created_at', 'expires_at', 'accepted_at'),
      created_by: 'issued',
      accepted_by: 'accepted',
    },
    withheld: {
      ...because(COMMON, 'community_name', 'account_id', 'revoked_at'),
      ...because(CREDENTIAL, 'token_hash'),
    },
    erasure: 'deleted',
  },
  personal_erasure_requests: {
    exported: same('requested_at'),
    withheld: {
      ...because(IDENTITY, 'wallet'),
      ...because(INTERNAL, 'alias', 'book_id', 'replay_through', 'delivery_hash', 'delivery_at'),
    },
    erasure: 'deleted',
  },
  erasure_outbox: {
    exported: {},
    withheld: because(
      'receipt of an erasure already done, until the log has it',
      'wallet_hash',
      'at',
    ),
    erasure: 'deleted',
  },
  account_wallets: { exported: same('wallet', 'account_id'), withheld: {}, erasure: 'deleted' },
  accounts: {
    exported: same('id', 'kind', 'created_at'),
    withheld: {},
    erasure: 'anonymised',
    kept: 'accounting',
  },
  checkouts: {
    exported: same('account_id', 'amount_key', 'created_at', 'state'),
    withheld: { ...because(IDENTITY, 'wallet'), ...because(PROVIDER, 'id') },
    erasure: 'anonymised',
    kept: 'accounting',
  },
  ledger_lines: {
    exported: same(
      'id',
      'account_id',
      'kind',
      'amount_cents',
      'at',
      'vat_cents',
      'world_id',
      'day',
      'minutes_running',
      'minutes_stopped',
      'size',
      'tariff_version_id',
      'reason',
      'corrects_line_id',
      'lot_line_id',
    ),
    withheld: {
      ...because(PROVIDER, 'stripe_payment_id', 'stripe_invoice_id', 'stripe_event_id'),
      ...because(OTHERS, 'by'),
      ...because(INTERNAL, 'machine'),
    },
    erasure: 'anonymised',
    kept: 'accounting',
  },
  closure_refunds: {
    exported: same('lot_line_id', 'amount_cents', 'state', 'created_at'),
    withheld: { ...because(PROVIDER, 'stripe_payment_id'), ...because(INTERNAL, 'closure_id') },
    erasure: 'anonymised',
    kept: 'accounting',
  },
  worlds: {
    exported: same('id', 'first_seen_on'),
    withheld: because(IDENTITY, 'account_id'),
    erasure: 'anonymised',
    kept: 'accounting',
  },
  at_zero_periods: {
    exported: same('starts_on', 'started_at', 'ends_on', 'ended_by_line_id'),
    withheld: because(IDENTITY, 'account_id'),
    erasure: 'deleted',
  },
  keep_marks: {
    exported: same('world_id', 'delete_on', 'marked_on'),
    withheld: because(IDENTITY, 'account_id'),
    erasure: 'deleted',
  },
  close_reports: {
    exported: same('world_id', 'day', 'reason', 'reported_on'),
    withheld: because(IDENTITY, 'account_id'),
    erasure: 'deleted',
  },
  team_members: {
    exported: same('account_id', 'role', 'added_at', 'owner', 'stand_in'),
    withheld: {
      ...because(IDENTITY, 'wallet'),
      ...because('who added whom is in the log of the community', 'added_by'),
    },
    erasure: 'deleted',
  },
  team_member_roles: {
    exported: same('account_id', 'role_id'),
    withheld: because(IDENTITY, 'wallet'),
    erasure: 'deleted',
  },
  team_agents: {
    exported: {
      ...same(
        'account_id',
        'agent_id',
        'name',
        'auth_kind',
        'token_created_at',
        'enabled',
        'state',
        'created_at',
        'updated_at',
        'connected_via',
        'hears',
        'presence_json',
        'worlds_mode',
      ),
      responsible_wallet: 'responsible',
      created_by: 'creator',
    },
    withheld: {
      ...because(CREDENTIAL, 'public_key', 'token_hash', 'token_prefix'),
      ...because(INTERNAL, 'responsible_house', 'token_epoch'),
    },
    erasure: 'deleted',
  },
  team_agent_passes: {
    exported: same('account_id', 'agent_id', 'aud', 't'),
    withheld: {},
    erasure: 'deleted',
  },
  team_agent_roles: {
    exported: same('account_id', 'agent_id', 'role_id'),
    withheld: {},
    erasure: 'deleted',
  },
  team_agent_worlds: {
    exported: same('account_id', 'agent_id', 'world_id'),
    withheld: {},
    erasure: 'deleted',
  },
  team_profiles: {
    exported: same('account_id', 'created_at'),
    withheld: {
      ...because(COMMON, 'name', 'house_access', 'revision'),
      ...because('every exported row is one the person founded', 'created_by'),
    },
    erasure: 'anonymised',
    kept: 'community',
  },
  team_log: {
    exported: { ...same('seq', 'account_id', 'at', 'act'), actor: 'performed' },
    withheld: { ...because(OTHERS, 'subject', 'detail'), ...because(COMMON, 'as_house') },
    erasure: 'anonymised',
    kept: 'community',
  },
  rituals: {
    exported: same('id', 'community_id', 'created_at'),
    withheld: {
      ...because('every exported row is one the person made', 'created_by'),
      ...because(
        COMMON,
        'title',
        'starts',
        'ends',
        'all_day',
        'mode',
        'where_text',
        'note',
        'world_id',
        'cancelled_at',
      ),
    },
    erasure: 'anonymised',
    kept: 'community',
  },
  community_cards: {
    exported: same('community_id', 'edited_at'),
    withheld: {
      ...because('every exported row is one the person edited', 'edited_by'),
      ...because(
        COMMON,
        'name',
        'kind_es',
        'kind_en',
        'summary_es',
        'summary_en',
        'places',
        'links',
        'published',
        'does_es',
        'does_en',
        'logo',
        'account_id',
        'created_at',
      ),
    },
    erasure: 'anonymised',
    kept: 'community',
  },
  community_fields: {
    exported: same('community_id', 'edited_at'),
    withheld: {
      ...because('every exported row is one the person edited', 'edited_by'),
      ...because(COMMON, 'name', 'summary'),
    },
    erasure: 'anonymised',
    kept: 'community',
  },
  community_logos: {
    exported: same('community_id', 'uploaded_at'),
    withheld: {
      ...because('every exported row is one the person uploaded', 'uploaded_by'),
      ...because(COMMON, 'key', 'content_type', 'size_bytes', 'data'),
    },
    erasure: 'anonymised',
    kept: 'community',
  },
  community_terms: {
    exported: same('account_id', 'seq', 'version', 'published_at'),
    withheld: {
      ...because('every exported row is one the person published', 'published_by'),
      ...because(COMMON, 'points'),
    },
    erasure: 'anonymised',
    kept: 'community',
  },
  community_closures: {
    exported: { ...same('id', 'community_id'), requested_by: 'requested', restored_by: 'restored' },
    withheld: because(
      COMMON,
      'account_id',
      'requested_at',
      'restore_until',
      'restored_at',
      'purged_at',
      'books_locked_until',
    ),
    erasure: 'anonymised',
    kept: 'community',
  },
  world_names: {
    exported: same('world_id', 'renamed_at'),
    withheld: {
      ...because('every exported row is one the person renamed', 'renamed_by'),
      ...because(COMMON, 'name'),
    },
    erasure: 'anonymised',
    kept: 'community',
  },
  world_placements: {
    exported: same('world_id', 'placed_at'),
    withheld: {
      ...because('every exported row is one the person placed', 'placed_by'),
      ...because(COMMON, 'account_id', 'private'),
    },
    erasure: 'anonymised',
    kept: 'community',
  },
  world_placement_log: {
    exported: same('seq', 'world_id', 'placed_at'),
    withheld: {
      ...because('every exported row is one the person placed', 'placed_by'),
      ...because(COMMON, 'account_id', 'from_account_id'),
    },
    erasure: 'anonymised',
    kept: 'community',
  },
  world_privacy_log: {
    exported: same('seq', 'world_id', 'changed_at'),
    withheld: {
      ...because('every exported row is one the person changed', 'changed_by'),
      ...because(COMMON, 'private', 'as_house'),
    },
    erasure: 'anonymised',
    kept: 'community',
  },
  fleet_releases: {
    exported: {
      ...same('engine', 'seq', 'published_at'),
      published_by: 'published',
      signer: 'signed',
    },
    withheld: {
      ...because(CREDENTIAL, 'signature'),
      ...because('public facts of the release', 'image', 'commit_sha', 'issued_at'),
    },
    erasure: 'anonymised',
    kept: 'house',
  },
  tariff_versions: {
    exported: same('id', 'created_at'),
    withheld: {
      ...because('every exported row is one the person published', 'created_by'),
      ...because('public prices of the house', 'starts_on', 'sizes', 'rules', 'basis'),
    },
    erasure: 'anonymised',
    kept: 'accounting',
  },
};

/** Tables that hold nothing about a person, with every column they have. */
export const IMPERSONAL: Readonly<Record<string, readonly string[]>> = {
  access_recovery: ['id', 'epoch', 'opens_at', 'source_digest'],
  login_nonces: ['digest', 'expires_at'],
  organization_ai_brain: [
    'account_id',
    'enabled',
    'model',
    'trial_cap_cents',
    'created_at',
    'spent_cents',
  ],
  organization_repositories: ['account_id', 'name', 'state', 'problem', 'updated_at'],
  organization_settings: ['account_id', 'pieces_off', 'vocabulary', 'updated_at'],
  stripe_cursor: ['id', 'last_created'],
  team_roles: ['account_id', 'id', 'name', 'color', 'position', 'hoist', 'permissions'],
};

/** Every store a Worker is bound to: the till's database is the tables above. */
export const STORES: Readonly<Record<string, string>> = {
  'numinia-till d1 TILL_DB': 'the tables of this inventory',
  'numinia-mcp kv OAUTH_KV':
    'grants by community and AI, never by wallet; the erased AI makes its token worthless, a grant lapses 90 days after consent',
  'numinia-mcp durable CUERPO': 'the live body of a community AI; gone when it leaves the world',
  'numinia-mcp durable PLAZAS': 'seats and body time by community and AI id',
};
