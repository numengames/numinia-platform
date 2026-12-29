import { describe, expect, it, vi } from 'vitest';
import {
  leftOf,
  readMachines,
  readMinds,
  readServices,
  shapeCable,
  shapeLoad,
  shapeMinds,
} from '../lab-machines';

const LAB = 'http://127.0.0.1:4330';
const NOW = Date.parse('2026-12-24T08:00:00Z');
const load = {
  cuando: '2026-12-24T07:59:30Z',
  maquina: 'private-name',
  cpu: { pct: 31.6 },
  ram: { total_gb: 30, disponible_gb: 15 },
  gpu: [{ uso_pct: 6, nombre: 'card' }],
  duenos: [
    { tipo: 'chat', quien: 'chat: a private title', hilos: 0.4, ram_gb: 1 },
    { tipo: 'chat', hilos: 0.2, ram_gb: 1 },
    { tipo: 'pablo', hilos: 2, ram_gb: 3 },
    { tipo: 'new', hilos: 0.01 },
    { tipo: 'corto', ram_gb: 0.1 },
  ],
};
const seconds = NOW / 1000;
const meter = {
  medidor: {
    economia: {
      usd: 12,
      canales: [
        {
          id: 'anthropic',
          llamadas: 7,
          salida: 900,
          estimado_usd: 3,
          modelos: [
            { nombre: 'small', llamadas: 2, salida: 100 },
            { nombre: 'big', llamadas: 5, salida: 800 },
            { llamadas: 1 },
            { nombre: 'quiet' },
          ],
        },
        { id: 'late', llamadas: 1 },
        { id: 'never', llamadas: null },
      ],
    },
    providers: [
      {
        id: 'anthropic',
        name: 'Anthropic',
        status: 'ok',
        utc: seconds - 10,
        windows: [
          { label: 'Current session', used_percent: 20, resets_at: '2026-12-24T12:00:00Z' },
          {
            label: 'Current week',
            remaining_percent: 53,
            reference_percent: 61.2,
            points_next_24h: 15.4,
          },
          { label: 'Else', used_percent: null },
        ],
      },
      { id: 'late', name: 'Late', status: 'ok', utc: seconds - 5000, windows: [{}] },
      { id: 'never', status: 'ok' },
      { id: 'stale', status: 'stale', utc: seconds },
      { id: 'wait', status: 'loading' },
      { id: 'off', status: 'error' },
      { id: '../x', status: 'ok' },
      { name: 'No id' },
    ],
  },
};
const page = (data: unknown): string =>
  `<p>before</p><script type="application/json" id="libro-meta">${JSON.stringify(data)}</script><p>after</p>`;

/** A body that arrives in pieces, so the tag is cut in two. */
function inPieces(text: string, size: number): Response {
  const bytes = new TextEncoder().encode(text);
  let at = 0;
  return new Response(
    new ReadableStream<Uint8Array>({
      pull(controller) {
        if (at >= bytes.length) return controller.close();
        controller.enqueue(bytes.slice(at, at + size));
        at += size;
      },
      cancel: () => Promise.reject(new Error('gone')),
    }),
  );
}

describe('services', () => {
  it('asks a closed list of ports on the configured machine', async () => {
    const ask = vi.fn(async (url: string) => {
      if (url.includes(':8880')) throw new Error('refused');
      return url.includes(':3300') ? inPieces('x', 1) : new Response(null, { status: 503 });
    });
    const services = await readServices(LAB, ask);
    expect(ask.mock.calls.map(([url]) => url)).toEqual([
      'http://127.0.0.1:4320/',
      'http://127.0.0.1:4330/',
      'http://127.0.0.1:8880/',
      'http://127.0.0.1:4332/',
      'http://127.0.0.1:3300/',
    ]);
    expect(services.filter((service) => !service.up).map(({ id }) => id)).toEqual(['range']);
    expect(services[2]).toEqual({
      id: 'range',
      port: '8880',
      up: false,
      href: 'http://127.0.0.1:8880/',
    });
  });

  it('never sends a network address to the browser', async () => {
    const ask = async (): Promise<Response> => new Response('');
    const hrefs = async (origin: string): Promise<(string | null)[]> =>
      (await readServices(origin, ask)).map(({ href }) => href);
    expect(new Set(await hrefs('http://203.0.113.7:4330'))).toEqual(new Set([null]));
    expect(new Set(await hrefs('http://[2001:db8::1]:4330'))).toEqual(new Set([null]));
    expect(await hrefs('http://[::1]:4330')).toContain('http://[::1]:8880/');
    expect(await hrefs('https://lab.numinia.test')).toContain('https://lab.numinia.test/');
  });
});

