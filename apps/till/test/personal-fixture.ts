import { AccountDesk } from '../src/worker';
import { FakeKv } from './closure-store';
import { migratedTill, seedTeam } from './sqlite-d1';

export const a = `0x${'aa'.repeat(20)}`;
export const b = `0x${'bb'.repeat(20)}`;
export const at = '2020-01-02T03:04:05.000Z';

export function fixture() {
  const { db, sqlite } = migratedTill();
  for (const [wallet, key] of [
    [a, 'a'],
    [b, 'b'],
  ] as const) {
    sqlite.exec(`
      INSERT INTO persons VALUES ('${wallet}', '${at}');
      INSERT INTO person_keys VALUES ('${key.repeat(32)}', '${wallet}', 'wallet', 'secp256k1', '${wallet}', NULL, '${at}', NULL);
      INSERT INTO wallet_profiles VALUES ('${wallet}', 'test-${key}', NULL, '${at}');
      INSERT INTO wallet_sign_ins VALUES ('${wallet}', '${at}', '${at}');
      INSERT INTO wallet_strip_layouts VALUES ('${wallet}', '[]', '${at}');
      INSERT INTO community_follows VALUES ('test-${key}', '${wallet}', '${at}');
      INSERT INTO ritual_rsvps VALUES ('test-${key}', '${wallet}', '${at}');
      INSERT INTO accounts VALUES ('personal-${key}', 'personal', '${at}');
      INSERT INTO account_wallets VALUES ('${wallet}', 'personal-${key}');
      INSERT INTO checkouts VALUES ('cs_test_${key}', 'personal-${key}', '${wallet}', '10', '${at}', 'paid');
      INSERT INTO ledger_lines (id,account_id,kind,amount_cents,vat_cents,at) VALUES ('line-${key}', 'personal-${key}', 'topup', 1000, 0, '${at}');
      INSERT INTO community_requests (id,community_id,wallet,kind,note,created_at) VALUES ('req_${key.repeat(32)}', 'test-${key}', '${wallet}', 'join', 'private-${key}', '${at}');
    `);
    seedTeam(sqlite, `team-${key}`, `test-${key}`, wallet);
    const next = '2020-01-03T03:04:05.000Z';
    const seq = key === 'a' ? 1001 : 1002;
    sqlite.exec(`
      INSERT INTO worlds VALUES ('test-${key}','personal-${key}','2020-01-02');
      INSERT INTO at_zero_periods(account_id,starts_on,started_at) VALUES ('personal-${key}','2020-01-02','${at}');
      INSERT INTO keep_marks VALUES ('test-${key}','personal-${key}','2020-01-03','2020-01-02');
      INSERT INTO close_reports VALUES ('test-${key}','2020-01-02','unmeasured','personal-${key}','2020-01-03');
      INSERT INTO team_agents(account_id,agent_id,name,auth_kind,responsible_wallet,created_by,created_at,updated_at,connected_via) VALUES ('team-${key}','test-${key}','bot','token','${wallet}','${wallet}','${at}','${at}','mcp:test.invalid');
      INSERT INTO community_invitations(id,community_id,community_name,token_hash,email,created_by,created_at,expires_at) VALUES ('inv_${key.repeat(32)}','test-${key}','test','${key.repeat(64)}','contact-${key}@test.invalid','${wallet}','${at}','${next}');
      INSERT INTO community_cards(community_id,name,kind_es,kind_en,summary_es,summary_en,places,links,published,edited_by,edited_at) VALUES ('test-${key}','test','test','test','test','test','[{}]','[]',1,'${wallet}','${at}');
      INSERT INTO community_fields VALUES ('test-${key}','test',NULL,'${wallet}','${at}');
      INSERT INTO community_logos VALUES ('test-${key}','${key.repeat(32)}','image/png',3,'AAAA','${wallet}','${at}');
      INSERT INTO community_terms VALUES ('team-${key}',1,'v1','["test"]','${wallet}','${at}');
      INSERT INTO community_closures(id,community_id,requested_by,requested_at,restore_until) VALUES ('clo_${key.repeat(32)}','test-${key}','${wallet}','${at}','${next}');
      INSERT INTO rituals(id,community_id,title,starts,ends,all_day,mode,where_text,created_by,created_at) VALUES ('rit_${key.repeat(16)}','test-${key}','test','2020-01-02','2020-01-02',1,'online','test','${wallet}','${at}');
      INSERT INTO world_names VALUES ('test-${key}','test','${wallet}','${at}');
      INSERT INTO world_placements(world_id,account_id,placed_by,placed_at) VALUES ('test-${key}','team-${key}','${wallet}','${at}');
      INSERT INTO world_placement_log(world_id,account_id,placed_by,placed_at) VALUES ('test-${key}','team-${key}','${wallet}','${at}');
      INSERT INTO world_privacy_log(world_id,private,changed_by,as_house,changed_at) VALUES ('test-${key}',1,'${wallet}',0,'${at}');
      INSERT INTO organization_settings(account_id,updated_at) VALUES ('team-${key}','${at}');
      INSERT INTO organization_repositories VALUES ('team-${key}','test-${key}','ready',NULL,'${at}');
      INSERT INTO organization_ai_brain(account_id,model,trial_cap_cents,created_at) VALUES ('team-${key}','test',1,'${at}');
      INSERT INTO team_agent_passes VALUES ('team-${key}','test-${key}','test',1);
      INSERT INTO team_agent_roles VALUES ('team-${key}','test-${key}','role_${'2'.repeat(16)}');
      INSERT INTO team_agent_worlds VALUES ('team-${key}','test-${key}','test-${key}');
      INSERT INTO closure_refunds VALUES ('clo_${key.repeat(32)}','line-${key}',NULL,1,'manual','${at}');
      INSERT OR IGNORE INTO stripe_cursor VALUES (1,0);
      INSERT INTO fleet_releases VALUES ('numinia-engine',${seq},'','',0,'0x${key.repeat(130)}','${wallet}','${wallet}','${at}');
      INSERT INTO tariff_versions(id,starts_on,created_at,created_by,sizes,rules) VALUES (${seq},'2099-01-0${seq - 1000}','${at}','${wallet}','{}','{}');
    `);
  }
  return {
    db,
    sqlite,
    desk: new AccountDesk({} as ExecutionContext, { TILL_DB: db, CLOSURES: new FakeKv() }),
  };
}

