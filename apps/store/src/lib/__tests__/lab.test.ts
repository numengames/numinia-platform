import { describe, expect, it } from 'vitest';
import {
  labBook,
  missionState,
  type LabMission,
  LAB_FRAME_SHOW_MS,
  LAB_TIMEOUT_MS,
  labAnswer,
  labOrigin,
  labView,
  readLab,
  allowLabConnect,
  allowLabFrame,
  frameChange,
  frameNote,
  modeNote,
  qaClock,
  qaBarBeat,
  qaBarCanStop,
  qaBarNote,
  qaBarStopReachable,
  qaBarView,
  type QaBarWords,
  type QaBarBox,
  type QaBarPaint,
  type QaBarStopBox,
  QA_BAR_STALE_MS,
  qaStage,
  qaVoiceWarning,
  shapeQa,
  shapeThemes,
  shapeLab,
  silentLab,
  webAddress,
  type LabQa,
  type LabState,
  LAB_DESTINATIONS,
  LAB_SECTION_FILES,
  labDestination,
  labGoTo,
  labPlace,
  labPlaceAddress,
  labSectionFor,
  labSectionOf,
  labSections,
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
      platform: null,
      themes: [],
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
      platform: null,
      themes: [],
    });
  });

  it('reads the platform twin the lab reports, with its own door', () => {
    const shaped = shapeLab(ORIGIN, {
      ...ESTADO,
      plataforma: {
        vivo: true,
        nombre: 'Gemelo local de numinia.com',
        version: { rama: 'local/esqueleto-unico', commit: '913975eb' },
        sesion: '2026-12-11-1000-ursa',
        inicio: '2026-12-11T10:00:00Z',
        activa: true,
      },
    });
    expect(shaped.platform).toEqual({
      alive: true,
      name: 'Gemelo local de numinia.com',
      version: { branch: 'local/esqueleto-unico', commit: '913975eb' },
      session: '2026-12-11T10:00:00Z',
      door: `${ORIGIN}/qa-plataforma.html`,
    });
  });

  it('is tolerant with the platform part: no session, no version, not alive', () => {
    expect(shapeLab(ORIGIN, { ...ESTADO, plataforma: {} }).platform).toEqual({
      alive: false,
      name: null,
      version: null,
      session: null,
      door: `${ORIGIN}/qa-plataforma.html`,
    });
    expect(
      shapeLab(ORIGIN, { ...ESTADO, plataforma: { sesion: 's', inicio: 4 } }).platform?.session,
    ).toBeNull();
    expect(shapeLab(ORIGIN, { ...ESTADO, plataforma: 'text' }).platform).toBeNull();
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

const page = (enlace: unknown, nombre: unknown = 'p') => ({ nombre, frase: 'f', enlace });
const TEMAS = {
  ok: true,
  temas: [
    {
      clave: 'plataforma',
      nombre: 'Plataforma',
      frase: 'La web',
      paginas: [
        page('http://127.0.0.1:4320/'),
        page('http://127.0.0.1:4330/sistemas.html'),
        page('http://127.0.0.1:4330/qa-plataforma.html'),
      ],
    },
    {
      clave: 'motor',
      nombre: 'Motor',
      frase: 'El juego',
      paginas: [
        page('http://127.0.0.1:4330/motor.html'),
        page('http://127.0.0.1:4330/piezas.html'),
      ],
    },
  ],
};

describe('shapeThemes', () => {
  it('puts the four lab themes first and keeps the remaining themes in workshop order', () => {
    const keys = ['webs', 'infra', 'motor', 'trabajo', 'hardware', 'plataforma'];
    const temas = keys.map((clave) => ({
      clave,
      nombre: clave,
      paginas: [page('http://x/uno.html')],
    }));
    expect(shapeThemes(ORIGIN, { temas }).map(({ key }) => key)).toEqual([
      'hardware',
      'plataforma',
      'motor',
      'infra',
      'webs',
      'trabajo',
    ]);
  });

  it('keeps every framable page of a theme, and opens the platform QA for its theme and the first page for the others', () => {
    const themes = shapeThemes(ORIGIN, TEMAS);
    expect(themes.map((theme) => [theme.key, theme.src])).toEqual([
      ['plataforma', `${ORIGIN}/qa-plataforma.html?incrustado=1`],
      ['motor', `${ORIGIN}/motor.html?incrustado=1`],
    ]);
    expect(themes[0]).toMatchObject({ name: 'Plataforma', phrase: 'La web' });
    expect(themes[0]?.pages).toEqual([
      { file: 'sistemas.html', label: 'p', src: `${ORIGIN}/sistemas.html?incrustado=1` },
      { file: 'qa-plataforma.html', label: 'p', src: `${ORIGIN}/qa-plataforma.html?incrustado=1` },
    ]);
    expect(themes[1]?.pages.map((one) => one.file)).toEqual(['motor.html', 'piezas.html']);
  });

  it('labels a tab with the page’s name, or with its file when the lab gave none, and lists a file once', () => {
    const doc = {
      temas: [
        {
          clave: 'a',
          nombre: 'A',
          paginas: [
            page('http://x/uno.html', ' Uno '),
            page('http://x/dos.html', 5),
            page('http://x/uno.html', 'Again'),
            { enlace: 'http://x/tres.html' },
          ],
        },
      ],
    };
    expect(shapeThemes(ORIGIN, doc)[0]?.pages.map((one) => [one.file, one.label])).toEqual([
      ['uno.html', 'Uno'],
      ['dos.html', 'dos.html'],
      ['tres.html', 'tres.html'],
    ]);
  });

  it('puts the page on the configured origin, whatever host the lab wrote in its link', () => {
    const doc = {
      temas: [{ clave: 'a', nombre: 'A', paginas: [page('http://other.example:1/x.html')] }],
    };
    expect(shapeThemes(ORIGIN, doc)[0]).toEqual({
      key: 'a',
      name: 'A',
      phrase: null,
      src: `${ORIGIN}/x.html?incrustado=1`,
      pages: [{ file: 'x.html', label: 'p', src: `${ORIGIN}/x.html?incrustado=1` }],
    });
  });

  it('gives no button to a theme without a framable page, or without key or name', () => {
    const none = [
      {
        clave: 'a',
        nombre: 'A',
        paginas: [page('http://127.0.0.1:4320/'), page('javascript:1'), page(7)],
      },
      {
        clave: 'b',
        nombre: 'B',
        paginas: [page('http://x/dir/deep.html'), page('http://x/a.php')],
      },
      { clave: 'c', nombre: 'C' },
      { nombre: 'D', paginas: [page('http://x/d.html')] },
      { clave: 'e', paginas: [page('http://x/e.html')] },
      'text',
      null,
    ];
    expect(shapeThemes(ORIGIN, { temas: none })).toEqual([]);
  });

  it('is empty for anything that is not the lab’s list', () => {
    for (const raw of [null, 'text', {}, { temas: 'x' }, { temas: {} }]) {
      expect(shapeThemes(ORIGIN, raw)).toEqual([]);
    }
  });
});

describe('modeNote', () => {
  it('tells day or night, and night when the platform says nothing else', () => {
    expect(modeNote('diurno')).toEqual({ type: 'plataforma-modo', modo: 'diurno' });
    expect(modeNote('nocturno')).toEqual({ type: 'plataforma-modo', modo: 'nocturno' });
    expect(modeNote(undefined)).toEqual({ type: 'plataforma-modo', modo: 'nocturno' });
  });
});

describe('frameNote', () => {
  const ok = { type: 'taller-alto', alto: 1234.2, pagina: 'motor.html' };

  it('reads the height and file a page of the lab reports', () => {
    expect(frameNote(ORIGIN, ORIGIN, ok)).toEqual({ height: 1235, file: 'motor.html' });
    expect(frameNote(ORIGIN, ORIGIN, { type: 'taller-alto', alto: 0 })).toEqual({
      height: 0,
      file: null,
    });
  });

  it('ignores anyone else, other messages and heights that make no sense', () => {
    expect(frameNote(ORIGIN, 'http://evil.example', ok)).toBeNull();
    expect(frameNote(ORIGIN, ORIGIN, { ...ok, type: 'other' })).toBeNull();
    for (const alto of ['9', -1, Number.NaN, Infinity, 40001, null, undefined]) {
      expect(frameNote(ORIGIN, ORIGIN, { ...ok, alto })).toBeNull();
    }
    for (const data of [null, 'taller-alto', 5, [ok]]) {
      expect(frameNote(ORIGIN, ORIGIN, data)).toBeNull();
    }
  });
});

describe('frameChange', () => {
  const room = () => {
    const seen: boolean[] = [];
    const calledOff: number[] = [];
    const timers: { run: () => void; ms: number }[] = [];
    const change = frameChange(
      (on) => seen.push(on),
      (run, ms) => {
        const id = timers.push({ run, ms }) - 1;
        return () => calledOff.push(id);
      },
    );
    return { seen, calledOff, timers, change };
  };

  it('veils the frame on a change by hand and shows it when the page asked for reports', () => {
    const { seen, calledOff, timers, change } = room();
    change.start('qa-plataforma.html');
    expect(seen).toEqual([true]);
    expect(timers.map((timer) => timer.ms)).toEqual([LAB_FRAME_SHOW_MS]);
    // The page that is leaving still reports (a resize): it does not bring the frame back.
    change.heard('benchmark-plataforma.html');
    change.heard(null);
    expect(seen).toEqual([true]);
    change.heard('qa-plataforma.html');
    expect(seen).toEqual([true, false]);
    expect(calledOff).toEqual([0]);
    // Later reports of the same page, and the load that follows, change nothing.
    change.heard('qa-plataforma.html');
    change.show();
    expect(seen).toEqual([true, false]);
  });

  it('shows the frame when it loads, whatever it loaded: an error page is not kept out of sight', () => {
    const { seen, change } = room();
    change.start('mapa-pantallas-v2.html');
    change.show();
    expect(seen).toEqual([true, false]);
  });

  it('shows the frame after the wait when nothing answers', () => {
    const { seen, timers, change } = room();
    change.start('qa-plataforma.html');
    timers[0]!.run();
    expect(seen).toEqual([true, false]);
    change.heard('qa-plataforma.html');
    expect(seen).toEqual([true, false]);
  });

  it('waits for the last page asked for when another is chosen meanwhile', () => {
    const { seen, calledOff, timers, change } = room();
    change.start('benchmark-plataforma.html');
    change.start('qa-plataforma.html');
    expect(calledOff).toEqual([0]);
    expect(timers).toHaveLength(2);
    change.heard('benchmark-plataforma.html');
    expect(seen).toEqual([true, true]);
    change.heard('qa-plataforma.html');
    expect(seen).toEqual([true, true, false]);
  });

  it('does nothing when no change is under way', () => {
    const { seen, change } = room();
    change.heard('qa-plataforma.html');
    change.show();
    expect(seen).toEqual([]);
  });
});

const QA = {
  sesion: '2026-12-11-1321-pablo',
  inicio: '2026-12-11T12:21:00Z',
  clics: 7.9,
  voz: { grabando: true, nivel_db: -23.4 },
  cierre: { estado: 'hecho', error: null },
};

describe('shapeQa', () => {
  it('reads the platform QA state the lab publishes', () => {
    expect(shapeQa(QA)).toEqual({
      running: true,
      since: '2026-12-11T12:21:00Z',
      clicks: 7,
      voice: true,
      level: -23,
      closing: 'done',
      error: null,
    });
  });

  it('knows no session, the three states of a close, and a missing or odd part', () => {
    expect(shapeQa({ sesion: null, inicio: null, clics: 0, voz: { grabando: false } })).toEqual({
      running: false,
      since: null,
      clicks: 0,
      voice: false,
      level: null,
      closing: null,
      error: null,
    });
    const closing = (estado: unknown, error?: unknown) =>
      shapeQa({ ...QA, cierre: { estado, error } });
    expect(closing('cerrando')?.closing).toBe('closing');
    expect(closing('hecho')?.closing).toBe('done');
    expect(closing('error', ' boom ')).toMatchObject({ closing: 'error', error: 'boom' });
    expect(closing('otro')?.closing).toBeNull();
    expect(shapeQa({ sesion: 'x', clics: -3, voz: 'si', cierre: 'no' })).toMatchObject({
      clicks: 0,
      voice: false,
      closing: null,
    });
    expect(shapeQa({ sesion: 'x', clics: Infinity })?.clicks).toBe(0);
    expect(shapeQa({ sesion: 'x', clics: '9' })?.clicks).toBe(0);
  });

  it('reads the voice level only when it is a finite number', () => {
    const level = (nivel_db: unknown) =>
      shapeQa({ ...QA, voz: { grabando: true, nivel_db } })?.level;
    expect(level(-61.6)).toBe(-62);
    expect(level(0)).toBe(0);
    for (const odd of ['-30', null, Infinity, Number.NaN, undefined]) expect(level(odd)).toBeNull();
  });

  it('is nothing for what is not the lab’s state document', () => {
    for (const raw of [null, 'x', 5, [], {}, { ok: false }]) expect(shapeQa(raw)).toBeNull();
  });
});

describe('qaStage', () => {
  const qa = (over: Partial<LabQa>): LabQa => ({
    running: false,
    since: null,
    clicks: 0,
    voice: false,
    level: null,
    closing: null,
    error: null,
    ...over,
  });

  it('shows the bar while a session runs, whoever started it', () => {
    expect(qaStage(qa({ running: true }), false)).toBe('recording');
    expect(qaStage(qa({ running: true, closing: 'done' }), false)).toBe('recording');
    expect(qaStage(qa({ running: true, closing: 'error' }), false)).toBe('recording');
  });

  it('shows a close under way to anyone, and its end only to the room that pressed stop', () => {
    expect(qaStage(qa({ running: true, closing: 'closing' }), false)).toBe('closing');
    expect(qaStage(qa({ closing: 'closing' }), true)).toBe('closing');
    expect(qaStage(qa({ closing: 'done' }), true)).toBe('done');
    expect(qaStage(qa({ closing: 'done' }), false)).toBe('hidden');
    expect(qaStage(qa({ closing: 'error' }), false)).toBe('hidden');
    expect(qaStage(qa({ running: true, closing: 'error' }), true)).toBe('error');
  });

  it('keeps saying it is publishing after the stop until the lab says otherwise', () => {
    expect(qaStage(qa({}), true)).toBe('closing');
    expect(qaStage(qa({}), false)).toBe('hidden');
  });
});

describe('qaVoiceWarning', () => {
  const run = (over: Partial<LabQa>): LabQa => ({
    running: true,
    since: null,
    clicks: 0,
    voice: true,
    level: -20,
    closing: null,
    error: null,
    ...over,
  });

  it('is silent when the voice is recorded at a usable level, or the level is unknown', () => {
    expect(qaVoiceWarning(run({}))).toBeNull();
    expect(qaVoiceWarning(run({ level: -50 }))).toBeNull();
    expect(qaVoiceWarning(run({ level: null }))).toBeNull();
  });

  it('warns when the voice is not recorded, or recorded too quietly', () => {
    expect(qaVoiceWarning(run({ voice: false }))).toBe('off');
    expect(qaVoiceWarning(run({ voice: false, level: -90 }))).toBe('off');
    expect(qaVoiceWarning(run({ level: -51 }))).toBe('low');
  });

  it('says nothing while no session runs', () => {
    expect(qaVoiceWarning(run({ running: false, voice: false }))).toBeNull();
  });
});

describe('qaBarCanStop', () => {
  const health = (over: Partial<Parameters<typeof qaBarCanStop>[0]> = {}) => ({
    stage: 'recording' as const,
    failure: '',
    readAt: 10_000,
    now: 12_000,
    ...over,
  });

  it('vouches only while recording on a fresh reading with no failed stop', () => {
    expect(qaBarCanStop(health())).toBe(true);
    expect(qaBarCanStop(health({ now: 10_000 + QA_BAR_STALE_MS }))).toBe(true);
  });

  it('stops vouching at once on any failure: no reading, a stale one, a failed stop, or another stage', () => {
    expect(qaBarCanStop(health({ readAt: null }))).toBe(false);
    expect(qaBarCanStop(health({ now: 10_000 + QA_BAR_STALE_MS + 1 }))).toBe(false);
    expect(qaBarCanStop(health({ failure: 'No se ha podido parar la QA.' }))).toBe(false);
    for (const stage of ['hidden', 'closing', 'done', 'error'] as const)
      expect(qaBarCanStop(health({ stage }))).toBe(false);
  });

  it('recovers by itself when the lab answers again or the stop is retried', () => {
    const down = health({ now: 30_000 });
    expect(qaBarCanStop(down)).toBe(false);
    expect(qaBarCanStop({ ...down, readAt: 29_500 })).toBe(true);
    expect(qaBarCanStop(health({ failure: 'x' }))).toBe(false);
    expect(qaBarCanStop(health({ failure: '' }))).toBe(true);
  });
});

describe('qaBarNote', () => {
  it('says present and able to stop, or neither', () => {
    expect(qaBarNote(true, true)).toEqual({ type: 'qa-barra', presente: true, parar: true });
    expect(qaBarNote(true, false)).toEqual({ type: 'qa-barra', presente: true, parar: false });
    expect(qaBarNote(false, false)).toEqual({ type: 'qa-barra', presente: false, parar: false });
  });

  it('never claims to stop when it is not on screen', () => {
    expect(qaBarNote(false, true)).toEqual({ type: 'qa-barra', presente: false, parar: false });
  });
});

describe('qaClock', () => {
  const start = '2026-12-11T12:00:00Z';
  const at = (seconds: number): number => Date.parse(start) + seconds * 1000;

  it('counts m:ss, then h:mm:ss', () => {
    expect(qaClock(start, at(0))).toBe('0:00');
    expect(qaClock(start, at(65))).toBe('1:05');
    expect(qaClock(start, at(59 * 60 + 59))).toBe('59:59');
    expect(qaClock(start, at(3600 + 7 * 60 + 3))).toBe('1:07:03');
  });

  it('never goes negative or breaks on a start it cannot read', () => {
    expect(qaClock(start, at(-30))).toBe('0:00');
    expect(qaClock(null, at(10))).toBe('0:00');
    expect(qaClock('yesterday', at(10))).toBe('0:00');
  });
});

describe('allowLabConnect', () => {
  it('adds the origin to connect-src once', () => {
    const policy = "default-src 'self'; connect-src 'self' blob:; img-src 'self'";
    const allowed = `default-src 'self'; connect-src 'self' blob: ${ORIGIN}; img-src 'self'`;
    expect(allowLabConnect(policy, ORIGIN)).toBe(allowed);
    expect(allowLabConnect(allowed, ORIGIN)).toBe(allowed);
  });

  it('leaves a policy without the directive as it is', () => {
    expect(allowLabConnect("default-src 'self'", ORIGIN)).toBe("default-src 'self'");
  });
});

describe('allowLabFrame', () => {
  const policy = "default-src 'self'";
  const env = { LAB_ORIGIN: `${ORIGIN}/somewhere` };

  it('lets the room, in any language, frame the configured lab and nothing else', () => {
    for (const path of [
      '/lap/admin/lab/',
      '/lap/admin/lab',
      '/es/lap/admin/lab/',
      '/pt-br/lap/admin/lab/',
      '/lap/admin/lab/noche/',
      '/ja/lap/admin/lab/noche',
    ]) {
      expect(allowLabFrame(policy, path, env)).toBe(
        `${policy}; frame-src ${ORIGIN}; connect-src ${ORIGIN}`,
      );
    }
  });

  it('adds the lab to the policy’s own connect-src, where a second directive would be ignored', () => {
    const own = "default-src 'self'; connect-src 'self' blob:; img-src 'self'";
    expect(allowLabFrame(own, '/lap/admin/lab/', env)).toBe(
      `default-src 'self'; connect-src ${ORIGIN} 'self' blob:; img-src 'self'; frame-src ${ORIGIN}`,
    );
    expect(allowLabFrame("connect-src 'self'", '/lap/admin/lab/', env)).toBe(
      `connect-src ${ORIGIN} 'self'; frame-src ${ORIGIN}`,
    );
  });

  it('lets every card and old alias of the catalogue frame the lab: each one loads the same room', () => {
    for (const path of [
      '/es/lap/admin/catalog/transiciones-pantalla/',
      '/es/lap/admin/catalog/ficha/',
      '/lap/admin/catalog/autocompletado',
      '/lap/admin/catalog/tarjeta-mundo/',
      '/ja/lap/admin/catalog/barra-panel/',
      '/ko/lap/admin/catalog/iconos-react/',
      '/pt-br/lap/admin/catalog/indicador-etapas/',
    ]) {
      expect(allowLabFrame(policy, path, env)).toBe(
        `${policy}; frame-src ${ORIGIN}; connect-src ${ORIGIN}`,
      );
    }
  });

  it('does not reach past the catalogue’s own one-segment addresses', () => {
    for (const path of [
      '/lap/admin/catalog',
      '/lap/admin/catalog/',
      '/lap/admin/catalog/ficha/more/',
      '/lap/admin/catalogue/ficha/',
      '/fr/lap/admin/catalog/ficha/',
      '/api/lap/admin/catalog/ficha',
    ]) {
      expect(allowLabFrame(policy, path, env)).toBe(policy);
    }
  });

  it('leaves every other page, and a room with no lab configured, as it was', () => {
    expect(allowLabFrame(policy, '/mundos/', env)).toBe(policy);
    expect(allowLabFrame(policy, '/', env)).toBe(policy);
    expect(allowLabFrame(policy, '/lap/admin/lab/', {})).toBe(policy);
    expect(allowLabFrame(policy, '/lap/admin/lab/', { LAB_ORIGIN: 'ftp://x' })).toBe(policy);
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
    expect(calls.map((call) => call.url).sort()).toEqual([
      `${ORIGIN}/qa/api/estado`,
      `${ORIGIN}/qa/api/temas`,
    ]);
    expect(calls[0]?.init?.redirect).toBe('manual');
    expect(calls[1]?.init?.signal).toBeInstanceOf(AbortSignal);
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

describe('readLab themes', () => {
  const route =
    (temas: () => Response | Promise<Response>) =>
    async (url: string): Promise<Response> =>
      url.endsWith('/temas') ? temas() : reply(ESTADO);

  it('carries the themes the lab lists', async () => {
    const state = await readLab(
      ORIGIN,
      route(() => reply(TEMAS)),
    );
    expect(state.themes.map((theme) => theme.key)).toEqual(['plataforma', 'motor']);
  });

  it('keeps the room up when the themes fail, answer an error or answer nonsense', async () => {
    for (const temas of [
      () => reply({}, { status: 500 }),
      () => new Response('<html>', { status: 200 }),
      (): Response => {
        throw new TypeError('fetch failed');
      },
    ]) {
      const state = await readLab(ORIGIN, route(temas));
      expect(state.reachable).toBe(true);
      expect(state.themes).toEqual([]);
    }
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

describe('labBook missions', () => {
  const base = { qa: 'plataforma', tarea: 't_1', titulo: 'Algo', estado: 'resuelta' };
  it('keeps confirmed mission, candidates and evidence; never calls it resolved without proof', () => {
    const [task] = labBook({
      enlaces: [
        {
          ...base,
          mision: 'MIS-112',
          candidatas: ['MIS-103', 'MIS-103', 'MIS-3', 'x', 4],
          validacion: 'devuelta',
          entrega: 'en_qa',
          sesion: 'secret',
        },
      ],
    });
    expect(task).toEqual({
      id: 't_1',
      topic: 'plataforma',
      title: 'Algo',
      state: 'resuelta',
      mission: 'MIS-112',
      candidates: ['MIS-103'],
      validation: 'devuelta',
      delivery: 'en_qa',
      test: '',
    });
    expect(missionState(task as LabMission)).toBe('devuelta por QA');
    expect(missionState({ ...(task as LabMission), validation: 'pendiente' })).toBe(
      'tarjeta hecha, sin validar',
    );
    expect(missionState({ ...(task as LabMission), validation: 'validada' })).toBe('resuelta');
    expect(missionState({ ...(task as LabMission), state: 'en curso' })).toBe('en curso');
  });
  it('falls back to sin_datos and no mission on bad input', () => {
    const [task] = labBook({
      enlaces: [{ ...base, mision: 'nope', validacion: 'x', entrega: 1 }, null],
    });
    expect(task).toMatchObject({
      mission: null,
      candidates: [],
      validation: 'sin_datos',
      delivery: 'sin_datos',
    });
    expect(labBook({})).toEqual([]);
  });
});

describe('qaBarStopReachable', () => {
  type Mut = { -readonly [K in keyof QaBarStopBox]: QaBarStopBox[K] };
  const shown: QaBarPaint = {
    display: 'inline-flex',
    visibility: 'visible',
    pointerEvents: 'auto',
    opacity: '1',
  };
  const SIZE = { width: 120, height: 44 };
  /** bar > row > stop, each with its own computed style. */
  const tree = () => {
    const bar: Mut = { hidden: false, isConnected: true, parentElement: null, disabled: false };
    const row: Mut = { hidden: false, isConnected: true, parentElement: bar, disabled: false };
    const stop: Mut = { hidden: false, isConnected: true, parentElement: row, disabled: false };
    const styles = new Map<QaBarBox, QaBarPaint>([
      [bar, shown],
      [row, shown],
      [stop, shown],
    ]);
    const paint = (box: QaBarBox): QaBarPaint => styles.get(box) ?? shown;
    return { bar, row, stop, styles, paint };
  };

  it('is true for a visible, enabled, sized button', () => {
    const t = tree();
    expect(qaBarStopReachable(t.stop, t.paint, SIZE)).toBe(true);
  });
  it('is false when the button is absent, detached or disabled', () => {
    const t = tree();
    expect(qaBarStopReachable(null, t.paint, SIZE)).toBe(false);
    t.stop.isConnected = false;
    expect(qaBarStopReachable(t.stop, t.paint, SIZE)).toBe(false);
    t.stop.isConnected = true;
    t.stop.disabled = true;
    expect(qaBarStopReachable(t.stop, t.paint, SIZE)).toBe(false);
  });
  it('is false when the button has no size', () => {
    const t = tree();
    expect(qaBarStopReachable(t.stop, t.paint, { width: 0, height: 44 })).toBe(false);
    expect(qaBarStopReachable(t.stop, t.paint, { width: 120, height: 0 })).toBe(false);
    expect(qaBarStopReachable(t.stop, t.paint, { width: Number.NaN, height: 44 })).toBe(false);
  });
  it('is false when the button itself is hidden by attribute or style', () => {
    for (const hide of [
      (t: ReturnType<typeof tree>) => (t.stop.hidden = true),
      (t: ReturnType<typeof tree>) => (t.stop.inert = true),
      (t: ReturnType<typeof tree>) => t.styles.set(t.stop, { ...shown, display: 'none' }),
      (t: ReturnType<typeof tree>) => t.styles.set(t.stop, { ...shown, visibility: 'hidden' }),
      (t: ReturnType<typeof tree>) => t.styles.set(t.stop, { ...shown, visibility: 'collapse' }),
      (t: ReturnType<typeof tree>) => t.styles.set(t.stop, { ...shown, pointerEvents: 'none' }),
      (t: ReturnType<typeof tree>) => t.styles.set(t.stop, { ...shown, opacity: '0' }),
    ]) {
      const t = tree();
      hide(t);
      expect(qaBarStopReachable(t.stop, t.paint, SIZE)).toBe(false);
    }
  });
  it('is false when any ancestor is hidden by attribute or style', () => {
    for (const which of ['bar', 'row'] as const) {
      for (const hide of [
        (t: ReturnType<typeof tree>) => (t[which].hidden = true),
        (t: ReturnType<typeof tree>) => (t[which].inert = true),
        (t: ReturnType<typeof tree>) => t.styles.set(t[which], { ...shown, display: 'none' }),
        (t: ReturnType<typeof tree>) => t.styles.set(t[which], { ...shown, opacity: '0' }),
      ]) {
        const t = tree();
        hide(t);
        expect(qaBarStopReachable(t.stop, t.paint, SIZE)).toBe(false);
      }
    }
  });
  it('keeps a partly transparent or visibility-restored button reachable', () => {
    const t = tree();
    t.styles.set(t.row, { ...shown, opacity: '0.5' });
    expect(qaBarStopReachable(t.stop, t.paint, SIZE)).toBe(true);
  });
});

describe('qaBarBeat', () => {
  const ORIGIN = 'http://127.0.0.1:4330';
  const note = qaBarNote(true, true);
  it('tells only the frames of the lab origin', () => {
    const sent: unknown[][] = [];
    const win = { postMessage: (m: unknown, o: string) => void sent.push([m, o]) };
    const frames = [
      { src: `${ORIGIN}/qa/plataforma`, contentWindow: win },
      { src: 'http://evil.example/x', contentWindow: win },
      { src: `${ORIGIN}/other`, contentWindow: null },
      { src: 'not a url', contentWindow: win },
      { src: '', contentWindow: win },
    ];
    expect(qaBarBeat(frames, ORIGIN, note)).toBe(1);
    expect(sent).toEqual([[note, ORIGIN]]);
  });
  it('survives a frame that throws', () => {
    const boom = {
      postMessage: () => {
        throw new Error('gone');
      },
    };
    expect(qaBarBeat([{ src: `${ORIGIN}/a`, contentWindow: boom }], ORIGIN, note)).toBe(0);
  });
});

describe('qaBarView', () => {
  const words: QaBarWords = {
    recording: 'QA recording',
    closing: 'Publishing',
    done: 'Published',
    failed: 'Could not stop.',
    voiceLost: 'Voice lost',
    voiceLow: 'Voice quiet',
  };
  const qa = (over: Partial<LabQa> = {}): LabQa => ({
    running: true,
    since: '2026-12-13T10:00:00Z',
    clicks: 42,
    voice: true,
    level: -20,
    closing: null,
    error: null,
    ...over,
  });
  const NOW = Date.parse('2026-12-13T10:01:05Z');

  it('while recording shows the clock and the stop button, and nothing else', () => {
    expect(qaBarView('recording', qa(), NOW, '', words)).toEqual({
      state: 'QA recording',
      clock: '1:05',
      stop: true,
      message: '',
    });
  });
  it('never carries a click count or a voice level, whatever the reading holds', () => {
    const seen = JSON.stringify([
      qaBarView('recording', qa({ clicks: 987, level: -33 }), NOW, '', words),
      qaBarView('error', qa({ clicks: 987, level: -33, error: 'x' }), NOW, '', words),
    ]);
    expect(seen).not.toContain('987');
    expect(seen).not.toContain('-33');
  });
  it('warns when the voice is lost or too quiet, only while recording', () => {
    expect(qaBarView('recording', qa({ voice: false }), NOW, '', words).message).toBe('Voice lost');
    expect(qaBarView('recording', qa({ level: -60 }), NOW, '', words).message).toBe('Voice quiet');
    expect(qaBarView('closing', qa({ voice: false, running: false }), NOW, '', words).message).toBe(
      '',
    );
  });
  it('a failed stop takes the line and keeps the stop button', () => {
    const v = qaBarView('recording', qa({ voice: false }), NOW, 'Could not stop.', words);
    expect(v.message).toBe('Could not stop.');
    expect(v.stop).toBe(true);
  });
  it("the lab's own close error shows with its reason, and the stop button stays", () => {
    const v = qaBarView('error', qa({ closing: 'error', error: 'disk full' }), NOW, '', words);
    expect(v).toEqual({
      state: 'QA recording',
      clock: '1:05',
      stop: true,
      message: 'Could not stop. disk full',
    });
    expect(qaBarView('error', qa({ closing: 'error' }), NOW, '', words).message).toBe(
      'Could not stop.',
    );
  });
  it('closing and done show their words, no clock and no stop button', () => {
    expect(
      qaBarView('closing', qa({ running: false, closing: 'closing' }), NOW, '', words),
    ).toEqual({
      state: 'Publishing',
      clock: '',
      stop: false,
      message: '',
    });
    expect(qaBarView('done', qa({ running: false, closing: 'done' }), NOW, '', words)).toEqual({
      state: 'Published',
      clock: '',
      stop: false,
      message: '',
    });
  });
});

describe('the five sections', () => {
  const page = (file: string) => ({ file, label: file, src: `${ORIGIN}/${file}?incrustado=1` });
  const theme = (key: string, files: string[]) => ({
    key,
    name: key,
    phrase: null,
    src: page(files[0]!).src,
    pages: files.map(page),
  });
  const files = (sections: ReturnType<typeof labSections>) =>
    Object.fromEntries(
      Object.entries(sections).map(([key, pages]) => [key, pages.map((one) => one.file)]),
    );

  it('places an old answer of six themes by file, whatever theme it came in', () => {
    const old = [
      theme('plataforma', ['mapa-pantallas-v2.html', 'sistemas.html', 'qa-plataforma.html']),
      theme('webs', ['numengames-web.html']),
      theme('motor', ['qa-motor.html', 'motor.html']),
      theme('infra', ['local.html']),
      theme('trabajo', ['seguimiento.html', 'modos.html', 'novedades.html']),
      theme('hardware', ['botonera.html']),
    ];
    expect(files(labSections(ORIGIN, old))).toEqual({
      hoy: ['index.html', 'seguimiento.html', 'novedades.html'],
      probar: ['qa-plataforma.html', 'qa-motor.html'],
      misiones: ['modos.html'],
      biblioteca: ['mapa-pantallas-v2.html', 'sistemas.html', 'motor.html', 'numengames-web.html'],
      infraestructura: ['local.html', 'botonera.html'],
    });
  });

  it('puts the home of a new answer first and an unknown page last in the library', () => {
    const answer = [
      theme('probar', ['qa-motor.html', 'probar.html']),
      theme('biblioteca', ['nueva.html', 'piezas.html', 'biblioteca.html']),
      theme('infra', ['repos.html', 'infraestructura.html']),
      theme('hoy', ['index.html']),
    ];
    const placed = files(labSections(ORIGIN, answer));
    expect(placed['hoy']).toEqual(['index.html']);
    expect(placed['probar']).toEqual(['probar.html', 'qa-motor.html']);
    expect(placed['biblioteca']).toEqual(['biblioteca.html', 'piezas.html', 'nueva.html']);
    expect(placed['infraestructura']).toEqual(['infraestructura.html', 'repos.html']);
  });

  it('knows every listed file and sends a stranger to the library', () => {
    for (const [key, list] of Object.entries(LAB_SECTION_FILES)) {
      for (const file of list) expect(labSectionOf(file)).toBe(key);
    }
    expect(labSectionOf('desconocida.html')).toBe('biblioteca');
  });

  it('draws the room screens under their section', () => {
    expect(LAB_DESTINATIONS.map(labSectionFor)).toEqual([
      'hoy',
      'probar',
      'misiones',
      'biblioteca',
      'infraestructura',
      'biblioteca',
      'misiones',
    ]);
  });

  it('takes a destination only from the closed list and the lab origin', () => {
    expect(labDestination('revisar')).toBe('revisar');
    expect(labDestination('otra')).toBeNull();
    const ask = { type: 'laboratorio-ir', destino: 'probar' };
    expect(labGoTo(ORIGIN, ORIGIN, ask)).toBe('probar');
    expect(labGoTo(ORIGIN, 'http://evil.test', ask)).toBeNull();
    expect(labGoTo(ORIGIN, ORIGIN, { ...ask, destino: 'https://evil.test' })).toBeNull();
    expect(labGoTo(ORIGIN, ORIGIN, { ...ask, type: 'taller-alto' })).toBeNull();
    expect(labGoTo(ORIGIN, ORIGIN, 'laboratorio-ir')).toBeNull();
  });

  it('reads the place from the address and writes it back', () => {
    expect(labPlace('/es/lap/admin/lab/', '', false)).toBe('hoy');
    expect(labPlace('/es/lap/admin/lab/', '#probar', true)).toBe('probar');
    expect(labPlace('/es/lap/admin/lab/', '#zzz', true)).toBe('componentes');
    expect(labPlace('/lap/admin/catalog/tarjeta/', '', false)).toBe('componentes');
    expect(labPlace('/es/lap/admin/lab/noche/', '#C-12', false)).toBe('revisar');
    expect(labPlaceAddress('/es/lap/admin/lab/', 'probar')).toBe('/es/lap/admin/lab/#probar');
    expect(labPlaceAddress('/lap/admin/catalog/tarjeta/', 'hoy')).toBe('/lap/admin/lab/#hoy');
    expect(labPlaceAddress('/lap/admin/lab/', 'revisar')).toBe('/lap/admin/lab/noche/#revisar');
  });
});
