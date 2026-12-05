/**
 * Where this install writes a world's description (D-124), for the one door
 * that does (world-description.ts; the underscore keeps Astro from reading
 * this file as a route). Server only.
 *
 * A forge token selects the community repositories of the forge — and, on a
 * dev server, the same text is placed where the Archivo reads it. Without one
 * but with the GitHub App's settings, the install is production's, whose write
 * is not built yet (the door says 501). With neither, nowhere (the door says
 * 503): fail closed, never a half-set forge falling back to another backend.
 */

import { parseOrgRepoEnv } from '@numinia/org-repo';
import { archiveForgeEnv } from '../../lib/archive-forge';
import { runtimeEnv } from '../../lib/runtime-env';
import { logEvent } from '../../lib/telemetry';
import type { Pen } from '../../lib/world-description-api';
import { archiveDisk } from './admin/_archive-pen';

export async function descriptionPen(): Promise<Pen> {
  try {
    const env = await archiveForgeEnv(runtimeEnv(), async (path) =>
      (await import('node:fs/promises')).readFile(path, 'utf8'),
    );
    if (env !== null) {
      return {
        kind: 'forge',
        deps: { env, fetchImpl: fetch },
        ...(import.meta.env.DEV ? { disk: await archiveDisk() } : {}),
      };
    }
  } catch {
    // Which variable is missing is the operator's to read in the config, never a value in a log.
    logEvent({ level: 'error', kind: 'world-description', rule: 'not-configured' });
    return { kind: 'none' };
  }
  try {
    parseOrgRepoEnv(runtimeEnv());
    return { kind: 'github' };
  } catch {
    return { kind: 'none' };
  }
}
