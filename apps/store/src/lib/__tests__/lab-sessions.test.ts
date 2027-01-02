import { describe, expect, it, vi } from 'vitest';
import {
  PAIR_COUNT,
  readLive,
  readPair,
  readSession,
  readSessions,
  sessionEvents,
  sessionMedia,
  shapeLive,
  shapeSession,
} from '../lab-sessions';

const LAB = 'https://lab.numinia.test';
const P = '2026-12-16-0911-a';
const E = '2026-12-12-1249-quest';
const list = (...ids: string[]): string =>
  ids.map((id) => `<li><a href="${id}.json">x</a></li>`).join('');

const platform = {
  inicio: '2026-12-16T09:11:00Z',
  fin: '2026-12-16T09:29:00Z',
  duracion_s: 1080,
  quien: { nombre: 'Ada', tipo: 'persona' },
  navegador: { ua: 'Mozilla/5.0 (X11; Linux x86_64)' },
  hallazgos: [
    { s: 60, texto: 'The menu covers the button', ruta: 'mundos' },
    { s: 10, tipo: 'duda' },
    { s: 200 },
    'nonsense',
  ],
  pantallas: [
    { desde_s: 0, titulo: 'Worlds', foto: `qa-plataforma/${P}/pantallazos/a.jpg` },
    { desde_s: 5, ruta: 'b', foto: `qa-plataforma/${P}/../../secret.jpg` },
    { desde_s: 9, ruta: 'c', foto: `qa-plataforma/${P}/pantallazos/c.png` },
    { desde_s: 12 },
  ],
  probador: [{ s: 4, quien: 'Ada', dice: 'Hello' }, { dice: ' ' }, { dice: 'No time' }],
  voz: { src: `qa-plataforma/${P}/voz.ogg` },
};
const engine = {
  inicio: '2026-12-12T12:49:00Z',
  fin: '2026-12-12T12:50:00Z',
  quien: { nombre: 'Lía', tipo: 'ia' },
  aparato: { tipo: 'gafas VR' },
  pruebas: [
    { nombre: 'Walk', veredicto: 'no_pasa', nota: 'sideways', desde: null },
    { clave: 'map', veredicto: 'en_parte', desde: 20 },
    { nombre: 'Jump', veredicto: 'pasa' },
  ],
  pantallazos: [{ s: 3, src: `qa-motor/${E}/pantallazos/x.jpg` }],
  probador: [
    { t: '2026-12-12T12:49:30Z', dice: 'Here' },
    { t: '2026-12-12T12:48:00Z', dice: 'Before' },
  ],
};
const links = [
  { qa: 'plataforma', sesion: P, seg: 60.5, estado: 'resuelta' },
  { qa: 'plataforma', sesion: P, seg: 10, estado: 'resuelta', validacion: 'validada' },
  { qa: 'motor', sesion: E, seg: 20, estado: 'en_marcha' },
  { qa: 'motor', sesion: E, seg: 45, estado: 'en_marcha', titulo: 'Bring the screen closer' },
  { qa: 'motor', sesion: E, estado: 'resuelta' },
  { qa: 'motor', sesion: P, seg: 1, estado: 'resuelta' },
];
const pairFile = (model: string): string =>
  `comparativas/banco/inferencia-v1/pares/actual-0-rectificar-${model}.json`;

const files: Record<string, unknown> = {
  'tabs/qa-plataforma/sesiones/': list(P, '../escape', 'bad%20name'),
  'tabs/qa-motor/sesiones/': list(E),
  [`tabs/qa-plataforma/sesiones/${P}.json`]: platform,
  [`tabs/qa-motor/sesiones/${E}.json`]: engine,
  'qa/api/misiones': { enlaces: links },
  [`qa-plataforma/${P}/voz.ogg`]: 'sound',
  [`qa-plataforma/${P}/pantallazos/a.jpg`]: 'photo',
  [`qa-plataforma/${P}/pantallazos/c.png`]: 'photo',
};

