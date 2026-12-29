/**
 * «Entrar» (cut 5): POST /api/mundos/<worldId>/pass. A person presses Entrar
 * on a world's page; this works out what they may do in THAT world's
 * organization — asking the till, the one place that decides (`access` and
 * `roles`, exactly as the panel does) — signs a short pass (lib/world-pass.ts)
 * and answers the world's address with the pass after `#`:
 *
 *   { url: "https://<world host>/#pass=<token>", pass: true }
 *
 * No session, a world nobody has placed, or a person who is not of its
 * organization (nor the house): no pass, `{ url: "https://<world host>/",
 * pass: false }` — the engine gives guests the `@todos` role. A world the
 * fleet does not have is 404; an Origin that is not ours is 403 (the pass is
 * for the page that asked, never for another site); no signing key is 503
 * (the page then falls back to the plain guest link). The pass is private to
 * the browser that asked and never stored.
 *
 * condiciones/w5: when the session accepted the current legal corpus at sign-in (it is in the signed cookie) the pass
 * also says so, `acepto: { casa: "terms@…+privacy@…" }`; see lib/world-pass.ts for what a world does with it.
 */

import { HOUSE_ONLY, maySee, sightOf, type OwnerRules } from './world-owner';
import { z } from 'zod';
import type { AccountDesk, Asker } from './accounts';
import { worldOrigin } from './local-worlds';
import { runtimeEnv } from './runtime-env';
import { WorldPassError, WORLD_PASS_PERMISSIONS, buildPassPayload, signPass } from './world-pass';
import { answer, ask, readWorldId } from './worlds-homes';
import { logEvent } from './telemetry';

type Log = (event: Readonly<Record<string, unknown>>) => void;

/** What the route works out from its environment, so the answer stays pure. */
export interface PassContext {
  /** The world's id as the address names it. */
  readonly worldId: string;
  /** The fleet's world ids with the host each is served at. */
  readonly hosts: ReadonlyMap<string, string>;
  /** The origin of the page that must be asking (`https://numinia.com`). */
  readonly origin: string;
  /** The Origin header of the request, if it sent one. */
  readonly requestOrigin: string | null;
  /** WORLD_PASS_PRIVATE_KEY. */
  readonly privateKey: string | undefined;
  /** The HMAC key of the person's opaque id (AUTH_SESSION_SECRET). */
  readonly secret: string | undefined;
  /** Seconds since the epoch. */
  readonly now: number;
  /** Whose an unplaced world is (lib/world-owner.ts); unset, Numen Games' and private. */
  readonly rules?: OwnerRules;
  /**
   * condiciones/w5: the legal corpus the signed-in session accepted at sign-in, if it is the current one AND the Worker has
   * `WORLD_PASS_ACEPTO=si` (engines older than w5 refuse a pass with the field). The route works it out; none = no field.
   */
  readonly acceptedTerms?: string | null;
}

/**
 * condiciones/w5: does this Worker put `acepto` in a person's pass? Only with `WORLD_PASS_ACEPTO=si`, set once the fleet's
 * engines read the field (an older engine refuses a pass with a field it does not know and the person would enter as a guest).
 */
export const passSaysAccepted = (env: Readonly<Record<string, string | undefined>>): boolean =>
  env['WORLD_PASS_ACEPTO']?.trim().toLowerCase() === 'si';

/** The world's address for a guest: no pass. */
export const guestUrl = (host: string): string => `${worldOrigin(host, runtimeEnv())}/`;

/** The world's address carrying a pass after `#`, which no server ever sees. */
export const passUrl = (host: string, token: string): string =>
  `${worldOrigin(host, runtimeEnv())}/#pass=${token}`;

const refusal = z.object({ ok: z.literal(false), problems: z.array(z.string()) });
const role = z.object({
  id: z.string(),
  name: z.string(),
  color: z.string().nullable(),
  position: z.number(),
});
const SHAPES = {
  homeOf: z.union([
    z.object({
      ok: z.literal(true),
      home: z
        .object({ accountId: z.string(), private: z.boolean().optional() })
        .passthrough()
        .nullable(),
      manage: z.boolean(),
    }),
    refusal,
  ]),
  access: z.union([
    z.object({
      ok: z.literal(true),
      as: z.enum(['owner', 'house', 'member']),
      permissions: z.array(z.string()),
    }),
    refusal,
  ]),
  roles: z.union([
    z.object({
      ok: z.literal(true),
      roles: z.array(role.passthrough()),
      members: z.array(
        z
          .object({
            wallet: z.string(),
            roleIds: z.array(z.string()),
            name: z.string().nullable().optional(),
          })
          .passthrough(),
      ),
    }),
    refusal,
  ]),
} as const;

const noPass = (host: string): Response => answer({ url: guestUrl(host), pass: false });

/** POST /api/mundos/<worldId>/pass. */
export async function answerPass(
  desk: AccountDesk | null,
  asker: Asker | null,
  context: PassContext,
  log: Log = logEvent,
): Promise<Response> {
  if (context.requestOrigin !== null && context.requestOrigin !== context.origin) {
    return answer({ error: 'forbidden' }, 403);
  }
  const id = readWorldId(context.worldId);
  const host = id === undefined ? undefined : context.hosts.get(id);
  if (id === undefined || host === undefined) return answer({ error: 'not-found' }, 404);
  // A world the asker may not see does not exist for them; nothing readable is nothing opened.
  const gone = (): Response => answer({ error: 'not-found' }, 404);
  const house = asker?.house === true;
  if (desk === null) return house ? noPass(host) : gone();
  if (!house && !maySee(await sightOf(desk, id, asker, context.rules ?? HOUSE_ONLY))) return gone();
  const wallet = asker === null ? null : asker.wallet.toLowerCase();

  const home = await ask(
    log,
    'homeOf',
    () => desk.homeOf(id, wallet, asker?.house ?? false),
    SHAPES.homeOf,
  );
  if (!home.ok) return home.response;
  if (
    asker === null ||
    wallet === null ||
    'problems' in home.value ||
    home.value.home === null ||
    !home.value.manage
  ) {
    return noPass(host);
  }
  const org = home.value.home.accountId;

  // A person's world has no roles to ask about: its owner runs it, and so does the house.
  const [access, roles] =
    home.value.home['person'] === true
      ? [
          {
            ok: true as const,
            value: {
              ok: true as const,
              as: asker.house ? ('house' as const) : ('owner' as const),
              permissions: [...WORLD_PASS_PERMISSIONS],
            },
          },
          { ok: true as const, value: { ok: true as const, roles: [], members: [] } },
        ]
      : await Promise.all([
          ask(log, 'access', () => desk.access(wallet, org, asker.house), SHAPES.access),
          ask(log, 'roles', () => desk.roles(wallet, org, asker.house), SHAPES.roles),
        ]);
  if (!access.ok) return access.response;
  if (!roles.ok) return roles.response;
  if ('problems' in access.value || 'problems' in roles.value) return noPass(host);

  try {
    if (context.secret === undefined || context.secret === '') throw new WorldPassError('no-key');
    const payload = await buildPassPayload({
      aud: id,
      org,
      secret: context.secret,
      wallet,
      access: access.value,
      roles: roles.value,
      acceptedTerms: context.acceptedTerms ?? null,
      now: context.now,
    });
    const token = await signPass(context.privateKey, payload);
    return answer({ url: passUrl(host, token), pass: true });
  } catch (error) {
    log({
      level: 'error',
      kind: 'world-pass',
      rule: error instanceof WorldPassError ? error.code : 'threw',
    });
    return answer({ error: 'no-pass', url: guestUrl(host) }, 503);
  }
}
