/**
 * Adaptador de la Carta V1 para una comunidad: convierte una `Community` real (y sus encuentros reales)
 * en la `Carta` de 63 × 88 mm que pinta `lap/admin/CartaBaraja.astro`. Sin datos de ejemplo: todo sale del
 * registro; lo que no existe no se pinta. No toca CartaBaraja ni RibeteCarta (se reutilizan tal cual).
 * Conserva lo que la tarjeta anterior daba a la lista y al buscador (`meta`) y el enlace (`href`).
 */
import type { SupportedLocale } from '@numinia/domain';
import type { Community, Ritual } from '../../lib/communities';
import {
  monogram,
  dayAndMonth,
  held,
  nextRitualOf,
  pick,
  placesLine,
  ritualsOf,
  whenShort,
  yearOf,
} from '../../lib/communities';
import { cardLang } from '../../lib/community-overlay';
import { fill, type CommunitiesMessages } from '../../i18n/communities';
import type { Carta, Dato } from '../lap/admin/baraja-datos';
import { fitsNote, notaBreve, resumenBreve } from './community-carta-frase';

interface Words {
  readonly places: string;
  readonly links: string;
  readonly held: string;
  readonly access: string;
  readonly public: string;
  readonly house: string;
  readonly world: string;
  readonly open: string;
}
export const WORDS: Readonly<Record<SupportedLocale, Words>> = {
  es: {
    places: 'Lugares',
    links: 'Enlaces',
    held: 'Encuentros celebrados',
    access: 'Acceso',
    public: 'Pública',
    house: 'Privada',
    world: 'Mundo 3D',
    open: 'Abrir la comunidad',
  },
  en: {
    places: 'Places',
    links: 'Links',
    held: 'Gatherings held',
    access: 'Access',
    public: 'Public',
    house: 'Private',
    world: '3D world',
    open: 'Open the community',
  },
  ja: {
    places: '場所',
    links: 'リンク',
    held: '開催した集まり',
    access: '参加方法',
    public: '公開',
    house: '非公開',
    world: '3Dワールド',
    open: 'コミュニティを開く',
  },
  ko: {
    places: '장소',
    links: '링크',
    held: '개최한 모임',
    access: '입장',
    public: '공개',
    house: '비공개',
    world: '3D 월드',
    open: '커뮤니티 열기',
  },
  'pt-br': {
    places: 'Lugares',
    links: 'Links',
    held: 'Encontros realizados',
    access: 'Acesso',
    public: 'Pública',
    house: 'Privada',
    world: 'Mundo 3D',
    open: 'Abrir a comunidade',
  },
};
const wordsOf = (locale: string): Words =>
  (WORDS as Readonly<Record<string, Words>>)[locale] ?? WORDS.en;

export interface CommunityCarta {
  readonly carta: Carta;
  /** Where the card leads (the community's page unless told). */
  readonly href: string;
  /** What the index's search, sort and filters read from the card (same attributes as the previous card). */
  readonly meta: Readonly<Record<string, string | number | undefined>>;
  /** Access of the community, as the card's back says it. */
  readonly access: 'public' | 'house';
  /** Its OWN logo (a file of the house's folder), or null: then the card reserves its initials, never another's logo. */
  readonly logo: string | null;
  readonly logoGround: 'dark' | 'light';
  /** The initials the card reserves when the community has no logo. */
  readonly iniciales: string;
  /** The row of the list view (same data). */
  readonly fila: {
    readonly name: string;
    readonly place: string;
    readonly next: string;
    readonly held: string;
  };
  readonly accessWords: { readonly public: string; readonly house: string };
}

export interface CommunityCartaInput {
  readonly community: Community;
  readonly rituals: readonly Ritual[];
  readonly locale: string;
  readonly prefix: string;
  readonly ui: CommunitiesMessages;
  readonly searchText?: string | undefined;
  readonly href?: string | undefined;
}

