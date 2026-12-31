/**
 * The house's editor of the register (2026-12-01, LOCAL TRIAL ONLY): reads
 * and writes `src/content/communities/<id>.md` on the disk of the machine
 * that runs `astro dev`, so what an Oracle fixes or opens in the local site
 * becomes a change of the register that ships in the next PR. A built site
 * (production, CI) answers 404: there the register is the repository's.
 *
 * GET answers `{ places, communities }`; POST `{ id, create, name, kind,
 * places, summary, links, published }` writes one card, keeping every other
 * field and comment of the file as it was. An Oracle's session alone is
 * answered, read from our own signed cookie, never from the body.
 *
 * Creating a card also makes the community's archive repository from the mould
 * in the forge the environment names (`archive` in the answer), and places it
 * where the Archivo reads it: no fetch, no restart.
 *
 * Closing a community (D-131): DELETE `{ id, confirm }` no longer deletes: it opens the
 * till's closure (the community goes to a trash of TRASH_DAYS days), turns the card's
 * page off (`visibility: house`) and remembers in `closed.json` (lib/community-closed-file.ts)
 * whether it was published and what the fixture desk needs to bring the closure back after a
 * restart. Closing replaces the old deletion, so nothing writes `deleted.json` any more: the
 * ids it already holds (communities deleted before D-131) stay as legacy, counted as erased.
 * PATCH `{ id, action: 'restore' }` takes it back within the trash and puts the visibility
 * back as it was. Only once the till has erased it (closure `purged`) does DELETE
 * `{ id, confirm, remove: true }` — «Retirar del registro» — remove the card and its
 * encounters from the register (its `closed.json` entry stays: the till keeps the closure).
 * PATCH `{ id, action: 'expire' }` is for the fixture only: it makes a closure run out at once
 * (the local twin's walk-through) and writes when, and how much is due back, in `closed.json`.
 */

import type { APIRoute } from 'astro';
import { OrgRepoError } from '@numinia/org-repo';
import { answerPutCommunityCard, cardsOf, mergeRegister } from '../../../lib/community-cards';
import {
  assertInside,
  communitiesFolder,
  plainFile,
  RefusedPath,
  revisionOf,
  sameOrigin,
  writeSafely,
} from '../../../lib/register-files';
import { readForm, type CommunityForm } from '../../../lib/community-form';
import { accountsFrom, expireFixtureClosure } from '../../../lib/accounts-source';
import { ArchiveForgeConfigError } from '../../../lib/archive-forge';
import { SESSION_COOKIE } from '../../../lib/auth/server';
import type { Asker } from '../../../lib/accounts';
import { sessionAsker } from '../../../lib/auth/session-wallet';
import { closureCard, mayRemoveFromRegister } from '../../../lib/community-closure';
import { readClosedFile, writeClosedFile } from '../../../lib/community-closed-file';
import { closureOf, openClosure, undoClosure } from '../../../lib/community-closure-door';
import { mayPublish, ownerStateOf } from '../../../lib/community-publish-gate';
import { PLACES, PLACE_IDS, parseCommunity, type PlaceId } from '../../../lib/communities';
import { runtimeBinding } from '../../../lib/runtime-env';
import { logEvent } from '../../../lib/telemetry';
import { forgePen } from './_archive-pen';

export const prerender = false;

// DATA_SOURCE is frozen at build, like Saldo's: the local twin reads the fixture desk.
const desk = () =>
  accountsFrom({ binding: runtimeBinding('TILL_ACCOUNTS'), dataSource: process.env.DATA_SOURCE });

const ID = /^[a-z0-9][a-z0-9-]{0,62}$/;
const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

interface Card {
  readonly id: string;
  readonly create: boolean;
  readonly name: string;
  readonly kind: { readonly es: string; readonly en: string };
  readonly places: readonly PlaceId[];
  readonly summary: { readonly es: string; readonly en: string };
  readonly links: readonly { readonly label: string; readonly href: string }[];
  readonly published: boolean;
  /** The form picked at founding (lib/community-form.ts), written beside `kind`. */
  readonly form: CommunityForm | null;
  /** The version of the file the editor read, when it says. */
  readonly revision: string | null;
}

