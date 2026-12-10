/**
 * «A new community's archive» for a FORGE (2026-12-04, story C2): the other
 * backend of the community's private repository. Production makes it in
 * GitHub through the till and a GitHub App (`@numinia/org-repo`); a platform
 * that runs against a Forgejo (the local install, a downloaded home) makes it
 * here, from the same mould, with the same contract:
 *
 *   - the repository `org-<id>` is generated from the template repository
 *     (private, with its files), once: asking again finds it;
 *   - what is the mould's alone is removed and its client licence becomes the
 *     LICENSE, the placeholders the platform knows (name, id, day) are
 *     written — the very reading of the contract `@numinia/org-repo` makes;
 *   - a placeholder nobody has written (the mission, the values…) becomes a
 *     visible «to be written» marker, never `{{…}}` and never invented text;
 *   - all of it lands in ONE commit, and only when something changed.
 *
 * The backend is chosen by the environment, and fails closed:
 *   ARCHIVE_FORGE_TOKEN (or ARCHIVE_FORGE_TOKEN_FILE, read once) selects it;
 *   then ARCHIVE_FORGE_URL is required, ARCHIVE_FORGE_OWNER and
 *   ARCHIVE_FORGE_TEMPLATE default to the NWOS ones. No token: not this
 *   backend (null), the GitHub one answers. A token with anything else wrong:
 *   an error naming the variable, never its value.
 *
 * Optionally the archive is also read back and placed where the platform's
 * dev server reads archives (`.lore/archive-repo/<id>/`), so a new community's
 * Archivo shows without a fetch and without a restart (see `placeArchive`).
 */

import {
  OrgRepoError,
  PERSONALIZED,
  ORGANIZATION_TOPIC,
  parseMouldSpec,
  personalize,
  repositoryNameOf,
  safeTitle,
  stripped,
  type MouldSpec,
  type MouldValues,
  type Provisioned,
} from '@numinia/org-repo';
import { z } from 'zod';

/** The forge's owner of every community's repository, when the environment says nothing. */
export const ARCHIVE_OWNER_DEFAULT = 'numen-games-nwos-orgs';
/** The template repository every community's one is made from, when the environment says nothing. */
export const ARCHIVE_TEMPLATE_DEFAULT = 'nwos-workspace-template';
/** What stands where a field is not known yet: visible, honest, and not a placeholder. */
export const UNWRITTEN = '*to be written*';

const CONTRACT = 'REUSE.toml';
const CONCURRENCY = 8;

const name = (variable: string) =>
  z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/, `${variable} must be a forge name`);

const schema = z.object({
  ARCHIVE_FORGE_URL: z
    .string({ error: 'ARCHIVE_FORGE_URL is required with the forge token' })
    .regex(/^https?:\/\/[^/\s]+$/, 'ARCHIVE_FORGE_URL must be an http(s) origin, no path'),
  ARCHIVE_FORGE_TOKEN: z
    .string()
    .regex(/^[A-Za-z0-9_-]{8,200}$/, 'ARCHIVE_FORGE_TOKEN must be one token, no spaces'),
  ARCHIVE_FORGE_OWNER: name('ARCHIVE_FORGE_OWNER').default(ARCHIVE_OWNER_DEFAULT),
  ARCHIVE_FORGE_TEMPLATE: name('ARCHIVE_FORGE_TEMPLATE').default(ARCHIVE_TEMPLATE_DEFAULT),
});

export interface ArchiveForgeEnv {
  /** The forge's origin, no trailing slash. */
  readonly url: string;
  readonly token: string;
  readonly owner: string;
  readonly template: string;
}

export class ArchiveForgeConfigError extends Error {
  constructor(issues: readonly string[]) {
    super(
      `Invalid archive forge configuration:\n${issues.map((issue) => `  ${issue}`).join('\n')}`,
    );
    this.name = 'ArchiveForgeConfigError';
  }
}

type Environment = Readonly<Record<string, string | undefined>>;

const present = (value: string | undefined): string | undefined => {
  const clean = value?.trim();
  return clean === undefined || clean === '' ? undefined : clean;
};

/**
 * The forge backend's configuration: null when no token is given (the
 * backend is not selected), the settings when it is whole, an
 * `ArchiveForgeConfigError` (variable names and rules, never values) when a
 * token is given and the rest is not right. `readText` reads the token file.
 */
