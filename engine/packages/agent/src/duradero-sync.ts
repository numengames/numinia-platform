// The synchronous sister of the server's duradero.ts, for the writes whose caller counts on them being done on return
// (a switch a person flipped, a key made once): write, fsync, rename, fsync the folder. It blocks the thread while the
// disk answers, so it is for changes a person makes, never for something that runs every tick. It lives here because
// both the server and the inhabitants' service use it.
import { closeSync, existsSync, fsyncSync, linkSync, mkdirSync, openSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

/** Failed saves since start in this process (the server adds it to numinia_save_failures_total). */
export const fallosSync = { n: 0 };

/** fsync the folder, so a new or renamed entry survives a power cut. Some filesystems cannot: that is not a failure. */
function syncDirSync(dir: string): void {
  let fd: number | undefined;
  try { fd = openSync(dir, "r"); fsyncSync(fd); }
  catch (e) { if (!["EINVAL", "ENOTSUP", "EISDIR", "EPERM"].includes((e as NodeJS.ErrnoException).code ?? "")) throw e; }
  finally { if (fd !== undefined) closeSync(fd); }
}

/** mkdir -p whose new folders survive a power cut too. */
export function crearCarpetaSync(dir: string, mode?: number): void {
  try {
    const primera = mkdirSync(dir, { recursive: true, mode });
    if (!primera) return;
    for (let d = dir; d.length >= primera.length; d = dirname(d)) syncDirSync(dirname(d));
  } catch (e) { fallosSync.n++; throw e; }
}

/** Put `datos` at `destino` through the temporary name `tmp` (same folder). Returns only once it is on disk; a failure
 *  throws and leaves no temporary file. `nuevo` never replaces a file that exists (EEXIST). If only the folder's fsync
 *  fails, a file that was not there before is removed; one that replaced another stays (removing it would lose both). */
export function escribirDuraderoSync(tmp: string, destino: string, datos: string, o: { mode?: number; nuevo?: boolean } = {}): void {
  let puesto = false, habia = true;
  try {
    habia = existsSync(destino);
    const fd = openSync(tmp, "w", o.mode ?? 0o666);
    try { writeFileSync(fd, datos); fsyncSync(fd); } finally { closeSync(fd); }
    if (o.nuevo) { linkSync(tmp, destino); puesto = true; unlinkSync(tmp); }
    else { renameSync(tmp, destino); puesto = true; }
    syncDirSync(dirname(destino));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "EEXIST") fallosSync.n++;
    try { unlinkSync(tmp); } catch { /* already renamed, or never made */ }
    if (puesto && !habia) try { unlinkSync(destino); } catch { /* keep the first error */ }
    throw e;
  }
}