const text = (value: unknown, max: number): string | null =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= max ? value.trim() : null;

function readCard(body: unknown): Card | string {
  if (typeof body !== 'object' || body === null) return 'body';
  const raw = body as Record<string, unknown>;
  const id = typeof raw['id'] === 'string' && ID.test(raw['id']) ? raw['id'] : null;
  if (id === null) return 'id';
  const name = text(raw['name'], 80);
  if (name === null) return 'name';
  const kind = raw['kind'] as Record<string, unknown> | undefined;
  const summary = raw['summary'] as Record<string, unknown> | undefined;
  const kindEs = text(kind?.['es'], 120);
  const kindEn = text(kind?.['en'], 120);
  const sumEs = text(summary?.['es'], 1200);
  const sumEn = text(summary?.['en'], 1200);
  if (kindEs === null || kindEn === null) return 'kind';
  if (sumEs === null || sumEn === null) return 'summary';
  const places = Array.isArray(raw['places'])
    ? raw['places'].filter((place): place is PlaceId =>
        (PLACE_IDS as readonly unknown[]).includes(place),
      )
    : [];
  if (places.length === 0) return 'places';
  const linksRaw = Array.isArray(raw['links']) ? raw['links'] : [];
  const links = linksRaw.flatMap((link) => {
    const item = link as Record<string, unknown>;
    const label = text(item['label'], 80);
    const href = text(item['href'], 300);
    return label !== null && href !== null && href.startsWith('https://') ? [{ label, href }] : [];
  });
  if (links.length !== linksRaw.length) return 'links';
  return {
    id,
    create: raw['create'] === true,
    name,
    kind: { es: kindEs, en: kindEn },
    places,
    summary: { es: sumEs, en: sumEn },
    links,
    published: raw['published'] !== false,
    form: readForm(raw['form']),
    revision: typeof raw['revision'] === 'string' ? raw['revision'] : null,
  };
}

async function disk() {
  const [{ readFile, readdir }, { join }, YAML] = await Promise.all([
    import('node:fs/promises'),
    import('node:path'),
    import('yaml'),
  ]);
  const dir = communitiesFolder();
  const root = dir;
  const has = (id: string): boolean => plainFile(join(dir, `${id}.md`));
  /** A card's text replaces the file only if it still reads as that community. */
  const write = (id: string, text: string): void =>
    writeSafely(root, join(dir, `${id}.md`), text, (next) => {
      parseCommunity(id, YAML.parse(/^---\n([\s\S]*?)\n---/.exec(next)?.[1] ?? ''));
    });
  const read = async (id: string) => {
    if (!has(id)) throw new RefusedPath(`${id}.md is not there`);
    const file = await readFile(join(dir, `${id}.md`), 'utf8');
    const match = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(file);
    if (match === null) throw new Error(`${id}.md has no front matter`);
    const source = match[1] ?? '';
    return { source, doc: YAML.parseDocument(source), rest: match[2] ?? '', text: file };
  };
  /** The register writes lists and links on one line each: `[madrid]`, `{ label, href }`. */
  const flowValue = <T extends Parameters<typeof YAML.visit>[0]>(one: T): T => {
    YAML.visit(one, {
      Collection(_key, node, path) {
        if (path.length <= 2) return;
        node.flow = YAML.isMap(node) || node.items.every((item) => YAML.isScalar(item));
      },
    });
    return one;
  };
  /** Rewrites the given keys of a front matter in place, from the end backwards. */
  const edit = (
    source: string,
    doc: ReturnType<typeof YAML.parseDocument>,
    edits: readonly { path: readonly string[]; value: unknown }[],
  ): string => {
    const cuts: { start: number; end: number; text: string }[] = [];
    for (const { path, value } of edits) {
      const parentPath = path.slice(0, -1);
      const key = path[path.length - 1] ?? '';
      const parent = parentPath.length === 0 ? doc.contents : doc.getIn(parentPath, true);
      if (!YAML.isMap(parent)) continue;
      const pair = parent.items.find((item) => YAML.isScalar(item.key) && item.key.value === key);
      const keyNode = pair?.key as { range?: [number, number, number] } | undefined;
      const valueNode = pair?.value as { range?: [number, number, number] } | undefined;
      const indent = parentPath.length * 2;
      const text =
        value === undefined
          ? ''
          : flowValue(new YAML.Document({ [key]: value }))
              .toString({
                lineWidth: 76 - indent,
                minContentWidth: 0,
                flowCollectionPadding: false,
              })
              .replace(/\{([^{}\n]*)\}/g, '{ $1 }')
              .replace(/\n$/, '')
              .split('\n')
              .map((line, index) => (index === 0 ? line : `${' '.repeat(indent)}${line}`))
              .join('\n');
      if (keyNode?.range && valueNode?.range) {
        let end = valueNode.range[1];
        while (end > keyNode.range[0] && source[end - 1] === '\n') end -= 1;
        let start = keyNode.range[0];
        if (text === '') {
          while (start > 0 && source[start - 1] === ' ') start -= 1;
          end = Math.min(source.length, end + 1);
        }
        cuts.push({ start, end, text });
      } else if (text !== '' && parentPath.length === 0) {
        const at = source.endsWith('\n') ? source.length : source.length;
        cuts.push({ start: at, end: at, text: `${source.endsWith('\n') ? '' : '\n'}${text}\n` });
      }
    }
    return cuts
      .sort((a, b) => b.start - a.start)
      .reduce((out, cut) => out.slice(0, cut.start) + cut.text + out.slice(cut.end), source);
  };
  return { dir, root, readdir, join, YAML, has, read, write, edit, flowValue };
}