function lab(change: Record<string, unknown> = {}) {
  const all: Record<string, unknown> = { ...files, ...change };
  return vi.fn(async (input: string) => {
    const found = all[input.slice(LAB.length + 1)];
    if (found instanceof Error) throw found;
    if (found === undefined) return new Response(null, { status: 404 });
    return new Response(typeof found === 'string' ? found : JSON.stringify(found));
  });
}

describe('the journal', () => {
  it('lists every session, newest first, with its findings and their missions', async () => {
    const diary = await readSessions(LAB, lab());
    expect(diary?.complete).toBe(true);
    expect(diary?.sessions.map((one) => one.key)).toEqual([`platform/${P}`, `engine/${E}`]);
    const [first, second] = diary?.sessions ?? [];
    expect(first).toMatchObject({ seconds: 1080, device: 'computer', who: { agent: false } });
    expect(first?.findings.map((one) => [one.at, one.mission, one.state])).toEqual([
      [10, 'done', 'solved'],
      [60, 'done', 'check'],
      [200, 'none', 'open'],
      [null, 'none', 'open'],
    ]);
    expect(second).toMatchObject({ seconds: 60, device: 'headset', who: { agent: true } });
    expect(second?.findings.map((one) => [one.text, one.verdict, one.mission])).toEqual([
      ['map', 'partly', 'doing'],
      ['Bring the screen closer', null, 'doing'],
      ['Walk · sideways', 'fails', 'none'],
      ['—', null, 'done'],
    ]);
    expect(second?.said.map((line) => line.at)).toEqual([30, null]);
  });

  it('says when a part is missing, and nothing when the workshop is silent', async () => {
    const down = new Error('down');
    const noEngine = await readSessions(LAB, lab({ 'tabs/qa-motor/sesiones/': down }));
    expect(noEngine).toMatchObject({ complete: false, sessions: [{ kind: 'platform' }] });
    const noPlatform = await readSessions(LAB, lab({ 'tabs/qa-plataforma/sesiones/': down }));
    expect(noPlatform).toMatchObject({ complete: false, sessions: [{ kind: 'engine' }] });
    const broken = await readSessions(
      LAB,
      lab({ [`tabs/qa-motor/sesiones/${E}.json`]: 'not json', 'qa/api/misiones': down }),
    );
    expect(broken?.complete).toBe(false);
    expect(broken?.sessions[0]?.findings[0]).toMatchObject({ mission: null, state: null });
    expect(await readSessions(LAB, vi.fn().mockRejectedValue(down))).toBeNull();
  });
});