export function cartaDeComunidad(input: CommunityCartaInput): CommunityCarta {
  const { community: c, rituals, locale, prefix, ui, searchText, href } = input;
  const w = wordsOf(locale);
  const own = ritualsOf(c.id, rituals);
  const next = nextRitualOf(c.id, rituals);
  const last = held(own)[0];
  const place = placesLine(c.places, locale);

  let foot: string;
  if (next) foot = `${ui.nextRitual}: ${pick(next.title, locale)} · ${whenShort(next, locale)}`;
  else if (c.weekly.length > 0)
    foot = `${ui.weekly}: ${c.weekly.map((e) => pick(e.name, locale)).join(' · ')}`;
  else if (last)
    foot = `${ui.lastRitual}: ${pick(last.title, locale)} · ${whenShort(last, locale)} ${yearOf(last)}`;
  else foot = `${ui.nextRitual}: ${ui.toAnnounce}`;

  const strip: Dato[] = [
    {
      icono: 'map-pin',
      valor: String(c.places.length),
      etiqueta: w.places,
      lectura: `${w.places}: ${place}`,
    },
  ];
  if (c.state === 'founder')
    strip.push({ icono: 'shield-check', etiqueta: ui.founder, lectura: ui.founder });
  if (c.operator)
    strip.push({
      icono: 'users-three',
      etiqueta: fill(ui.runBy, { x: c.operator }),
      lectura: fill(ui.runBy, { x: c.operator }),
    });
  if (c.weekly.length > 0 && strip.length < 3)
    strip.push({
      icono: 'calendar-blank',
      valor: String(c.weekly.length),
      etiqueta: ui.weekly,
      lectura: `${ui.weekly}: ${c.weekly.map((e) => pick(e.name, locale)).join(', ')}`,
    });
  if (c.links.length > 0 && strip.length < 3)
    strip.push({
      icono: 'compass',
      valor: String(c.links.length),
      etiqueta: w.links,
      lectura: `${w.links}: ${c.links.map((l) => l.label).join(', ')}`,
    });

  const when: Dato = next
    ? (() => {
        const d = dayAndMonth(next, locale);
        return {
          icono: 'calendar-blank',
          valor: `${d.day} ${d.month}`,
          etiqueta: ui.nextRitual,
          lectura: foot,
        } satisfies Dato;
      })()
    : { icono: 'calendar-blank', etiqueta: ui.nextRitual, lectura: foot };
  const heldCount = held(own).length;
  const done: Dato = {
    icono: 'check',
    valor: String(heldCount),
    etiqueta: w.held,
    lectura: `${w.held}: ${heldCount}`,
  };

  const access = c.visibility === 'public' ? 'public' : 'house';
  // The back's sentence: what the community does; failing that, the foot of the card (its shorter form if it does not fit).
  const footShort = next
    ? `${ui.nextRitual}: ${whenShort(next, locale)}`
    : c.weekly.length > 0
      ? `${ui.weekly}: ${pick(c.weekly[0]!.name, locale)}`
      : foot;
  const does = c.does ? pick(c.does, locale) : fitsNote(foot) ? foot : footShort;
  const target = href ?? `${prefix}/communities/${c.id}/`;
  const kind = pick(c.kind, locale);

  const datos: [string, string][] = [
    [w.places, place],
    [w.access, access === 'public' ? w.public : w.house],
  ];

  const carta: Carta = {
    id: `com-${c.id}`,
    abre: `com-${c.id}`,
    familia: 'comunidad',
    tipo: kind,
    numero: String(own.length).padStart(2, '0'),
    nombre: c.name,
    icono: 'users-three',
    arte: 'sello',
    tira: { tipo: 'iconos', items: strip.slice(0, 3) },
    // The card holds one short sentence (the same function as the browser's); the sheet below keeps the original.
    texto: resumenBreve(pick(c.summary, locale)),
    pie: [when, done],
    reverso: {
      titulo: kind,
      arte: 'diario',
      frase: [notaBreve(does)],
      datos,
    },
    ficha: {
      resumen: pick(c.summary, locale),
      secciones: [{ titulo: w.open, texto: target }],
    },
  };

  return {
    carta,
    href: target,
    access,
    logo: c.logo ?? null,
    logoGround: c.logoGround ?? 'dark',
    iniciales: monogram(c.name),
    fila: {
      name: c.name,
      place,
      next: next ? whenShort(next, locale) : c.weekly.length > 0 ? ui.weekly : '—',
      held: String(heldCount),
    },
    accessWords: { public: w.public, house: w.house },
    meta: {
      'data-metric': 'community-card',
      'data-community': c.id,
      'data-search': searchText,
      'data-places': c.places.join(' '),
      'data-sort-name': c.name,
      'data-sort-place': place,
      'data-sort-next': next ? Date.parse(next.start) : undefined,
      'data-sort-held': heldCount,
      'data-sort-access': access === 'public' ? w.public : w.house,
      'data-visibility': c.visibility,
      'data-state': c.state,
      // The city's own is not one of its communities: only whoever is in it sees it, among theirs.
      'data-mine-only': c.state === 'founder' ? '' : undefined,
      'data-lang-kind': cardLang(c.kind, locale),
      'data-lang-summary': cardLang(c.summary, locale),
      'data-lang-does': locale === 'es' || locale === 'en' ? locale : undefined,
    },
  };
}
