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
 */

import type { APIRoute } from 'astro';
import { OrgRepoError } from '@numinia/org-repo';
import { ArchiveForgeConfigError } from '../../../lib/archive-forge';
import { SESSION_COOKIE } from '../../../lib/auth/server';
import { sessionAsker } from '../../../lib/auth/session-wallet';
import { PLACES, PLACE_IDS, parseCommunity, type PlaceId } from '../../../lib/communities';
import { forgePen } from './_archive-pen';

export const prerender = false;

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
  };
}

async function disk() {
  const [{ readFile, readdir, writeFile }, { join }, YAML] = await Promise.all([
    import('node:fs/promises'),
    import('node:path'),
    import('yaml'),
  ]);
  const dir = join(process.cwd(), 'src/content/communities');
  const read = async (id: string) => {
    const file = await readFile(join(dir, `${id}.md`), 'utf8');
    const match = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(file);
    if (match === null) throw new Error(`${id}.md has no front matter`);
    const source = match[1] ?? '';
    return { source, doc: YAML.parseDocument(source), rest: match[2] ?? '' };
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
  return { dir, readdir, writeFile, join, YAML, read, edit, flowValue };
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
        ? error.message
        : 'the archive repository could not be made';
    return { state: 'error', problem: words.slice(0, 300) };
  }
}

async function guard(cookie: string | undefined): Promise<Response | null> {
  if (!import.meta.env.DEV) return json({ ok: false }, 404);
  const asker = await sessionAsker(cookie);
  return asker?.house === true ? null : json({ ok: false }, 403);
}

