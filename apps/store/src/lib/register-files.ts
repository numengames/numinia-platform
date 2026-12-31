/**
 * Safe writes of the community register's files, for the house's editor of the register
 * (pages/api/admin/community-file.ts), which only answers in development: a hosted build has no
 * disk. Node's modules are asked of `process` when used, never imported, because this file
 * reaches the Cloudflare build's graph.
 */

const fs = () => process.getBuiltinModule('node:fs');
const path = () => process.getBuiltinModule('node:path');

/** The folder of the community files in the source tree: no write may leave it. */
export function communitiesFolder(cwd: string = process.cwd()): string {
  return path().join(cwd, 'src/content/communities');
}

/** Whether a request that writes comes from a page of this very site. */
export function sameOrigin(request: Request, url: URL): boolean {
  return request.headers.get('origin') === url.origin;
}

/** A write refused because a link, or something that is not a plain file, is in its way. */
export class RefusedPath extends Error {}

/** `dir`, once it exists, must really be `root` or a folder under it. */
export function assertInside(root: string, dir: string): void {
  const { realpathSync } = fs();
  const { sep } = path();
  const real = realpathSync(dir);
  const top = realpathSync(root);
  if (real !== top && !real.startsWith(top + sep)) {
    throw new RefusedPath(`${dir} leads out of ${root}`);
  }
}

/** True for a plain file, false for none; a link or anything else is refused. */
export function plainFile(file: string): boolean {
  const found = fs().lstatSync(file, { throwIfNoEntry: false });
  if (found === undefined) return false;
  if (!found.isFile()) throw new RefusedPath(`${file} is not a plain file`);
  return true;
}

/**
 * Writes `text` as `file`, inside `root`: a temporary file beside it, then a rename, so the
 * file is the old one or the new one, never half. `check` throws on a text that must not
 * replace the last good one.
 */
export function writeSafely(
  root: string,
  file: string,
  text: string,
  check?: (text: string) => void,
): void {
  const { closeSync, fsyncSync, mkdirSync, openSync, renameSync, rmSync, writeFileSync } = fs();
  const { basename, dirname, join } = path();
  const dir = dirname(file);
  mkdirSync(dir, { recursive: true });
  assertInside(root, dir);
  plainFile(file);
  check?.(text);
  const partial = join(dir, `.${basename(file)}.${crypto.randomUUID()}`);
  try {
    const handle = openSync(partial, 'wx');
    try {
      writeFileSync(handle, text);
      fsyncSync(handle);
    } finally {
      closeSync(handle);
    }
    renameSync(partial, file);
  } finally {
    rmSync(partial, { force: true });
  }
}

/** A short mark of a file's text: an editor sends it back to say which version it changed. */
export function revisionOf(text: string): string {
  return process
    .getBuiltinModule('node:crypto')
    .createHash('sha256')
    .update(text)
    .digest('hex')
    .slice(0, 16);
}
