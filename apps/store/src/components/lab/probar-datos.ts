/** The laboratory's sessions as the shared list pieces want them. Times are UTC, as everywhere in the city. */
import type { SupportedLocale } from '@numinia/domain';
import { fill } from '../../i18n/communities';
import type { LabTestWords, TestKind } from '../../i18n/lab-probar';
import { localeHref } from '../../lib/app-nav';
import type { LabSession, SessionFinding } from '../../lib/lab-sessions';
import type { Column, ListItem, PieceIcon } from '../piezas/tipos';

export const TEST_PATH = '/lap/admin/lab/probar/';
export const KIND_ICON: Readonly<Record<TestKind, PieceIcon>> = {
  platform: 'globe',
  engine: 'cube',
  archive: 'book-open',
  ai: 'robot',
};

/** This room with one thing open. */
export const roomHref = (locale: SupportedLocale, query = ''): string =>
  `${localeHref(locale, TEST_PATH)}${query}`;
export const sessionHref = (locale: SupportedLocale, key: string): string =>
  roomHref(locale, `?prueba=${key}`);
export const mediaHref = (key: string, what?: number | 'video'): string => {
  const asked = what === undefined ? '' : what === 'video' ? '&video=1' : `&photo=${what}`;
  return `/api/admin/lab-session?session=${key}${asked}`;
};

/** Minutes and seconds into a session. */
export function minuteOf(at: number | null): string | undefined {
  if (at === null) return undefined;
  const total = Math.floor(at);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export function lengthOf(seconds: number | null, w: LabTestWords): string | undefined {
  if (seconds === null) return undefined;
  return seconds < 60 ? w.under : fill(w.minutes, { n: Math.round(seconds / 60) });
}

export function foundOf(n: number, w: LabTestWords): string {
  return n === 0 ? w.found.none : n === 1 ? w.found.one : fill(w.found.many, { n });
}

/** Device, graphics card and API, as far as the session says. */
const rigOf = (session: LabSession, w: LabTestWords): string =>
  [session.device ? w.deviceShort[session.device] : null, session.gpu, session.api]
    .filter((part) => part !== null)
    .join(' · ');

/** The findings of a test and, when the mission board could be read, how many are missions. */
function footOf(session: LabSession, w: LabTestWords): string {
  const found = foundOf(session.findings.length, w);
  if (!session.findings.length || session.findings.some((one) => one.mission === null))
    return found;
  const n = session.findings.filter((one) => one.mission !== 'none').length;
  return fill(n ? w.alreadyMissions : w.unreviewed, { found, n });
}

const shortDay = (locale: SupportedLocale, at: number | null): string | undefined =>
  at === null
    ? undefined
    : new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
        at,
      );
const dayAndHour = (locale: SupportedLocale, at: number | null): string | undefined =>
  at === null
    ? undefined
    : new Intl.DateTimeFormat(locale, {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'UTC',
      }).format(at);

const labelsOf = (session: LabSession): string[] => [
  session.kind,
  ...(session.who ? [session.who.agent ? 'agent' : 'person'] : []),
  ...(session.device ? [session.device] : []),
];
const isMine = (session: LabSession): boolean => session.who !== null && !session.who.agent;

export const testColumns = (w: LabTestWords): Column[] => [
  { key: 'name', label: w.columns.test, alphabetical: true },
  { key: 'who', label: w.columns.who },
  { key: 'where', label: w.columns.where },
  { key: 'when', label: w.columns.when, numeric: true },
  { key: 'length', label: w.columns.length, numeric: true },
  { key: 'found', label: w.columns.found, numeric: true },
];

