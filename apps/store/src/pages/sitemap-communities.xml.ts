/**
 * The covers and rooms of the communities public now. They are served on demand,
 * so the build's sitemap cannot list them; this one follows the register, and a
 * retired or closed community leaves it. A till that cannot be read is a 503.
 */

import type { APIRoute } from 'astro';
import { requestCommunities } from '../components/communities/catalogue';
import { ROOM_CACHE } from '../components/communities/room-load';
import { env } from '../lib/env';

export const prerender = false;

const LOCALES = ['', 'es/', 'ja/', 'ko/', 'pt-br/'];
const ROOMS = [
  '',
  'inventario/',
  'agentes/',
  'archivo/',
  'llaves/',
  'mascotas/',
  'planos/',
  'software/',
  'vehiculos/',
];

export const GET: APIRoute = async ({ request }) => {
  const read = await requestCommunities(request);
  if (!read.ok) return new Response(null, { status: 503, headers: { 'retry-after': '30' } });
  const base = env.publicSiteUrl.replace(/\/$/, '');
  const urls = read.communities.flatMap(({ id }) =>
    LOCALES.flatMap((locale) =>
      ROOMS.map((room) => `<url><loc>${base}/${locale}communities/${id}/${room}</loc></url>`),
    ),
  );
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`,
    { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': ROOM_CACHE } },
  );
};
