/**
 * A community's logo (2026-12-04). GET `?c=id&k=key` serves one uploaded
 * picture, public and immutable (its key is its own hash); POST uploads one
 * for whoever runs the community. See lib/community-face.ts.
 */

import type { APIRoute } from 'astro';
import { REGISTER } from '../../components/communities/register';
import { accountsFrom } from '../../lib/accounts-source';
import { SESSION_COOKIE } from '../../lib/auth/server';
import { sessionAsker } from '../../lib/auth/session-wallet';
import { answerLogo, answerPutLogo } from '../../lib/community-face';
import { runtimeBinding } from '../../lib/runtime-env';

export const prerender = false;

const desk = () =>
  accountsFrom({ binding: runtimeBinding('TILL_ACCOUNTS'), dataSource: process.env.DATA_SOURCE });

export const GET: APIRoute = async ({ url }) =>
  answerLogo(desk(), url.searchParams.get('c'), url.searchParams.get('k'));

export const POST: APIRoute = async ({ cookies, request }) =>
  answerPutLogo(desk(), await sessionAsker(cookies.get(SESSION_COOKIE)?.value), REGISTER, request);