/**
 * The community's archive repository, made with its card (local trial): from
 * the mould, in the forge the environment names, and placed where the Archivo
 * reads it — so the community's Archivo exists as soon as the card does.
 * Never throws: the card is written either way, and the state says what
 * became of the repository (`not-configured` without a forge token; asking
 * /api/admin/community-repository again retries an `error`).
 */
async function makeArchive(
  id: string,
  name: string,
): Promise<{ state: 'ready' | 'creating' | 'not-configured' | 'error'; problem?: string }> {
  try {
    const pen = await forgePen();
    if (pen === null) return { state: 'not-configured' };
    return { state: (await pen(`org-${id}`, name)).state };
  } catch (error) {
    const words =
      error instanceof OrgRepoError || error instanceof ArchiveForgeConfigError
        ? 'the archive repository could not be made: check the forge settings'
        : 'the archive repository could not be made';
    return { state: 'error', problem: words };
  }
}

async function houseAsker(cookie: string | undefined): Promise<Asker | Response> {
  if (!import.meta.env.DEV) return json({ ok: false }, 404);
  const asker = await sessionAsker(cookie);
  return asker?.house === true ? asker : json({ ok: false }, 403);
}

/** The end of the last write asked for: the next one waits for it. */
let queue: Promise<unknown> = Promise.resolve();

/**
 * A write: an Oracle's, from this origin, one at a time.
 * A file that cannot be safely written answers 409 and stays as it was.
 */
function writing(handle: (asker: Asker, body: unknown) => Promise<Response>): APIRoute {
  return async ({ cookies, request, url }) => {
    const asker = await houseAsker(cookies.get(SESSION_COOKIE)?.value);
    if (asker instanceof Response) return asker;
    if (!sameOrigin(request, url)) return json({ ok: false, problem: 'origin' }, 403);
    const body: unknown = await request.json().catch(() => null);
    const turn = queue.then(async () => {
      try {
        return await handle(asker, body);
      } catch (error) {
        if (!(error instanceof RefusedPath)) throw error;
        logEvent({
          level: 'error',
          kind: 'community-register',
          action: 'refuse',
          message: error.message,
        });
        return json({ ok: false, problem: 'link' }, 409);
      }
    });
    queue = turn.catch(() => undefined);
    return turn;
  };
}

