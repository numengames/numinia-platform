/**
 * A world's description, written by whoever runs the community that keeps the
 * world (D-124, 2026-12-05). GET `?world=id` says whether the session may
 * write it — `{ ok, may }` — and, only when it may, how it stands now; POST
 * writes it into the community's archive.
 *
 * Who may is decided HERE and again in the till, never in the browser, by the
 * rule a community's face uses (lib/community-face.ts): the session's wallet
 * is read from our own signed cookie (`sessionAsker`), the world's keeper is
 * the community the house placed it in (the till's `homeOf`, never sent), and
 * the one who holds `manage-organization` there — or the house — may write.
 *
 * Where it is written is the install's `pen`: the forge's repository of the
 * community (lib/world-description-store.ts), the production's GitHub (not
 * yet: 501), or nowhere (503, honest — never a success nobody wrote).
 */

import { OrgRepoError } from '@numinia/org-repo';
import type { AccountDesk, Asker } from './accounts';
import type { ArchiveDisk, ForgeDeps } from './archive-forge';
import { communityAccountId, type Community } from './communities';
import { jsonBody, managedAccount } from './community-face';
import { logEvent } from './telemetry';
import {
  DESCRIPTION_PROBLEMS,
  descriptionHtml,
  readDescriptionBody,
  type WorldDescription,
} from './world-description';
import type { DescriptionView } from './world-description-client';
import { writeWorldDescription } from './world-description-store';
import { answer, ask, forbidden, lowercase, notBound, readWorldId, type Log } from './worlds-homes';
import { z } from 'zod';

/** Where this install writes a description. */
export type Pen =
  | { readonly kind: 'forge'; readonly deps: ForgeDeps; readonly disk?: ArchiveDisk }
  | { readonly kind: 'github' }
  | { readonly kind: 'none' };

export interface DescriptionDoor {
  readonly desk: AccountDesk | null;
  readonly asker: Asker | null;
  readonly register: readonly Community[];
  /** The worlds the fleet has. */
  readonly known: ReadonlySet<string>;
  /** The world's name as the lists show it, when the index has it. */
  readonly nameOf: (world: string) => string | undefined;
  /** The description as the pages read it, or null. */
  readonly read: (community: string, world: string) => WorldDescription | null;
  readonly pen: Pen;
  readonly now: Date;
  readonly log?: Log;
}

const BODY_MAX = 32_768;

const home = z.union([
  z.object({
    ok: z.literal(true),
    home: z.object({ accountId: z.string(), private: z.boolean().optional() }).nullable(),
    manage: z.boolean().optional(),
  }),
  z.object({ ok: z.literal(false), problems: z.array(z.string()) }),
]);

const refused = (problem: string, status: number): Response =>
  answer({ ok: false, error: 'refused', problem, problems: [problem] }, status);

/** The community of the register that keeps `world`, or null: nobody placed it, or the keeper is not in the register. */
async function keeperOf(
  door: DescriptionDoor,
  desk: AccountDesk,
  asker: Asker,
  world: string,
  log: Log,
): Promise<{ readonly community: Community } | { readonly response: Response } | null> {
  const asked = await ask(
    log,
    'homeOf',
    () => desk.homeOf(world, lowercase(asker), asker.house),
    home,
  );
  if (!asked.ok) return { response: asked.response };
  if (!asked.value.ok || asked.value.home === null) return null;
  // A private world the asker may not see answers exactly like one that does not exist.
  if (asked.value.home.private === true && asked.value.manage !== true) return null;
  const account = asked.value.home.accountId;
  for (const community of door.register) {
    if ((await communityAccountId(community.id)) === account || community.team === account) {
      return { community };
    }
  }
  return null;
}

/** The description as the editors read it: the file's, or an empty one for a world that has none yet. */
export function viewOf(
  door: DescriptionDoor,
  community: string,
  world: string,
  found: WorldDescription | null,
): DescriptionView {
  return {
    world,
    community,
    title: door.nameOf(world) ?? found?.title ?? '',
    card: found?.card ?? { es: '', en: '' },
    description: found?.body ?? '',
    updated: found?.updated ?? '',
  };
}