describe('load', () => {
  it('gives percentages, ceilings and kinds, and no name of a process', () => {
    const shaped = shapeLoad(load, { cpu_max_pct: 80, gpu_max_pct: 75 }, NOW);
    expect(shaped).toMatchObject({
      stale: false,
      cpu: 32,
      memory: 50,
      graphics: 6,
      cpuCap: 80,
      graphicsCap: 75,
    });
    expect(shaped?.spenders.map(({ kind }) => kind)).toEqual(['apps', 'chat']);
    expect(shaped?.spenders[1]).toMatchObject({ memoryGb: 2 });
    expect(JSON.stringify(shaped)).not.toContain('private');
  });

  it('says what it cannot read, and when a reading is old', () => {
    expect(shapeLoad(undefined, undefined, NOW)).toBeNull();
    expect(shapeLoad({ cuando: 'yesterday' }, undefined, NOW)).toBeNull();
    expect(shapeLoad({ cuando: '2026-12-24T07:00:00Z' }, undefined, NOW)).toEqual({
      at: Date.parse('2026-12-24T07:00:00Z'),
      stale: true,
      cpu: null,
      memory: null,
      graphics: null,
      cpuCap: null,
      graphicsCap: null,
      spenders: [],
    });
  });
});

describe('minds', () => {
  it('keeps what is left, and drops readings that are old', () => {
    const minds = shapeMinds(meter, NOW) ?? [];
    expect(minds.map(({ id, state }) => [id, state])).toEqual([
      ['anthropic', 'read'],
      ['late', 'old'],
      ['never', 'old'],
      ['stale', 'old'],
      ['wait', 'reading'],
      ['off', 'unread'],
    ]);
    expect(minds[0]?.windows.map(({ span, left }) => [span, left])).toEqual([
      ['session', 80],
      ['week', 53],
      ['other', null],
    ]);
    expect(minds.map(leftOf)).toEqual([53, null, null, null, null, null]);
    expect(leftOf({ ...minds[0]!, windows: [{ span: 'session', left: 9, renews: null }] })).toBe(9);
    expect(JSON.stringify(minds)).not.toContain('usd');
  });

  it('tells the pace of the week and what each has worked today', () => {
    const [claude, late, never] = shapeMinds(meter, NOW) ?? [];
    expect(claude?.windows[1]).toMatchObject({ expected: 61, perDay: 15.4 });
    expect(claude?.today).toEqual({
      calls: 7,
      written: 900,
      models: [
        { name: 'big', calls: 5, written: 800 },
        { name: 'small', calls: 2, written: 100 },
        { name: 'quiet', calls: 0, written: 0 },
      ],
    });
    expect(late?.today).toEqual({ calls: 1, written: 0, models: [] });
    expect(never?.today).toBeNull();
  });

  it('is null without a meter', () => {
    expect(shapeMinds({}, NOW)).toBeNull();
  });
});

it('tells «nobody has looked» from «nothing there»', () => {
  expect(shapeCable(undefined)).toBeNull();
  expect(shapeCable({ cable: [] })).toBe('not-looked');
  expect(shapeCable({ cable: [], sesion: 'x' })).toBe(0);
  expect(shapeCable({ cable: [{}] })).toBe(1);
});

describe('everything at once', () => {
  const answers =
    (meterPage: () => Response) =>
    async (url: string): Promise<Response> => {
      if (url.endsWith('ahora.json')) return Response.json(load);
      if (url.endsWith('norma.json')) return new Response('', { status: 404 });
      if (url.endsWith('estado')) return Response.json({ cable: [] });
      if (url.endsWith('libro-misiones-v8.html')) return meterPage();
      return new Response('');
    };

  it('reads the meter out of a page that arrives in pieces', async () => {
    const all = await readMachines(
      LAB,
      answers(() => inPieces(page(meter), 7)),
      NOW,
    );
    expect(all.minds).toHaveLength(6);
    const alone = await readMinds(
      LAB,
      answers(() => inPieces(page(meter), 7)),
      NOW,
    );
    expect(alone).toEqual(all.minds);
    expect(all.load?.cpuCap).toBeNull();
    expect(all.cable).toBe('not-looked');
  });

  it('leaves the minds unread when the page has no meter, is broken or fails', async () => {
    const minds = async (meterPage: () => Response): Promise<unknown> =>
      (await readMachines(LAB, answers(meterPage), NOW)).minds;
    expect(await minds(() => inPieces('<p>nothing</p>', 5))).toBeNull();
    expect(await minds(() => new Response(page('x').replace('"x"', '{')))).toBeNull();
    expect(await minds(() => new Response('', { status: 500 }))).toBeNull();
    expect(await minds(() => new Response(null))).toBeNull();
  });

  it('survives a workshop that does not answer', async () => {
    const all = await readMachines(LAB, () => Promise.reject(new Error('down')), NOW);
    expect(all).toMatchObject({ load: null, minds: null, cable: null });
    expect(all.services.every(({ up }) => !up)).toBe(true);
  });
});