/** D-133 (2026-12-09): a community is published only once it has its owner — an invited person or an Oracle named for the time being. */
async function mayPublishNow(asker: Asker, id: string): Promise<boolean> {
  return mayPublish(await ownerStateOf(desk(), asker.wallet, id));
}

/** The encounter files of a community: `rituals/<file>.md` whose `community:` names it. */
async function encountersOf(io: Awaited<ReturnType<typeof disk>>, id: string): Promise<string[]> {
  const dir = io.join(io.dir, 'rituals');
  const { lstat, readFile } = await import('node:fs/promises');
  // A folder of communities with no encounters yet may have no `rituals/`.
  const names = await io.readdir(dir).catch(() => [] as string[]);
  if (names.length > 0) assertInside(io.root, dir);
  const own = await Promise.all(
    names.map(async (file) => {
      if (!file.endsWith('.md') || !(await lstat(io.join(dir, file))).isFile()) return null;
      const head = /^---\n([\s\S]*?)\n---/.exec(await readFile(io.join(dir, file), 'utf8'));
      const data = (head ? io.YAML.parse(head[1] ?? '') : null) as { community?: unknown } | null;
      return data?.community === id ? file : null;
    }),
  );
  return own.filter((file): file is string => file !== null);
}

/**
 * The «zona delicada» of a community's cover asks first whether it may be
 * drawn: `?id=` answers the one card (its visibility, whether it founded the
 * city, how many encounters its removal takes along, and where its closure
 * stands: `closure`, null while it is open, and `till`, whether the till could say)
 * to an Oracle on the local site, and 404/403 to everyone else.
 */
async function one(id: string, asker: Asker): Promise<Response> {
  if (!ID.test(id)) return json({ ok: false, problem: 'id' }, 400);
  const io = await disk();
  if (!io.has(id)) return json({ ok: false, problem: 'unknown' }, 404);
  const community = parseCommunity(id, (await io.read(id)).doc.toJS());
  const closure = await closureOf(desk(), asker.house, id, logEvent);
  return json({
    ok: true,
    id,
    name: community.name,
    published: community.visibility === 'public',
    founder: community.state === 'founder',
    encounters: (await encountersOf(io, id)).length,
    till: closure.ok,
    closure: closure.ok ? closureCard(closure.value) : null,
  });
}

/** The till's cards over the files, as the community's own editor left them. */
async function tillCards() {
  const till = desk();
  if (till === null) return [];
  const read = await cardsOf(till, true, logEvent);
  return read.ok ? read.cards : [];
}

type TillCards = Awaited<ReturnType<typeof tillCards>>;

/** What an editor read: the file, and the card the till holds over it. */
const versionOf = (text: string, id: string, cards: TillCards): string =>
  revisionOf(`${text}${JSON.stringify(cards.find((card) => card.communityId === id) ?? null)}`);