/** What the caller may do with this world, or the response that says they may not. */
async function mayWrite(
  door: DescriptionDoor,
  desk: AccountDesk,
  asker: Asker,
  world: string,
  log: Log,
): Promise<{ readonly community: Community } | { readonly response: Response } | null> {
  const keeper = await keeperOf(door, desk, asker, world, log);
  if (keeper === null || 'response' in keeper) return keeper;
  return (await managedAccount(desk, asker, keeper.community, log)) === null ? null : keeper;
}

/**
 * GET /api/world-description?world=id: `{ ok: true, may: false }` for no
 * session, a stranger and a world nobody keeps; `{ ok: true, may: true,
 * description }` for whoever may write it. Private (never cached). No till: 503.
 */
export async function answerDescription(
  door: DescriptionDoor,
  world: string | null,
): Promise<Response> {
  const log = door.log ?? logEvent;
  const id = readWorldId(world ?? undefined);
  if (door.asker === null || id === undefined || !door.known.has(id)) {
    return answer({ ok: true, may: false });
  }
  if (door.desk === null) return notBound();
  const may = await mayWrite(door, door.desk, door.asker, id, log);
  if (may === null) return answer({ ok: true, may: false });
  if ('response' in may) return may.response;
  const { community } = may;
  return answer({
    ok: true,
    may: true,
    description: viewOf(door, community.id, id, door.read(community.id, id)),
  });
}

/**
 * POST /api/world-description, JSON `{ world, card: { es, en }, description }`:
 * writes `worlds/<world>/description.md` into the keeper's archive. 403 for no
 * session, or one that holds nothing in the keeper, before the body is read; 400 for
 * a body out of shape; 404 for a world nobody knows or keeps, or a keeper
 * without an archive repository; 501 where the archive is GitHub's (not yet);
 * 503 without a till or without an archive forge; 502 when the forge fails.
 * The answer is the description as it stands now.
 */
export async function answerPutDescription(
  door: DescriptionDoor,
  request: Request,
): Promise<Response> {
  const log = door.log ?? logEvent;
  const { asker, desk } = door;
  if (asker === null) return forbidden();
  const body = await jsonBody(request, BODY_MAX);
  if (!body.ok) return body.response;
  const read = readDescriptionBody(body.json);
  if (!read.ok) {
    return answer(
      { ok: false, error: 'refused', problem: read.problems[0], problems: read.problems },
      400,
    );
  }
  const { world, card, description } = read.value;
  if (desk === null) return notBound();
  if (!door.known.has(world)) return refused(DESCRIPTION_PROBLEMS.unknown, 404);
  const keeper = await keeperOf(door, desk, asker, world, log);
  if (keeper === null) return refused(DESCRIPTION_PROBLEMS.unknown, 404);
  if ('response' in keeper) return keeper.response;
  const { community } = keeper;
  if ((await managedAccount(desk, asker, community, log)) === null) {
    return refused(DESCRIPTION_PROBLEMS.notYours, 403);
  }
  if (door.pen.kind === 'github') return refused(DESCRIPTION_PROBLEMS.notImplemented, 501);
  if (door.pen.kind === 'none') return refused(DESCRIPTION_PROBLEMS.notConfigured, 503);
  const before = door.read(community.id, world);
  const title = door.nameOf(world) ?? before?.title ?? world;
  const updated = door.now.toISOString().slice(0, 10);
  let written;
  try {
    written = await writeWorldDescription(
      door.pen.deps,
      community.id,
      world,
      { title, card, body: description, updated },
      door.pen.disk,
    );
  } catch (error) {
    log({
      level: 'error',
      kind: 'world-description',
      rule: 'forge',
      status: error instanceof OrgRepoError ? error.status : 0,
    });
    return refused(DESCRIPTION_PROBLEMS.failed, 502);
  }
  if (written === null) return refused(DESCRIPTION_PROBLEMS.noArchive, 404);
  log({ level: 'info', kind: 'world-description', action: 'put', world, community: community.id });
  return answer({
    ok: true,
    commit: written.commit,
    description: { world, community: community.id, title, card, description, updated },
    html: descriptionHtml(description),
  });
}