export type Local = ReturnType<typeof fixture>['sqlite'];
export function transfer(sqlite: Local) {
  sqlite.exec(`INSERT INTO team_members(account_id,wallet,role,added_by,added_at,owner) VALUES ('team-a','${b}','admin','${a}','${at}',1);
    UPDATE team_members SET owner=0 WHERE wallet='${a}';
    INSERT INTO team_log(account_id,at,actor,as_house,act,subject,detail) VALUES ('team-a','${at}','${b}',0,'member-added','${a}','{"address":"${a.toUpperCase()}"}');
    INSERT INTO ledger_lines(id,account_id,kind,amount_cents,vat_cents,at,stripe_payment_id,stripe_invoice_id) VALUES ('extra','personal-a','topup',500,10,'${at}','pay-secret','invoice-secret');
    INSERT INTO ledger_lines(id,account_id,kind,amount_cents,at,lot_line_id,stripe_event_id) VALUES ('refund','personal-a','refund',-200,'${at}','extra','event-secret');
    INSERT INTO ledger_lines(id,account_id,kind,amount_cents,at,"by",reason) VALUES ('operator','personal-b','adjustment',10,'${at}','${a}','private-a');`);
}

/** Rows only a signed-in, once blocked and token-connected person has: with `transfer`, every table holds the person. */
export async function complete({ sqlite, desk }: ReturnType<typeof fixture>) {
  transfer(sqlite);
  const now = Math.floor(Date.now() / 1000);
  for (const [wallet, other, key] of [
    [a, b, 'a'],
    [b, a, 'b'],
  ] as const) {
    await desk.setAccountBlock(wallet, true, other, `block-${key}`);
    await desk.setAccountBlock(wallet, false, other, `unblock-${key}`);
  }
  for (const [wallet, key] of [
    [a, 'a'],
    [b, 'b'],
  ] as const) {
    await desk.sessionEpoch(wallet, true);
    await desk.openDeviceSession(wallet, `Phone ${key}`, now, now + 60);
    sqlite.exec(`
      UPDATE team_agents SET name='robot-${key}',created_by='${key === 'a' ? b : a}' WHERE agent_id='test-${key}';
      UPDATE community_requests SET state='accepted',decided_by='${key === 'a' ? b : a}',decided_at='${at}' WHERE wallet='${wallet}';
      INSERT INTO team_log(account_id,at,actor,as_house,act,subject,detail) VALUES
        ('team-${key}','${at}','0x${'cc'.repeat(20)}',1,'agent-state','test-${key}','{"name":"robot-${key}"}');
      INSERT INTO community_invitations(id,community_id,community_name,token_hash,email,created_by,created_at,expires_at,accepted_by,accepted_at)
        VALUES ('inv_${(key === 'a' ? 'c' : 'd').repeat(32)}','test-${key}','test','${(key === 'a' ? 'e' : 'f').repeat(64)}','own-${key}@test.invalid',
          '0x${'cc'.repeat(20)}','${at}','2020-01-03T03:04:05.000Z','${wallet}','${at}');
    `);
  }
}
