// Reads the session logs of a server that may still be appending to them.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** Records of every `sesiones-*` file in `dir`. Only newline-terminated lines count; a complete line that is not JSON throws. */
export const registros = (dir: string): Record<string, unknown>[] => readdirSync(dir)
  .filter((f) => f.startsWith("sesiones-"))
  .flatMap((f) => readFileSync(join(dir, f), "utf8").split("\n").slice(0, -1).map((l) => JSON.parse(l) as Record<string, unknown>));
