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
export const mediaHref = (key: string, photo?: number): string =>
  `/api/admin/lab-session?session=${key}${photo === undefined ? '' : `&photo=${photo}`}`;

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

function madeOf(session: LabSession, w: LabTestWords): string {
  const where = session.device ? w.devices[session.device] : '—';
  if (!session.who) return session.device ? fill(w.madeOn, { where }) : '';
  return fill(session.who.agent ? w.madeByAgent : w.madeBy, { who: session.who.name, where });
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

/**
 * Photos drawn in one open test: the rest keep their icon and open with «See». The doorman gives the
 * management rooms 60 reads a minute between all of them (lib/rate-limit.ts), so the journal draws none.
 */
const PHOTOS_DRAWN = 24;
const labelsOf = (session: LabSession): string[] => [
  session.kind,
  ...(session.who ? [session.who.agent ? 'agent' : 'person'] : []),
];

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
  const found = foundOf(session.findings.length, w);
  const made = madeOf(session, w);
  const when = shortDay(locale, session.start);
  return {
    id: session.key,
    name: w.kinds[session.kind],
    href: sessionHref(locale, session.key),
    kind: w.test,
    icon: KIND_ICON[session.kind],
    text: made,
    top: [
      { icono: 'calendar-blank', etiqueta: w.columns.when, valor: when ?? '—' },
      { icono: 'hourglass', etiqueta: w.columns.length, valor: length ?? '—' },
    ],
    bottom: [{ icono: 'scroll', etiqueta: w.columns.found, valor: found }],
    cells: {
      who: session.who?.name,
      where: session.device ? w.devices[session.device] : undefined,
      when: { text: when ?? '', sort: session.start ?? undefined },
      length: { text: length ?? '', sort: session.seconds ?? undefined },
      found: { text: found, sort: session.findings.length },
    },
    // A test with findings answers to «finding» too, or that filter would be off in the list of tests.
    filters: ['test', ...(session.findings.length ? ['finding'] : []), ...labelsOf(session)],
    search: [
      w.kinds[session.kind],
      made,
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
    };
  });
}

export const insideColumns = (w: LabTestWords): Column[] => [
  { key: 'name', label: w.columns.finding, alphabetical: true },
  { key: 'is', label: w.columns.is },
  { key: 'minute', label: w.columns.minute, numeric: true },
  { key: 'state', label: w.columns.state },
];

/** What one test holds: its findings, the screens it went through and what was said. */
export function insideItems(session: LabSession, w: LabTestWords): ListItem[] {
  const minute = (at: number | null) => ({
    top: [{ icono: 'hourglass' as const, etiqueta: w.columns.minute, valor: minuteOf(at) ?? '—' }],
    cell: { text: minuteOf(at) ?? '', sort: at ?? undefined },
  });
  const findings = session.findings.map((one, index): ListItem => {
    const { top, cell } = minute(one.at);
    return {
      id: `finding-${index}`,
      name: findingName(one, w),
      kind: w.finding,
      icon: 'lightning',
      ...(one.where ? { text: one.where } : {}),
      top,
      bottom: [
        { icono: 'scroll', etiqueta: w.columns.mission, valor: missionOf(one, w) },
        { icono: 'check', etiqueta: w.columns.state, valor: stateOf(one, w) },
      ],
      cells: { is: w.finding, minute: cell, state: stateOf(one, w) },
      filters: ['finding'],
      ...(one.mission === 'none'
        ? { actions: [{ id: 'mission', label: w.createMission, soon: true }] }
        : {}),
    };
  });
  const screens = session.screens.map((one, index): ListItem => {
    const { top, cell } = minute(one.at);
    const href = mediaHref(session.key, one.photo);
    return {
      id: `screen-${index}`,
      name: one.name ?? w.shot,
      href,
      kind: w.screen,
      icon: 'monitor',
      ...(index < PHOTOS_DRAWN ? { image: { src: href } } : {}),
      top,
      cells: { is: w.screen, minute: cell },
      filters: ['screen'],
      actions: [{ id: 'see', label: w.see, href }],
    };
  });
  if (session.said.length === 0) return [...findings, ...screens];
  const length = lengthOf(session.seconds, w) ?? '—';
  return [
    ...findings,
    ...screens,
    {
      id: 'said',
      name: w.said,
      href: '#said',
      kind: w.voice,
      icon: 'scroll',
      top: [{ icono: 'hourglass', etiqueta: w.columns.length, valor: length }],
      cells: { is: w.voice },
      filters: ['voice'],
      search: session.said.map((line) => line.text).join(' '),
      actions: [{ id: 'read', label: w.read, href: '#said' }],
    },
  ];
}
