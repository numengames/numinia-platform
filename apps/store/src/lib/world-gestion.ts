/**
 * The world page's management mode: the one line under each section of its index («2 roles · 3
 * personas», «Ninguna todavía», «2 de 3 encendidas», «Lista para publicar»). Each section reads
 * its own data (the till's roles, the world's door) and reports a `Summary`; this says it in words.
 * Nothing is invented: a section that has not answered says «Leyendo…», one that cannot says «No
 * disponible». Pure: the words are the caller's (i18n/world-profile.ts).
 */

import type { WorldProfileWords } from '../i18n/world-profile';
import { fill } from './accounts';

export type StatusWords = WorldProfileWords['gestion']['status'];

/** What a section knows of itself: not yet, not at all, or the figures its line is made of. */
export type Summary<T> =
  | { readonly at: 'loading' }
  | { readonly at: 'failed' }
  | { readonly at: 'ready'; readonly value: T };

/** Who enters: the base role carries it, the roles besides it, the people who may. */
export interface EntersFigures {
  readonly everyone: boolean;
  readonly roles: number;
  readonly people: number;
}

/** The world's functions: how many are on, of how many. */
export interface FunctionsFigures {
  readonly on: number;
  readonly total: number;
}

const counted = (n: number, one: string, many: string): string => fill(n === 1 ? one : many, { n });

/** Wraps a line that depends on figures: «Leyendo…» and «No disponible» come before them. */
function lineOf<T>(summary: Summary<T>, words: StatusWords, ready: (value: T) => string): string {
  if (summary.at === 'loading') return words.reading;
  if (summary.at === 'failed') return words.unavailable;
  return ready(summary.value);
}

/** «Quién entra»: «2 roles · 3 personas», or «Cualquier persona» when the base role lets all in. */
export function entersStatus(summary: Summary<EntersFigures>, words: StatusWords): string {
  return lineOf(summary, words, (figures) => {
    if (figures.everyone) return words.everyone;
    const roles =
      figures.roles > 0
        ? counted(figures.roles, words.rolesOne, words.rolesMany)
        : words.ownersOnly;
    return `${roles} · ${counted(figures.people, words.peopleOne, words.peopleMany)}`;
  });
}

/** «IA»: «Ninguna todavía», «1 IA», «3 IAs». */
export function aiStatus(summary: Summary<number>, words: StatusWords): string {
  return lineOf(summary, words, (count) =>
    count === 0 ? words.aiNone : counted(count, words.aiOne, words.aiMany),
  );
}

/** «Funciones»: «2 de 3 encendidas». */
export function functionsStatus(summary: Summary<FunctionsFigures>, words: StatusWords): string {
  return lineOf(summary, words, (figures) =>
    fill(words.functionsOn, { on: figures.on, total: figures.total }),
  );
}

/** «Ficha»: «Lista para publicar», or how many things it still lacks. */
export function profileStatus(gaps: number, words: StatusWords): string {
  return gaps === 0 ? words.ready : counted(gaps, words.missingOne, words.missingMany);
}
