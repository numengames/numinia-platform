/**
 * llms.txt — generated at build from the register, like robots.txt, so every
 * address is absolute and matches PUBLIC_SITE_URL (IA-2).
 */

import type { APIRoute } from 'astro';
import { AGORA_PLAZA } from '@numinia/domain';
import { COMMUNITIES, rituals } from '../components/communities/register';
import { env } from '../lib/env';
import { llmsTxt } from '../lib/llms-txt';

export const GET: APIRoute = () => {
  const body = llmsTxt({
    site: env.publicSiteUrl,
    communities: COMMUNITIES,
    rituals: rituals(),
    commons: { href: AGORA_PLAZA.worldUrl, name: AGORA_PLAZA.name.en },
  });
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