export async function archiveForgeEnv(
  input: Environment,
  readText: (path: string) => Promise<string>,
): Promise<ArchiveForgeEnv | null> {
  const file = present(input['ARCHIVE_FORGE_TOKEN_FILE']);
  let token = present(input['ARCHIVE_FORGE_TOKEN']);
  if (token === undefined && file !== undefined) {
    try {
      token = present(await readText(file));
    } catch {
      throw new ArchiveForgeConfigError(['ARCHIVE_FORGE_TOKEN_FILE: the file cannot be read']);
    }
    if (token === undefined) {
      throw new ArchiveForgeConfigError(['ARCHIVE_FORGE_TOKEN_FILE: the file is empty']);
    }
  }
  if (token === undefined) return null;
  const parsed = schema.safeParse({
    ARCHIVE_FORGE_URL: present(input['ARCHIVE_FORGE_URL'])?.replace(/\/+$/, ''),
    ARCHIVE_FORGE_TOKEN: token,
    ARCHIVE_FORGE_OWNER: present(input['ARCHIVE_FORGE_OWNER']),
    ARCHIVE_FORGE_TEMPLATE: present(input['ARCHIVE_FORGE_TEMPLATE']),
  });
  if (!parsed.success) {
    // Only the variable's name and the rule: never the value, which may be the token.
    throw new ArchiveForgeConfigError(
      parsed.error.issues.map((issue) => `${issue.path.map(String).join('.')}: ${issue.message}`),
    );
  }
  return {
    url: parsed.data.ARCHIVE_FORGE_URL,
    token: parsed.data.ARCHIVE_FORGE_TOKEN,
    owner: parsed.data.ARCHIVE_FORGE_OWNER,
    template: parsed.data.ARCHIVE_FORGE_TEMPLATE,
  };
}

export interface ForgeDeps {
  readonly env: ArchiveForgeEnv;
  readonly fetchImpl: typeof fetch;
}

export interface Answer {
  readonly status: number;
  readonly json: unknown;
  readonly text: string;
}

