import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { notFoundDelivery } from '../not-found-delivery';

const PREFIXES = ['es', 'pt-br', 'ja', 'ko'];
const made: string[] = [];
afterEach(() => {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function setup(onDemand: boolean, component: string): boolean {
  const route = { component, prerender: true };
  const hook = notFoundDelivery({ onDemand }).hooks['astro:route:setup'];
  void hook?.({ route } as never);
  return route.prerender;
}

function built(): string {
  const out = mkdtempSync(join(tmpdir(), 'not-found-'));
  made.push(out);
  writeFileSync(join(out, '_headers'), '/*\n  X-Test: 1\n');
  for (const prefix of PREFIXES) {
    mkdirSync(join(out, prefix, '404'), { recursive: true });
    writeFileSync(join(out, prefix, '404', 'index.html'), `<html lang="${prefix}">`);
  }
  return out;
}

async function done(onDemand: boolean, out: string): Promise<void> {
  const hook = notFoundDelivery({ onDemand }).hooks['astro:build:done'];
  await hook?.({ dir: pathToFileURL(`${out}/`) } as never);
}

describe('the «not found» page of each language reaches the visitor', () => {
  it('is rendered per request by the Node server, which only reads the root file from disk', () => {
    for (const prefix of PREFIXES)
      expect(setup(true, `src/pages/${prefix}/404.astro`), prefix).toBe(false);
  });

  it('negative: leaves the English page and every other page built ahead', () => {
    expect(setup(true, 'src/pages/404.astro')).toBe(true);
    expect(setup(true, 'src/pages/es/index.astro')).toBe(true);
    expect(setup(true, 'src/pages/es/communities/404.astro')).toBe(true);
    expect(setup(false, 'src/pages/es/404.astro')).toBe(true);
  });

  it('is named 404.html for the edge, which serves the nearest one, and says its language', async () => {
    const out = built();
    await done(false, out);
    const headers = readFileSync(join(out, '_headers'), 'utf8');
    expect(headers.startsWith('/*\n  X-Test: 1\n')).toBe(true);
    for (const prefix of PREFIXES) {
      expect(readFileSync(join(out, prefix, '404.html'), 'utf8')).toBe(`<html lang="${prefix}">`);
      expect(headers).toContain(`\n/${prefix}/*\n  Content-Language: ${prefix}\n`);
    }
  });

  it('gives the objects their own, where the build made one', async () => {
    const out = built();
    mkdirSync(join(out, 'es', 'archive', '404'), { recursive: true });
    writeFileSync(join(out, 'es', 'archive', '404', 'index.html'), 'no such object');
    await done(false, out);
    expect(readFileSync(join(out, 'es', 'archive', '404.html'), 'utf8')).toBe('no such object');
    expect(() => readFileSync(join(out, 'ja', 'archive', '404.html'))).toThrow();
  });

  it('negative: the Node build writes nothing', async () => {
    const out = built();
    await done(true, out);
    expect(readFileSync(join(out, '_headers'), 'utf8')).toBe('/*\n  X-Test: 1\n');
    expect(() => readFileSync(join(out, 'es', '404.html'))).toThrow();
  });
});
