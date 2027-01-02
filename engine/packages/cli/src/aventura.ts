// Check an adventure folder (J5) without starting anything: every file against its format (objeto@1, mision@1, pnj@1, cosa@1, secuencia@1, habitante@1, ficha@1, agente@1)
// and the references between them. Prints what loads and each problem with its file and path; exit 1 if any.
// U14 (5): a sequence's models are looked for where a server would find them: the house library (activos/) and, when the
// folder is a world's aventura/, that world's datos/activos/<sha256>.glb.
// Usage: node packages/cli/src/aventura.ts [carpeta]   (default aventuras/ejemplo; in the repository also node tools/aventura.ts)
//        node packages/cli/src/aventura.ts --esquemas   prints where the public JSON Schemas of these files are (schemas/<formato>.schema.json; docs/extender/esquemas.md)
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { AGENTES_CARPETA, leerAgentes, leerFicha, lectorAventura } from "../../server/src/aventura.ts";
import { LEEME_IA, leerLeemeIA } from "../../server/src/leeme-ia.ts";
import { ENTORNO_CARPETA } from "../../server/src/entorno-idioma.ts";
import { IDIOMAS_CARPETA, IDIOMA_CODIGO, IDIOMA_DEFECTO, idiomaDelMundo, PALABRAS_DE_AVENTURA, paridad } from "../../server/src/idiomas.ts";
import { Activos, BIBLIOTECA } from "../../server/src/activos.ts";
import { solidosDeDatos } from "../../server/src/solidos-mundo.ts";
import { textoSolidosPerdidos } from "../../server/src/solidos-aviso.ts";
import { cargarAventura } from "../../../features/misiones/formato.ts";
import { revisarCual } from "../../../features/misiones/formato/referencias.ts";
import type { Destinos } from "../../../features/misiones/formato/referencias.ts";
import { leerBoton } from "../../../features/botones/server.ts";
import { leerCosa as leerCogible } from "../../../features/cogibles/server.ts";
import { PREFIJO_CAPSULA } from "../../../features/colocar.ts";
import { leerHabitantes } from "../../agent/src/formato.ts";
import funciones from "../../../features/servidor.ts"; // each piece checks its own adventure files (ServerPart.adventure)
import { leerCatalogo } from "../../../features/inventario/objeto.ts";
import { leerEmisores, PARTICULAS_CARPETA } from "../../schema/src/particulas.ts";

/** What a world's entorno/ puts there for a `hace` step's `cual`. A file that cannot be read leaves its kind unchecked. */
function destinosDelMundo(entorno: string): Destinos {
  const ids = (fichero: string, lista: string, vale: (x: unknown) => string | null): Set<string> | null => {
    const ruta = join(entorno, fichero);
    if (!existsSync(ruta)) return new Set(); // no file = the world has none
    try { const l = (JSON.parse(readFileSync(ruta, "utf8")) as Record<string, unknown>)?.[lista]; return new Set((Array.isArray(l) ? l : []).flatMap((x) => vale(x) ?? [])); } catch { return null; }
  };
  const botones = ids("interacciones.json", "botones", (x) => { const b = leerBoton(x); return typeof b === "string" ? null : b.id; });
  const cosas = ids("interacciones.json", "cosas", (x) => { const c = leerCogible(x); return typeof c === "string" ? null : c.id; });
  const canastas = ids("canasta.json", "sitios", (x) => { const s = x as { id?: unknown; x?: unknown; z?: unknown } | null; return /^[a-z0-9-]{1,16}$/.test(String(s?.id)) && Number.isFinite(s?.x) && Number.isFinite(s?.z) ? String(s!.id) : null; });
  // Match idLibre in colocar.ts and the three slots per entity in capsulas/server.ts, not arbitrary prefixed typos.
  const dinamico = (id: string) => /^canasta(-([2-9]|[1-9]\d+))?$/.test(id) ||
    (id.startsWith(PREFIJO_CAPSULA) && /^(0|[1-9]\d*)(-[12])?$/.test(id.slice(PREFIJO_CAPSULA.length)));
  return { ...(botones && { botones: { ids: botones } }), ...(cosas && { cosas: { ids: cosas } }), ...(canastas && { canastas: { ids: canastas, dinamico } }) };
}

/** `args` = the command line after the file. `modelosDeCasa` and `esquemas`: what the caller knows of the house
 *  library and of where schemas/ is (tools/aventura.ts passes its own). Ends the process: 0 all in order, 1 problems. */
