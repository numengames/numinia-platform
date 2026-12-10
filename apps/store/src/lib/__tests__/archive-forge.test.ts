/**
 * «A new community's archive» for a forge (story C2): the backend is chosen by
 * the environment and fails closed; the repository is made from the mould
 * once and only once, its placeholders resolved or marked «to be written»,
 * all in one commit; it is read back and placed where the Archivo reads it.
 * The forge here is a small in-memory one that answers as Forgejo's API does
 * and refuses a stale sha, so the calls are the real ones.
 */

import { createHash } from 'node:crypto';
import { OrgRepoError } from '@numinia/org-repo';
import { describe, expect, it, vi } from 'vitest';
import {
  ArchiveForgeConfigError,
  UNWRITTEN,
  archiveForgeEnv,
  forgeProvision,
  markUnwritten,
  placeArchive,
  provisionForgeRepository,
  readArchive,
  type ArchiveDisk,
  type ArchiveForgeEnv,
} from '../archive-forge';

const NOW = new Date('2026-12-04T10:00:00.000Z');
const ENV: ArchiveForgeEnv = {
  url: 'http://forge.test',
  token: 'secret-token-value',
  owner: 'orgs',
  template: 'mould',
};

const REUSE = [
  '# REUSE.toml — the mould',
  '#',
  '# Mould-only artifacts, stripped by nwos-deploy after generation:',
  '#   LICENSE, LICENSES/, REUSE.toml, TRADEMARKS.md, tests/',
  '# Renamed by nwos-deploy after generation:',
  '#   LICENSE.client -> LICENSE (placeholders resolved)',
  '',
].join('\n');

const MOULD: Readonly<Record<string, string>> = {
  'REUSE.toml': REUSE,
  LICENSE: 'MIT, the mould’s own',
  'LICENSE.client': '© {{COMPANY_NAME}} {{DEPLOY_DATE}} — all rights reserved. ñ',
  'LICENSES/MIT.txt': 'MIT text',
  'TRADEMARKS.md': 'trademarks',
  'tests/check.mjs': 'check',
  'README.md':
    '# {{COMPANY_NAME}}\nOracle: {{RESPONSIBLE_EMAIL}}\nAutonomy {{AUTONOMY_LEVEL}} / 10\n',
  'CHANGELOG.md': 'Made {{DATE}}\n',
  'STATUS.md': 'Created {{DEPLOY_DATE}} for {{COMPANY_SLUG}}\n',
  'canon/C-001-mission-vision-values.md':
    '# Canon 001\n\n## Mission\n\n{{MISSION}}\n\n1. {{VALUE_1}}\n',
  'canon/C-004-glossary.md': '# Glossary\n\nNothing to fill.\n',
  'agents/_template/SOUL.md': 'Template keeps {{PLACEHOLDER}}\n',
  'GOVERNANCE.md': '# Governance\n',
  'worlds/README.md': 'Worlds\n',
};

const sha = (text: string): string => createHash('sha1').update(text).digest('hex');

interface Fake {
  readonly fetchImpl: typeof fetch;
  readonly files: Map<string, Map<string, string>>;
  readonly calls: string[];
  readonly commits: { message: string; files: { operation: string; path: string }[] }[];
  /** Repositories that exist, with whatever the test put in them. */
  readonly repos: Map<string, { id: number; private: boolean; branch: string }>;
  fail: (method: string, path: string) => number | 'throw' | 'html' | undefined;
  settle: boolean;
  big: boolean;
}

