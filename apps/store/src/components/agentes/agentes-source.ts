/**
 * A community's agents, read at build by the prerendered «Agentes» pages.
 *
 * Same two sources as the rest of the archive reader: the fetched archive in the
 * gitignored .lore/archive-reader/<community>/ (docs/agents/<id>/{soul,operator,
 * sources}.md from the forge, views/agents/<id>.md from the site), or the small
 * committed snapshot in fixtures/archive-reader/ (hermetic builds, DATA_SOURCE=
 * fixture, unless CODEX_SOURCE=lore asks for the fetched one).
 *
 * The portrait is not text, so it is not in the archive: it belongs to the
 * community's Bazar. Until the Bazar holds it, a local copy under
 * public/agentes/<community>/<id>.jpg (gitignored) is shown when present.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { agentesDe, type Agente } from '../../lib/agentes';
import { archiveFixtureForced } from '../../lib/community-archive';

// Vite reads each glob's options as a literal: they cannot be shared in a variable.
const realDocs = import.meta.glob('../../../.lore/archive-reader/*/docs/agents/*/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;
const fixtureDocs = import.meta.glob('../../../fixtures/archive-reader/*/docs/agents/*/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;
const realViews = import.meta.glob('../../../.lore/archive-reader/*/views/agents/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;
const fixtureViews = import.meta.glob('../../../fixtures/archive-reader/*/views/agents/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

function forced(): boolean {
  // Direct property reads on purpose (see src/lib/env.ts): bundlers replace them.
  return archiveFixtureForced({
    DATA_SOURCE: process.env.DATA_SOURCE,
    CODEX_SOURCE: process.env.CODEX_SOURCE,
  });
}

/** `<community>/<id>/<file>` keys of one source, for one community. */
function filesOf(
  community: string,
  docs: Record<string, string>,
  views: Record<string, string>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, text] of Object.entries(docs)) {
    const m = /\/archive-reader\/([^/]+)\/docs\/agents\/([^/]+)\/([^/]+)\.md$/.exec(key);
    if (m && m[1] === community) out[`${m[2]}/${m[3]}`] = text;
  }
  for (const [key, text] of Object.entries(views)) {
    const m = /\/archive-reader\/([^/]+)\/views\/agents\/([^/]+)\.md$/.exec(key);
    // A view with no folder of its own (INDEX, a guild page) is not an agent.
    if (m && m[1] === community && out[`${m[2]}/soul`] !== undefined) out[`${m[2]}/view`] = text;
  }
  return out;
}

/** The community's agents, by name; none when its archive has no agents folder. */
export function agentesDeComunidad(community: string): readonly Agente[] {
  const real = forced() ? {} : filesOf(community, realDocs, realViews);
  const files = Object.keys(real).length > 0 ? real : filesOf(community, fixtureDocs, fixtureViews);
  return agentesDe(files);
}

/** A document, never an agent record. Only routed for empty directories. */
export const GUIDE_ID = 'guia-numinia';

/** The agent's portrait (a local copy until the Bazar holds it), or undefined. */
export function retratoDe(community: string, id: string): string | undefined {
  for (const ext of ['jpg', 'png', 'webp']) {
    const rel = `agentes/${community}/${id}.${ext}`;
    if (existsSync(join(process.cwd(), 'public', rel))) return `/${rel}`;
  }
  return undefined;
}
