// tools/bajar-telas.mjs — TEX1: the fabric textures of the house (activos/telas/), made from the CC0 originals, repeatably.
// Downloads each source with the public API (https://api.polyhaven.com/files/<asset>), checks the md5 the API publishes,
// and recodes to WebP with ffmpeg: colour 512 px (quality 80), relief (normal map) 512 px (quality 85). A phone pays for
// what it decodes: 512² = 1.4 MB of video memory with its mips; only the desktop tier loads the relief (docs/extender/telas.md).
// Prints the table `activos/telas/LICENCIAS.md` is written from (bytes, md5 and sha256 of each file).
// Usage: node tools/bajar-telas.mjs [outDir]   (default: activos/telas; needs network and ffmpeg with libwebp)
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";

/** id (what a world's data says) → the source asset it comes from (activos/telas/LICENCIAS.md). */
export const ORIGEN = {
  algodon: "gingham_check",
  lino: "rough_linen",
  lana: "wool_boucle",
  vaquero: "denim_fabric_03",
  cuero: "fabric_leather_02",
  terciopelo: "velour_velvet",
  lona: "hessian_380",
  pana: "ribbed_corduroy",
};
const COLOR_PX = 512, RELIEVE_PX = 512;

const md5 = (b) => createHash("md5").update(b).digest("hex");
const sha = (b) => createHash("sha256").update(b).digest("hex");
async function bajar(url, esperado) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const b = Buffer.from(await r.arrayBuffer());
  if (md5(b) !== esperado) throw new Error(`${url}: md5 ${md5(b)} is not the published ${esperado}`);
  return b;
}

const destino = process.argv[2] ?? "activos/telas";
mkdirSync(destino, { recursive: true });
const trabajo = mkdtempSync(join(tmpdir(), "telas-"));
const filas = [];
for (const [id, asset] of Object.entries(ORIGEN)) {
  const f = await (await fetch(`https://api.polyhaven.com/files/${asset}`)).json();
  const filaId = { id, asset };
  for (const [clave, mapa, px, calidad] of [["color", "Diffuse", COLOR_PX, 80], ["normal", "nor_gl", RELIEVE_PX, 85]]) {
    const o = f[mapa]["1k"].jpg;
    const orig = await bajar(o.url, o.md5);
    const entrada = join(trabajo, `${id}-${clave}.jpg`), salida = join(destino, `${id}-${clave}.webp`);
    writeFileSync(entrada, orig);
    const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-i", entrada, "-vf", `scale=${px}:${px}:flags=lanczos`, "-c:v", "libwebp", "-quality", String(calidad), "-compression_level", "6", salida], { encoding: "utf8" });
    if (r.status !== 0) throw new Error(`ffmpeg ${id}-${clave}: ${r.stderr}`);
    const b = readFileSync(salida);
    filaId[clave] = { original: o.size, md5: o.md5, aqui: b.length, sha256: sha(b) };
  }
  filas.push(filaId);
}
console.log(JSON.stringify(filas, null, 1));
