/** Node preload for the loopback store only. No test login endpoint or shared state. */
import { strict as assert } from 'node:assert';
import { randomBytes } from 'node:crypto';
import { registerHooks } from 'node:module';
import { createSessionToken } from '@numinia/auth';
import { LEGAL_CORPUS_VERSION } from '../../apps/store/src/lib/legal.ts';

assert.ok(
  process.send && process.env.HOST === '127.0.0.1' && process.env.DATA_SOURCE === 'fixture',
);

const source = new URL('../../apps/store/src/lib/auth/registry.ts', import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    // Let the built middleware load this fixture through its usual binding adapter.
    if (specifier === 'cloudflare:workers') return { url: import.meta.url, shortCircuit: true };
    // Node's native TypeScript loader needs an explicit extension for this import.
    if (context.parentURL === source.href && /^\.\.\/(runtime-env|telemetry)$/.test(specifier)) {
      return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});

const { memoryRegistry, SESSION_TTL_SECONDS } = await import(source);
export const env = {
  ...process.env,
  AUTH_SESSION_SECRET: randomBytes(32).toString('hex'),
  THIRDWEB_SECRET_KEY: randomBytes(32).toString('hex'),
  TILL_ACCOUNTS: memoryRegistry(),
};

const cookies = {};
const iat = Math.floor(Date.now() / 1000);
const exp = iat + SESSION_TTL_SECONDS;
for (const [who, sub] of Object.entries(JSON.parse(process.env.FIXTURE_WALLETS))) {
  const rank = sub === env.ADMIN_WALLET_ADDRESSES ? 'oracle' : 'nomad';
  const sid = await env.TILL_ACCOUNTS.openDeviceSession(sub.toLowerCase(), 'Gherkin', iat, exp);
  assert.ok(sid, `${who}: registration refused`);
  const token = await createSessionToken(
    { sub, rank, sid, iat, exp, terms: LEGAL_CORPUS_VERSION },
    env.AUTH_SESSION_SECRET,
  );
  cookies[who] = `numinia_session=${token}`;
}
process.send(cookies);
