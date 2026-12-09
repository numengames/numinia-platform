import { describe, expect, it } from 'vitest';
import {
  LAB_TIMEOUT_MS,
  labAnswer,
  labOrigin,
  labView,
  readLab,
  shapeLab,
  silentLab,
  webAddress,
  type LabState,
} from '../lab';

const ORIGIN = 'http://127.0.0.1:4330';

const ESTADO = {
  sesion: 'abc',
  inicio: '2026-12-09T07:00:00Z',
  direccion: 'http://127.0.0.1:8880/',
  mundo: { vivo: true, nombre: 'Campo de pruebas (QA Range)' },
  version: { rama: 'qa/junta-ola', commit: '5d1a8a50', construida: true, trae: [{ texto: 'x' }] },
};

const reply = (body: unknown, init: ResponseInit = {}): Response =>
  new Response(JSON.stringify(body), { status: 200, ...init });

describe('webAddress', () => {
  it('keeps an http(s) address as the URL parser writes it', () => {
    expect(webAddress(' http://127.0.0.1:8880 ')).toBe('http://127.0.0.1:8880/');
    expect(webAddress('https://lab.example/a')).toBe('https://lab.example/a');
  });

  it('refuses everything else, so a link never carries a script or a file', () => {
    expect(webAddress('javascript:alert(1)')).toBeNull();
    expect(webAddress('file:///etc/passwd')).toBeNull();
    expect(webAddress('not an address')).toBeNull();
    expect(webAddress('   ')).toBeNull();
    expect(webAddress(42)).toBeNull();
    expect(webAddress(undefined)).toBeNull();
  });
});

describe('labOrigin', () => {
  it('reduces the configured value to scheme, host and port', () => {
    expect(labOrigin('http://127.0.0.1:4330/')).toBe(ORIGIN);
    expect(labOrigin('https://lab.example/some/path?x=1')).toBe('https://lab.example');
  });

  it('is null when nothing usable is configured', () => {
    expect(labOrigin(undefined)).toBeNull();
    expect(labOrigin('')).toBeNull();
    expect(labOrigin('ftp://lab.example')).toBeNull();
  });
});

describe('silentLab', () => {
  it('names the origin and its door and nothing else', () => {
    expect(silentLab(ORIGIN)).toEqual({
      origin: ORIGIN,
      door: `${ORIGIN}/`,
      reachable: false,
      world: null,
      version: null,
      session: null,
    });
  });
});

describe('shapeLab', () => {
  it('reads the lab’s own document', () => {
    expect(shapeLab(ORIGIN, ESTADO)).toEqual({
      origin: ORIGIN,
      door: `${ORIGIN}/`,
      reachable: true,
      world: {
        alive: true,
        name: 'Campo de pruebas (QA Range)',
        address: 'http://127.0.0.1:8880/',
      },
      version: { branch: 'qa/junta-ola', commit: '5d1a8a50', built: true },
      session: '2026-12-09T07:00:00Z',
    });
  });

  it('has no session start while no session is open', () => {
    expect(shapeLab(ORIGIN, { ...ESTADO, sesion: null, inicio: null }).session).toBeNull();
    // A start without a session is the lab leaving old data behind, not an open session.
    expect(shapeLab(ORIGIN, { ...ESTADO, sesion: null }).session).toBeNull();
    // A session whose start the lab did not write.
    expect(shapeLab(ORIGIN, { ...ESTADO, inicio: 7 }).session).toBeNull();
  });

  it('is tolerant: a missing part is null, a stopped world is not alive', () => {
    expect(shapeLab(ORIGIN, {}).world).toBeNull();
    expect(shapeLab(ORIGIN, {}).version).toBeNull();
    const bare = shapeLab(ORIGIN, { mundo: { vivo: 'yes' }, version: { construida: 'no' } });
    expect(bare.world).toEqual({ alive: false, name: null, address: null });
    expect(bare.version).toEqual({ branch: null, commit: null, built: null });
    expect(bare.reachable).toBe(true);
  });

  it('drops an address that is not a web address', () => {
    const shaped = shapeLab(ORIGIN, { ...ESTADO, direccion: 'javascript:alert(1)' });
    expect(shaped.world?.address).toBeNull();
  });

  it('reads anything that is not an object as an empty document', () => {
    for (const raw of [null, 'text', 3, ['a'], undefined]) {
      expect(shapeLab(ORIGIN, raw)).toMatchObject({ reachable: true, world: null, version: null });
    }
  });
});

describe('readLab', () => {
  it('asks the lab’s state document, with a short timeout and no redirects', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const state = await readLab(ORIGIN, async (url, init) => {
      calls.push({ url, ...(init ? { init } : {}) });
      return reply(ESTADO);
    });
    expect(state.reachable).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe(`${ORIGIN}/qa/api/estado`);
    expect(calls[0]?.init?.redirect).toBe('manual');
    expect(calls[0]?.init?.signal).toBeInstanceOf(AbortSignal);
    expect(LAB_TIMEOUT_MS).toBe(2000);
  });

  it('is silent when the lab answers an error, answers nonsense or cannot be reached', async () => {
    expect(await readLab(ORIGIN, async () => reply({}, { status: 500 }))).toEqual(
      silentLab(ORIGIN),
    );
    expect(await readLab(ORIGIN, async () => new Response('<html>', { status: 200 }))).toEqual(
      silentLab(ORIGIN),
    );
    expect(
      await readLab(ORIGIN, async () => {
        throw new TypeError('fetch failed');
      }),
    ).toEqual(silentLab(ORIGIN));
  });

  it('gives up on a lab that never answers', async () => {
    const never = (_url: string, init?: RequestInit): Promise<Response> =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      });
    expect(await readLab(ORIGIN, never, 20)).toEqual(silentLab(ORIGIN));
  });
});

describe('labAnswer', () => {
  it('is no laboratory when none is configured, and never asks anyone', async () => {
    let asked = false;
    const fetchImpl = async (): Promise<Response> => {
      asked = true;
      return reply(ESTADO);
    };
    expect(await labAnswer(undefined, fetchImpl)).toEqual({ lab: null });
    expect(await labAnswer('not a url', fetchImpl)).toEqual({ lab: null });
    expect(asked).toBe(false);
  });

  it('reads the configured lab', async () => {
    const answer = await labAnswer(`${ORIGIN}/`, async () => reply(ESTADO));
    expect(answer.lab?.reachable).toBe(true);
    expect(answer.lab?.origin).toBe(ORIGIN);
  });
});

describe('labView', () => {
  const lab = (reachable: boolean): LabState => ({ ...silentLab(ORIGIN), reachable });

  it('tells the room’s three states apart', () => {
    expect(labView({ lab: null })).toBe('none');
    expect(labView({ lab: lab(false) })).toBe('down');
    expect(labView({ lab: lab(true) })).toBe('up');
  });
});
