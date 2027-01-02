// Writes that survive a power cut, all asynchronous (never on the tick's thread).
// A file written whole: write, fsync, rename, fsync the folder. A file that only grows: mark it after appending and
// `forzar` the marked ones together (once a second), never one fsync per line.
import { closeSync, copyFileSync, fsyncSync, openSync, readdirSync, renameSync, unlinkSync } from "node:fs";
import { open, readdir, rename, unlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

const SIN_FSYNC = ["EINVAL", "ENOTSUP", "EISDIR", "EPERM"];

/** fsync the folder, so a new or renamed entry survives a power cut. Some filesystems cannot: that is not a failure. */
export async function syncDir(dir: string): Promise<void> {
  let h: Awaited<ReturnType<typeof open>> | undefined;
  try { h = await open(dir, "r"); await h.sync(); }
  catch (e) { if (!SIN_FSYNC.includes((e as NodeJS.ErrnoException).code ?? "")) throw e; }
  finally { await h?.close(); }
}

/** Put `datos` at `destino` through the temporary name `tmp` (same folder). Resolves only once it is on disk; a failure
 *  leaves neither the temporary file nor an unconfirmed `destino`, and rejects. */
export async function escribirDuradero(tmp: string, destino: string, datos: string | Uint8Array): Promise<void> {
  let renombrado = false;
  try {
    await writeFile(tmp, datos, { flush: true });
    await rename(tmp, destino);
    renombrado = true;
    await syncDir(dirname(destino));
  } catch (e) {
    await unlink(renombrado ? destino : tmp).catch(() => {});
    throw e;
  }
}

/** For what can be made again (caches, derived copies): no fsync. `destino` is still only ever seen whole; a failure leaves
 *  it as it was, removes the temporary file and rejects. */
export async function escribirSinForzar(tmp: string, destino: string, datos: string | Uint8Array): Promise<void> {
  try {
    await writeFile(tmp, datos);
    await rename(tmp, destino);
  } catch (e) {
    await unlink(tmp).catch(() => {});
    throw e;
  }
}

/** fsync everything under `dir` and `dir` itself: a folder written plainly, before it is moved into place. */
export async function forzarArbol(dir: string): Promise<void> {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    if (e.isDirectory()) await forzarArbol(join(dir, e.name));
    else if (e.isFile()) await syncDir(join(dir, e.name)); // the same fsync serves a file
  }
  await syncDir(dir);
}

/** `syncDir` for callers that are synchronous (seeding and importers, never the tick): a file or a folder. */
export function forzarSync(ruta: string): void {
  let fd: number | undefined;
  try { fd = openSync(ruta, "r"); fsyncSync(fd); }
  catch (e) { if (!SIN_FSYNC.includes((e as NodeJS.ErrnoException).code ?? "")) throw e; }
  finally { if (fd !== undefined) closeSync(fd); }
}

export function forzarArbolSync(dir: string): void {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) forzarArbolSync(join(dir, e.name));
    else if (e.isFile()) forzarSync(join(dir, e.name));
  }
  forzarSync(dir);
}

/** Copy a file so that `destino` only ever exists whole and on disk (through `<destino>.tmp`). */
export function copiarDuraderoSync(origen: string, destino: string): void {
  const tmp = `${destino}.tmp`;
  try {
    copyFileSync(origen, tmp);
    forzarSync(tmp);
    renameSync(tmp, destino);
  } catch (e) {
    try { unlinkSync(tmp); } catch { /* never made, or already renamed */ }
    throw e;
  }
  forzarSync(dirname(destino));
}

/** Append-only files waiting for one shared fsync. */
export class EnGrupo {
  private readonly sucios = new Set<string>();
  private curso: Promise<void> = Promise.resolve();
  private pedido = false;
  private readonly fallo: (fichero: string, e: unknown) => void;

  constructor(fallo: (fichero: string, e: unknown) => void) { this.fallo = fallo; }

  marcar(fichero: string): void { this.sucios.add(fichero); }

  /** fsync what was appended since the last call. At most one waits behind the one running. Never rejects. */
  forzar(): Promise<void> {
    if (this.pedido || !this.sucios.size) return this.curso;
    this.pedido = true;
    return this.curso = this.curso.then(async () => {
      this.pedido = false;
      const lote = [...this.sucios]; this.sucios.clear();
      for (const fichero of lote) {
        try {
          const h = await open(fichero, "r+");
          try { await h.sync(); } finally { await h.close(); }
          await syncDir(dirname(fichero)); // the file may be new in the folder
        } catch (e) {
          if ((e as NodeJS.ErrnoException).code !== "ENOENT") this.fallo(fichero, e); // gone = purged or swapped away
        }
      }
    });
  }
}
