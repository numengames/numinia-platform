/**
 * The files of the communities' archives that live as repositories in the forge
 * (apps/store/.lore/archive-repo/<id>/ once fetched, or the snapshot in
 * fixtures/archive-repo/<id>/), read at build by the prerendered pages: only
 * those import this file, so the texts end up in the build's prerender and
 * never in the Worker that serves the rest of the site.
 *
 * The same choice of files as the rest of the archive reader: the snapshot
 * alone under DATA_SOURCE=fixture, unless CODEX_SOURCE=lore asks for the fetched.
 */
import { archiveFixtureForced } from '../../lib/community-archive';
import { buildArchive, type Archive } from '../../lib/archive-repo';
import { pickRepo, repoCommunities, repoTreesFrom } from '../../lib/archive-repo-page';

const realSources = import.meta.glob('../../../.lore/archive-repo/*/source.json', {
  import: 'default',
  eager: true,
}) as Record<string, unknown>;
const fixtureSources = import.meta.glob('../../../fixtures/archive-repo/*/source.json', {
  import: 'default',
  eager: true,
}) as Record<string, unknown>;
const realTexts = import.meta.glob('../../../.lore/archive-repo/*/files/**/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;
const fixtureTexts = import.meta.glob('../../../fixtures/archive-repo/*/files/**/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const REAL = repoTreesFrom(realSources, realTexts);
const FIXTURE = repoTreesFrom(fixtureSources, fixtureTexts);
const cache = new Map<string, Archive | null>();

function forced(): boolean {
  // Direct property reads on purpose (see src/lib/env.ts): bundlers replace them.
  return archiveFixtureForced({
    DATA_SOURCE: process.env.DATA_SOURCE,
    CODEX_SOURCE: process.env.CODEX_SOURCE,
  });
}

/** The communities whose archive is a repository of the forge, by id. */
export function repoArchiveCommunities(): readonly string[] {
  return repoCommunities(forced(), REAL, FIXTURE);
}

/** A community's archive as numinia.org draws one, or null when it keeps no repository's files. */
export function repoArchive(community: string, name: string): Archive | null {
  const key = `${forced() ? 'fixture' : 'real'}:${community}`;
  if (cache.has(key)) return cache.get(key) ?? null;
  const tree = pickRepo(community, forced(), REAL, FIXTURE);
  const archive =
    tree === undefined
      ? null
      : buildArchive({ community, name, source: tree.source, files: tree.files });
  cache.set(key, archive);
  return archive;
}