describe('one session', () => {
  it('only opens what the workshop itself lists', async () => {
    expect((await readSession(LAB, `platform/${P}`, lab()))?.said).toHaveLength(2);
    for (const key of ['', 'other/x', 'platform/', 'platform/../escape', `engine/${P}`]) {
      const fetchImpl = lab();
      expect(await readSession(LAB, key, fetchImpl)).toBeNull();
      expect(fetchImpl.mock.calls.every(([url]) => url.endsWith('/sesiones/'))).toBe(true);
    }
    const gone = lab({ [`tabs/qa-motor/sesiones/${E}.json`]: undefined });
    expect(await readSession(LAB, `engine/${E}`, gone)).toBeNull();
    expect(
      await readSession(LAB, `engine/${E}`, lab({ 'tabs/qa-motor/sesiones/': undefined })),
    ).toBeNull();
  });

  it('gives the voice and the photos by number, never a file outside the session', async () => {
    const key = `platform/${P}`;
    expect((await sessionMedia(LAB, key, 'voice', lab()))?.type).toBe('audio/ogg');
    expect((await sessionMedia(LAB, key, 0, lab()))?.type).toBe('image/jpeg');
    expect((await sessionMedia(LAB, key, 1, lab()))?.type).toBe('image/png');
    expect(await sessionMedia(LAB, key, 2, lab())).toBeNull();
    expect(await sessionMedia(LAB, `engine/${E}`, 'voice', lab())).toBeNull();
    expect(await sessionMedia(LAB, 'engine/none', 'voice', lab())).toBeNull();
    const lost = lab({ [`qa-plataforma/${P}/voz.ogg`]: undefined });
    expect(await sessionMedia(LAB, key, 'voice', lost)).toBeNull();
  });

  it('keeps of a click only second, control, path and place', () => {
    const shaped = shapeSession(
      'platform',
      'a',
      {
        clics: [
          {
            s: 6,
            ruta: 'mundos?token=x',
            el: { metric: 'menu-mundos', texto: 'secret' },
            px: 0.5,
            py: 2,
          },
          { s: 7, ruta: 'a b', el: { metric: 'Not A Name' }, px: 0.1, py: 0.2 },
          { el: { metric: 'no-time' } },
        ],
      },
      [],
    );
    expect(shaped.clicks).toEqual([
      { at: 6, control: 'menu-mundos', where: 'mundos', point: null },
      { at: 7, control: null, where: null, point: { x: 0.1, y: 0.2 } },
    ]);
  });

  it('invents nothing for a document with nothing in it', () => {
    expect(shapeSession('platform', 'a', null, [])).toEqual({
      key: 'platform/a',
      kind: 'platform',
      start: null,
      seconds: null,
      who: null,
      device: null,
      gpu: null,
      api: null,
      world: null,
      findings: [],
      said: [],
      screens: [],
      clicks: [],
      photos: [],
      voice: null,
      voiceFrom: 0,
      rig: { name: null, browser: null, fps: null, worstFrame: null },
      video: null,
      processing: { phase: 'ready', done: 4 },
      learnings: null,
    });
    const device = (tipo?: string) => shapeSession('engine', 'a', { aparato: { tipo } }, []).device;
    expect([device(), device('PC'), device('móvil')]).toEqual([null, 'computer', 'phone']);
    const phone = { navegador: { ua: 'Mozilla/5.0 (Linux; Android 16) Mobile' } };
    expect(shapeSession('platform', 'a', phone, []).device).toBe('phone');
  });
});

describe('what is happening now', () => {
  it('tells recording, saving and a failed save apart, and idle from all of them', async () => {
    expect(shapeLive('engine', { sesion: null, cierre: { estado: 'hecho' } })).toBeNull();
    expect(shapeLive('engine', { cierre: { estado: 'cerrando' } })?.phase).toBe('saving');
    expect(shapeLive('engine', { cierre: { estado: 'error' } })?.phase).toBe('failed');
    const estado = {
      sesion: E,
      inicio: '2026-12-12T12:49:00Z',
      aparatos: [{ clave: 'quest' }],
      pruebas: [{ nombre: 'Walk', hoy: { quest: 'pasa' } }, { nombre: 'Run', hoy: {} }, {}],
      notas: [{ texto: 'It slips', t: '2026-12-12T12:52:40Z' }],
    };
    expect(await readLive(LAB, lab({ 'qa/api/estado': estado }))).toMatchObject({
      kind: 'engine',
      phase: 'recording',
      tests: [
        { name: 'Walk', verdict: 'pasa' },
        { name: 'Run', verdict: null },
      ],
      said: [{ at: 220, text: 'It slips' }],
    });
    expect(await readLive(LAB, lab({ 'qa/api/plataforma/estado': { sesion: P } }))).toMatchObject({
      kind: 'platform',
      since: null,
    });
    expect(await readLive(LAB, lab())).toBeNull();
  });
});

