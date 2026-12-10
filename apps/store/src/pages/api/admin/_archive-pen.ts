/**
 * The pens that make a community's private repository, shared by the doors
 * that ask for one (the underscore keeps Astro from reading this file as a
 * route). Server only.
 *
 * The FORGE pen is chosen by the environment (a forge token: see
 * lib/archive-forge.ts) and, on a dev server, also places the new archive
 * where the Archivo reads it (`.lore/archive-repo/<id>/`), so a community's
 * Archivo exists the moment its repository does. The GitHub pen is
 * production's App.
 */

import { parseOrgRepoEnv, provisionRepository } from '@numinia/org-repo';
import { forgeProvision, type ForgeProvision } from '../../../lib/archive-forge';
import type { Provision } from '../../../lib/community-repository';
import { runtimeEnv } from '../../../lib/runtime-env';
import { logEvent } from '../../../lib/telemetry';

/** The dev server's own disk: where the Archivo of a repository reads its files. */
export async function archiveDisk() {
  const [{ mkdir, rm, writeFile }, { dirname, join }] = await Promise.all([
    import('node:fs/promises'),
    import('node:path'),
  ]);
  return {
    base: join(process.cwd(), '.lore', 'archive-repo'),
    remove: (directory: string) => rm(directory, { recursive: true, force: true }),
    write: async (file: string, text: string) => {
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, text);
    },
  };
}

/** The forge's pen; null when no forge token selects it; throws when one does and the rest is not whole. */
export async function forgePen(): Promise<ForgeProvision | null> {
  return forgeProvision(runtimeEnv(), {
    readText: async (path) => (await import('node:fs/promises')).readFile(path, 'utf8'),
    fetchImpl: fetch,
    now: new Date(),
    ...(import.meta.env.DEV ? { disk: await archiveDisk() } : {}),
  });
}

/**
 * The pen of this install, or null while it is not configured: fail closed. A
 * forge token selects the forge's, never falling back to GitHub when the forge
 * is half set; no token, the GitHub App's.
 */
export async function repositoryPen(): Promise<Provision | null> {
  try {
    const forge = await forgePen();
    if (forge !== null) return forge;
    const env = parseOrgRepoEnv(runtimeEnv());
    return (name, title) =>
      provisionRepository({ env, fetchImpl: fetch, now: new Date() }, name, title);
  } catch {
    // Which variable is missing is the operator's to read in the config, never a value in a log.
    logEvent({ level: 'error', kind: 'community-repository', rule: 'not-configured' });
    return null;
  }
}
