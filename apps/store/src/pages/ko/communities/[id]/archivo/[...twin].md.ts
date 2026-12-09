/*
 * The `.md` twin of each page of a community's repository archive: the file
 * itself for a document, the list for a series, the chapters for a book, the
 * README for the home (`home.md`). Prerendered, so the texts never reach the
 * Worker. Numen Games' twins are numinia.org's own files, served by
 * scripts/archive-statics.mjs.
 */
import type { APIRoute } from 'astro';
import { repoArchive, repoArchiveCommunities } from '../../../../../components/archive/repo-source';
import { COMMUNITIES } from '../../../../../components/communities/register';
import { archivePages } from '../../../../../lib/archive-repo';
import { pageAt, twinOf } from '../../../../../lib/archive-repo-page';
import { isHouse } from '../../../../../lib/house-data';
import { transplanted } from '../../../../../components/archive/transplant-source';

export function getStaticPaths() {
  const moved = transplanted();
  const ids = new Set(repoArchiveCommunities());
  const out = [];
  for (const community of COMMUNITIES) {
    if (isHouse(community.id) || moved.includes(community.id) || !ids.has(community.id)) continue;
    const archive = repoArchive(community.id, community.name);
    if (archive === null) continue;
    const slugs = ['home', ...archivePages(archive).map((page) => page.slug)];
    for (const twin of slugs) out.push({ params: { id: community.id, twin } });
  }
  return out;
}

export const GET: APIRoute = ({ params }) => {
  const id = String(params['id']);
  const community = COMMUNITIES.find((entry) => entry.id === id);
  const archive = community === undefined ? null : repoArchive(id, community.name);
  const slug = String(params['twin']);
  const page = archive === null ? undefined : pageAt(archive, slug === 'home' ? '' : slug);
  if (archive === null || page === undefined) return new Response('Not found', { status: 404 });
  return new Response(twinOf(archive, page).text, {
    headers: { 'content-type': 'text/markdown; charset=utf-8' },
  });
};