describe('two saved answers', () => {
  const answer = (texto: string, content: string) => ({
    peticion: { mensajes: [{ content }] },
    respuesta: { texto, acciones: [{ nombre: 'mover', entrada: { id: 'o1', x: 4 } }] },
  });

  it('reads a pair and what was asked', async () => {
    const saved = {
      [pairFile('gpt-6.2-sol')]: answer('Done', ''),
      [pairFile('gpt-6.3-astra')]: answer('', 'Ada te dice: «Move the bench»'),
    };
    expect(await readPair(LAB, 0, lab(saved))).toEqual({
      asked: 'Move the bench',
      answers: [
        { model: 'gpt-6.2-sol', lines: ['Done', 'mover · id o1 · x 4'] },
        { model: 'gpt-6.3-astra', lines: ['mover · id o1 · x 4'] },
      ],
    });
  });

  it('turns the order round in the odd pairs and says when there is none', async () => {
    const all = vi.fn(async () => new Response('{}'));
    const odd = await readPair(LAB, 1, all);
    expect(odd).toMatchObject({
      asked: null,
      answers: [{ model: 'gpt-6.3-astra' }, { lines: [] }],
    });
    expect(await readPair(LAB, PAIR_COUNT, all)).toBeNull();
    expect(await readPair(LAB, 0, lab())).toBeNull();
  });
});

describe('what a session was run on', () => {
  const engineOf = (value: unknown) => shapeSession('engine', E, value, null);

  it('keeps the graphics card, its API and the world only when the document says them', () => {
    const told = engineOf({
      gpu: { nombre: 'RTX 4080', api: 'WebGPU' },
      mundo: { nombre: 'QA Range' },
    });
    expect([told.gpu, told.api, told.world]).toEqual(['RTX 4080', 'WebGPU', 'QA Range']);
    const silent = engineOf({ gpu: { api: 'OpenGL' } });
    expect([silent.gpu, silent.api, silent.world]).toEqual([null, null, null]);
    expect(engineOf({ gpu: { api: 'WebGL2' } }).api).toBe('WebGL2');
  });

  it('reads AR only as a word of the device type', () => {
    expect(engineOf({ aparato: { tipo: 'gafas AR' } }).device).toBe('ar');
    expect(engineOf({ aparato: { tipo: 'gafas VR' } }).device).toBe('headset');
    expect(engineOf({ aparato: { tipo: 'smart' } }).device).toBe('phone');
  });
});

describe('the session view', () => {
  const raw = {
    voz: { src: `qa-motor/${E}/voz.ogg`, desde_s: 140 },
    aparato: { marca: 'Meta', modelo: 'Quest', navegador: 'Quest Browser' },
    rendimiento: { en_marcha: { fps: { p50: 71.7 }, peor_cuadro_ms: 379.7 } },
    recorrido: {
      eventos: [{ s: 0, zona: 'entrance' }, { s: 15 }, { s: 90, zona: 'dock' }, { zona: 'x' }],
    },
    pruebas: [{ nombre: 'Door', veredicto: 'no_pasa', desde: 20 }],
    probador: [
      { s: 18, dice: 'near' },
      { s: 24, dice: 'farther' },
      { dice: 'no time' },
      { s: 300, dice: 'late' },
    ],
    aprendizajes: [
      { titulo: 'No moment' },
      { titulo: 'First', s: 2, comprobar: 'Again', pantalla: 'hall' },
    ],
  };

  it('reads the device, how it ran and where the voice starts', () => {
    const one = shapeSession('engine', E, raw, null);
    expect(one.rig).toEqual({
      name: 'Meta Quest',
      browser: 'Quest Browser',
      fps: 71.7,
      worstFrame: 379.7,
    });
    expect(one.voiceFrom).toBe(140);
  });

  it('leaves what the document does not say empty', () => {
    const one = shapeSession('engine', E, {}, null);
    expect(one.rig).toEqual({ name: null, browser: null, fps: null, worstFrame: null });
    expect(one.voiceFrom).toBe(0);
    expect(sessionEvents(one)).toEqual([]);
  });

  it('lists findings and learnings in time order, with the zone and the closest words', () => {
    const events = sessionEvents(shapeSession('engine', E, raw, []));
    expect(events.map((one) => [one.kind, one.text, one.where, one.quote])).toEqual([
      ['learning', 'First', 'hall', null],
      ['finding', 'Door', 'entrance', 'near'],
      ['learning', 'No moment', null, null],
    ]);
    expect(events[0]?.check).toBe('Again');
    expect(events[1]).toMatchObject({ verdict: 'fails', mission: 'none' });
  });
});
