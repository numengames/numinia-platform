// Temporary folders for tests, removed when the test file finishes.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const made: string[] = [];

// On process exit and not in an `after` of node:test: each test file is its own process, and a root `after` registered
// on import would run BEFORE the file's own hooks, deleting folders under servers that are still closing.
process.on("exit", () => {
  for (const dir of made) {
    try { rmSync(dir, { recursive: true, force: true }); } catch { /* one stuck folder must not keep the rest */ }
  }
});

/** A new empty folder whose name starts with `prefijo`. */
export function carpeta(prefijo: string): string {
  const dir = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), prefijo));
  made.push(dir);
  return dir;
}