/** The community of one file, or null when the file is linked, broken or no community. */
async function listed(io: Awaited<ReturnType<typeof disk>>, id: string) {
  try {
    const { doc, text } = await io.read(id);
    return { community: parseCommunity(id, doc.toJS()), text };
  } catch (error) {
    logEvent({
      level: 'error',
      kind: 'community-register',
      action: 'skip',
      message: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}

export const GET: APIRoute = async ({ cookies, url }) => {
  const asker = await houseAsker(cookies.get(SESSION_COOKIE)?.value);
  if (asker instanceof Response) return asker;
  const wanted = url.searchParams.get('id');
  if (wanted !== null) return one(wanted, asker);
  const io = await disk();
  const ids = (await io.readdir(io.dir))
    .filter((file) => file.endsWith('.md') && !file.startsWith('.'))
    .map((file) => file.slice(0, -3));
  const filed = (await Promise.all(ids.map((id) => listed(io, id)))).filter(
    (found) => found !== null,
  );
  const texts = new Map(filed.map((found) => [found.community.id, found.text]));
  const cards = await tillCards();
  const register = filed.map((found) => found.community);
  const communities = mergeRegister(register, cards)
    .filter((community) => texts.has(community.id))
    .map((community) => ({
      id: community.id,
      name: community.name,
      kind: community.kind,
      places: community.places,
      summary: community.summary,
      links: community.links,
      published: community.visibility === 'public',
      founder: community.state === 'founder',
      image: community.image?.src ?? null,
      revision: versionOf(texts.get(community.id) ?? '', community.id, cards),
    }));
  communities.sort(
    (a, b) => Number(b.founder) - Number(a.founder) || a.name.localeCompare(b.name, 'es'),
  );
  const places = PLACE_IDS.map((id) => ({ id, label: PLACES[id].es }));
  return json({ places, communities });
};

/** A card the till holds over the file takes the same fields, or it would go on showing the old ones. */
async function writeTillCard(
  asker: Asker,
  card: Pick<Card, 'id' | 'name' | 'kind' | 'places' | 'summary' | 'links' | 'published'>,
): Promise<boolean> {
  const till = desk();
  if (till === null || !(await tillCards()).some((filed) => filed.communityId === card.id)) {
    return true;
  }
  const answered = await answerPutCommunityCard(
    till,
    asker,
    [],
    new Request('http://localhost/', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        id: card.id,
        create: false,
        name: card.name,
        kind: card.kind,
        places: card.places,
        summary: card.summary,
        links: card.links,
        published: card.published,
      }),
    }),
  );
  return answered.ok;
}

export const POST = writing(async (asker, body) => {
  const card = readCard(body);
  if (typeof card === 'string') return json({ ok: false, problem: card }, 400);
  const io = await disk();
  const exists = io.has(card.id);
  if (card.create === exists)
    return json({ ok: false, problem: card.create ? 'taken' : 'unknown' }, 409);
  const current = exists ? await io.read(card.id) : null;
  if (
    current !== null &&
    card.revision !== null &&
    card.revision !== versionOf(current.text, card.id, await tillCards())
  ) {
    return json({ ok: false, problem: 'changed' }, 409);
  }
  // D-133: a card is written published only when its community has an owner.
  const wasPublished =
    current !== null && parseCommunity(card.id, current.doc.toJS()).visibility === 'public';
  if (card.published && !wasPublished && !(await mayPublishNow(asker, card.id))) {
    return json({ ok: false, problem: 'owner' }, 409);
  }
  if (current === null) {
    const fresh = {
      name: card.name,
      kind: { en: card.kind.en, es: card.kind.es },
      ...(card.form === null ? {} : { form: card.form }),
      places: [...card.places],
      summary: { en: card.summary.en, es: card.summary.es },
      ...(card.links.length > 0 ? { links: card.links.map((link) => ({ ...link })) } : {}),
      ...(card.published ? {} : { visibility: 'house' }),
    };
    try {
      parseCommunity(card.id, fresh);
    } catch {
      return json({ ok: false, problem: 'the community card is not valid' }, 400);
    }
    const document = new io.YAML.Document(fresh);
    const text = io
      .flowValue(document)
      .toString({ lineWidth: 76, minContentWidth: 0, flowCollectionPadding: false })
      .replace(/\{([^{}\n]*)\}/g, '{ $1 }');
    io.write(card.id, `---\n${text}---\n`);
    return json({ ok: true, id: card.id, archive: await makeArchive(card.id, card.name) });
  }

  // Only what changed is rewritten, in place: the rest of the file keeps its
  // own layout and comments, so the next PR's diff shows the edit alone.
  const { source, doc, rest } = current;
  const before = (doc.toJS() ?? {}) as Record<string, unknown>;
  const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
  const edits: { path: readonly string[]; value: unknown }[] = [];
  if (before['name'] !== card.name) edits.push({ path: ['name'], value: card.name });
  // Only Spanish and English are edited here: any other language the card
  // carries (the founder's has five) stays as it was.
  for (const key of ['kind', 'summary'] as const) {
    const old = (before[key] ?? {}) as Record<string, unknown>;
    for (const lang of ['en', 'es'] as const) {
      if (old[lang] !== card[key][lang]) edits.push({ path: [key, lang], value: card[key][lang] });
    }
  }
  if (!same(before['places'], card.places))
    edits.push({ path: ['places'], value: [...card.places] });
  if (!same(before['links'] ?? [], card.links)) {
    edits.push({
      path: ['links'],
      value: card.links.length > 0 ? card.links.map((l) => ({ ...l })) : undefined,
    });
  }
  if (card.published && before['visibility'] !== undefined)
    edits.push({ path: ['visibility'], value: undefined });
  if (!card.published && before['visibility'] !== 'house')
    edits.push({ path: ['visibility'], value: 'house' });
  if (edits.length === 0) {
    if (!(await writeTillCard(asker, card))) return json({ ok: false, problem: 'till' }, 502);
    return json({ ok: true, id: card.id, unchanged: true });
  }

  const next = io.edit(source, doc, edits);
  try {
    parseCommunity(card.id, io.YAML.parse(next));
  } catch {
    return json({ ok: false, problem: 'the community card is not valid' }, 400);
  }
  io.write(card.id, `---\n${next.endsWith('\n') ? next : `${next}\n`}---\n${rest}`);
  if (!(await writeTillCard(asker, card))) return json({ ok: false, problem: 'till' }, 502);
  return json({ ok: true, id: card.id });
});

