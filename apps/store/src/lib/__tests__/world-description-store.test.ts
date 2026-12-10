/**
 * Writing a world's description into the community's repository in the forge
 * (D-124): one commit, the file created or updated, the dev disk copy — against
 * a forge double that keeps the files it is given.
 */

import { OrgRepoError } from '@numinia/org-repo';
import { describe, expect, it, vi } from 'vitest';
import type { ArchiveDisk, ForgeDeps } from '../archive-forge';
import { parseWorldDescription } from '../world-description';
import { commitMessage, writeWorldDescription } from '../world-description-store';

const ENV = {
  url: 'http://forge.test',
  token: 'secret-token-value',
  owner: 'orgs',
  template: 'mould',
};
const WRITE = {
  title: 'Vic Plaza',
  card: { es: 'La plaza de Vic.', en: "Vic's square." },
  body: 'Una plaza — con ñ.',
  updated: '2026-12-05',
};
const PATH = 'worlds/vic-plaza/description.md';

const reply = (body: unknown, status = 200): Response =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
const b64 = (text: string): string => Buffer.from(text, 'utf8').toString('base64');

interface Call {
  readonly method: string;
  readonly path: string;
  readonly body: Record<string, unknown> | null;
}

/** A forge with `files`, a `branch`, and optional per-request overrides. */
function forge(
  options: {
    files?: Record<string, string>;
    repo?: number | Record<string, unknown>;
    contents?: (method: string) => Response | undefined;
    branch?: unknown;
  } = {},
): { deps: ForgeDeps; calls: Call[] } {
  const calls: Call[] = [];
  const files = { ...(options.files ?? {}) };
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input).replace('http://forge.test/api/v1', '');
    const method = init?.method ?? 'GET';
    const body =
      init?.body === undefined ? null : (JSON.parse(String(init.body)) as Record<string, unknown>);
    calls.push({ method, path: url, body });
    const repo = options.repo ?? { default_branch: options.branch ?? 'main' };
    if (url === '/repos/orgs/org-vic') {
      return typeof repo === 'number' ? reply({}, repo) : reply(repo);
    }
    const override = options.contents?.(method);
    if (override !== undefined) return override;
    const file = decodeURIComponent(url.split('/contents/')[1]?.split('?')[0] ?? '');
    if (method === 'GET') {
      const text = files[file];
      return text === undefined
        ? reply({ message: 'no' }, 404)
        : reply({ sha: 'sha-1', content: `${b64(text).replace(/(.{20})/g, '$1\n')}` });
    }
    files[file] = Buffer.from(String(body?.['content']), 'base64').toString('utf8');
    return reply(
      { commit: { html_url: 'http://forge.test/orgs/org-vic/commit/abc' } },
      method === 'POST' ? 201 : 200,
    );
  }) as typeof fetch;
  return { deps: { env: ENV, fetchImpl }, calls };
}

describe('commitMessage', () => {
  it('is one English line that names the world', () => {
    expect(commitMessage('vic-plaza', 'Vic  Plaza')).toBe(
      'Write the description of the world Vic Plaza (vic-plaza)',
    );
    expect(commitMessage('vic-plaza', '  ')).toBe('Write the description of the world vic-plaza');
    expect(commitMessage('w', 'x'.repeat(200)).length).toBeLessThan(120);
  });
});

describe('writeWorldDescription', () => {
  it('creates the file in one commit and writes the dev disk copy', async () => {
    const { deps, calls } = forge();
    const write = vi.fn(async () => undefined);
    const disk: ArchiveDisk = { base: '/lore', remove: vi.fn(async () => undefined), write };
    const done = await writeWorldDescription(deps, 'vic', 'vic-plaza', WRITE, disk);
    expect(done?.commit).toBe('http://forge.test/orgs/org-vic/commit/abc');
    expect(parseWorldDescription(done?.text ?? '')).toMatchObject({
      title: 'Vic Plaza',
      body: WRITE.body,
    });
    const put = calls.filter((call) => call.method !== 'GET');
    expect(put).toHaveLength(1);
    expect(put[0]).toMatchObject({
      method: 'POST',
      path: `/repos/orgs/org-vic/contents/${PATH}`,
      body: { branch: 'main', message: 'Write the description of the world Vic Plaza (vic-plaza)' },
    });
    expect(put[0]?.body).not.toHaveProperty('sha');
    expect(write).toHaveBeenCalledWith(`/lore/vic/files/${PATH}`, done?.text);
  });

  it('updates the file it finds with its version, keeping its other front matter', async () => {
    const before =
      '---\ntitle: Old\nstatus: draft\nupdated: 2026-01-01\n---\n\nOld body — largo.\n'.padEnd(
        200,
        '\n',
      );
    const { deps, calls } = forge({ files: { [PATH]: before }, branch: 'trunk' });
    const done = await writeWorldDescription(deps, 'vic', 'vic-plaza', WRITE);
    expect(done?.text).toContain('status: draft');
    expect(done?.text).toContain('Una plaza — con ñ.');
    const put = calls.find((call) => call.method === 'PUT');
    expect(put?.body).toMatchObject({ sha: 'sha-1', branch: 'trunk' });
  });

  it('has no commit address when the forge does not say it', async () => {
    const { deps } = forge({
      contents: (method) => (method === 'GET' ? undefined : reply({}, 201)),
    });
    expect((await writeWorldDescription(deps, 'vic', 'vic-plaza', WRITE))?.commit).toBeNull();
  });

  it('is null when the community keeps no repository', async () => {
    expect(
      await writeWorldDescription(forge({ repo: 404 }).deps, 'vic', 'vic-plaza', WRITE),
    ).toBeNull();
  });

  it('throws, without the token, for what it cannot do', async () => {
    const fails = async (deps: ForgeDeps, community = 'vic'): Promise<string> => {
      try {
        await writeWorldDescription(deps, community, 'vic-plaza', WRITE);
      } catch (error) {
        expect(error).toBeInstanceOf(OrgRepoError);
        return (error as Error).message;
      }
      return 'did not throw';
    };
    expect(await fails(forge().deps, 'Not An Id!')).toContain('not an id');
    expect(await fails(forge({ repo: 500 }).deps)).toContain('500');
    expect(await fails(forge({ repo: { default_branch: '' } }).deps)).toContain('cannot be read');
    expect(
      await fails(forge({ contents: (m) => (m === 'GET' ? reply({ sha: 1 }) : undefined) }).deps),
    ).toContain('cannot be read');
    expect(
      await fails(forge({ contents: (m) => (m === 'GET' ? reply({}, 500) : undefined) }).deps),
    ).toContain('500');
    expect(
      await fails(forge({ contents: (m) => (m === 'POST' ? reply({}, 422) : undefined) }).deps),
    ).toContain('422');
    const all = await fails(forge({ contents: () => reply({}, 403) }).deps);
    expect(all).not.toContain('secret-token-value');
  });
});
