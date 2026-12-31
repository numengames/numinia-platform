/**
 * A new community from its name alone (Pablo, 2026-12-09). The house types
 * only the name; the id — the community's address, `/communities/<id>/` —
 * comes from it and never changes after, so a link to it never breaks (the
 * name may change later; the address does not). Lowercase, no accents,
 * hyphens; an id already taken gets `-2`, `-3`… The rest of the card starts
 * as NEW_COMMUNITY_CARD says and is filled in later from the community's
 * cover («Editar»).
 */
import type { PlaceId } from './communities';

/** The register's ids: `^[a-z0-9][a-z0-9-]{0,62}$`. */
const MAX = 63;
/** The id of a name with no letter or digit in it. */
const FALLBACK = 'comunidad';

const trimmed = (id: string): string => id.replace(/-+$/, '');

/** The address a new community named `name` gets, given the ids already taken. */
export function addressFrom(name: string, taken: Iterable<string>): string {
  const base =
    trimmed(
      name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+/, '')
        .slice(0, MAX),
    ) || FALLBACK;
  const used = new Set(taken);
  let id = base;
  for (let n = 2; used.has(id); n += 1) {
    const tail = `-${n}`;
    id = `${trimmed(base.slice(0, MAX - tail.length))}${tail}`;
  }
  return id;
}

/** What a community holds until someone fills it in from its cover: the register needs each of these. */
export const NEW_COMMUNITY_CARD: {
  readonly kind: { readonly es: string; readonly en: string };
  readonly summary: { readonly es: string; readonly en: string };
  readonly places: readonly PlaceId[];
} = {
  kind: { es: 'Comunidad', en: 'Community' },
  summary: { es: 'Una comunidad de Numinia.', en: 'A Numinia community.' },
  places: ['online'],
};