/** Reads `{ id }` of a known community, or the answer that refuses it. */
async function known(
  body: unknown,
): Promise<
  { id: string; raw: Record<string, unknown>; io: Awaited<ReturnType<typeof disk>> } | Response
> {
  const raw = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  const id = typeof raw['id'] === 'string' && ID.test(raw['id']) ? raw['id'] : null;
  if (id === null) return json({ ok: false, problem: 'id' }, 400);
  const io = await disk();
  if (!io.has(id)) return json({ ok: false, problem: 'unknown' }, 404);
  return { id, raw, io };
}

/** Publishes the card (no `visibility:` line) or puts it back to prepared (`visibility: house`), touching only that line. */
async function setVisibility(
  io: Awaited<ReturnType<typeof disk>>,
  asker: Asker,
  id: string,
  published: boolean,
): Promise<boolean> {
  const { source, doc, rest } = await io.read(id);
  const before = (doc.toJS() ?? {}) as Record<string, unknown>;
  const next = published
    ? io.edit(source, doc, [{ path: ['visibility'], value: undefined }])
    : before['visibility'] === 'house'
      ? source
      : io.edit(source, doc, [{ path: ['visibility'], value: 'house' }]);
  io.write(id, `---\n${next.endsWith('\n') ? next : `${next}\n`}---\n${rest}`);
  // A card in the till says what shows, over the file: it has to say the same.
  const held = (await tillCards()).find((card) => card.communityId === id);
  if (held === undefined) return true;
  const { name, kind, places, summary, links } = held;
  return writeTillCard(asker, {
    id,
    name,
    kind,
    places: places as Card['places'],
    summary,
    links: [...links],
    published,
  });
}

/** The refusal of a call to the till, as the editor reads it. */
const tillRefused = (outcome: { status: number; problems: readonly string[] }): Response =>
  json({ ok: false, problem: 'till', problems: outcome.problems }, outcome.status);

/**
 * The «zona delicada», visibility and the trash: PATCH `{ id, published }` publishes a
 * prepared community or puts a published one back to prepared, touching only its
 * `visibility:` line (refused while the community is closed). The community that founded the
 * city stays published. PATCH `{ id, action: 'restore' }` takes a community out of the trash
 * and sets its visibility back to what it was; `{ id, action: 'expire' }` makes a closure run
 * out at once, on the fixture desk only.
 */
