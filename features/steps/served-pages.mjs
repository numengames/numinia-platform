/**
 * `readFile` for the steps that read the built site: the pages rendered on
 * demand (lists, covers, the account, the panel, the house's rooms) leave no
 * file, so for those the built server is asked. One server per run; anything else is read from disk.
 */
import { strict as assert } from 'node:assert';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { readFile as readFromDisk } from 'node:fs/promises';
import { createServer } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const storeRoot = fileURLToPath(new URL('../../apps/store/', import.meta.url));
const storeDist = path.join(storeRoot, 'dist', 'client');
/** Any page's address. One the build left no file for is asked of the server; a 404 there still throws. */
const PAGE = /(?:^|\/)index\.html$/;

let server;
const served = new Map();

async function start() {
  const probe = createServer().listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const { port } = probe.address();
  probe.close();
  await once(probe, 'close');
  const child = spawn(process.execPath, ['dist/server/entry.mjs'], {
    cwd: storeRoot,
    env: { ...process.env, HOST: '127.0.0.1', PORT: String(port), DATA_SOURCE: 'fixture' },
    stdio: 'ignore',
  });
  // Never what keeps the run alive; it goes when the run does.
  child.unref();
  process.once('exit', () => child.kill());
  const origin = `http://127.0.0.1:${port}`;
  const until = Date.now() + 30_000;
  while (
    !(await fetch(`${origin}/robots.txt`).then(
      (answer) => answer.arrayBuffer(),
      () => null,
    ))
  ) {
    assert.ok(Date.now() < until, 'the built store never answered');
    await sleep(200);
  }
  return origin;
}

async function ask(relative) {
  server ??= start();
  const address = `${await server}/${relative.slice(0, -'index.html'.length)}`;
  const answer = await fetch(address, { redirect: 'manual' });
  if (answer.status !== 200) throw new Error(`${address}: ${answer.status}`);
  return answer.text();
}

/** A page's address as typed, query and all: always asked of the built server. */
export async function readAddress(address) {
  server ??= start();
  const answer = await fetch(`${await server}${address}`, { redirect: 'manual' });
  if (answer.status !== 200) throw new Error(`${address}: ${answer.status}`);
  return answer.text();
}

/** Where the built server sends whoever asks for a page's address; fails when it does not send. */
export async function redirectOf(file) {
  const relative = path.relative(storeDist, String(file)).split(path.sep).join('/');
  assert.ok(PAGE.test(relative) && !existsSync(file), `${relative}: a page, not a redirect`);
  server ??= start();
  const address = `${await server}/${relative.slice(0, -'index.html'.length)}`;
  const answer = await fetch(address, { redirect: 'manual' });
  await answer.arrayBuffer();
  assert.ok([301, 302, 307, 308].includes(answer.status), `${address}: ${answer.status}`);
  return answer.headers.get('location');
}

export async function readFile(file, encoding) {
  const relative = path.relative(storeDist, String(file)).split(path.sep).join('/');
  if (!PAGE.test(relative) || existsSync(file)) return readFromDisk(file, encoding);
  if (!served.has(relative)) served.set(relative, ask(relative));
  return served.get(relative);
}
