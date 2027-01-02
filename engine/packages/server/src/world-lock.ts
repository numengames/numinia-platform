import { mkdirSync, statSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";

const busy = "World in use: stop the server or wait for migration / Mundo en uso: para el servidor o espera a que termine la migración";

/** Local, cooperative lease. No PID expiry, stale-file deletion or changes to the source.
 * Device + inode also cover symlink aliases. A lease ends on close or process death. */
export async function lockWorld(root: string): Promise<() => void> {
  const { dev, ino } = statSync(root, { bigint: true });
  const name = `engine-world-${dev}-${ino}`;
  if (process.platform === "linux") {
    // Abstract sockets live only in this network namespace. Bind is atomic; no TCP port.
    const socket = createServer((client) => client.destroy());
    await new Promise<void>((ready, reject) => {
      socket.once("error", (error: NodeJS.ErrnoException) => reject(error.code === "EADDRINUSE" ? new Error(busy) : error));
      socket.listen({ path: `\0${name}`, exclusive: true }, ready);
    });
    socket.unref();
    return () => { socket.close(); };
  }
  // Without abstract sockets, coordinate processes sharing the same temporary directory.
  // Keep the empty file: unlinking a lock can split ownership across two inodes.
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(join(tmpdir(), `${name}.sqlite`));
  try { db.exec("BEGIN EXCLUSIVE"); }
  catch (error) {
    db.close();
    if ((error as { errcode?: number }).errcode === 5) throw new Error(busy);
    throw error;
  }
  return () => db.close();
}

export function serverRoot(world?: string | null, data?: string | null): string | null {
  if (world) return resolve(world);
  if (!data) return null;
  const path = resolve(data);
  return basename(path) === "datos" ? dirname(path) : path;
}

export async function lockServer(root: string): Promise<() => void> {
  if (!statSync(root, { throwIfNoEntry: false })) mkdirSync(root, { recursive: true });
  return lockWorld(root);
}