export const PATCH = writing(async (asker, body) => {
  const found = await known(body);
  if (found instanceof Response) return found;
  const { id, raw, io } = found;
  if (raw['action'] === 'expire') {
    if (!(await expireFixtureClosure(id))) {
      return json({ ok: false, problem: 'nothing-to-expire' }, 409);
    }
    // Remember when it ran out and what is due back, so a restart finds it erased.
    const erased = await closureOf(desk(), asker.house, id, logEvent);
    const card = erased.ok ? closureCard(erased.value) : null;
    const all = await readClosedFile(io.dir);
    const entry = all[id];
    if (card !== null && entry !== undefined) {
      all[id] = { ...entry, purgedAt: card.restoreUntil, refundCents: card.refundDueCents };
      await writeClosedFile(io.dir, all);
    }
    return json({ ok: true, id });
  }
  if (raw['action'] === 'restore') {
    const restored = await undoClosure(desk(), asker, id, logEvent);
    if (!restored.ok) return tillRefused(restored);
    const all = await readClosedFile(io.dir);
    const published = all[id]?.published ?? false;
    await setVisibility(io, asker, id, published);
    delete all[id];
    await writeClosedFile(io.dir, all);
    return json({ ok: true, id, published });
  }
  if (typeof raw['published'] !== 'boolean') return json({ ok: false, problem: 'published' }, 400);
  const { doc } = await io.read(id);
  if (parseCommunity(id, doc.toJS()).state === 'founder')
    return json({ ok: false, problem: 'founder' }, 409);
  const standing = await closureOf(desk(), asker.house, id, logEvent);
  if (standing.ok && standing.value !== null) return json({ ok: false, problem: 'closed' }, 409);
  if (raw['published'] && !(await mayPublishNow(asker, id))) {
    return json({ ok: false, problem: 'owner' }, 409);
  }
  if (!(await setVisibility(io, asker, id, raw['published']))) {
    return json({ ok: false, problem: 'till' }, 502);
  }
  return json({ ok: true, id, published: raw['published'] });
});

/**
 * The «zona delicada», closing: DELETE `{ id, confirm }`, with `confirm` the community's id
 * typed again, closes the community: the till's closure opens (a trash of TRASH_DAYS days),
 * the card's page goes off (`visibility: house`) and `closed.json` remembers whether it was
 * published. Nothing is erased here: the till erases when the trash runs out. The founder of
 * the city is refused.
 *
 * With `remove: true` it is «Retirar del registro» instead, allowed only once the closure is
 * purged: it removes the card from the register and the files of its encounters (a build
 * refuses an encounter whose community is not on file). Its archive repository in the forge
 * is not touched, and the till keeps the purged closure, so no list shows the account.
 */
export const DELETE = writing(async (asker, body) => {
  const found = await known(body);
  if (found instanceof Response) return found;
  const { id, raw, io } = found;
  if (raw['confirm'] !== id) return json({ ok: false, problem: 'confirm' }, 400);
  const community = parseCommunity(id, (await io.read(id)).doc.toJS());
  if (community.state === 'founder') return json({ ok: false, problem: 'founder' }, 409);
  const till = desk();
  const standing = await closureOf(till, asker.house, id, logEvent);
  if (!standing.ok) return tillRefused(standing);
  const stage = closureCard(standing.value)?.state ?? null;

  if (raw['remove'] === true) {
    if (!mayRemoveFromRegister(stage)) return json({ ok: false, problem: 'not-purged' }, 409);
    const { unlink } = await import('node:fs/promises');
    const encounters = await encountersOf(io, id);
    for (const file of encounters) await unlink(io.join(io.dir, 'rituals', file));
    await unlink(io.join(io.dir, `${id}.md`));
    return json({ ok: true, id, encounters: encounters.length });
  }

  if (stage !== null) return json({ ok: false, problem: 'closed' }, 409);
  const closed = await openClosure(till, asker, id, logEvent);
  if (!closed.ok) return tillRefused(closed);
  const all = await readClosedFile(io.dir);
  all[id] = {
    published: community.visibility === 'public',
    requestedAt: closed.value.requestedAt,
    accountId: closed.value.accountId,
  };
  await writeClosedFile(io.dir, all);
  await setVisibility(io, asker, id, false);
  return json({ ok: true, id, closure: closureCard(closed.value) });
});