/** The encounter files of a community: `rituals/<file>.md` whose `community:` names it. */
async function encountersOf(io: Awaited<ReturnType<typeof disk>>, id: string): Promise<string[]> {
  const dir = io.join(io.dir, 'rituals');
  const files = (await io.readdir(dir)).filter((file) => file.endsWith('.md'));
  const { readFile } = await import('node:fs/promises');
  const own = await Promise.all(
    files.map(async (file) => {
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
 * city, how many encounters its deletion takes along) to an Oracle on the
 * local site, and 404/403 to everyone else.
 */
async function one(id: string): Promise<Response> {
  if (!ID.test(id)) return json({ ok: false, problem: 'id' }, 400);
  const io = await disk();
  if (!(await io.readdir(io.dir)).includes(`${id}.md`))
    return json({ ok: false, problem: 'unknown' }, 404);
  const community = parseCommunity(id, (await io.read(id)).doc.toJS());
  return json({
    ok: true,
    id,
    name: community.name,
    published: community.visibility === 'public',
    founder: community.state === 'founder',
    encounters: (await encountersOf(io, id)).length,
  });
}

export const GET: APIRoute = async ({ cookies, url }) => {
  const refused = await guard(cookies.get(SESSION_COOKIE)?.value);
  if (refused) return refused;
  const wanted = url.searchParams.get('id');
  if (wanted !== null) return one(wanted);
  const io = await disk();
  const ids = (await io.readdir(io.dir))
    .filter((file) => file.endsWith('.md'))
    .map((file) => file.slice(0, -3));
  const communities = await Promise.all(
    ids.map(async (id) => {
      const { doc } = await io.read(id);
      const community = parseCommunity(id, doc.toJS());
      return {
        id,
        name: community.name,
        kind: community.kind,
        places: community.places,
        summary: community.summary,
        links: community.links,
        published: community.visibility === 'public',
        founder: community.state === 'founder',
        image: community.image?.src ?? null,
      };
    }),
  );
  communities.sort(
    (a, b) => Number(b.founder) - Number(a.founder) || a.name.localeCompare(b.name, 'es'),
  );
  const places = PLACE_IDS.map((id) => ({ id, label: PLACES[id].es }));
  return json({ places, communities });
};

export const POST: APIRoute = async ({ cookies, request }) => {
  const refused = await guard(cookies.get(SESSION_COOKIE)?.value);
  if (refused) return refused;
  const card = readCard(await request.json().catch(() => null));
  if (typeof card === 'string') return json({ ok: false, problem: card }, 400);
  const io = await disk();
  const exists = (await io.readdir(io.dir)).includes(`${card.id}.md`);
  if (card.create === exists)
    return json({ ok: false, problem: card.create ? 'taken' : 'unknown' }, 409);
  if (!exists) {
    const fresh = {
      name: card.name,
      kind: { en: card.kind.en, es: card.kind.es },
      places: [...card.places],
      summary: { en: card.summary.en, es: card.summary.es },
      ...(card.links.length > 0 ? { links: card.links.map((link) => ({ ...link })) } : {}),
      ...(card.published ? {} : { visibility: 'house' }),
    };
    try {
      parseCommunity(card.id, fresh);
    } catch (error) {
      return json(
        { ok: false, problem: String(error instanceof Error ? error.message : error) },
        400,
      );
    }
    const body = io
      .flowValue(new io.YAML.Document(fresh))
      .toString({ lineWidth: 76, minContentWidth: 0, flowCollectionPadding: false })
      .replace(/\{([^{}\n]*)\}/g, '{ $1 }');
    await io.writeFile(io.join(io.dir, `${card.id}.md`), `---\n${body}---\n`);
    return json({ ok: true, id: card.id, archive: await makeArchive(card.id, card.name) });
  }

  // Only what changed is rewritten, in place: the rest of the file keeps its
  // own layout and comments, so the next PR's diff shows the edit alone.
  const { source, doc, rest } = await io.read(card.id);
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
  if (edits.length === 0) return json({ ok: true, id: card.id, unchanged: true });

  const next = io.edit(source, doc, edits);
  try {
    parseCommunity(card.id, io.YAML.parse(next));
  } catch (error) {
    return json(
      { ok: false, problem: String(error instanceof Error ? error.message : error) },
      400,
    );
  }
  await io.writeFile(
    io.join(io.dir, `${card.id}.md`),
    `---\n${next.endsWith('\n') ? next : `${next}\n`}---\n${rest}`,
  );
  return json({ ok: true, id: card.id });
};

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
  if (!(await io.readdir(io.dir)).includes(`${id}.md`))
    return json({ ok: false, problem: 'unknown' }, 404);
  return { id, raw, io };
}

/**
 * The «zona delicada», visibility: PATCH `{ id, published }` publishes a
 * prepared community or puts a published one back to prepared, touching only
 * its `visibility:` line. The community that founded the city stays published.
 */
export const PATCH: APIRoute = async ({ cookies, request }) => {
  const refused = await guard(cookies.get(SESSION_COOKIE)?.value);
  if (refused) return refused;
  const found = await known(await request.json().catch(() => null));
  if (found instanceof Response) return found;
  const { id, raw, io } = found;
  if (typeof raw['published'] !== 'boolean') return json({ ok: false, problem: 'published' }, 400);
  const { source, doc, rest } = await io.read(id);
  const before = (doc.toJS() ?? {}) as Record<string, unknown>;
  if (parseCommunity(id, before).state === 'founder')
    return json({ ok: false, problem: 'founder' }, 409);
  const next = raw['published']
    ? io.edit(source, doc, [{ path: ['visibility'], value: undefined }])
    : before['visibility'] === 'house'
      ? source
      : io.edit(source, doc, [{ path: ['visibility'], value: 'house' }]);
  await io.writeFile(
    io.join(io.dir, `${id}.md`),
    `---\n${next.endsWith('\n') ? next : `${next}\n`}---\n${rest}`,
  );
  return json({ ok: true, id, published: raw['published'] });
};

/**
 * The «zona delicada», deletion: DELETE `{ id, confirm }`, with `confirm` the
 * community's id typed again, removes its card from the register and the
 * files of its encounters (a build refuses an encounter whose community is
 * not on file). Its archive repository in the forge and its till account
 * (balance, people) are not touched; its id goes into `deleted.json`, so no
 * list shows that account any more. The founder of the city is refused.
 */
export const DELETE: APIRoute = async ({ cookies, request }) => {
  const refused = await guard(cookies.get(SESSION_COOKIE)?.value);
  if (refused) return refused;
  const found = await known(await request.json().catch(() => null));
  if (found instanceof Response) return found;
  const { id, raw, io } = found;
  if (raw['confirm'] !== id) return json({ ok: false, problem: 'confirm' }, 400);
  if (parseCommunity(id, (await io.read(id)).doc.toJS()).state === 'founder')
    return json({ ok: false, problem: 'founder' }, 409);
  const { unlink } = await import('node:fs/promises');
  const encounters = await encountersOf(io, id);
  for (const file of encounters) await unlink(io.join(io.dir, 'rituals', file));
  await unlink(io.join(io.dir, `${id}.md`));
  await rememberDeleted(io, id);
  return json({ ok: true, id, encounters: encounters.length });
};

/**
 * Writes the deleted id into the register's `deleted.json`, so the lists stop
 * showing the till account it leaves behind (register.ts `GONE_ACCOUNTS`).
 */
async function rememberDeleted(io: Awaited<ReturnType<typeof disk>>, id: string): Promise<void> {
  const { readFile } = await import('node:fs/promises');
  const file = io.join(io.dir, 'deleted.json');
  const before: unknown = await readFile(file, 'utf8')
    .then((text) => JSON.parse(text) as unknown)
    .catch(() => []);
  const ids = new Set(
    (Array.isArray(before) ? before : []).filter((one): one is string => typeof one === 'string'),
  );
  ids.add(id);
  // One line, as prettier writes a short list.
  await io.writeFile(
    file,
    `[${[...ids]
      .sort()
      .map((one) => JSON.stringify(one))
      .join(', ')}]\n`,
  );
}
