/** The vendored bridge, its card, VENDOR.md and the relay's tool list must agree. No network, no engine. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { HOUSE_LIBRARY } from '../src/biblioteca';
import { NOT_OFFERED, bodyTools } from '../src/herramientas-cuerpo';

const read = (name: string): string =>
  readFileSync(new URL(`../vendor/${name}`, import.meta.url).pathname, 'utf8');

const END = '// ---- end of vendor header ----\n';

describe('the vendored bridge', () => {
  const file = read('puente-mundo.mjs');
  const cut = file.indexOf(END) + END.length;
  const header = file.slice(0, cut);
  const upstream = file.slice(cut);
  const card = JSON.parse(read('puente-mundo.json')) as {
    motor: string;
    bytes: number;
    sha256: string;
    herramientas: string[];
  };
  const doc = read('VENDOR.md');

  it('has the bytes, hash and version of its card, its header and VENDOR.md', () => {
    const sha = createHash('sha256').update(upstream).digest('hex');
    expect(sha).toBe(card.sha256);
    expect(Buffer.byteLength(upstream)).toBe(card.bytes);
    for (const text of [header, doc]) {
      expect(text).toContain(card.sha256);
      expect(text).toContain(`engine ${card.motor}`);
    }
    expect(upstream.startsWith(`// numinia-engine ${card.motor} `)).toBe(true);
    const commit = /commit ([0-9a-f]{40})/.exec(header)?.[1] ?? 'none';
    expect(doc).toContain(commit);
  });

  it('is listed by the relay tool for tool, but what NOT_OFFERED names', () => {
    const offered = bodyTools('todo')
      .map((tool) => tool.name)
      .filter((name) => name !== 'entrar' && name !== 'salir');
    const expected = card.herramientas.filter((name) => !(name in NOT_OFFERED));
    expect([...offered].sort()).toEqual([...expected].sort());
    expect(HOUSE_LIBRARY.length).toBeGreaterThan(0);
  });
});
