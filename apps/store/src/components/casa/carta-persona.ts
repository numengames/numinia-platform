/**
 * Carta V1 adapter for a PERSON of a community: the same one for its agents (AgentesLista, through CasaLista) and
 * its members (PeopleList, built in the browser). It turns what the archive or the till really said into the
 * 63 × 88 mm `Carta` that `lap/admin/CartaBaraja.astro` draws. No sample data and no collection number: a fact
 * nobody said (a role, a day) is left out, never guessed. CartaBaraja and RibeteCarta are reused as they are.
 * Pure: no DOM, so the server (agents) and the browser (members) build the very same carta.
 */
import type { SupportedLocale } from '@numinia/domain';
import type { Carta, Dato } from '../lap/admin/baraja-datos';
import { notaBreve } from '../communities/community-carta-frase';
import { AGENTS_UI } from '../../i18n/agentes';
import { LIST_TOOLBAR_UI } from '../../i18n/list-toolbar';

/** The text a screen reader (and the tooltip) says for a datum, as CartaBaraja words it. */
export function lecturaDato(d: Dato): string {
  const v = d.lectura ?? d.valor ?? '';
  return v === '' || v.startsWith(d.etiqueta)
    ? d.etiqueta + (v === '' ? '' : v.slice(d.etiqueta.length))
    : `${d.etiqueta}: ${v}`;
}

/** The icon of an agent's state (the carta's own set of pictograms). */
const ICONO_ESTADO = {
  active: 'check',
  designed: 'compass',
  draft: 'file-text',
  retired: 'hourglass',
  unknown: 'sparkle',
} as const;

export interface AgenteCartaInput {
  readonly id: string;
  readonly nombre: string;
  readonly estado: 'active' | 'designed' | 'draft' | 'retired' | 'unknown';
  /** The state's word, as the list says it («Activo»). */
  readonly estadoLabel: string;
  /** The role line of its archive, when it has one. */
  readonly papel?: string | undefined;
  /** The day its SOUL was created (`YYYY-MM-DD`), when the file says. */
  readonly desde?: string | undefined;
}

/** An agent: its portrait (put into the drawing by the component), its name, its state; the rest is on the back.
    The words around it follow `locale`; its name and its role stay as its archive wrote them. */
export function cartaDeAgente(a: AgenteCartaInput, locale: SupportedLocale = 'es'): Carta {
  const ui = AGENTS_UI[locale];
  const { state } = LIST_TOOLBAR_UI[locale];
  const estado: Dato = { icono: ICONO_ESTADO[a.estado], etiqueta: state, lectura: a.estadoLabel };
  const datos: [string, string][] = [[state, a.estadoLabel]];
  if (a.desde) datos.push([ui.cardSince, a.desde]);
  const papel = a.papel ? notaBreve(a.papel) : '';
  return {
    id: `agente-${a.id}`,
    abre: `agente-${a.id}`,
    familia: 'agente',
    tipo: ui.agent,
    numero: '',
    nombre: a.nombre,
    icono: 'user',
    arte: 'retrato',
    tira: {
      tipo: 'iconos',
      items: [{ icono: 'lightning', etiqueta: ui.digital, lectura: ui.digitalOfCommunity }],
    },
    texto: '',
    pie: [estado, { icono: 'user', etiqueta: ui.agent }],
    reverso: {
      titulo: ui.agent,
      arte: 'diario',
      frase: papel === '' ? [a.nombre] : [papel],
      datos,
    },
    ficha: { resumen: '', secciones: [] },
  };
}

export interface MiembroWords {
  readonly member: string;
  readonly group: string;
  readonly inGroup: string;
  readonly owner: string;
  readonly you: string;
  readonly rest: string;
}

export const MIEMBRO_WORDS: MiembroWords = {
  member: 'Miembro',
  group: 'Grupo',
  inGroup: 'En el grupo',
  owner: 'Propietaria',
  you: 'Tú',
  rest: 'Más gente',
};

export interface MiembroCartaInput {
  /** Anything that tells two members apart in the page (the short wallet). */
  readonly id: string;
  /** The short wallet: enough to tell people apart, too little to copy. */
  readonly short: string;
  /** What they published (never an invented name). */
  readonly name?: string | undefined;
  readonly owner: boolean;
  readonly you: boolean;
  /** The name of the group they are shown in; empty for «everyone else». */
  readonly group: string;
  /** How many people share the group. */
  readonly groupSize: number;
  readonly words?: MiembroWords;
}

/** A member: published name (or short wallet), the short wallet as the line, group and ownership as data. */
export function cartaDeMiembro(m: MiembroCartaInput): Carta {
  const w = m.words ?? MIEMBRO_WORDS;
  const named = m.name !== undefined && m.name !== '';
  const grupo = m.group === '' ? w.rest : m.group;
  const tira: Dato[] = [{ icono: 'user', etiqueta: w.member, lectura: w.member }];
  if (m.owner) tira.push({ icono: 'shield-check', etiqueta: w.owner, lectura: w.owner });
  if (m.you) tira.push({ icono: 'check', etiqueta: w.you, lectura: w.you });
  return {
    id: `miembro-${m.id}`,
    abre: `miembro-${m.id}`,
    familia: 'miembro',
    tipo: w.member,
    numero: '',
    nombre: named ? (m.name as string) : m.short,
    icono: 'user',
    arte: 'retrato',
    tira: { tipo: 'iconos', items: tira },
    texto: named ? m.short : '',
    pie: [
      { icono: 'users-three', etiqueta: w.group, lectura: grupo },
      {
        icono: 'users',
        valor: String(m.groupSize),
        etiqueta: w.inGroup,
        lectura: `${w.inGroup}: ${m.groupSize}`,
      },
    ],
    reverso: {
      titulo: w.member,
      arte: 'sello',
      frase: [named ? (m.name as string) : m.short],
      datos: [[w.group, grupo]],
    },
    ficha: { resumen: '', secciones: [] },
  };
}
