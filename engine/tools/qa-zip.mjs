// qa-zip: the QA Range as an OPTIONAL world ZIP (numinia-engine/mundo@2), apart from the installer and the image.
// Usage, from the repository root: node tools/qa-zip.mjs [out.zip]     (default dist/qa-range.zip)
// Put it into a world: the /mundo page of a running server, or `entrada.ts importar` on an empty folder.
// It copies plantillas/qa-range into a temporary folder, groups it into its eight zones (qa-rebuild.mjs, stored signs:
// Node only) and writes it with the engine's own world export, so only the format's files travel. No commit is stamped:
// the file is made from a source tree, not by a running engine.
import { spawnSync } from "node:child_process";
import { cpSync, createWriteStream, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { exportarMundo } from "../packages/server/src/mundo-exportar.ts";

const root = fileURLToPath(new URL("../", import.meta.url));

export async function buildQaZip(out) {
  const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "qa-zip-"));
  const half = `${out}.tmp`;
  try {
    const world = join(tmp, "mundo");
    cpSync(join(root, "plantillas/qa-range"), world, { recursive: true });
    const r = spawnSync(process.execPath, ["tools/qa-rebuild.mjs", world, "--stored-signs"], { cwd: root, encoding: "utf8" });
    if (r.status !== 0) throw new Error(`qa-rebuild failed:\n${r.stdout}${r.stderr}`);
    mkdirSync(dirname(out), { recursive: true });
    const w = createWriteStream(half);
    const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
    const made = await exportarMundo(w,
      { datos: join(world, "datos"), subidas: join(world, "datos/activos"), aventura: join(world, "aventura"), entorno: join(world, "entorno"), apps: join(world, "apps") },
      { build: `qa-range ${version}`, commit: null, imagen: null });
    await new Promise((ok, ko) => { w.on("error", ko); w.end(ok); });
    if (made.avisos.length) throw new Error(`the ZIP would leave something out:\n${made.avisos.join("\n")}`);
    renameSync(half, out);
    return made;
  } finally {
    rmSync(half, { force: true });
    rmSync(tmp, { recursive: true, force: true });
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const out = resolve(process.argv[2] ?? join(root, "dist/qa-range.zip"));
  const made = await buildQaZip(out);
  console.log(`[qa-zip] ${out} · ${made.ficheros} files · ${Math.round(made.bytes / 1024)} kB`);
}
