/**
 * The transplanted archive's files, read at build by the prerendered pages
 * (the texts never reach the Worker: only prerendered routes import this).
 *
 * Same two sources as the rest of the archive reader: the fetched archive in
 * the gitignored .lore/archive-reader/<community>/ (every page, 633 for Numen
 * Games), or the small committed snapshot in fixtures/archive-reader/ (hermetic
 * builds, DATA_SOURCE=fixture, unless CODEX_SOURCE=lore asks for the fetched
 * one). A community with a `manifest.json` in either is a transplanted one.
 */
import { archiveFixtureForced } from '../../lib/community-archive';
import { forgeOrigin, siteFrom, type ArchiveSite } from '../../lib/archive-site';

const realManifests = import.meta.glob('../../../.lore/archive-reader/*/manifest.json', {
  import: 'default',
}) as Record<string, () => Promise<unknown>>;
const fixtureManifests = import.meta.glob('../../../fixtures/archive-reader/*/manifest.json', {
  import: 'default',
}) as Record<string, () => Promise<unknown>>;
const realPages = import.meta.glob('../../../.lore/archive-reader/*/pages/**/*.html', {
  query: '?raw',
  import: 'default',
}) as Record<string, () => Promise<string>>;
const fixturePages = import.meta.glob('../../../fixtures/archive-reader/*/pages/**/*.html', {
  query: '?raw',
  import: 'default',
}) as Record<string, () => Promise<string>>;

// The wayfinders (the strip under the bar and the compass): one small file per page.
const realWays = import.meta.glob('../../../.lore/archive-reader/*/wayfinder/**/*.html', {
  query: '?raw',
  import: 'default',
}) as Record<string, () => Promise<string>>;
const fixtureWays = import.meta.glob('../../../fixtures/archive-reader/*/wayfinder/**/*.html', {
  query: '?raw',
  import: 'default',
}) as Record<string, () => Promise<string>>;

const communityOf = (key: string): string | undefined =>
  /\/archive-reader\/([^/]+)\//.exec(key)?.[1];

function forced(): boolean {
  // Direct property reads on purpose (see src/lib/env.ts): bundlers replace them.
  return archiveFixtureForced({
    DATA_SOURCE: process.env.DATA_SOURCE,
    CODEX_SOURCE: process.env.CODEX_SOURCE,
  });
}

/** The communities whose archive is transplanted, by id. */
export function transplanted(): readonly string[] {
  const ids = new Set<string>();
  for (const key of Object.keys(fixtureManifests)) ids.add(communityOf(key) as string);
  if (!forced()) for (const key of Object.keys(realManifests)) ids.add(communityOf(key) as string);
  return [...ids].sort();
}

const twins = import.meta.glob<string>(
  ['../../../.lore/archive-reader/*/md/**/*.md', '../../../fixtures/archive-reader/*/md/**/*.md'],
  { query: '?raw', import: 'default' },
);

/** A page's `.md` twin, from the same source as its transplant; null when it has none. */
export async function transplantTwin(community: string, file: string): Promise<string | null> {
  const useReal =
    !forced() && Object.keys(realManifests).some((key) => communityOf(key) === community);
  const base = useReal ? '.lore' : 'fixtures';
  const read = twins[`../../../${base}/archive-reader/${community}/md/${file}`];
  return read ? read() : null;
}

export interface Transplant {
  readonly site: ArchiveSite;
  /** A page's `<main>` as the transplant wrote it (`pages/core.html`). */
  readonly html: (file: string) => Promise<string>;
  /** A page's wayfinder as the transplant wrote it (`wayfinder/brand.html`); empty when it has none. */
  readonly wayfinder: (file: string | undefined) => Promise<string>;
}

const cache = new Map<string, Transplant | null>();

/** The community's transplanted archive, or null when it has none. */
export async function transplantOf(community: string): Promise<Transplant | null> {
  const useReal =
    !forced() && Object.keys(realManifests).some((key) => communityOf(key) === community);
  const key = `${useReal ? 'real' : 'fixture'}:${community}`;
  if (cache.has(key)) return cache.get(key) ?? null;
  const manifests = useReal ? realManifests : fixtureManifests;
  const pages = useReal ? realPages : fixturePages;
  const ways = useReal ? realWays : fixtureWays;
  const manifestKey = Object.keys(manifests).find((name) => communityOf(name) === community);
  let found: Transplant | null = null;
  if (manifestKey !== undefined) {
    const site = siteFrom(
      community,
      await (manifests[manifestKey] as () => Promise<unknown>)(),
      forgeOrigin(process.env.ARCHIVE_FORGE_URL),
    );
    if (site !== null) {
      found = {
        site,
        html: async (file) => {
          const name = Object.keys(pages).find((path) =>
            path.endsWith(`/archive-reader/${community}/${file}`),
          );
          if (name === undefined)
            throw new Error(`The transplanted archive of ${community} has no ${file}.`);
          return (pages[name] as () => Promise<string>)();
        },
        wayfinder: async (file) => {
          if (file === undefined) return '';
          const name = Object.keys(ways).find((path) =>
            path.endsWith(`/archive-reader/${community}/${file}`),
          );
          // A snapshot keeps only some pages' wayfinders: a page without one has no strip.
          return name === undefined ? '' : (ways[name] as () => Promise<string>)();
        },
      };
    }
  }
  cache.set(key, found);
  return found;
}