/** A forge that answers as Forgejo's API does, for the calls the backend makes. */
function forge(template: Readonly<Record<string, string>> = MOULD): Fake {
  const files = new Map<string, Map<string, string>>();
  const repos = new Map<string, { id: number; private: boolean; branch: string }>();
  const calls: string[] = [];
  const commits: Fake['commits'] = [];
  let nextId = 40;
  const reply = (status: number, body: unknown) =>
    new Response(body === '' ? null : typeof body === 'string' ? body : JSON.stringify(body), {
      status,
    });
  const state: Fake = {
    files,
    calls,
    commits,
    repos,
    fail: () => undefined,
    settle: false,
    big: false,
    fetchImpl: (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      const method = init?.method ?? 'GET';
      const path = decodeURIComponent(url.pathname.replace('/api/v1', ''));
      calls.push(`${method} ${path}`);
      expect((init?.headers as Record<string, string>)['authorization']).toBe(`token ${ENV.token}`);
      const failure = state.fail(method, path);
      if (failure === 'throw') throw new Error('network down with secret-token-value');
      if (failure === 'html') return reply(200, '<html>not json</html>');
      if (failure !== undefined) return reply(failure, { message: 'nope' });
      const body = init?.body === undefined ? null : JSON.parse(String(init.body));

      const generate = /^\/repos\/orgs\/mould\/generate$/.exec(path);
      if (method === 'POST' && generate !== null) {
        const key = `orgs/${body.name}`;
        if (repos.has(key)) return reply(409, { message: 'exists' });
        expect(body).toMatchObject({ owner: 'orgs', private: true, git_content: true });
        repos.set(key, { id: nextId++, private: true, branch: 'main' });
        files.set(key, new Map(Object.entries(template)));
        // As Forgejo answers: the branch is not in the answer to the making, only in the repository.
        return reply(201, { id: nextId - 1, private: true, default_branch: '' });
      }
      const repoMatch = /^\/repos\/(orgs\/[^/]+)(\/.*)?$/.exec(path);
      if (repoMatch === null) return reply(404, {});
      const key = repoMatch[1] as string;
      const rest = repoMatch[2] ?? '';
      const repo = repos.get(key);
      const own = files.get(key);
      if (repo === undefined || own === undefined) return reply(404, {});
      if (rest === '' && method === 'GET') {
        return reply(200, { id: repo.id, private: repo.private, default_branch: repo.branch });
      }
      if (rest.startsWith('/topics/') && method === 'PUT') return reply(204, '');
      if (rest.startsWith('/git/trees/') && method === 'GET') {
        if (state.settle) return reply(409, { message: 'empty' });
        const tree = [...own].map(([p, text]) => ({ path: p, type: 'blob', sha: sha(text) }));
        return reply(200, {
          truncated: state.big,
          tree: [{ path: 'canon', type: 'tree', sha: 'x' }, { path: 'broken' }, ...tree],
        });
      }
      if (rest.startsWith('/raw/') && method === 'GET') {
        const text = own.get(rest.slice('/raw/'.length));
        return text === undefined ? reply(404, {}) : reply(200, text);
      }
      if (rest === '/contents' && method === 'POST') {
        const list = body.files as {
          operation: string;
          path: string;
          sha?: string;
          content?: string;
        }[];
        for (const op of list) {
          const have = own.get(op.path);
          if (op.operation !== 'create' && (have === undefined || sha(have) !== op.sha)) {
            return reply(422, { message: 'sha does not match' });
          }
        }
        for (const op of list) {
          if (op.operation === 'delete') own.delete(op.path);
          else own.set(op.path, Buffer.from(op.content as string, 'base64').toString('utf8'));
        }
        commits.push({ message: body.message, files: list });
        return reply(201, { commit: { sha: 'abc' } });
      }
      return reply(404, {});
    }) as typeof fetch,
  };
  return state;
}

const provision = (fake: Fake, name = 'Archivo de prueba', repo = 'org-prueba-archivo') =>
  provisionForgeRepository({ env: ENV, fetchImpl: fake.fetchImpl, now: NOW }, repo, name);

