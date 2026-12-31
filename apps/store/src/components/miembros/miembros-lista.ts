/**
 * People on the members list, drawn in the browser: the page itself never carries one. The list is
 * filled from /api/people for a member and again, with roles and dates, once the till has answered.
 */
import type { SupportedLocale } from '@numinia/domain';
import { AGENTS_UI } from '../../i18n/agentes';
import type { MiembrosWords } from '../../i18n/miembros';
import { AGENTES_UI } from '../../i18n/panel-agentes';
import { jsonOf } from '../../lib/json-body';
import { readAgents } from '../../lib/panel-agentes';
import { monthOf } from '../../lib/panel-people';
import { memberKey } from '../communities/member-path';
import { addItems, refreshList } from '../piezas/lista-cliente';

export const LIST_ID = 'members';

export interface PersonRow {
  /** The short wallet: enough to tell two people apart. */
  readonly short: string;
  readonly name: string | null;
  readonly face: string | null;
  readonly runs: boolean;
  /** The names of the roles held here; empty for none. */
  readonly role: string;
  readonly since: string | null;
}

/** Adds the connected AIs the list does not have yet (the archive's are already drawn). */
export async function paintAgents(
  org: string,
  locale: SupportedLocale,
  words: MiembrosWords,
): Promise<void> {
  const response = await fetch(`/api/saldo/agents?cuenta=${encodeURIComponent(org)}`, {
    headers: { accept: 'application/json' },
  }).catch(() => null);
  if (response === null) return;
  const view = readAgents(await jsonOf(response).catch(() => null));
  const base = document.querySelector<HTMLElement>('[data-miembros]')?.dataset['cover'];
  if (view === null || base === undefined) return;
  const role = AGENTS_UI[locale].agent;
  addItems(
    LIST_ID,
    view.agents.map((agent) => {
      const month = monthOf(agent.createdAt, locale);
      return {
        id: agent.id,
        name: agent.name,
        kind: words.agent,
        icon: 'robot' as const,
        href: `${base}agentes/${encodeURIComponent(agent.id)}/`,
        text: AGENTES_UI[locale].status[agent.status],
        bottom: [
          { icono: 'users-three' as const, etiqueta: words.role, lectura: role },
          { icono: 'calendar-blank' as const, etiqueta: words.since, lectura: month ?? '—' },
        ],
        cells: {
          what: words.agent,
          role,
          since: month === null ? undefined : { text: month, sort: agent.createdAt },
        },
        filters: ['agent'],
      };
    }),
  );
}

/** Replaces the people on the list; the agents stay. Answers each row's id with its short wallet. */
export async function paintPeople(
  community: string,
  locale: SupportedLocale,
  words: MiembrosWords,
  people: readonly PersonRow[],
): Promise<ReadonlyMap<string, string>> {
  const made = await Promise.all(
    people.map(async (person) => {
      const role = person.runs ? words.runs : person.role;
      const month = person.since === null ? null : monthOf(person.since, locale);
      return {
        id: `p-${await memberKey(community, person.short)}`,
        short: person.short,
        name: person.name ?? person.short,
        image: person.face === null ? undefined : { src: person.face },
        text: role || words.member,
        bottom: [
          { icono: 'users-three' as const, etiqueta: words.role, lectura: role || '—' },
          { icono: 'calendar-blank' as const, etiqueta: words.since, lectura: month ?? '—' },
        ],
        cells: {
          what: words.person,
          role: role || undefined,
          since: month === null ? undefined : { text: month, sort: person.since ?? undefined },
        },
        filters: ['person', person.runs ? 'runs' : person.role ? 'other-role' : 'no-role'],
        search: [person.name ?? '', person.short, role].join(' '),
      };
    }),
  );
  for (const old of document.querySelectorAll(`#${LIST_ID} > [data-id^="p-"]`)) old.remove();
  if (made.length === 0) refreshList(LIST_ID);
  else addItems(LIST_ID, made);
  return new Map(made.map(({ id, short }) => [id, short]));
}
