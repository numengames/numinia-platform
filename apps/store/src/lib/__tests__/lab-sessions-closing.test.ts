import { describe, expect, it, vi } from 'vitest';
import { sessionMedia, sessionVideo, shapeSession } from '../lab-sessions';

const LAB = 'https://lab.numinia.test';
const ID = '2026-12-16-0911-a';
const DIR = `qa-plataforma/${ID}`;

describe('the closing of a test', () => {
  it('takes an old document as closed, with no video and no learnings of its own', () => {
    expect(shapeSession('platform', ID, {}, null)).toMatchObject({
      video: null,
      learnings: null,
      processing: { phase: 'ready', done: 4 },
    });
  });

  it('reads progress, video, load times and learnings', () => {
    const session = shapeSession(
      'platform',
      ID,
      {
        proceso: { estado: 'en_curso', hechos: 9 },
        video: { src: `${DIR}/screen.webm`, desde_s: 2 },
        pantallas: [{ desde_s: 0, foto: `${DIR}/a.jpg`, carga_ms: 800 }],
        aprendizajes: [{ s: 4, titulo: 'T', pantalla: 'W', comprobar: 'C' }, { s: 1 }],
      },
      null,
    );
    expect(session.processing).toEqual({ phase: 'processing', done: 4 });
    expect(session.video).toEqual({ file: `${DIR}/screen.webm`, from: 2 });
    expect(session.screens[0]?.load).toBe(800);
    expect(session.learnings).toEqual([{ at: 4, text: 'T', where: 'W', check: 'C' }]);
  });

  it('keeps a failure and refuses a video outside the session', () => {
    const session = shapeSession(
      'platform',
      ID,
      { proceso: { estado: 'error' }, video: { src: 'elsewhere/x.webm' } },
      null,
    );
    expect(session.processing).toEqual({ phase: 'failed', done: 0 });
    expect(session.video).toBeNull();
  });

  it.each([
    ['v.webm', 'video/webm'],
    ['v.mp4', 'video/mp4'],
  ])('serves %s with its type', async (name, type) => {
    const files: Record<string, unknown> = {
      'tabs/qa-plataforma/sesiones/': `<a href="${ID}.json">x</a>`,
      [`tabs/qa-plataforma/sesiones/${ID}.json`]: { video: { src: `${DIR}/${name}` } },
      'qa/api/misiones': { enlaces: [] },
      [`${DIR}/${name}`]: 'film',
    };
    const fetchImpl = vi.fn(async (input: string) => {
      const file = files[input.slice(LAB.length + 1)];
      return new Response(typeof file === 'string' ? file : JSON.stringify(file));
    });
    const media = await sessionMedia(LAB, `platform/${ID}`, 'video', fetchImpl);
    expect(media?.type).toBe(type);
  });

  it('keeps the periodic pictures out of the route', () => {
    const session = shapeSession(
      'platform',
      ID,
      {
        pantallas: [{ desde_s: 9, ruta: '/b', foto: `${DIR}/p.jpg` }],
        capturas: [{ desde_s: 5, titulo: 'home', foto: `${DIR}/t.jpg` }],
      },
      null,
    );
    expect(session.screens.map((one) => [one.at, one.periodic ?? false])).toEqual([
      [5, true],
      [9, false],
    ]);
  });

  it('passes the range on and hands the film over as it arrives', async () => {
    const film = (answer: () => Response) =>
      vi.fn(async (input: string, _init?: RequestInit) => {
        const path = input.slice(LAB.length + 1);
        if (path === 'tabs/qa-plataforma/sesiones/')
          return new Response(`<a href="${ID}.json">x</a>`);
        if (path.endsWith('.json'))
          return new Response(JSON.stringify({ video: { src: `${DIR}/v.webm` } }));
        return answer();
      });
    const fetchImpl = film(
      () => new Response('il', { status: 206, headers: { 'content-range': 'bytes 1-2/4' } }),
    );
    const part = await sessionVideo(LAB, `platform/${ID}`, 'bytes=1-2', fetchImpl);
    expect(part?.status).toBe(206);
    expect(part?.headers.get('content-range')).toBe('bytes 1-2/4');
    expect(await part?.text()).toBe('il');
    expect(fetchImpl.mock.calls.at(-1)?.[1]?.headers).toEqual({ range: 'bytes=1-2' });
    const whole = film(() => new Response('film'));
    expect((await sessionVideo(LAB, `platform/${ID}`, null, whole))?.status).toBe(200);
    const gone = film(() => new Response('', { status: 404 }));
    expect(await sessionVideo(LAB, `platform/${ID}`, null, gone)).toBeNull();
    const down = film(() => {
      throw new Error('down');
    });
    expect(await sessionVideo(LAB, `platform/${ID}`, null, down)).toBeNull();
    expect(await sessionVideo(LAB, 'platform/none', null, whole)).toBeNull();

    // A workshop that never starts answering is given up on.
    vi.useFakeTimers();
    const mute = film(() => new Response(''));
    const inner = mute.getMockImplementation()!;
    mute.mockImplementation(async (input, init) =>
      input.endsWith('.webm')
        ? new Promise<Response>((_, reject) => {
            init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
          })
        : inner(input, init),
    );
    const late = sessionVideo(LAB, `platform/${ID}`, null, mute);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(await late).toBeNull();
    vi.useRealTimers();
  });
});
