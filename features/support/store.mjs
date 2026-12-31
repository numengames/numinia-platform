import { strict as assert } from 'node:assert';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';

const storeRoot = new URL('../../apps/store/', import.meta.url);
const preload = new URL('./session-binding.mjs', import.meta.url);

async function freePort() {
  const probe = createServer().listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const { port } = probe.address();
  probe.close();
  await once(probe, 'close');
  return port;
}

/** A denial must test permissions, not an accidentally signed-out actor. */
async function assertRegistered(origin, cookie, who) {
  const response = await fetch(`${origin}/api/auth/sessions`, { headers: { cookie } });
  assert.equal(response.status, 200, `${who}: the store did not recognize the device`);
  const { sessions } = await response.json();
  assert.equal(sessions.length, 1, `${who}: expected one test device`);
  assert.equal(sessions[0].current, true, `${who}: not the current device`);
}

/** Each suite owns a separate fixture desk, registry and signing key. */
export async function startFixtureStore(wallets, worldPassKey) {
  const port = await freePort();
  // The Node adapter uses localhost as the request origin for hosts outside its allowlist.
  const origin = `http://localhost:${port}`;
  const child = fork('dist/server/entry.mjs', {
    cwd: storeRoot,
    execArgv: ['--import', preload.href],
    env: {
      HOST: '127.0.0.1',
      PORT: String(port),
      DATA_SOURCE: 'fixture',
      ADMIN_WALLET_ADDRESSES: wallets.Oracle,
      FIXTURE_WALLETS: JSON.stringify(wallets),
      WORLD_PASS_PRIVATE_KEY: worldPassKey,
      GITHUB_REPO_OWNER: process.env.GITHUB_REPO_OWNER,
      GITHUB_REPO_NAME: process.env.GITHUB_REPO_NAME,
    },
    stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
  });
  const exited = once(child, 'exit');
  async function stop() {
    child.kill();
    await exited;
  }
  try {
    const signal = AbortSignal.timeout(30_000);
    const [cookies] = await Promise.race([
      once(child, 'message', { signal }),
      exited.then(() => assert.fail('The store exited before registering the test devices')),
    ]);
    for (;;) {
      const probe = await fetch(`${origin}/api/auth/session`, { signal }).catch(() => null);
      if (probe) {
        await probe.body?.cancel();
        assert.equal(probe.status, 401, 'A guest must not have a session');
        break;
      }
      signal.throwIfAborted();
      assert.equal(child.exitCode, null, 'The built store exited during startup');
      await sleep(100);
    }
    for (const who of Object.keys(wallets)) await assertRegistered(origin, cookies[who], who);
    function cookieOf(who) {
      assert.ok(Object.hasOwn(cookies, who), `Unknown actor: ${who}`);
      return cookies[who];
    }
    return { origin, cookieOf, stop, ids: new Map() };
  } catch (error) {
    await stop();
    throw error;
  }
}
