// CLI for H11 (import a world from db.sqlite + assets/):
//   node tools/importar-hyperfy.ts <db.sqlite> <assets/> <carpeta-destino> [--reglas=<importar.reglas.json>]
// Prints the Spanish "informe de lo traído" and exits 1 if nothing at all could be imported (a wrong path, an
// empty db). Never touches the source db or assets folder: read-only in, a fresh/updated world folder out.
// Collision: the rules file (default: `importar.reglas.json` in the destination folder, then next to the db) maps thing names to
// ninguna|caja|malla (docs/extender/importar-mundo.md). A .glb over the upload cap is lightened here (never the cap raised).
import { readFileSync } from "node:fs";
import { importarMundoHyperfy, informeTexto } from "../packages/server/src/importar-hyperfy.ts";
import { aligerarImportacion } from "../packages/server/src/importar-aligerar.ts";
import { leerReglas, REGLAS_FICHERO, type Reglas } from "../packages/server/src/importar-reglas.ts";
import { aligerar } from "./aligerar-activos.ts";

const args = process.argv.slice(2), opcion = args.find((a) => a.startsWith("--reglas="));
const [dbPath, assetsDir, destino] = args.filter((a) => !a.startsWith("--"));
if (!dbPath || !assetsDir || !destino) {
  console.error(`uso: node tools/importar-hyperfy.ts <db.sqlite> <carpeta assets/> <carpeta destino del mundo> [--reglas=<${REGLAS_FICHERO}>]`);
  process.exit(1);
}
let reglas: Reglas | undefined;
if (opcion) {
  const fichero = opcion.slice("--reglas=".length);
  let crudo: unknown;
  try { crudo = JSON.parse(readFileSync(fichero, "utf8")); } catch (e) { console.error(`no se pudo leer ${fichero} como JSON (${(e as Error).message})`); process.exit(1); }
  const r = leerReglas(crudo);
  if (!r.ok) { console.error(r.issues.join("\n")); process.exit(1); }
  reglas = r.value;
}
const informe = await aligerarImportacion(destino, importarMundoHyperfy({ dbPath, assetsDir, destino, reglas }), { aligerar: async (b) => (await aligerar(b)).bytes });
console.log(informeTexto(informe));
if (informe.objetos.importados === 0 && informe.entidades.leidas > 0) {
  console.error("ninguna entidad se pudo importar (revisa el informe de arriba)");
  process.exit(1);
}
