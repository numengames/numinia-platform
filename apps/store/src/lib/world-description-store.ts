/**
 * Writing a world's description into the archive of the community that owns
 * it (D-124): one commit to the community's repository in the forge, through
 * the forge's contents API — the file is created, or updated when it is there
 * (its other front matter fields kept: lib/world-description.ts) — and, on a
 * dev server, the same text on the disk the Archivo reads, so the page shows
 * it at once without a fetch and without a restart.
 *
 * Only the forge is written here. Production's archive is GitHub's, written
 * by the platform's App in another cut; the door answers 501 there
 * (lib/world-description-api.ts) and never reaches this module.
 *
 * No `console`, no token in any message: the forge's own refusal is told by
 * its status alone (`archive-forge.ts`).
 */

import { OrgRepoError, repositoryNameOf } from '@numinia/org-repo';
import { ask, encoded, expect, pick, type ArchiveDisk, type ForgeDeps } from './archive-forge';
import { buildWorldDescription, descriptionPath, type DescriptionWrite } from './world-description';

/** What was written, and where to see it. */
export interface Written {
  /** The file as it now stands. */
  readonly text: string;
  /** The commit's address in the forge, or null when the forge did not say. */
  readonly commit: string | null;
}

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let at = 0; at < bytes.length; at += 8192) {
    binary += String.fromCharCode(...bytes.subarray(at, at + 8192));
  }
  return btoa(binary);
}

function fromBase64(base64: string): string {
  const binary = atob(base64.replace(/\s+/g, ''));
  return new TextDecoder().decode(Uint8Array.from(binary, (char) => char.charCodeAt(0)));
}

/** The commit message: English, one line, naming the world. */
export function commitMessage(world: string, title: string): string {
  const name = title.replace(/\s+/g, ' ').trim().slice(0, 80);
  return `Write the description of the world ${name === '' ? world : `${name} (${world})`}`;
}

/** Whether the community has a repository in the forge (and which branch it keeps); null when it has none. */
async function branchOf(deps: ForgeDeps, repo: string): Promise<string | null> {
  const info = await ask(deps, 'GET', `/repos/${repo}`);
  if (info.status === 404) return null;
  const answer = expect(info, [200], `read ${repo}`);
  const branch = pick(answer.json, 'default_branch');
  if (typeof branch !== 'string' || branch === '') {
    throw new OrgRepoError(`the forge described ${repo} in a shape that cannot be read`);
  }
  return branch;
}

/** The file as it stands in the repository, with the version the forge keeps; null when there is none. */
async function current(
  deps: ForgeDeps,
  repo: string,
  branch: string,
  path: string,
): Promise<{ readonly text: string; readonly sha: string } | null> {
  const found = await ask(
    deps,
    'GET',
    `/repos/${repo}/contents/${encoded(path)}?ref=${encodeURIComponent(branch)}`,
  );
  if (found.status === 404) return null;
  const answer = expect(found, [200], `read ${path} of ${repo}`);
  const sha = pick(answer.json, 'sha');
  const content = pick(answer.json, 'content');
  if (typeof sha !== 'string' || typeof content !== 'string') {
    throw new OrgRepoError(`the forge described ${path} in a shape that cannot be read`);
  }
  return { text: fromBase64(content), sha };
}

/**
 * Writes `worlds/<world>/description.md` into the community's repository:
 * one commit. Returns null when the community keeps no repository.
 * Throws `OrgRepoError` (with the forge's status) for anything else.
 */
export async function writeWorldDescription(
  deps: ForgeDeps,
  community: string,
  world: string,
  write: DescriptionWrite,
  disk?: ArchiveDisk,
): Promise<Written | null> {
  const name = repositoryNameOf(community);
  if (name === null) throw new OrgRepoError('the community id is not an id');
  const repo = `${deps.env.owner}/${name}`;
  const branch = await branchOf(deps, repo);
  if (branch === null) return null;
  const path = descriptionPath(world);
  const before = await current(deps, repo, branch, path);
  const text = buildWorldDescription(before?.text ?? null, write);
  const payload = {
    message: commitMessage(world, write.title),
    content: toBase64(text),
    branch,
    ...(before === null ? {} : { sha: before.sha }),
  };
  const done = expect(
    await ask(
      deps,
      before === null ? 'POST' : 'PUT',
      `/repos/${repo}/contents/${encoded(path)}`,
      payload,
    ),
    [200, 201],
    `write ${path} of ${repo}`,
  );
  if (disk !== undefined) await disk.write(`${disk.base}/${community}/files/${path}`, text);
  const url = pick(done.json, 'commit', 'html_url');
  return { text, commit: typeof url === 'string' ? url : null };
}