describe('archiveForgeEnv', () => {
  const read = vi.fn(async () => '  file-token-1234 \n');
  const URL_ONLY = { ARCHIVE_FORGE_URL: 'http://forge.test/' };

  it('does not select the backend without a token', async () => {
    expect(await archiveForgeEnv({}, read)).toBeNull();
    expect(await archiveForgeEnv({ ...URL_ONLY, ARCHIVE_FORGE_TOKEN: '  ' }, read)).toBeNull();
    expect(read).not.toHaveBeenCalled();
  });

  it('is whole with a token and a url, defaults for owner and template, no trailing slash', async () => {
    expect(await archiveForgeEnv({ ...URL_ONLY, ARCHIVE_FORGE_TOKEN: 'abcdefgh12' }, read)).toEqual(
      {
        url: 'http://forge.test',
        token: 'abcdefgh12',
        owner: 'numen-games-nwos-orgs',
        template: 'nwos-workspace-template',
      },
    );
    expect(
      await archiveForgeEnv(
        {
          ...URL_ONLY,
          ARCHIVE_FORGE_TOKEN: 'abcdefgh12',
          ARCHIVE_FORGE_OWNER: 'mine',
          ARCHIVE_FORGE_TEMPLATE: 'mould',
        },
        read,
      ),
    ).toMatchObject({ owner: 'mine', template: 'mould' });
  });

  it('reads the token from its file when none is given directly', async () => {
    const env = await archiveForgeEnv({ ...URL_ONLY, ARCHIVE_FORGE_TOKEN_FILE: '/run/t' }, read);
    expect(env?.token).toBe('file-token-1234');
    expect(read).toHaveBeenCalledWith('/run/t');
    read.mockClear();
    await archiveForgeEnv(
      { ...URL_ONLY, ARCHIVE_FORGE_TOKEN: 'direct-token-1', ARCHIVE_FORGE_TOKEN_FILE: '/run/t' },
      read,
    );
    expect(read).not.toHaveBeenCalled();
  });

  it('fails closed, naming the variable and never the value', async () => {
    const bad = (input: Record<string, string>, reader: (path: string) => Promise<string> = read) =>
      archiveForgeEnv(input, reader).then(
        () => 'resolved',
        (error: unknown) => {
          expect(error).toBeInstanceOf(ArchiveForgeConfigError);
          return (error as Error).message;
        },
      );
    expect(await bad({ ARCHIVE_FORGE_TOKEN: 'abcdefgh12' })).toContain('ARCHIVE_FORGE_URL');
    const wrong = await bad({ ARCHIVE_FORGE_URL: 'ftp://x/y', ARCHIVE_FORGE_TOKEN: 'abcdefgh12' });
    expect(wrong).toContain('ARCHIVE_FORGE_URL');
    expect(wrong).not.toContain('abcdefgh12');
    expect(await bad({ ...URL_ONLY, ARCHIVE_FORGE_TOKEN: 'two words' })).toContain(
      'ARCHIVE_FORGE_TOKEN',
    );
    expect(
      await bad({ ...URL_ONLY, ARCHIVE_FORGE_TOKEN: 'abcdefgh12', ARCHIVE_FORGE_OWNER: '../x' }),
    ).toContain('ARCHIVE_FORGE_OWNER');
    const gone = vi.fn(async (): Promise<string> => {
      throw new Error('ENOENT /secret/path');
    });
    const noFile = await bad({ ...URL_ONLY, ARCHIVE_FORGE_TOKEN_FILE: '/secret/path' }, gone);
    expect(noFile).toContain('cannot be read');
    expect(noFile).not.toContain('/secret/path');
    expect(await bad({ ...URL_ONLY, ARCHIVE_FORGE_TOKEN_FILE: '/x' }, async () => ' \n')).toContain(
      'is empty',
    );
  });
});

describe('markUnwritten', () => {
  it('turns every placeholder into the visible marker and touches nothing else', () => {
    expect(markUnwritten('a {{MISSION}} b {{VALUE_1}} {x} {{lower}}')).toBe(
      `a ${UNWRITTEN} b ${UNWRITTEN} {x} {{lower}}`,
    );
  });
});

