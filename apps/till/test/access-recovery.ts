// SPDX-License-Identifier: AGPL-3.0-only
// SPDX-FileCopyrightText: 2026 Numen Games S.L.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export function recovery(...args: string[]) {
  const script = fileURLToPath(new URL('../recovery/access.mjs', import.meta.url).href);
  return execFileSync(process.execPath, [script, ...args], {
    encoding: 'utf8',
    stdio: 'pipe',
  }).trim();
}
