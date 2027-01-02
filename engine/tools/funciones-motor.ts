// funciones-motor — writes funciones-motor.json (numinia-engine/catalogo@1), the release asset that lists every game feature
// (features/<folder>/feature.ts) with the way a person reaches it (`entrada`), and every world template (plantillas/<folder>/).
// Run: `node tools/funciones-motor.ts <file>` (writes), `node tools/funciones-motor.ts` (prints). tools/publicar-version.sh attaches it beside imagen.json.
// Reads the declarations themselves (the same objects `npm run describe -- --catalogo` prints), never a copy; output is sorted and has no date.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { PLANTILLAS_APARTE } from "../packages/server/src/mundo-carpeta.ts";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
export const FORMATO = "numinia-engine/catalogo@1";
export const FICHERO = "funciones-motor.json";

export type EntradaFuncion = { carpeta: string; id: string; version: number; describe: string; level: string; entrada: { via: string; donde?: string } | null };
export type Plantilla = { carpeta: string; nombre: string; descripcion: string | null };
export type Catalogo = { formato: typeof FORMATO; funciones: EntradaFuncion[]; plantillas: Plantilla[] };
type Decl = { id: string; version: number; describe: string; level: string; entrada?: { via: string; donde?: string }; issues: unknown[] };

const carpetas = (dir: string): string[] => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort() : []);

/** One entry per feature exported by every features/<folder>/feature.ts (a folder may export more than one); `entrada` is null when the file does not declare it. */
export async function funciones(raiz = RAIZ): Promise<EntradaFuncion[]> {
  const out: EntradaFuncion[] = [];
  for (const carpeta of carpetas(join(raiz, "features"))) {
    const fichero = join(raiz, "features", carpeta, "feature.ts");
    if (!existsSync(fichero)) continue;
    const modulo = (await import(pathToFileURL(fichero).href)) as Record<string, unknown>;
    const decls = Object.values(modulo).filter((v): v is Decl => !!v && typeof v === "object" && typeof (v as Decl).id === "string" && typeof (v as Decl).describe === "string" && "issues" in v);
    for (const d of decls.sort((a, b) => a.id.localeCompare(b.id))) out.push({ carpeta, id: d.id, version: d.version, describe: d.describe, level: d.level, entrada: d.entrada ? { via: d.entrada.via, ...(d.entrada.donde ? { donde: d.entrada.donde } : {}) } : null });
  }
  return out;
}

/** One entry per folder of plantillas/ that an installation carries (not PLANTILLAS_APARTE): the name and `descripcion` of its aventura/ficha.json (null when the folder has no ficha: it is not a world template). */
export function plantillas(raiz = RAIZ): Plantilla[] {
  return carpetas(join(raiz, "plantillas")).filter((n) => !PLANTILLAS_APARTE.includes(n)).map((carpeta) => {
    const f = join(raiz, "plantillas", carpeta, "aventura", "ficha.json");
    if (!existsSync(f)) return { carpeta, nombre: carpeta, descripcion: null };
    const ficha = JSON.parse(readFileSync(f, "utf8")) as { nombre?: unknown; descripcion?: unknown };
    return { carpeta, nombre: typeof ficha.nombre === "string" && ficha.nombre ? ficha.nombre : carpeta, descripcion: typeof ficha.descripcion === "string" ? ficha.descripcion : null };
  });
}

export async function catalogo(raiz = RAIZ): Promise<Catalogo> {
  return { formato: FORMATO, funciones: await funciones(raiz), plantillas: plantillas(raiz) };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const texto = `${JSON.stringify(await catalogo(), null, 2)}\n`, destino = process.argv[2];
  if (destino) { writeFileSync(destino, texto); console.log(`wrote ${destino}`); } else process.stdout.write(texto);
}
