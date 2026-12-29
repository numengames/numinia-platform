/** The laboratory's machines as the shared list pieces want them. Times are UTC, as everywhere in the city. */
import type { SupportedLocale } from '@numinia/domain';
import { fill } from '../../i18n/communities';
import type { LabMachineWords } from '../../i18n/lab-infraestructura';
import { localeHref } from '../../lib/app-nav';
import {
  leftOf,
  type LabLoad,
  type LabMachines,
  type LabMind,
  type MindToday,
} from '../../lib/lab-machines';
import { NO_DATA, type Column, type ListItem, type PieceIcon } from '../piezas/tipos';

/** Where the notice waits to be copied. */
export const NOTICE_ID = 'infra-notice';
export const LOAD_ID = 'load';

export const machinesHref = (locale: SupportedLocale, open?: string): string =>
  localeHref(locale, '/lap/admin/lab/infraestructura/') + (open ? `?ver=${open}` : '');

export const clock = (at: number): string => `${new Date(at).toISOString().slice(11, 16)} UTC`;
export const percent = (value: number | null): string =>
  value === null ? NO_DATA : `${String(value)} %`;
export const mindName = (mind: LabMind, w: LabMachineWords): string =>
  w.minds[mind.id] ?? mind.name;

export const workedWords = (
  spent: Pick<MindToday, 'calls' | 'written'>,
  locale: SupportedLocale,
  w: LabMachineWords,
): string => {
  const said = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 });
  return fill(w.worked, { calls: said.format(spent.calls), tokens: said.format(spent.written) });
};

export const machineColumns = (w: LabMachineWords): Column[] => [
  { key: 'name', label: w.columns.name, alphabetical: true },
  { key: 'is', label: w.columns.is },
  { key: 'why', label: w.columns.why, fixed: true },
  { key: 'state', label: w.columns.state, numeric: true },
];

/** Processor, memory and graphics in one figure; an old reading is no figure. */
function loadWords(load: LabLoad | null): string {
  if (load === null || load.stale) return NO_DATA;
  const figures = [load.cpu, load.memory, load.graphics];
  if (figures.every((value) => value === null)) return NO_DATA;
  return `${figures.map((value) => value ?? NO_DATA).join(' · ')} %`;
}

export function noticeOf(all: LabMachines, w: LabMachineWords, now: number): string {
  const what = all.services
    .filter((service) => !service.up)
    .map(({ id, port }) => fill(w.noticeOne, { name: w.services[id][0], port }))
    .join(', ');
  return fill(w.notice, { what, time: clock(now) });
}

interface Drawn {
  readonly id: string;
  readonly name: string;
  readonly kind: 'service' | 'computer' | 'mind' | 'device';
  readonly why: string;
  readonly state: string;
  /** What fails goes first; what is unknown, last. */
  readonly rank: 0 | 1 | 2 | 3;
  readonly does: string;
  readonly href: string | undefined;
}

const ICON: Readonly<Record<Drawn['kind'], PieceIcon>> = {
  service: 'globe',
  computer: 'monitor',
  mind: 'robot',
  device: 'package',
};

function itemOf(one: Drawn, w: LabMachineWords): ListItem {
  return {
    id: one.id,
    name: one.name,
    kind: w.kinds[one.kind],
    icon: ICON[one.kind],
    href: one.href,
    top: [{ icono: 'lightning', etiqueta: w.columns.state, valor: one.state }],
    text: one.why,
    bottom: one.href ? [{ icono: 'compass', etiqueta: one.does, valor: one.does }] : [],
    cells: {
      is: w.kinds[one.kind],
      why: one.why,
      state: { text: one.state, sort: one.rank },
    },
    filters: [one.kind, ...(one.kind === 'service' ? [one.rank === 0 ? 'down' : 'up'] : [])],
  };
}

export function machineItems(
  all: LabMachines,
  origin: string,
  locale: SupportedLocale,
  w: LabMachineWords,
): ListItem[] {
  const load = loadWords(all.load);
  const { cable } = all;
  const workshop = all.services.find((service) => service.id === 'workshop');
  const drawn: Drawn[] = [
    ...all.services.map(({ id, up, href }): Drawn => ({
      id,
      name: w.services[id][0],
      kind: 'service',
      why: w.services[id][1],
      state: up ? w.up : w.down,
      rank: up ? 1 : 0,
      does: up ? w.open : w.copy,
      href: up ? (href ?? undefined) : `#${NOTICE_ID}`,
    })),
    {
      id: LOAD_ID,
      name: w.load,
      kind: 'computer',
      why: w.loadWhy,
      state: load,
      rank: load === NO_DATA ? 3 : 2,
      does: w.loadOpen,
      href: machinesHref(locale, LOAD_ID),
    },
    ...(all.minds ?? []).map((mind): Drawn => {
      const left = leftOf(mind);
      return {
        id: mind.id,
        name: mindName(mind, w),
        kind: 'mind',
        why: mind.today?.calls ? `${w.today}: ${workedWords(mind.today, locale, w)}` : w.mindWhy,
        state: left === null ? NO_DATA : fill(w.left, { n: left }),
        rank: left === null ? 3 : 2,
        does: w.mindOpen,
        href: machinesHref(locale, mind.id),
      };
    }),
    {
      // The workshop does not say whether the deck is plugged in.
      id: 'deck',
      name: w.deck,
      kind: 'device',
      why: w.deckWhy,
      state: NO_DATA,
      rank: 3,
      does: w.open,
      href: workshop?.up && workshop.href ? `${origin}/botonera.html` : undefined,
    },
    {
      id: 'handhelds',
      name: w.handhelds,
      kind: 'device',
      why: w.handheldsWhy,
      state:
        cable === null
          ? NO_DATA
          : cable === 'not-looked'
            ? w.notLooked
            : fill(w.cable, { n: cable }),
      rank: cable === null ? 3 : 2,
      does: w.look,
      href: localeHref(locale, '/lap/admin/lab/probar/?ver=empezar'),
    },
  ];
  return drawn
    .map((one, at) => ({ one, at }))
    .sort((a, b) => Number(a.one.rank !== 0) - Number(b.one.rank !== 0) || a.at - b.at)
    .map(({ one }) => itemOf(one, w));
}
