/**
 * Carta V1 adapter for a world: turns a real `WorldCard` (lib/world-index.ts: what the fleet, the till and the
 * world's own `/status` said) into the 63 × 88 mm `Carta` that `lap/admin/CartaBaraja.astro` draws. No sample
 * data: a fact nobody said (people inside, AIs, state) is left out, never guessed; no rarity, no collection
 * number, no capacity. CartaBaraja and RibeteCarta are reused as they are. Keeps what the previous card gave
 * to the list, the search and the filters (`meta`), the link (`href`) and the words of the state and its note.
 */
import { AGORA_PLAZA, type SupportedLocale } from '@numinia/domain';
import { AHORA_UI } from '../../i18n/ahora';
import { CARD_UI } from '../../i18n/card';
import { fill } from '../../i18n/communities';
import { isWorldAddress } from '../../lib/world-address';
import { ownerLabel } from '../../lib/world-owner';
import { loopbackOriginOf } from '../../lib/local-cover';
import { worldCardHref, worldHref, worldLink } from '../../lib/mundos';
import { cardLine } from '../../lib/world-description-client';
import { filtersOf, withAis, type WorldCard } from '../../lib/world-index';
import type { Carta, Dato } from '../lap/admin/baraja-datos';
import { worldDescription } from './world-descriptions';

/**
 * A running world, a public one whose state nobody says (its community gives its address and the
 * fleet does not list it), or a private, local on-demand door.
 */
export function canEnterWorld(card: WorldCard, fixture: boolean): boolean {
  return (
    isWorldAddress(card.url) &&
    (card.state === 'on' ||
      (card.state === null && card.private !== true) ||
      (fixture &&
        card.private === true &&
        card.state === null &&
        loopbackOriginOf(card.url) !== null))
  );
}

interface Words {
  readonly ai: string;
  readonly isPublic: string;
  readonly isPrivate: string;
  readonly state: string;
  readonly inside: string;
  readonly ais: string;
  readonly open: string;
}
export const WORDS: Readonly<Record<SupportedLocale, Words>> = {
  es: {
    ai: 'IA',
    isPublic: 'Público',
    isPrivate: 'Privado',
    state: 'Estado',
    inside: 'Dentro',
    ais: 'IA dentro',
    open: 'Abrir el mundo',
  },
  en: {
    ai: 'AI',
    isPublic: 'Public',
    isPrivate: 'Private',
    state: 'State',
    inside: 'Inside',
    ais: 'AIs inside',
    open: 'Open the world',
  },
  ja: {
    ai: 'AI',
    isPublic: '公開',
    isPrivate: '非公開',
    state: '状態',
    inside: '中にいる人',
    ais: '中にいるAI',
    open: 'ワールドを開く',
  },
  ko: {
    ai: 'AI',
    isPublic: '공개',
    isPrivate: '비공개',
    state: '상태',
    inside: '안에 있는 사람',
    ais: '안에 있는 AI',
    open: '월드 열기',
  },
  'pt-br': {
    ai: 'IA',
    isPublic: 'Público',
    isPrivate: 'Privado',
    state: 'Estado',
    inside: 'Dentro',
    ais: 'IAs dentro',
    open: 'Abrir o mundo',
  },
};
const wordsOf = (locale: SupportedLocale): Words => WORDS[locale];

export interface WorldCartaInput {
  readonly card: WorldCard;
  readonly locale: SupportedLocale;
  /** The register's home, not every world held by the community's account. */
  readonly homeWorld?: string | null;
  /** On its community's own page the owner is known: the card says who may see the world instead. */
  readonly side?: 'city' | 'community';
}

export interface WorldCartaOut {
  readonly carta: Carta;
  /** Where the card leads: the world's page or its published address; null with neither. */
  readonly href: string | null;
  /** The community's page, for the owner line; null for a person's world. */
  readonly communityHref: string | null;
  /** The owner as the card names them. */
  readonly ownerName: string;
  /** What the filters, the sort and the bar's search read from the card (same attributes as the previous card). */
  readonly meta: Readonly<Record<string, string | number | undefined>>;
  /** The line the card says: the one its community wrote, or the one that explains the state, or ''. */
  readonly text: string;
  readonly state: {
    readonly id: 'on' | 'off' | 'works';
    readonly label: string;
    readonly note: string;
  } | null;
  /** The owner line split around the community's name (`{x}`). */
  readonly owner: readonly [string, string];
  /** People (and AIs) inside, as one sentence; null when the world did not say. */
  readonly insideText: string | null;
}

