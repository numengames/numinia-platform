/**
 * A private world (2026-12-16): POST /api/mundos/<worldId>/privacy, JSON
 * `{ private: true | false }`. Only its community's people enter a private
 * world and the city's list does not show it; the community's administrators
 * and the house switch it. See answerPrivacy in lib/worlds-homes.ts.
 */

import type { APIRoute } from 'astro';
import { SESSION_COOKIE } from '../../../../lib/auth/server';
import { sessionAsker } from '../../../../lib/auth/session-wallet';
import { logEvent } from '../../../../lib/telemetry';
import { answerPrivacy } from '../../../../lib/worlds-homes';
import { forgetWorldIndex, worldRules } from '../../../../components/mundos/world-index-data';
import { desk } from '../_fleet';

export const prerender = false;

export const POST: APIRoute = async ({ cookies, params, request }) =>
  answerPrivacy(
    desk(),
    await sessionAsker(cookies.get(SESSION_COOKIE)?.value),
    params.id ?? '',
    request,
    forgetWorldIndex,
    logEvent,
    await worldRules(),
  );
