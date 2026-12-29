/**
 * Carta V1 adapter for a THING of a home (a service, a piece, a key, a mission, a decision, a paper, a shelf of the
 * archive, a room): turns the item every room already hands to CasaLista (the same shape that fed the platform's
 * Card) into the 63 × 88 mm `Carta` that `lap/admin/CartaBaraja.astro` draws. No sample data: everything comes from
 * the item; a fact nobody said is left out, no collection number. CartaBaraja and RibeteCarta are reused as they are.
 * Keeps what the previous card gave to the list, the search and the filters (`meta`) and the link (`href`).
 * An agent (`persona`) goes through the people's adapter (carta-persona.ts), the same one the members use.
 */
import type { SupportedLocale } from '@numinia/domain';
import type { Carta, Dato, IconoTipo } from '../lap/admin/baraja-datos';
import type { IconoBaraja } from '../lap/admin/baraja-iconos';
import { notaBreve, resumenBreve } from '../communities/community-carta-frase';
import { DECK_UI } from '../../i18n/deck';
import { LIST_TOOLBAR_UI } from '../../i18n/list-toolbar';
import { cartaDeAgente, type AgenteCartaInput } from './carta-persona';

export interface CasaCartaItem {
  readonly id: string;
  readonly href?: string | undefined;
  readonly kind: string;
  readonly name: string;
  readonly icon: string;
  readonly image?: { readonly src: string; readonly alt: string } | undefined;
  readonly fact: string;
  readonly text?: string | undefined;
  readonly mark?: { readonly label: string; readonly tono?: string | undefined } | undefined;
  readonly chips: readonly { readonly label: string; readonly tono?: string | undefined }[];
  readonly f: Readonly<Record<string, string>>;
  readonly sort?: Readonly<Record<string, string | number>> | undefined;
  /** An agent of the community: drawn with the people's carta. */
  readonly agente?: Omit<AgenteCartaInput, 'id' | 'nombre'> | undefined;
}

export interface CasaCartaContext {
  /** The list's id (rooms share ids across a page: the carta's id carries it). */
  readonly lista: string;
  /** The column's name for the fact («Dónde corre»). */
  readonly dato: string;
  /** What the list holds, plural («servicios y piezas»), for a thing without a kind. */
  /** The language of the words the carta says around the item's own; Spanish when nobody asks. */
  readonly locale?: SupportedLocale;
  readonly cosas: string;
}

export interface CasaCartaOut {
  readonly carta: Carta;
  readonly href: string | undefined;
  /** What the list's search, sort and filters read from the card (same attributes as the previous card). */
  readonly meta: Readonly<Record<string, string | number | undefined>>;
  /** The row of the list view (same data): name, kind, fact. */
  readonly fila: { readonly name: string; readonly kind: string; readonly fact: string };
  readonly esAgente: boolean;
}

/** The carta's pictogram nearest to the platform's icon of the thing (the label always says what it is). */
const ICONO: Readonly<Record<string, IconoBaraja>> = {
  'squares-four': 'cube',
  'clipboard-text': 'scroll',
  scroll: 'scroll',
  key: 'shield-check',
  'file-text': 'file-text',
  desktop: 'monitor',
  archive: 'package',
  'shield-check': 'shield-check',
  coins: 'coins',
  'calendar-blank': 'calendar-blank',
  'book-open': 'book-open',
  package: 'package',
  info: 'file-text',
  house: 'users-three',
  robot: 'lightning',
};
export const iconoDeCarta = (icon: string): IconoBaraja => ICONO[icon] ?? 'compass';

/** The pictogram of a state, by the colour the home gave it. */
const ICONO_TONO: Readonly<Record<string, IconoBaraja>> = {
  salvia: 'check',
  turquesa: 'compass',
  ocre: 'hourglass',
  terracota: 'wrench',
  azul: 'hourglass',
  lavanda: 'sparkle',
  sol: 'sparkle',
  pino: 'file-text',
};

