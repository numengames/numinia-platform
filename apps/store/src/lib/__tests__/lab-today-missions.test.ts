import { describe, expect, it, vi } from 'vitest';
import { bookArray, readBook, shapeBook, BOOK_PATH } from '../lab-missions';
import {
  doneIn,
  findMissions,
  findPages,
  labAwake,
  readToday,
  shapeIndex,
  shapeToday,
  waitingOf,
} from '../lab-today';

const ORIGIN = 'http://127.0.0.1:4330';
const page = (missions: unknown): string =>
  `<script>window.MISIONES=${JSON.stringify(missions)};window.OTRA=[1];</script>`;
const answers = (body: string, status = 200): typeof fetch =>
  vi.fn(async () => new Response(body, { status })) as unknown as typeof fetch;
const breaks = vi.fn(async () => {
  throw new Error('off');
}) as unknown as typeof fetch;

const BOOK = [
  { id: 'A', titulo: 'Old', estado: 'hecha', fin: '2026-12-01T10:00:00Z' },
  { id: 'B', titulo: 'New "]" \\ one', estado: 'hecha', fin: '2026-12-20T10:00:00Z' },
  { id: 'C', titulo: 'No end', estado: 'hecha', fin: 'soon' },
  { id: 'C2', titulo: 'No end either', estado: 'hecha' },
  { id: 'D', titulo: 'Left', estado: 'otro' },
  {
    id: 'E',
    titulo: 'Moving',
    estado: 'curso',
    descripcion: 'Giro con peso',
    actividad: { agentes: 2 },
    dirige: 'Ursa',
    ejecuta: 'Ursa',
    pasos: [
      { titulo: 'One', estado: 'hecha', agente: 'Vega', hora: '2026-12-20T10:00:00Z' },
      { titulo: '' },
    ],
    criterios_estructurados: [{ texto: 'It turns', hecho: true }, { texto: 'Slow' }, {}],
    hallazgos: ['Slips', ' ', 3],
    dependencias: ['MIS-1'],
  },
  { id: 'F', titulo: 'Asks', estado: 'hecha', te_espera: 'say yes', resumen: 'Short' },
  { id: 'G' },
  'noise',
];

describe('the mission book', () => {
  it('reads the array the page carries, whatever its strings hold', () => {
    expect(bookArray(page([['x]'], 'a"]']))).toEqual([['x]'], 'a"]']);
    expect(bookArray('<p>nothing</p>')).toBeNull();
    expect(bookArray('window.MISIONES=[1,')).toBeNull();
    expect(bookArray('window.MISIONES=[1,]')).toBeNull();
    expect(shapeBook('<p>nothing</p>')).toBeNull();
  });

  it('puts what waits first and the newest done before the older', () => {
    const missions = shapeBook(page(BOOK)) ?? [];
    expect(missions.map((m) => m.id)).toEqual(['F', 'E', 'B', 'A', 'C', 'C2', 'D']);
    expect(missions[0]).toMatchObject({ state: 'waiting', waits: 'say yes', text: 'Short' });
    expect(missions[1]).toMatchObject({
      state: 'running',
      agents: 2,
      people: ['Ursa', 'Vega'],
      findings: ['Slips'],
      depends: ['MIS-1'],
      checks: [
        { text: 'It turns', done: true },
        { text: 'Slow', done: false },
      ],
    });
    expect(missions[1]?.steps).toHaveLength(1);
    expect(missions.at(-1)).toMatchObject({ state: 'closed', agents: null, end: null });
  });

  it('asks only the configured origin, keeps the answer a minute and never a failure', async () => {
    expect(await readBook(ORIGIN, breaks, 0)).toBeNull();
    expect(await readBook(ORIGIN, answers('', 500), 0)).toBeNull();
    expect(await readBook(ORIGIN, answers('<p></p>'), 0)).toBeNull();
    const good = answers(page(BOOK));
    expect(await readBook(ORIGIN, good, 0)).toHaveLength(7);
    expect(await readBook(ORIGIN, good, 59_000)).toHaveLength(7);
    expect(good).toHaveBeenCalledTimes(1);
    expect(vi.mocked(good).mock.calls[0]?.[0]).toBe(`${ORIGIN}${BOOK_PATH}`);
    await readBook(ORIGIN, good, 61_000);
    await readBook('http://127.0.0.1:9', good);
    expect(good).toHaveBeenCalledTimes(3);
  });
});

const TODAY = {
  ok: true,
  decisiones: [{ id: 'D-1', titulo: 'Which', dias: 3 }, { id: 'D-2', titulo: 'What' }, { id: 'x' }],
  revision: [{ id: '26-a', titulo: 'Change' }],
  validar: null,
  servicios: [
    { nombre: 'Forge', puerto: 3300, responde: true },
    { nombre: 'Range', puerto: 'x', responde: false },
  ],
  marcha: {
    misiones: [{ id: 'M', titulo: 'Go', inicio: '2026-12-20T10:00:00Z', agentes: 2 }, { id: 'N' }],
    sueltos: 4,
  },
  cambios: [{ titulo: 'New', version: 'v1', cuando: 'x' }, {}],
};