export function testItem(session: LabSession, locale: SupportedLocale, w: LabTestWords): ListItem {
  const length = lengthOf(session.seconds, w);
  const found = footOf(session, w);
  const rig = rigOf(session, w);
  const name = session.world
    ? `${w.kinds[session.kind]} · ${session.world}`
    : w.kinds[session.kind];
  const [first] = session.screens;
  const when = shortDay(locale, session.start);
  const { phase } = session.processing;
  const state = phase === 'ready' ? found : w.sheet[phase];
  return {
    id: session.key,
    name,
    href: sessionHref(locale, session.key),
    kind: w.test,
    icon: KIND_ICON[session.kind],
    text: rig,
    ...(first ? { image: { src: mediaHref(session.key, first.photo) } } : {}),
    mine: isMine(session),
    top: [
      { icono: 'calendar-blank', etiqueta: w.columns.when, valor: when ?? '—' },
      { icono: 'hourglass', etiqueta: w.columns.length, valor: length ?? '—' },
    ],
    bottom: [{ icono: 'scroll', etiqueta: w.columns.found, valor: state }],
    cells: {
      who: session.who?.name,
      where: session.device ? w.devices[session.device] : undefined,
      when: { text: when ?? '', sort: session.start ?? undefined },
      length: { text: length ?? '', sort: session.seconds ?? undefined },
      found: { text: state, sort: session.findings.length },
    },
    // A test with findings answers to «finding» too, or that filter would be off in the list of tests.
    filters: ['test', ...(session.findings.length ? ['finding'] : []), ...labelsOf(session)],
    search: [
      name,
      rig,
      session.who?.name ?? '',
      when ?? '',
      ...session.findings.map((one) => one.text),
      ...session.said.map((line) => line.text),
    ].join(' '),
  };
}

export const findingColumns = (w: LabTestWords): Column[] => [
  { key: 'name', label: w.columns.finding, alphabetical: true },
  { key: 'where', label: w.columns.where },
  { key: 'when', label: w.columns.when, numeric: true },
  { key: 'mission', label: w.columns.mission },
  { key: 'state', label: w.columns.state },
];

const findingName = (one: SessionFinding, w: LabTestWords): string => {
  if (one.verdict === null) return one.text;
  return `${one.text} · ${one.verdict === 'partly' ? w.verdicts.en_parte : w.verdicts.no_pasa}`;
};
const missionOf = (one: SessionFinding, w: LabTestWords): string =>
  one.mission === null ? '—' : w.missions[one.mission];
const stateOf = (one: SessionFinding, w: LabTestWords): string =>
  one.state === null ? '—' : w.states[one.state];

export function findingItems(
  session: LabSession,
  locale: SupportedLocale,
  w: LabTestWords,
): ListItem[] {
  return session.findings.map((one, index) => {
    const at = session.start === null ? null : session.start + (one.at ?? 0) * 1000;
    return {
      id: `${session.key}/${index}`,
      name: findingName(one, w),
      href: sessionHref(locale, session.key),
      kind: w.finding,
      icon: 'lightning',
      ...(one.where ? { text: one.where } : {}),
      top: [
        { icono: 'calendar-blank', etiqueta: w.columns.when, valor: dayAndHour(locale, at) ?? '—' },
      ],
      bottom: [
        { icono: 'scroll', etiqueta: w.columns.mission, valor: missionOf(one, w) },
        { icono: 'check', etiqueta: w.columns.state, valor: stateOf(one, w) },
      ],
      cells: {
        where: w.kinds[session.kind],
        when: { text: dayAndHour(locale, at) ?? '', sort: at ?? undefined },
        mission: missionOf(one, w),
        state: stateOf(one, w),
      },
      filters: ['finding', ...labelsOf(session)],
      mine: isMine(session),
    };
  });
}

export interface OutMission {
  readonly text: string;
  readonly device: LabSession['device'];
  readonly minute: string | undefined;
  readonly href: string;
  readonly state: string;
}

/** The findings that became missions, in the sessions' own order. */
export const outMissions = (
  sessions: readonly LabSession[],
  locale: SupportedLocale,
  w: LabTestWords,
): OutMission[] =>
  sessions.flatMap((session) =>
    session.findings
      .filter((one) => one.mission === 'doing' || one.mission === 'done')
      .map((one) => ({
        text: one.text,
        device: session.device,
        minute: minuteOf(one.at),
        href: sessionHref(locale, session.key),
        state:
          one.mission === 'doing'
            ? w.out.doing
            : one.state === 'solved'
              ? w.out.solved
              : w.out.check,
      })),
  );