const ARTES = [
  'islas',
  'astrolabio',
  'ruta',
  'diario',
  'sello',
  'linterna',
  'plano',
  'onda',
  'carrete',
] as const;
const hash = (s: string): number => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

export function cartaDeCasa(item: CasaCartaItem, ctx: CasaCartaContext): CasaCartaOut {
  const locale = ctx.locale ?? 'es';
  const say = DECK_UI[locale];
  const filters = Object.fromEntries(Object.entries(item.f).map(([k, v]) => [`data-f-${k}`, v]));
  const sorts = {
    'data-sort-name': item.sort?.['name'] ?? item.name,
    'data-sort-kind': item.sort?.['kind'] ?? item.kind,
    'data-sort-fact': item.sort?.['fact'] ?? item.fact,
    'data-sort-state': item.sort?.['state'] ?? item.mark?.label ?? item.chips[0]?.label ?? '',
  };
  const search = [
    item.kind,
    item.name,
    item.fact,
    item.text,
    item.mark?.label,
    ...item.chips.map((c) => c.label),
  ]
    .filter((x) => x !== undefined && x !== '')
    .join(' ');
  const meta = { 'data-casa-id': item.id, 'data-busca': search, ...filters, ...sorts };

  if (item.agente) {
    const carta = cartaDeAgente(
      { ...item.agente, id: `${ctx.lista}-${item.id}`, nombre: item.name },
      locale,
    );
    return {
      carta,
      href: item.href,
      meta,
      fila: { name: item.name, kind: carta.tipo, fact: item.fact },
      esAgente: true,
    };
  }

  const kind = item.kind !== '' ? item.kind : ctx.cosas;
  const tieneTexto = (item.text ?? '') !== '';
  const icono = iconoDeCarta(item.icon);
  const hecho = (label: string): Dato => ({
    icono: 'compass',
    etiqueta: label,
    lectura: item.fact !== '' ? `${label}: ${item.fact}` : label,
  });
  const estado: Dato = item.mark
    ? {
        icono: ICONO_TONO[item.mark.tono ?? 'pino'] ?? 'file-text',
        etiqueta: LIST_TOOLBAR_UI[locale].state,
        lectura: item.mark.label,
      }
    : { icono, etiqueta: kind };
  const notas = item.chips.map((c) => c.label);
  const datos: [string, string][] = [];
  if (item.fact !== '') datos.push([ctx.dato, item.fact]);
  if (notas.length > 0) datos.push([notas.length === 1 ? say.note : say.notes, notas.join(' · ')]);
  if (datos.length === 0) datos.push([say.whatIs, kind]);
  const h = hash(`${ctx.lista}-${item.id}`);
  const arte = ARTES[h % ARTES.length] as string;
  const arteRev = ARTES[(h + 3 + (h % 4)) % ARTES.length] as string;

  const carta: Carta = {
    id: `casa-${ctx.lista}-${item.id}`,
    abre: `casa-${ctx.lista}-${item.id}`,
    familia: 'casa',
    tipo: kind,
    numero: '',
    nombre: item.name,
    // The type's own icon is the platform's icon of the thing (an Icon name); `icono` is the card's pictogram.
    icono: item.icon as IconoTipo,
    arte,
    tira: { tipo: 'iconos', items: [hecho(ctx.dato)] },
    // The card holds one short sentence (the same function as the community's); the full text is where the thing is read.
    texto: tieneTexto ? resumenBreve(item.text as string) : item.fact,
    pie: [estado, { icono, etiqueta: kind }],
    reverso: {
      titulo: kind,
      arte: arteRev === arte ? (ARTES[(h + 1) % ARTES.length] as string) : arteRev,
      frase: [notaBreve(item.fact !== '' ? item.fact : item.name)],
      datos,
    },
    ficha: {
      resumen: item.text ?? '',
      secciones: item.href ? [{ titulo: say.openPage, texto: item.href }] : [],
    },
  };

  return {
    carta,
    href: item.href,
    meta,
    fila: { name: item.name, kind: item.kind, fact: item.fact },
    esAgente: false,
  };
}
