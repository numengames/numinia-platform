// Offline, read-only on the source world. Only a sanitized manifest goes to standard output; notes go to standard error.
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { copiarConjunto, senalesDe } from "../features/objetos/conjuntos.ts";
import { leerListas } from "../features/objetos/listas-video.ts";
import { leerMandos } from "../features/objetos/mandos-video.ts";

const fail = (why: string): never => { console.error(why); process.exit(1); };
const USO = "Usage: node tools/exportar-conjunto.ts datos/objetos.json set-id o1 o2 ... [--reglas entorno/mandos-video.json] [--listas entorno/listas-video.json] (1–64 unique ids)";
function argumentos() {
  try { return parseArgs({ allowPositionals: true, options: { reglas: { type: "string" }, listas: { type: "string" } } }); }
  catch { return fail(USO); }
}
const { positionals, values } = argumentos();
const [archivo, id, ...ids] = positionals;
if (!archivo || !id || !/^[a-z0-9_-]{1,16}$/.test(id) || !ids.length || ids.length > 64 || new Set(ids).size !== ids.length) fail(USO);
const leer = (ruta: string) => JSON.parse(readFileSync(ruta, "utf8"));
try {
  const doc = leer(archivo!);
  if (doc.feature !== "objetos" || !Array.isArray(doc.state)) fail("Expected datos/objetos.json");
  const state = new Map<string, {value: Record<string, unknown>}>(doc.state);
  if (state.size !== doc.state.length) fail("Duplicate object IDs in source state");
  const selection = ids.map((key, i) => {
    const value = state.get(key)?.value ?? fail(`Missing object at selection ${i+1}`);
    return { ...value, id:key };
  });
  const reglas = values.reglas === undefined ? [] : leerMandos(leer(values.reglas), msg => fail(msg));
  const listas = values.listas === undefined ? [] : leerListas(leer(values.listas), msg => fail(msg)) ?? [];
  const set = copiarConjunto(id!, selection, { reglas, listas }) ??
    fail("Invalid set. Include all connected objects, use hashed local assets and simple mesh names, and check links for cycles or conflicts. Rules and playlists need a video source with a mirror in the selection.");
  const fuera = reglas.length + listas.length - (set.reglas?.length ?? 0) - (set.listas?.length ?? 0);
  if (fuera) console.error(`Left out: ${fuera} rules or playlists that drive objects outside the selection.`);
  if (set.reglas) console.error(`Check these signals at the destination: ${senalesDe(set).join(", ")}`);
  if (set.listas) console.error("Supply every playlist track at the destination before installing.");
  console.log(JSON.stringify([set], null, 2));
} catch { fail("Could not read the source files. No manifest exported."); }