/** Asks the forge; any status comes back as an answer, only a dead network throws (without the token). */
export async function ask(
  deps: ForgeDeps,
  method: string,
  path: string,
  body?: unknown,
): Promise<Answer> {
  let response: Response;
  try {
    response = await deps.fetchImpl(`${deps.env.url}/api/v1${path}`, {
      method,
      headers: {
        authorization: `token ${deps.env.token}`,
        accept: 'application/json',
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    throw new OrgRepoError(`the archive forge could not be reached (${method} ${path})`);
  }
  const text = await response.text();
  let json: unknown = null;
  try {
    json = JSON.parse(text);
  } catch {
    // Raw files are text, not JSON: the text is the answer.
  }
  return { status: response.status, json, text };
}

export function expect(answer: Answer, statuses: readonly number[], what: string): Answer {
  if (!statuses.includes(answer.status)) {
    throw new OrgRepoError(`could not ${what}: the forge answered ${answer.status}`, answer.status);
  }
  return answer;
}

export function pick(json: unknown, ...keys: readonly string[]): unknown {
  let at = json;
  for (const key of keys) {
    if (typeof at !== 'object' || at === null) return undefined;
    at = (at as Record<string, unknown>)[key];
  }
  return at;
}

export const encoded = (path: string): string => path.split('/').map(encodeURIComponent).join('/');

interface Blob {
  readonly path: string;
  readonly sha: string;
}

/**
 * The files of a branch, by path with their blob sha; null while the forge has
 * not finished copying (404/409); a tree cut short or unreadable is a refusal.
 */
async function listFiles(deps: ForgeDeps, repo: string, branch: string): Promise<Blob[] | null> {
  const listed = await ask(
    deps,
    'GET',
    `/repos/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=true&per_page=10000`,
  );
  if (listed.status === 404 || listed.status === 409) return null;
  const answer = expect(listed, [200], `list ${repo}`);
  const tree = pick(answer.json, 'tree');
  if (!Array.isArray(tree) || pick(answer.json, 'truncated') === true) {
    throw new OrgRepoError(`the forge listed ${repo} in a shape that cannot be read`);
  }
  return tree.flatMap((entry: unknown) => {
    const path = pick(entry, 'path');
    const sha = pick(entry, 'sha');
    return pick(entry, 'type') === 'blob' && typeof path === 'string' && typeof sha === 'string'
      ? [{ path, sha }]
      : [];
  });
}

async function textOf(
  deps: ForgeDeps,
  repo: string,
  branch: string,
  path: string,
): Promise<string> {
  const answer = expect(
    await ask(deps, 'GET', `/repos/${repo}/raw/${encoded(path)}?ref=${encodeURIComponent(branch)}`),
    [200],
    `read ${path} of ${repo}`,
  );
  return answer.text;
}

/** The text with every placeholder nobody has written replaced by the visible marker. */
export function markUnwritten(text: string): string {
  return text.replace(/\{\{[A-Z][A-Z0-9_]*\}\}/g, UNWRITTEN);
}

const base64 = (text: string): string => {
  let binary = '';
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary);
};

type Operation =
  | { readonly operation: 'delete'; readonly path: string; readonly sha: string }
  | {
      readonly operation: 'update';
      readonly path: string;
      readonly sha: string;
      readonly content: string;
    }
  | { readonly operation: 'create'; readonly path: string; readonly content: string };

/** What the one commit must do: strip the mould's own, write the licence, fill the documents. */
async function installOperations(
  deps: ForgeDeps,
  repo: string,
  branch: string,
  files: readonly Blob[],
  values: MouldValues,
): Promise<Operation[]> {
  const blob = (path: string): Blob | undefined => files.find((file) => file.path === path);
  const read = (path: string) => textOf(deps, repo, branch, path);
  const operations: Operation[] = [];
  const contract = blob(CONTRACT);
  let spec: MouldSpec | null = null;
  if (contract !== undefined) {
    spec = parseMouldSpec(await read(CONTRACT));
    if (spec === null) {
      throw new OrgRepoError(
        'the template does not declare its licence files: nothing was changed',
      );
    }
    const licence = blob(spec.renameFrom);
    if (licence === undefined) {
      throw new OrgRepoError(`the template lacks ${spec.renameFrom}: nothing was changed`);
    }
    for (const file of files) {
      if (file.path === spec.renameTo) continue;
      if (file.path === spec.renameFrom || stripped(spec, file.path)) {
        operations.push({ operation: 'delete', path: file.path, sha: file.sha });
      }
    }
    const text = markUnwritten(personalize(await read(spec.renameFrom), values));
    const current = blob(spec.renameTo);
    operations.push(
      current === undefined
        ? { operation: 'create', path: spec.renameTo, content: base64(text) }
        : { operation: 'update', path: spec.renameTo, sha: current.sha, content: base64(text) },
    );
  }
  for (const path of PERSONALIZED) {
    const file = blob(path);
    if (file === undefined || (spec !== null && stripped(spec, path))) continue;
    const before = await read(path);
    const after = markUnwritten(personalize(before, values));
    if (after !== before) {
      operations.push({ operation: 'update', path, sha: file.sha, content: base64(after) });
    }
  }
  return operations;
}

export interface ProvisionForgeDeps extends ForgeDeps {
  readonly now: Date;
}

/**
 * Makes or finds the repository `name` (`org-<id>`) for the community called
 * `communityName`, and makes it the community's own. Safe to call again and
 * again: every step looks first at what is there. Throws `OrgRepoError`,
 * whose words are safe to show.
 */
export async function provisionForgeRepository(
  deps: ProvisionForgeDeps,
  repoName: string,
  communityName: string,
): Promise<Provisioned> {
  const { env } = deps;
  const title = safeTitle(communityName);
  if (title === null) throw new OrgRepoError('the community has no name that can be written');
  if (!/^org-[a-z0-9][a-z0-9-]{0,62}$/.test(repoName) || repoName === env.template.toLowerCase()) {
    throw new OrgRepoError('the repository name must be org- and the community’s id');
  }
  const repo = `${env.owner}/${repoName}`;
  let found = await ask(deps, 'GET', `/repos/${repo}`);
  if (found.status === 404) {
    const generated = await ask(deps, 'POST', `/repos/${env.owner}/${env.template}/generate`, {
      owner: env.owner,
      name: repoName,
      private: true,
      git_content: true,
      description: `${title} on Numinia: its worlds, its calendar and its documents.`,
    });
    // 409: it was made a moment ago by another request — look again, never make a second.
    expect(generated, [201, 409], `make ${repoName} from the template`);
    // The answer to the making is not read: the forge fills it in as the copy settles. The repository is asked for.
    found = await ask(deps, 'GET', `/repos/${repo}`);
  }
  expect(found, [200], `read ${repoName}`);
  const id = pick(found.json, 'id');
  const branch = pick(found.json, 'default_branch');
  if (typeof id !== 'number' || typeof branch !== 'string' || branch === '') {
    throw new OrgRepoError(`the forge described ${repoName} in a shape that cannot be read`);
  }
  if (pick(found.json, 'private') !== true) {
    throw new OrgRepoError(`${repoName} is not private: it is left untouched`);
  }

  expect(
    await ask(deps, 'PUT', `/repos/${repo}/topics/${ORGANIZATION_TOPIC}`),
    [204],
    `mark ${repoName}`,
  );

  // Not listable yet: the forge has not finished copying the template — ask again.
  const files = await listFiles(deps, repo, branch);
  if (files === null) return { state: 'creating', name: repoName, id };
  const values: MouldValues = { title, slug: repoName, date: deps.now.toISOString().slice(0, 10) };
  const operations = await installOperations(deps, repo, branch, files, values);
  if (operations.length > 0) {
    expect(
      await ask(deps, 'POST', `/repos/${repo}/contents`, {
        branch,
        message: `Make this repository ${title}'s own\n\nRemoves what belongs to the template alone, writes the licence in the\ncommunity's name (all rights reserved until it decides otherwise), resolves\nthe template's placeholders and marks the ones nobody has written as\n«to be written». Made by numinia.com.`,
        files: operations,
      }),
      [201],
      `write the files of ${repoName}`,
    );
  }
  return { state: 'ready', name: repoName, id };
}

/** An archive as the platform's reader keeps it: where it lives and its markdown files. */
export interface ArchiveCopy {
  readonly source: { readonly forge: string; readonly repo: string; readonly ref: string };
  readonly files: ReadonlyMap<string, string>;
}

/** A file or folder whose name starts with `_` is the mould's template, not a document. */
const isTemplate = (path: string): boolean => path.split('/').some((part) => part.startsWith('_'));

/** A path the archive may write to disk: no climbing out of the folder. */
function safePath(path: string): string {
  const clean = path.replace(/^\/+/, '').replace(/\/+$/, '');
  if (clean.split('/').some((part) => part === '..' || part === '.' || part === '')) {
    throw new OrgRepoError(`unsafe path ${JSON.stringify(path)} in the archive`);
  }
  return clean;
}

/** Every markdown document of the repository `repoName`, as the fetch script reads them. */
export async function readArchive(deps: ForgeDeps, repoName: string): Promise<ArchiveCopy> {
  const repo = `${deps.env.owner}/${repoName}`;
  const info = expect(await ask(deps, 'GET', `/repos/${repo}`), [200], `read ${repoName}`);
  const ref = pick(info.json, 'default_branch');
  if (typeof ref !== 'string' || ref === '') {
    throw new OrgRepoError(`the forge described ${repoName} in a shape that cannot be read`);
  }
  const listed = await listFiles(deps, repo, ref);
  if (listed === null) throw new OrgRepoError(`${repoName} has no files to read yet`);
  const paths = listed
    .map((file) => file.path)
    .filter((path) => /\.md$/i.test(path) && !isTemplate(path))
    .map(safePath)
    .sort();
  const files = new Map<string, string>();
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < paths.length) {
      const path = paths[next++] as string;
      files.set(path, await textOf(deps, repo, ref, path));
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, paths.length) }, worker));
  return {
    source: { forge: deps.env.url, repo, ref },
    files: new Map(paths.map((path) => [path, files.get(path) as string])),
  };
}