describe('provisionForgeRepository', () => {
  it('makes the repository from the mould, its own in one commit, with the name written', async () => {
    const fake = forge();
    expect(await provision(fake)).toEqual({ state: 'ready', name: 'org-prueba-archivo', id: 40 });
    const own = fake.files.get('orgs/org-prueba-archivo') as Map<string, string>;
    // The mould's own is gone, the client licence is the LICENSE, in the community's name.
    expect([...own.keys()].sort()).toEqual([
      'CHANGELOG.md',
      'GOVERNANCE.md',
      'LICENSE',
      'README.md',
      'STATUS.md',
      'agents/_template/SOUL.md',
      'canon/C-001-mission-vision-values.md',
      'canon/C-004-glossary.md',
      'worlds/README.md',
    ]);
    expect(own.get('LICENSE')).toBe('© Archivo de prueba 2026-12-04 — all rights reserved. ñ');
    expect(own.get('README.md')).toBe(
      `# Archivo de prueba\nOracle: not recorded in this repository\nAutonomy ${UNWRITTEN} / 10\n`,
    );
    expect(own.get('STATUS.md')).toBe('Created 2026-12-04 for org-prueba-archivo\n');
    expect(own.get('CHANGELOG.md')).toBe('Made 2026-12-04\n');
    expect(own.get('canon/C-001-mission-vision-values.md')).toContain(`Mission\n\n${UNWRITTEN}`);
    // The template's own files keep theirs on purpose.
    expect(own.get('agents/_template/SOUL.md')).toContain('{{PLACEHOLDER}}');
    for (const [path, text] of own) {
      if (!path.includes('_template')) expect(text, path).not.toMatch(/\{\{/);
    }
    expect(fake.commits).toHaveLength(1);
    expect(fake.commits[0]?.message).toContain('Archivo de prueba');
    expect(fake.calls).toContain('PUT /repos/orgs/org-prueba-archivo/topics/numinia-organization');
  });

  it('is safe to ask again: it finds the repository and writes nothing', async () => {
    const fake = forge();
    await provision(fake);
    const made = fake.calls.filter((call) => call.includes('/generate')).length;
    expect(await provision(fake)).toEqual({ state: 'ready', name: 'org-prueba-archivo', id: 40 });
    expect(fake.calls.filter((call) => call.includes('/generate'))).toHaveLength(made);
    expect(fake.commits).toHaveLength(1);
    expect(fake.repos.size).toBe(1);
  });

  it("finishes a repository the mould left half-made, and makes a different name's own", async () => {
    const fake = forge();
    await provision(fake);
    fake.files.get('orgs/org-prueba-archivo')?.set('STATUS.md', 'Late {{DEPLOY_DATE}}\n');
    await provision(fake);
    expect(fake.files.get('orgs/org-prueba-archivo')?.get('STATUS.md')).toBe('Late 2026-12-04\n');
    await provision(fake, 'Otra', 'org-otra');
    expect(fake.repos.size).toBe(2);
  });

  it('makes a repository whose mould has no contract or no LICENSE of its own', async () => {
    const bare = forge({ 'README.md': '# {{COMPANY_NAME}}\n', 'LICENSE.client': 'x' });
    const answer = await provision(bare);
    expect(answer.state).toBe('ready');
    expect(bare.files.get('orgs/org-prueba-archivo')?.get('README.md')).toBe(
      '# Archivo de prueba\n',
    );
    // No contract: the licence files are not touched.
    expect(bare.files.get('orgs/org-prueba-archivo')?.has('LICENSE.client')).toBe(true);

    const lacking = forge(
      Object.fromEntries(Object.entries(MOULD).filter(([path]) => path !== 'LICENSE')),
    );
    await provision(lacking);
    expect(lacking.files.get('orgs/org-prueba-archivo')?.get('LICENSE')).toContain(
      'Archivo de prueba',
    );
  });

  it('says «creating» while the forge has not finished copying', async () => {
    const fake = forge();
    fake.settle = true;
    expect(await provision(fake)).toEqual({
      state: 'creating',
      name: 'org-prueba-archivo',
      id: 40,
    });
    expect(fake.commits).toHaveLength(0);
  });

  it('never makes a second repository when another request made it a moment ago', async () => {
    const fake = forge();
    let first = true;
    const plain = fake.fetchImpl;
    // The first read says «not there» although the repository is made by the time we generate.
    const racing = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (first && (init?.method ?? 'GET') === 'GET') {
        first = false;
        fake.repos.set('orgs/org-prueba-archivo', { id: 40, private: true, branch: 'main' });
        fake.files.set('orgs/org-prueba-archivo', new Map(Object.entries(MOULD)));
        return new Response('{}', { status: 404 });
      }
      return plain(input, init);
    }) as typeof fetch;
    const answer = await provisionForgeRepository(
      { env: ENV, fetchImpl: racing, now: NOW },
      'org-prueba-archivo',
      'Archivo de prueba',
    );
    expect(answer.state).toBe('ready');
    expect(fake.repos.size).toBe(1);
  });

  it('refuses in words: no name, a name out of shape, the mould itself', async () => {
    const fake = forge();
    await expect(provision(fake, ' <>{} ')).rejects.toThrow('no name that can be written');
    await expect(provision(fake, 'Ok', 'vic')).rejects.toThrow('must be org-');
    await expect(provision(fake, 'Ok', 'org-../x')).rejects.toThrow('must be org-');
    await expect(
      provisionForgeRepository(
        { env: { ...ENV, template: 'org-mould' }, fetchImpl: fake.fetchImpl, now: NOW },
        'org-mould',
        'Ok',
      ),
    ).rejects.toThrow('must be org-');
    expect(fake.calls).toEqual([]);
  });

  it('refuses a repository that is not private, or described in a shape it cannot read', async () => {
    const open = forge();
    await provision(open);
    open.repos.set('orgs/org-prueba-archivo', { id: 40, private: false, branch: 'main' });
    await expect(provision(open)).rejects.toThrow('is not private');
    const odd = forge();
    await provision(odd);
    odd.repos.set('orgs/org-prueba-archivo', { id: 40, private: true, branch: '' });
    await expect(provision(odd)).rejects.toThrow('shape that cannot be read');
  });

  it('speaks of the forge in words that never carry the token', async () => {
    const statuses: [string, string, number | 'throw', string][] = [
      [
        'GET',
        '/repos/orgs/org-prueba-archivo',
        500,
        'read org-prueba-archivo: the forge answered 500',
      ],
      [
        'POST',
        '/repos/orgs/mould/generate',
        403,
        'make org-prueba-archivo from the template: the forge answered 403',
      ],
      [
        'PUT',
        '/repos/orgs/org-prueba-archivo/topics/numinia-organization',
        403,
        'mark org-prueba-archivo',
      ],
      [
        'POST',
        '/repos/orgs/org-prueba-archivo/contents',
        500,
        'write the files of org-prueba-archivo',
      ],
      [
        'GET',
        '/repos/orgs/org-prueba-archivo/raw/README.md',
        500,
        'read README.md of orgs/org-prueba-archivo',
      ],
      ['GET', '/repos/orgs/org-prueba-archivo/git/trees/main', 500, 'list orgs/org-prueba-archivo'],
      ['GET', '/repos/orgs/org-prueba-archivo', 'throw', 'could not be reached'],
    ];
    for (const [method, path, status, words] of statuses) {
      const fake = forge();
      fake.fail = (m, p) => (m === method && p.startsWith(path) ? status : undefined);
      const error = await provision(fake).then(
        () => null,
        (thrown: unknown) => thrown,
      );
      expect(error, `${method} ${path}`).toBeInstanceOf(OrgRepoError);
      expect((error as OrgRepoError).words).toContain(words);
      expect((error as OrgRepoError).words).not.toContain(ENV.token);
    }
    // A stale answer from the forge (the file changed under us) is its refusal, not a second commit.
    const raced = forge();
    raced.fail = (m, p) => (m === 'POST' && p.endsWith('/contents') ? 422 : undefined);
    await expect(provision(raced)).rejects.toMatchObject({ status: 422 });
  });

  it('refuses a contract it cannot read, a mould without its client licence, and a tree cut short', async () => {
    const noSpec = forge({ ...MOULD, 'REUSE.toml': 'nothing here' });
    await expect(provision(noSpec)).rejects.toThrow('does not declare its licence files');
    const noClient = forge(
      Object.fromEntries(Object.entries(MOULD).filter(([path]) => path !== 'LICENSE.client')),
    );
    await expect(provision(noClient)).rejects.toThrow('lacks LICENSE.client');
    const big = forge();
    big.big = true;
    await expect(provision(big)).rejects.toThrow('shape that cannot be read');
    const html = forge();
    html.fail = (m, p) => (p.includes('/git/trees/') && m === 'GET' ? 'html' : undefined);
    await expect(provision(html)).rejects.toThrow('shape that cannot be read');
  });
});