export function comprobarAventura(args: string[], { modelosDeCasa, esquemas }: { modelosDeCasa: readonly string[]; esquemas: string }): never {
  if (args.includes("--esquemas")) { // IA3: the schemas an AI or an outside tool can check a file against before sending it
    const carpeta = esquemas;
    if (!existsSync(carpeta)) { console.log(`There is no schemas/ folder next to tools/ (${carpeta}): it is part of the engine's source.`); process.exit(1); }
    console.log(`Public JSON Schemas (draft 2020-12) of a world's files, in ${carpeta}:`);
    for (const f of readdirSync(carpeta).filter((n) => n.endsWith(".schema.json")).sort()) console.log(`  ${f.replace(".schema.json", "")}  ${join(carpeta, f)}`);
    console.log("They say the shape of each file; the references between files (a person a quest names…) are checked by `node tools/aventura.ts <folder>`. Details: docs/extender/esquemas.md");
    process.exit(0);
  }
  const dir = args[0] ?? "aventuras/ejemplo";
  const leer = lectorAventura(dir, (l) => console.log(l));
  const subidas = join(dirname(dir.replace(/\/+$/, "")), "datos", "activos"); // a world folder: <mundo>/aventura next to <mundo>/datos/activos
  let activos: Activos | null = null; // indexed only if a sequence shows a model (the library is hashed on the way)
  const objetos = leerCatalogo(leer("objetos")); // Y3: the weapons and relics the adventure defines (objeto@1); a `coge` step may hand one over
  const r = cargarAventura({ misiones: leer("misiones"), pnj: leer("pnj"), cosas: leer("cosas"), secuencias: leer("secuencias") }, { objetos: new Set(objetos.objetos.keys()), modelo: (sha) => modelosDeCasa.includes(sha) || (activos ??= new Activos(BIBLIOTECA, existsSync(subidas) ? subidas : null)).buscar(sha, "glb") !== null });
  const a = r.aventura;
  console.log(`${dir}: ${a.misiones.size} misiones (${[...a.misiones.keys()].join(", ") || "-"}), ${a.pnjs.size} personas (${[...a.pnjs.keys()].join(", ") || "-"}), ${a.cosas.size} cosas (${[...a.cosas.keys()].join(", ") || "-"})`);
  if (a.secuencias.size) console.log(`  ${a.secuencias.size} secuencias (${[...a.secuencias.values()].map((s) => `${s.id}, ${s.duracion} s`).join("; ")})`);
  const h = leerHabitantes(leer("habitantes")); // P4: AI inhabitants (packages/agent)
  console.log(`  ${h.habitantes.length} habitantes IA (${h.habitantes.map((x) => `${x.id}, E${x.escalon}`).join("; ") || "-"})`);
  const ag = leerAgentes(leer(AGENTES_CARPETA), new Set(h.habitantes.map((x) => x.id))); // ADR-080: outside AIs by public key
  console.log(`  ${ag.agentes.length} agentes de fuera (${ag.agentes.map((x) => `${x.id}${x.rol ? `, rol ${x.rol}` : ""}; responde ${x.responsable}`).join(" · ") || "-"})`);
  const dePiezas = funciones.flatMap((p) => (p.adventure ? [p.adventure.check(leer(p.adventure.folder))] : []));
  const em = leerEmisores(leer(PARTICULAS_CARPETA)); // H8b: the world's own particle emitters (particulas@1)
  if (em.emisores.size) console.log(`  ${em.emisores.size} emisores de partículas (${[...em.emisores.keys()].join(", ")})`);
  for (const d of dePiezas) if (d.summary) console.log(`  ${d.summary}`);
  const fi = leerFicha(dir); // ADR-074: what the world is called (aventura/ficha.json)
  console.log(fi.ficha ? `  ficha: «${fi.ficha.nombre}»${fi.ficha.portada ? `, portada ${fi.ficha.portada} (el servidor mira al arrancar que la tiene)` : ""}` : "  sin ficha.json (la página y /status no dicen cómo se llama el mundo)");
  // R-1: the world's language (ficha.json `idioma`, English by default) and its translations (idiomas/<lang>.<folder>.<file>): each one
  // must name an English file that exists and, if JSON, differ from it only in words (idiomas.ts `paridad`).
  const idioma = idiomaDelMundo(dir);
  const traducidos = leer(IDIOMAS_CARPETA).flatMap(({ fichero, texto }) => {
    const nombre = fichero.replace(/^.*\//, ""), m = /^([a-z]{2,3}(?:-[a-z]{2,4})?)\.(.+)$/.exec(nombre);
    return m && IDIOMA_CODIGO.test(m[1]) ? [{ lang: m[1], ruta: /^(ficha\.json|LEEME-IA\.md)$/.test(m[2]) ? m[2] : m[2].replace(".", "/"), nombre, texto }] : [{ lang: "", ruta: "", nombre, texto }];
  });
  const malasTrad: string[] = [];
  for (const t of traducidos) {
    if (!t.lang) { malasTrad.push(`idiomas/${t.nombre}: a translation is called <lang>.<folder>.<file> (idiomas/es.pnj.lumen.json) or <lang>.<file> (idiomas/es.ficha.json)`); continue; }
    const base = t.ruta.startsWith(`${ENTORNO_CARPETA}/`) ? join(dirname(dir.replace(/\/+$/, "")), t.ruta) : join(dir, t.ruta); // entorno/ is the world folder's sibling of aventura/
    if (!existsSync(base)) { malasTrad.push(`idiomas/${t.nombre}: there is no ${t.ruta} to translate`); continue; }
    if (!t.ruta.endsWith(".json")) continue;
    try { for (const d of paridad(JSON.parse(readFileSync(base, "utf8")), JSON.parse(t.texto), "", "", /^(misiones|pnj|cosas|secuencias)\//.test(t.ruta) ? PALABRAS_DE_AVENTURA : undefined)) malasTrad.push(`idiomas/${t.nombre}${d}`); } catch (e) { malasTrad.push(`idiomas/${t.nombre}: ${(e as Error).message}`); }
  }
  const langs = [...new Set(traducidos.map((t) => t.lang).filter(Boolean))];
  console.log(`  idioma: ${idioma}${idioma === IDIOMA_DEFECTO ? " (default)" : ""}${langs.length ? `; translations: ${langs.map((l) => `${l} (${traducidos.filter((t) => t.lang === l).length} files)`).join(", ")}` : "; no translations"}`);
  const deEntorno = traducidos.filter((t) => t.lang === idioma && t.ruta.startsWith(`${ENTORNO_CARPETA}/`)).map((t) => t.ruta.slice(ENTORNO_CARPETA.length + 1));
  if (deEntorno.length) console.log(`  entorno translated: ${deEntorno.join(", ")} (the server reads them instead of entorno/<file> in this world's language)`);
  const li = leerLeemeIA(dir); // t_06071dee: the world's note for the AIs that come in (aventura/LEEME-IA.md)
  console.log(li.texto !== null ? `  ${LEEME_IA}: ${Buffer.byteLength(li.texto)} bytes (la IA que entra por el puente lo recibe con «leeme_ia»)` : li.problema ? "" : `  sin ${LEEME_IA} (una IA que entre no sabe qué puede construir aquí; el modelo: plantillas/taller/aventura/${LEEME_IA})`);
  if (objetos.objetos.size) console.log(`  ${objetos.objetos.size} objetos (${[...objetos.objetos.values()].map((o) => `${o.id}: ${o.tipo} de ${o.competencia}`).join(", ")})`);
  for (const a of objetos.avisos) console.log(`  aviso: objetos/${a.replace(/^.*\//, "")}`);
  const entorno = join(dirname(dir.replace(/\/+$/, "")), ENTORNO_CARPETA); // a world folder; an adventure on its own has nothing to check against
  const deCual = args.includes("--mundo") || existsSync(entorno) ? revisarCual(a.misiones, destinosDelMundo(entorno)) : [];
  const problemas = [...[...r.issues, ...deCual].map((i) => `${i.path}: ${i.message}`), ...h.problemas, ...ag.problemas, ...dePiezas.flatMap((d) => d.problems), ...em.problemas, ...fi.problemas, ...malasTrad, ...(li.problema ? [li.problema] : []), ...objetos.problemas.map((p) => `objetos/${p.replace(/^.*\//, "")}`)];
  for (const p of problemas) console.log(`  ✗ ${p}`);
  // Aviso: un mundo sin ninguna misión se queda sin hilo conductor del que colgar lo
  // demás — un aviso, no un error (una aventura vacía de verdad sigue cargando: misiones/ ausente no rompe nada).
  if (a.misiones.size === 0) console.log("  ⚠ sin ninguna misión: este mundo no tiene hilo conductor (la plantilla trae «Primeros pasos»; aventuras/ejemplo/misiones/primeros-pasos.json)");
  // SOL1: a world whose saved state declares more solid things than the simulation honours has walls people walk through; a warning, not an error (it still loads).
  const sol = solidosDeDatos(join(dirname(dir.replace(/\/+$/, "")), "datos"));
  if (sol.perdidos > 0) console.log(`  ⚠ ${textoSolidosPerdidos(sol.perdidos, sol.tope)} (this world declares ${sol.total})`);
  console.log(problemas.length ? `${problemas.length} problema(s): lo que los tiene no se carga.` : "Todo en orden.");
  process.exit(problemas.length ? 1 : 0);
}

// The file name is asked too: inside a one-file bundle every module shares the url of the program, and this must not run there.
if (import.meta.filename === process.argv[1] && import.meta.filename.endsWith("aventura.ts")) comprobarAventura(process.argv.slice(2), { modelosDeCasa: [], esquemas: fileURLToPath(new URL("../../../schemas", import.meta.url)) });
