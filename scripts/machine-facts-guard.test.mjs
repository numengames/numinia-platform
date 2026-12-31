import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const guard = fileURLToPath(new URL('./machine-facts-guard.mjs', import.meta.url));
const { FLEET_MACHINES, SERVER_FACTS } = await import(
  new URL('../apps/store/src/lib/machines-private.ts', import.meta.url).href
);
const facts = Object.values(SERVER_FACTS)[0];

function run(content) {
  const dir = mkdtempSync(join(tmpdir(), 'machine-facts-'));
  try {
    mkdirSync(join(dir, '_astro'));
    writeFileSync(join(dir, '_astro', 'room.js'), content);
    return spawnSync(process.execPath, [guard, dir], { encoding: 'utf8' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('a clean build passes, other people’s prices included', () => {
  assert.equal(run('const market={eurMonth:4.47},ratio=3.81;').status, 0);
});

for (const [what, value] of [
  ['a host name', FLEET_MACHINES[0].host],
  ['the provider', facts.provider],
  ['the provider’s site', facts.providerUrl],
  ['a cost in the data', `{eurMonth:${facts.eurMonth}}`],
  ['a cost in words', `${facts.eurMonth.toFixed(2).replace('.', ',')} €`],
]) {
  test(`${what} fails the build, naming the file and not the value`, () => {
    const result = run(`const x="${value}";`);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /_astro\/room\.js/);
    assert.ok(!(result.stdout + result.stderr).includes(value));
  });
}

test('nothing built is a failure, not a pass', () => {
  const dir = mkdtempSync(join(tmpdir(), 'machine-facts-'));
  try {
    assert.equal(spawnSync(process.execPath, [guard, dir]).status, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