describe('readArchive and placeArchive', () => {
  const read = async () => {
    const fake = forge();
    await provision(fake);
    return {
      fake,
      copy: await readArchive({ env: ENV, fetchImpl: fake.fetchImpl }, 'org-prueba-archivo'),
    };
  };

  it('reads every markdown document, in order, and leaves the mould’s templates behind', async () => {
    const { copy } = await read();
    expect([...copy.files.keys()]).toEqual([
      'CHANGELOG.md',
      'GOVERNANCE.md',
      'README.md',
      'STATUS.md',
      'canon/C-001-mission-vision-values.md',
      'canon/C-004-glossary.md',
      'worlds/README.md',
    ]);
    expect(copy.source).toEqual({ forge: ENV.url, repo: 'orgs/org-prueba-archivo', ref: 'main' });
    expect(copy.files.get('README.md')).toContain('# Archivo de prueba');
  });

  it('refuses a repository it cannot read, or one with no files yet, or an unsafe path', async () => {
    const fake = forge();
    await provision(fake);
    const deps = { env: ENV, fetchImpl: fake.fetchImpl };
    fake.repos.set('orgs/org-prueba-archivo', { id: 40, private: true, branch: '' });
    await expect(readArchive(deps, 'org-prueba-archivo')).rejects.toThrow('shape');
    fake.repos.set('orgs/org-prueba-archivo', { id: 40, private: true, branch: 'main' });
    fake.settle = true;
    await expect(readArchive(deps, 'org-prueba-archivo')).rejects.toThrow('no files to read');
    fake.settle = false;
    fake.files.get('orgs/org-prueba-archivo')?.set('a/../b.md', 'x');
    await expect(readArchive(deps, 'org-prueba-archivo')).rejects.toThrow('unsafe path');
    await expect(readArchive(deps, 'org-missing')).rejects.toThrow('answered 404');
  });

  it('keeps the archive where the reader looks, source.json last', async () => {
    const { copy } = await read();
    const written: string[] = [];
    const disk: ArchiveDisk = {
      base: '/app/.lore/archive-repo',
      remove: vi.fn(async () => undefined),
      write: vi.fn(async (file: string) => {
        written.push(file);
      }),
    };
    await placeArchive(disk, 'prueba-archivo', copy);
    expect(disk.remove).toHaveBeenCalledWith('/app/.lore/archive-repo/prueba-archivo');
    expect(written[0]).toBe('/app/.lore/archive-repo/prueba-archivo/files/CHANGELOG.md');
    expect(written.at(-1)).toBe('/app/.lore/archive-repo/prueba-archivo/source.json');
    expect(written).toHaveLength(copy.files.size + 1);
    expect(disk.write).toHaveBeenLastCalledWith(
      '/app/.lore/archive-repo/prueba-archivo/source.json',
      expect.stringContaining('"repo": "orgs/org-prueba-archivo"'),
    );
    await expect(placeArchive(disk, '../x', copy)).rejects.toThrow('not an id');
    expect(disk.remove).toHaveBeenCalledTimes(1);
  });
});