export function cartaDeMundo({
  card,
  locale,
  homeWorld,
  side = 'city',
}: WorldCartaInput): WorldCartaOut {
  const a = AHORA_UI[locale];
  const w = wordsOf(locale);
  const prefix = locale === 'en' ? '' : `/${locale}`;
  // Opening the engine first can commit a cross-origin guest visit before the pass arrives.
  const href =
    card.page === false
      ? worldLink(locale, card)
      : card.private
        ? worldHref(locale, card.id)
        : worldCardHref(locale, card);
  const st = card.state === null ? null : a.states[card.state];
  const state =
    card.state === null || st === null ? null : { id: card.state, label: st.label, note: st.note };

  const peopleText =
    card.inside === null
      ? null
      : card.inside === 0
        ? a.insideNone
        : card.inside === 1
          ? a.insideOne
          : fill(a.insideMany, { n: card.inside });
  const insideText =
    peopleText === null ? null : withAis(peopleText, card.ais, { one: a.aiOne, many: a.aiMany });
  const written = cardLine(worldDescription(card.community.id, card.id)?.card, locale);
  const text = written ?? st?.note ?? '';
  const ownerName = card.person ? ownerLabel(card.community.name, locale) : card.community.name;
  const commons = card.city && card.id === AGORA_PLAZA.id;
  const ownerWords = (commons ? a.keptBy : card.id === homeWorld ? a.homeOf : '{x}').split('{x}');
  const owner: readonly [string, string] = [ownerWords[0] ?? '', ownerWords[1] ?? ''];
  const ownerLine = `${owner[0]}${ownerName}${owner[1]}`;
  const kind = CARD_UI[locale].world;

  // The facts are written, not only drawn: owner (or access), state, people.
  const ownerDato: Dato = {
    icono: commons ? 'shield-check' : 'users-three',
    valor: ownerName,
    etiqueta: ownerLine,
    lectura: ownerLine,
  };
  const access = card.private === true ? w.isPrivate : w.isPublic;
  const accessDato: Dato = {
    icono: card.private === true ? 'lock-key' : 'globe',
    valor: access,
    etiqueta: access,
  };
  const insideDato: Dato =
    card.inside === null || insideText === null
      ? { icono: 'users', etiqueta: '' }
      : {
          icono: 'users',
          valor: card.ais ? `${card.inside} · ${card.ais} ${w.ai}` : String(card.inside),
          etiqueta: w.inside,
          lectura: insideText,
        };
  const stateDato: Dato = state
    ? {
        icono: 'pulse',
        valor: state.label,
        etiqueta: state.label,
        lectura: `${state.label}. ${state.note}`,
      }
    : { icono: 'planet', etiqueta: kind };

  const datos: [string, string][] = [];
  if (state) datos.push([w.state, state.label]);
  if (insideText !== null) datos.push([w.inside, insideText]);

  const carta: Carta = {
    id: `mundo-${card.id}`,
    abre: `mundo-${card.id}`,
    familia: 'mundo',
    tipo: kind,
    numero: '',
    nombre: card.name,
    icono: 'planet',
    arte: 'islas',
    tira: { tipo: 'iconos', items: [side === 'community' ? accessDato : ownerDato] },
    texto: text,
    pie: [stateDato, insideDato],
    // A private world (2026-12-16): the padlock in the middle of the foot, as a private community's.
    ...(card.private === true && side === 'city'
      ? { sello: { candado: true, etiqueta: a.filterPrivate } as const }
      : {}),
    reverso: {
      titulo: kind,
      arte: 'diario',
      frase: (state?.note ?? ownerLine).split('\n'),
      comunidad: ownerName,
      datos,
    },
    ficha: { resumen: text, secciones: href === null ? [] : [{ titulo: w.open, texto: href }] },
  };

  return {
    carta,
    href,
    communityHref: card.person ? null : `${prefix}/communities/${card.community.id}/`,
    ownerName,
    text,
    state,
    owner,
    insideText,
    meta: {
      'data-world-card': card.id,
      'data-filters': filtersOf(card).join(' '),
      'data-state': card.state ?? '',
      'data-sort-state': card.state === null ? undefined : { on: 0, works: 1, off: 2 }[card.state],
      'data-sort-world': card.name,
      'data-sort-owner': ownerName,
      'data-sort-inside': card.inside ?? undefined,
    },
  };
}
