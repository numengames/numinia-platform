/*
 * The small search index of a community's repository archive: one entry per
 * document and series, read by the archive bar in the browser (the bar of a
 * transplanted archive uses numinia.org's own pagefind index instead).
 * Prerendered; the texts never reach the Worker.
 */
import type { APIRoute } from 'astro';
import { repoArchive, repoArchiveCommunities } from '../../../../../components/archive/repo-source';
import { transplanted } from '../../../../../components/archive/transplant-source';
import { COMMUNITIES } from '../../../../../components/communities/register';
import { searchIndexOf } from '../../../../../lib/archive-repo-page';
import { isHouse } from '../../../../../lib/house-data';

export function getStaticPaths() {
  const moved = transplanted();
  const ids = new Set(repoArchiveCommunities());
  return COMMUNITIES.filter(
    (community) => !isHouse(community.id) && !moved.includes(community.id) && ids.has(community.id),
  ).map((community) => ({ params: { id: community.id } }));
}

export const GET: APIRoute = ({ params }) => {
  const id = String(params['id']);
  const community = COMMUNITIES.find((entry) => entry.id === id);
  const archive = community === undefined ? null : repoArchive(id, community.name);
  if (archive === null) return new Response('Not found', { status: 404 });
  return new Response(JSON.stringify(searchIndexOf(archive)), {
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
};