describe('forgeProvision', () => {
  const input = {
    ARCHIVE_FORGE_URL: ENV.url,
    ARCHIVE_FORGE_TOKEN: ENV.token,
    ARCHIVE_FORGE_OWNER: ENV.owner,
    ARCHIVE_FORGE_TEMPLATE: ENV.template,
  };
  const options = (fake: Fake, disk?: ArchiveDisk) => ({
    readText: async () => '',
    fetchImpl: fake.fetchImpl,
    now: NOW,
    ...(disk === undefined ? {} : { disk }),
  });

  it('is null without a token: the GitHub backend answers instead', async () => {
    expect(await forgeProvision({}, options(forge()))).toBeNull();
  });

  it('makes the repository and places its archive when it is ready', async () => {
    const fake = forge();
    const write = vi.fn(async () => undefined);
    const disk: ArchiveDisk = { base: '/lore', remove: vi.fn(async () => undefined), write };
    const pen = await forgeProvision(input, options(fake, disk));
    expect(await pen?.('org-prueba-archivo', 'Archivo de prueba')).toMatchObject({
      state: 'ready',
    });
    expect(write).toHaveBeenCalledWith('/lore/prueba-archivo/files/README.md', expect.any(String));
    expect(write).toHaveBeenLastCalledWith('/lore/prueba-archivo/source.json', expect.any(String));
  });

  it('places nothing while the repository is still being made, or when no disk is given', async () => {
    const fake = forge();
    fake.settle = true;
    const write = vi.fn(async () => undefined);
    const disk: ArchiveDisk = { base: '/lore', remove: vi.fn(async () => undefined), write };
    const pen = await forgeProvision(input, options(fake, disk));
    expect(await pen?.('org-prueba-archivo', 'Archivo de prueba')).toMatchObject({
      state: 'creating',
    });
    expect(write).not.toHaveBeenCalled();
    const plain = await forgeProvision(input, options(forge()));
    expect(await plain?.('org-otra', 'Otra')).toMatchObject({ state: 'ready' });
  });

  it('throws when the backend is selected and not whole: no silent fallback', async () => {
    await expect(
      forgeProvision({ ARCHIVE_FORGE_TOKEN: ENV.token }, options(forge())),
    ).rejects.toBeInstanceOf(ArchiveForgeConfigError);
  });
});
