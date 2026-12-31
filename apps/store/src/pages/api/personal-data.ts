import type { APIRoute } from 'astro';
import { SESSION_COOKIE } from '../../lib/auth/server';
import { sessionWallet } from '../../lib/auth/session-wallet';
import { runtimeBinding } from '../../lib/runtime-env';
import { personalResponse } from '../../lib/personal-data';

export const prerender = false;
export const GET: APIRoute = async ({ cookies, request }) =>
  personalResponse(
    request,
    await sessionWallet(cookies.get(SESSION_COOKIE)?.value),
    runtimeBinding('TILL_ACCOUNTS'),
  );
export const POST = GET;