/** What the platform needs of a disk to keep an archive: nothing else, so tests need no filesystem. */
export interface ArchiveDisk {
  /** Where archives live: `<app>/.lore/archive-repo`. */
  readonly base: string;
  remove(directory: string): Promise<void>;
  write(file: string, text: string): Promise<void>;
}

/**
 * Keeps a community's archive where the platform's reader looks
 * (`<base>/<id>/{source.json,files/…}`). The files go first and `source.json`
 * last: the reader lists a community by its `source.json`, so it never sees a
 * half-written archive.
 */
export async function placeArchive(
  disk: ArchiveDisk,
  id: string,
  copy: ArchiveCopy,
): Promise<void> {
  if (repositoryNameOf(id) === null) throw new OrgRepoError('the community id is not an id');
  const directory = `${disk.base}/${id}`;
  await disk.remove(directory);
  for (const [path, text] of copy.files) await disk.write(`${directory}/files/${path}`, text);
  await disk.write(`${directory}/source.json`, `${JSON.stringify(copy.source, null, 2)}\n`);
}

/** The shape `community-repository` takes: makes or finds the repository `name` for the community `title`. */
export type ForgeProvision = (repoName: string, title: string) => Promise<Provisioned>;

export interface ForgeBackendOptions {
  readonly readText: (path: string) => Promise<string>;
  readonly fetchImpl: typeof fetch;
  readonly now: Date;
  /** When given, the archive is also placed on this disk once the repository is ready. */
  readonly disk?: ArchiveDisk;
}

/**
 * The forge backend as a `Provision` (the shape `community-repository` takes),
 * or null when the environment does not select it. Throws
 * `ArchiveForgeConfigError` for a selected backend that is not whole: the
 * caller must NOT fall back to another backend then.
 */
export async function forgeProvision(
  input: Environment,
  options: ForgeBackendOptions,
): Promise<ForgeProvision | null> {
  const env = await archiveForgeEnv(input, options.readText);
  if (env === null) return null;
  const deps = { env, fetchImpl: options.fetchImpl };
  return async (repoName, title) => {
    const made = await provisionForgeRepository({ ...deps, now: options.now }, repoName, title);
    if (made.state === 'ready' && options.disk !== undefined) {
      await placeArchive(
        options.disk,
        repoName.slice('org-'.length),
        await readArchive(deps, repoName),
      );
    }
    return made;
  };
}
