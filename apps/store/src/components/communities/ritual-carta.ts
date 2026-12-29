/**
 * Adaptador de la Carta V1 para un encuentro: convierte un `Ritual` real (y su comunidad) en la `Carta` de
 * 63 × 88 mm que pinta `lap/admin/CartaBaraja.astro`. Mismo precedente que `community-carta.ts`: sin datos de
 * ejemplo (lo que el encuentro no tiene no se pinta), sin tocar CartaBaraja ni RibeteCarta, y con lo que daba la
 * tarjeta anterior (enlace, cuenta atrás, fecha, lugar, modo, «de la ciudad», «celebrado», imagen propia).
 */
import type { SupportedLocale } from '@numinia/domain';
import type { Community, Ritual } from '../../lib/communities';
import { dayAndMonth, pick, pickList, ritualEndMs, whenShort } from '../../lib/communities';
import type { CommunitiesMessages } from '../../i18n/communities';
import type { Carta, Dato } from '../lap/admin/baraja-datos';

interface Words {
  readonly encounter: string;
  readonly community: string;
  readonly open: string;
}

export const WORDS: Readonly<Record<SupportedLocale, Words>> = {
  es: { encounter: 'Encuentro', community: 'Comunidad', open: 'Abrir el encuentro' },
  en: { encounter: 'Encounter', community: 'Community', open: 'Open the encounter' },
  ja: { encounter: '集まり', community: 'コミュニティ', open: '集まりを開く' },
  ko: { encounter: '모임', community: '커뮤니티', open: '모임 열기' },
  'pt-br': { encounter: 'Encontro', community: 'Comunidade', open: 'Abrir o encontro' },
};
const wordsOf = (locale: string): Words =>
  (WORDS as Readonly<Record<string, Words>>)[locale] ?? WORDS.en;

export interface RitualCartaInput {
  readonly ritual: Ritual;
  readonly community: Community;
  /** Every ritual of the register: only to number this one among its community's (by date). */
  readonly rituals: readonly Ritual[];
  readonly locale: string;
  readonly prefix: string;
  readonly ui: CommunitiesMessages;
  /** The word the platform's card uses for «encounter» in this language (i18n/card.ts). */
  readonly encounterWord?: string | undefined;
}

export interface RitualCarta {
  readonly carta: Carta;
  readonly href: string;
  /** Attributes of the card's root: the metric, the end moment the countdown hides it at, and the picture's tone. */
  readonly meta: Readonly<Record<string, string | number | undefined>>;
  /** The picture the house names for this encounter (its own, else its community's), or null: then the card's drawing shows. */
  readonly image: string | null;
  readonly held: boolean;
  /** The countdown line under the card (filled by Countdown.astro in the reader's browser). */
  readonly countdown: { readonly start: string; readonly end: number } | null;
}

const MODE_ICON = { 'in-person': 'users-three', online: 'monitor', mixed: 'compass' } as const;

export function cartaDeEncuentro(input: RitualCartaInput): RitualCarta {
  const { ritual: r, community: c, rituals, locale, prefix, ui } = input;
  const w = wordsOf(locale);
  const word = input.encounterWord ?? w.encounter;
  const held = r.status === 'held';
  const until = held ? undefined : ritualEndMs(r);
  const place = pick(r.where, locale);
  const kind = r.mode ? `${word} · ${ui.modes[r.mode]}` : word;
  const when = whenShort(r, locale);
  const d = dayAndMonth(r, locale);
  const href = `${prefix}/rituals/${r.id}/`;

  const strip: Dato[] = [];
  if (r.mode)
    strip.push({ icono: MODE_ICON[r.mode], etiqueta: ui.modes[r.mode], lectura: ui.modes[r.mode] });
  if (r.city) strip.push({ icono: 'planet', etiqueta: ui.ofTheCity, lectura: ui.ofTheCity });
  if (held) strip.push({ icono: 'check', etiqueta: ui.heldChip, lectura: ui.heldChip });
  if (strip.length === 0)
    strip.push({
      icono: 'users-three',
      etiqueta: w.community,
      lectura: `${w.community}: ${c.name}`,
    });

  const note = r.note ? pick(r.note, locale) : undefined;
  const programme = r.programme ? pickList(r.programme, locale).join(' · ') : '';
  const text = note ?? (programme !== '' ? programme : place);

  const order = rituals.filter((x) => x.community === r.community);
  const position = Math.max(1, order.findIndex((x) => x.id === r.id) + 1);

  const carta: Carta = {
    id: `enc-${r.id}`,
    abre: `enc-${r.id}`,
    familia: 'encuentro',
    tipo: kind,
    numero: String(position).padStart(2, '0'),
    nombre: pick(r.title, locale),
    icono: 'calendar-blank',
    arte: 'sello',
    tira: { tipo: 'iconos', items: strip.slice(0, 3) },
    texto: text,
    pie: [
      { icono: 'calendar-blank', valor: `${d.day} ${d.month}`, etiqueta: when, lectura: when },
      { icono: 'map-pin', etiqueta: ui.where, lectura: `${ui.where}: ${place}` },
    ],
    reverso: {
      titulo: kind,
      arte: 'diario',
      frase: [when],
      comunidad: c.name,
      datos: [[ui.where, place]],
    },
    ficha: { resumen: text, secciones: [{ titulo: w.open, texto: href }] },
  };

  const img = r.image?.src ?? c.image?.src ?? null;
  return {
    carta,
    href,
    image: img,
    held,
    countdown: until === undefined ? null : { start: r.start, end: until },
    meta: {
      'data-metric': 'ritual-card',
      'data-ritual': r.id,
      'data-until': until,
    },
  };
}