describe('today', () => {
  it('shapes what the workshop gives and tells «not read» from «nothing»', () => {
    const today = shapeToday(TODAY);
    expect(today).toEqual({
      decisions: [
        { id: 'D-1', title: 'Which', days: 3 },
        { id: 'D-2', title: 'What', days: null },
      ],
      changes: [{ id: '26-a', title: 'Change' }],
      validate: null,
      silent: [{ name: 'Range', port: null }],
      running: [{ id: 'M', title: 'Go', since: '2026-12-20T10:00:00Z', agents: 2 }],
      loose: 4,
      news: [{ title: 'New', version: 'v1', when: null }],
    });
    expect(today && waitingOf(today)).toBe(4);
    expect(shapeToday({ ok: true })).toMatchObject({ running: null, loose: 0 });
    expect(shapeToday({ ok: false })).toBeNull();
    expect(shapeToday([])).toBeNull();
  });

  it('is null when the workshop does not answer', async () => {
    expect(await readToday(ORIGIN, answers(JSON.stringify(TODAY)))).not.toBeNull();
    expect(await readToday(ORIGIN, breaks)).toBeNull();
    expect(await labAwake(ORIGIN, answers('{}'))).toBe(true);
    expect(await labAwake(ORIGIN, answers('{}', 503))).toBe(false);
  });
});

describe('the search of the five rooms', () => {
  const INDEX = [
    { t: 'Peso', d: 'Biblioteca › Movimientos', u: 'giro.html#a', x: 'El giro' },
    { t: 'Diseño del giro', d: 'Hoy', u: 'index.html' },
    { t: 'Away', d: 'Hoy', u: 'https://example.com/giro' },
    { t: 'Broken', d: 'Hoy', u: 'http://[' },
    { t: 'Nowhere', d: 'Otra', u: 'a.html' },
    { t: 'No room', u: 'a.html' },
    { t: 'No address', d: 'Hoy' },
  ];

  it('keeps only places of the workshop itself', () => {
    expect(shapeIndex(ORIGIN, INDEX).map((item) => [item.name, item.room, item.place])).toEqual([
      ['Peso', 'biblioteca', 'Movimientos'],
      ['Diseño del giro', 'hoy', null],
    ]);
    expect(shapeIndex(ORIGIN, null)).toEqual([]);
  });

  it('finds without accents, names first, and asks for every word', async () => {
    const index = answers(JSON.stringify(INDEX));
    const names = async (query: string) =>
      (await findPages(ORIGIN, query, index).catch(() => [])).map((item) => item.name);
    expect(await names('GIRO')).toEqual(['Diseño del giro', 'Peso']);
    expect(
      (await findPages(ORIGIN, 'diseno giro', answers(JSON.stringify(INDEX)))).map((i) => i.name),
    ).toEqual(['Diseño del giro']);
    expect(await findPages(ORIGIN, '  ', answers(JSON.stringify(INDEX)))).toEqual([]);
  });

  it('finds missions by title, id or text', () => {
    const missions = shapeBook(page(BOOK)) ?? [];
    expect(findMissions(missions, 'giro')).toMatchObject([{ mission: 'E', room: 'misiones' }]);
    expect(findMissions(missions, 'old')).toMatchObject([{ id: 'mission:A', text: '' }]);
  });

  it('gives what was done in a month, by the day of the house', () => {
    const missions =
      shapeBook(
        page([
          {
            id: 'A',
            titulo: 'Diseño',
            estado: 'hecha',
            fin: '2026-11-30T23:30:00Z',
            area: 'motor',
          },
          {
            id: 'B',
            titulo: 'Other',
            resumen: 'words',
            estado: 'hecha',
            fin: '2026-12-20T10:00:00Z',
          },
          { id: 'C', titulo: 'Before', estado: 'hecha', fin: '2026-11-02T10:00:00Z' },
          { id: 'D', titulo: 'No end', estado: 'hecha' },
          { id: 'E', titulo: 'Going', estado: 'curso', fin: '2026-12-20T10:00:00Z' },
        ]),
      ) ?? [];
    expect(doneIn(missions, '2026-12', '').map((item) => [item.id, item.day])).toEqual([
      ['B', '2026-12-20'],
      ['A', '2026-12-01'],
    ]);
    expect(doneIn(missions, '2026-12', 'diseno')).toEqual([
      { id: 'A', title: 'Diseño', area: 'motor', day: '2026-12-01' },
    ]);
  });
});
