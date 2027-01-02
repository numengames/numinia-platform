// What an AI may do with every «piece.verb» today, pinned from outside: the bridge's `verbos` and `hacer` are asked verb by verb (every
// field value) and the functions server is asked as a person and as an AI. It reads no list of the agent: it only watches what happens.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { join, resolve } from "node:path";
import { herramientasVerbos } from "../packages/agent/src/verbos-mcp.ts";
import type { PuertaMundo } from "../packages/agent/src/mcp-mundo.ts";
import { buildCatalog, decodeCatalog, decodeFeatureMessage, defineFeature, encodeCatalog, encodeFeatureMessage, explica, featureIndex, ServerRuntime } from "../packages/feature/src/index.ts";
import type { CatalogEntry, Feature, IntentCare, Msg } from "../packages/feature/src/index.ts";
import type { Field } from "../packages/schema/src/index.ts";
import { careOf } from "../packages/feature/src/intent-care.ts";
import { FUNCIONES } from "../features/funciones/feature.ts";
import { crearFunciones, NORMAS_PERSONAS } from "../features/funciones/server.ts";
import partes from "../features/servidor.ts";

// ---------- every piece the repository declares, not only the ones a default server loads ----------
const declaradas: Feature[] = [];
for (const d of readdirSync(resolve("features")).sort()) {
  const file = join(resolve("features"), d, "feature.ts");
  if (!existsSync(file)) continue;
  for (const v of Object.values(await import(pathToFileURL(file).href) as Record<string, unknown>))
    if (v && typeof v === "object" && "issues" in v && "id" in v) declaradas.push(v as Feature);
}
const catalogo = buildCatalog(declaradas).catalog;
const verbos = new Map<string, CatalogEntry>(catalogo.features.flatMap((f) => f.intents.map((e) => [`${f.id}.${e.name}`, e] as const)));

// ---------- the table of today ----------
type Cuidado = {
  reserved?: { tool: string } | { why: string };
  peopleOnly?: { field: string; value: string; why: string };
  confirm?: string;
  wholeEntry?: ({ key: string } | { keyField: string }) & { fixed?: Msg };
};
const CUIDADOS: Record<string, Cuidado> = {
  "ficha-mundo.requestLive": { reserved: { why: "only people may request live sharing" } },
  "ficha-mundo.decideLive": { reserved: { why: "only human moderators may decide live sharing requests" } },
  "objetos.colocar": { reserved: { tool: "colocar" } },
  "objetos.mover": { reserved: { tool: "mover" } },
  "objetos.moverCon": { reserved: { tool: "mover" } },
  "objetos.borrar": { reserved: { tool: "borrar" } },
  "objetos.deshacer": { reserved: { tool: "deshacer" } },
  "chat.decir": { reserved: { tool: "decir" } },
  "chat.decirZona": { reserved: { tool: "decir" } },
  "gestos.hacer": { reserved: { tool: "gesto" } },
  "ia.atenta": { reserved: { why: "the bridge says it by itself only when you use «llamadas» or «esperar_llamada»" } },
  "ia.modelo": { reserved: { why: "the bridge says it on entering, with the model it was started with" } },
  "objetos.encargo": { reserved: { why: "only for the AIs that live in the world" } },
  "espejo.embed": { reserved: { why: "it asks for a credential of whoever hosts the page, and an AI never handles credentials" } },
  "misiones.contenido": { reserved: { why: "«ver_contenido», «validar_contenido», «aplicar_contenido» and «deshacer_contenido» do it" } },
  "misiones.contenidoTrozo": { reserved: { why: "«validar_contenido» and «aplicar_contenido» send it" } },
  "funciones.poner": { peopleOnly: { field: "funcion", value: "normas", why: "switching the entry rules on or off is only for people" } },
  "objetos.reiniciar": { confirm: "removes ALL built objects, other people's too" },
  "elementos.vaciar": { confirm: "removes ALL elements (water, fire, smoke, dust)" },
  "entorno.restaurar": { confirm: "loses the sky, light and ground settings the world has now" },
  "espacio-base.restaurar": { confirm: "loses the base space's settings" },
  "disparadores.borrarDisparador": { confirm: "also deletes that wire from the world's file" },
  "misiones.reiniciarClase": { confirm: "deletes the class totals" },
  "misiones.abandonar": { confirm: "loses the progress in that adventure" },
  "inventario.soltar": { confirm: "throws the object away and it cannot be recovered" },
  "espejo.pedir": { confirm: "changes something outside the world" },
  "entorno.ajustar": { wholeEntry: { key: "zona", fixed: { preset: "propio" } } },
  "elementos.cambiar": { wholeEntry: { keyField: "id" } },
  "ficha-mundo.ajustar": { wholeEntry: { key: "ajustes", fixed: { viaje: "-" } } },
  "disparadores.editarDisparador": { wholeEntry: { keyField: "disparador" } },
};
/** Every verb of the repository. One that is not in CUIDADOS goes to the server as a person's would. A new verb is added here, with its care or without. */
const VERBOS: Record<string, string> = {
  ancestros: "hablar",
  asiento: "sentar levantar encender",
  aspecto: "usar cambiar volver dar encender",
  avatar: "elegir",
  baculo: "coger soltar pasar recuperar encender cantidad",
  bienes: "ver llevar traer",
  botones: "pulsar",
  burbujas: "encender",
  canasta: "jugar lanzar salir colocar",
  capsulas: "lanzar recoger caja recogerTodas encender",
  cerradura: "abrir poner quitar dar",
  chat: "decir decirZona",
  clave: "responder",
  cogibles: "coger soltar lanzar",
  contadores: "arranca para suma reinicia pulsar",
  dados: "encender tirar",
  dardos: "jugar lanzar cambiar empezar colocar salir",
  derribado: "levantar pedirAyuda rendirse encender",
  director: "escena narrar convocar acudir",
  disparadores: "probar pulsar bloquear activar editarReceptores crearDisparador editarDisparador decirCable confirmarCable borrarDisparador",
  elementos: "poner cambiar quitar aguaHeredada vaciar",
  entorno: "preset ajustar restaurar",
  "espacio-base": "encender semilla restaurar",
  espacios: "encender asignar liberar nombrar invitar quitar entrar colocar retirar mirar",
  espejo: "usar pedir encender embed",
  "ficha-mundo": "ajustar compartir requestLive decideLive",
  franjas: "consultar",
  frases: "frase",
  funciones: "poner",
  gestos: "hacer",
  ia: "atenta modelo",
  impulso: "impulso",
  "interfaz-mundo": "fijar",
  inventario: "equipar desequipar soltar barra hueco mover",
  jetpack: "coger equipar quitarse despegar encender",
  lectura: "leer pagina cerrar encender",
  llamar: "llamar",
  lucha: "golpear habilidad",
  misiones: "aceptar abandonar seguir idioma practicar hace foto resultadosClase reiniciarClase informeTodos equipo nota contenido contenidoTrozo usar confirmarDirecto",
  movedores: "activa",
  musica: "poner parar encender",
  naturaleza: "encender",
  objetos: "colocar mover moverCon girar trepable duplicar borrar fijar nombrar ajustar hueco rellenar vaciar reiniciar asentar cupo deshacer encargo rehacer area salidaVideo vincularVideo seguirVideos mandarVideo superficie emisor sustituirVideo",
  pesca: "lanzar recoger colocar soltar estanqueAR",
  pnj: "hablar elegir adios",
  puertas: "usar",
  subtitulos: "leer",
  sucesos: "encender mirar lanzar",
  suelo: "volver",
  teletransporte: "ir gente encontrable foto punto permitir",
  trampolin: "encender",
  trepar: "encender trepar",
  video: "abrir poner encender",
  voltereta: "encender voltereta",
  "voz-ia": "encender",
  vuelo: "volar",
  web: "poner quitar dominioPoner dominioQuitar compartir tomar ceder navegar",
};
/** The verbs about one placed object: the bridge also asks that the AI sees it and is close (verbos-mcp.ts, by the piece's name). */
const CON_ALCANCE = "mover moverCon girar trepable duplicar borrar fijar nombrar ajustar hueco rellenar vaciar area salidaVideo vincularVideo mandarVideo superficie emisor sustituirVideo".split(" ");

// ---------- the bridge's door, with no world behind it: what leaves is written down and stopped ----------
function puerta(objetoVisto: boolean, entrada?: Msg) {
  const asked: string[] = [], sent: Msg[] = [];
  let enFila = false;
  const cuerpo = {
    entidad: 1, posicion: () => ({ x: 0, y: 0, z: 0 }),
    s: { features: { catalog: catalogo, stateOf: (piece: string) => ({
      get: (k: string) => {
        if (piece === "funciones") return undefined;
        if (!enFila) { asked.push(`${piece}:${k}`); return entrada; }
        return piece === "objetos" && objetoVisto ? { x: 0, z: 0 } : entrada;
      },
      [Symbol.iterator]: () => new Map<string, Msg>()[Symbol.iterator](),
    }) } },
    hacer: (_f: string, _v: string, m: Msg) => { sent.push(m); return { ok: false, why: "probe" }; },
  };
  const p = {
    dentro: async () => cuerpo, cuerpo: () => cuerpo, freno: () => null, dormida: () => null, obra: () => null,
    enFila: <V>(fn: () => Promise<V>) => { enFila = true; return fn(); },
    oyentes: new Set(), permisos: new Map<string, Msg>(), puedeConstruir: () => false,
  } as unknown as PuertaMundo;
  const herramientas = herramientasVerbos(p);
  const usar = async (name: string, args: Record<string, unknown>): Promise<{ codigo: string; texto: string }> => {
    try { return { codigo: "", texto: String(await herramientas.find((h) => h.name === name)!.ejecutar(args)) }; }
    catch (e) { const x = e as { codigo?: string; message: string }; if (!x.codigo) throw e; return { codigo: x.codigo, texto: x.message }; }
  };
  return { usar, asked, sent };
}

/** A valid value of each field: a text says its own field's name, so the key a verb looks up tells which field it came from. */
const valor = (name: string, f: Field): unknown => f.kind === "bool" ? true : f.kind === "enum" ? f.values[0] : f.kind === "text" ? name.slice(0, f.maxBytes) : f.min;
const otro = (f: Field): unknown => f.kind === "bool" ? false : f.kind === "enum" ? f.values.at(-1) : f.kind === "text" ? "z" : f.max;
const lleno = (e: CatalogEntry): Msg => Object.fromEntries(Object.entries(e.fields).map(([k, f]) => [k, valor(k, f)]));

test("the table lists every verb any piece declares, and no other", () => {
  assert.deepEqual([...verbos.keys()].sort(), Object.entries(VERBOS).flatMap(([p, vs]) => vs.split(" ").map((v) => `${p}.${v}`)).sort());
  for (const n of Object.keys(CUIDADOS)) assert.ok(verbos.has(n), n);
  for (const p of partes) assert.ok(!p.feature.intents || declaradas.includes(p.feature), `${p.feature.id} is served and not in the table`);
});

test("«hacer» does with every verb, and every value of its switches and choices, what the table says", async () => {
  let combinaciones = 0;
  for (const [n, e] of verbos) {
    const cuidado = CUIDADOS[n] ?? {}, base = lleno(e);
    const casos = [base, ...Object.entries(e.fields).flatMap(([k, f]) => (f.kind === "enum" ? f.values : f.kind === "bool" ? [true, false] : []).map((v) => ({ ...base, [k]: v })))];
    for (const campos of casos) for (const confirmar of [false, true]) {
      combinaciones++;
      const door = puerta(true), r = await door.usar("hacer", { pieza: e.feature, verbo: e.name, campos, confirmar });
      const dicho = `${n} ${JSON.stringify(campos)} confirmar=${confirmar}: ${r.texto}`;
      const { reserved, peopleOnly, confirm } = cuidado;
      const no = reserved && "tool" in reserved ? ["OTRA_HERRAMIENTA", `Not this way: «${n}» has its own tool, «${reserved.tool}», which checks what is needed.`]
        : reserved ? ["RESERVADO", `«${n}» is not for you: ${reserved.why}.`]
        : peopleOnly && campos[peopleOnly.field] === peopleOnly.value ? ["RESERVADO", `I did not send it: ${peopleOnly.why}.`]
        : confirm && !confirmar ? ["FALTA_CONFIRMAR", `I did not send it: «${n}» ${confirm}.`] : null;
      if (no) { assert.deepEqual([r.codigo, r.texto], no, dicho); assert.equal(door.sent.length, 0, dicho); }
      else assert.deepEqual(door.sent, [campos], dicho);
    }
  }
  assert.ok(combinaciones > 2 * verbos.size);
});

test("only the verbs of a whole entry read it before sending, and keep what the caller does not say", async () => {
  for (const [n, e] of verbos) {
    const c = CUIDADOS[n];
    if (c?.reserved) continue;
    const whole = c?.wholeEntry, keyField = whole && "keyField" in whole ? whole.keyField : null;
    const door = puerta(true);
    await door.usar("hacer", { pieza: e.feature, verbo: e.name, campos: lleno(e), confirmar: true });
    const clave = keyField ?? (whole && "key" in whole ? whole.key : null);
    assert.deepEqual([...new Set(door.asked)], whole ? [`${e.feature}:${clave}`] : [], n);
    if (!whole) continue;
    const actual = Object.fromEntries(Object.entries(e.fields).map(([k, f]) => [k, otro(f)])), dicho: Msg = keyField ? { [keyField]: "k" } : {};
    const con = puerta(true, actual);
    await con.usar("hacer", { pieza: e.feature, verbo: e.name, campos: dicho });
    assert.deepEqual(con.sent, [{ ...actual, ...dicho, ...whole.fixed }], n);
  }
});

test("only the verbs about one placed object need the AI to see it", async () => {
  for (const [n, e] of verbos) {
    if (CUIDADOS[n]?.reserved) continue;
    const r = await puerta(false).usar("hacer", { pieza: e.feature, verbo: e.name, campos: lleno(e), confirmar: true });
    assert.equal(r.codigo === "NO_VEO_OBJETO", e.feature === "objetos" && CON_ALCANCE.includes(e.name), `${n}: ${r.texto}`);
  }
});

test("«verbos» says on each verb the care the table gives it", async () => {
  for (const f of catalogo.features.filter((x) => x.intents.length)) {
    const lineas = (await puerta(true).usar("verbos", { pieza: f.id })).texto.split("\n");
    for (const e of f.intents) {
      const { reserved, peopleOnly, confirm, wholeEntry } = CUIDADOS[`${f.id}.${e.name}`] ?? {};
      const cuidado = reserved && "tool" in reserved ? ` · NOT HERE: use your tool «${reserved.tool}»` : reserved ? ` · NOT FOR YOU: ${reserved.why}`
        : confirm ? " · may ask for «confirmar»: true" : peopleOnly ? ` · «${peopleOnly.field}»: «${peopleOnly.value}» NOT FOR YOU: ${peopleOnly.why}` : "";
      const i = lineas.findIndex((l) => l.startsWith(`- ${f.id}.${e.name} («${e.spoken}»)${cuidado}: `));
      assert.ok(i >= 0, `${f.id}.${e.name}: ${lineas.find((l) => l.startsWith(`- ${f.id}.${e.name} `))}`);
      assert.equal(lineas[i + 1] === "    (changes the whole entry: what you do not say stays as it is)", !!wholeEntry, `${f.id}.${e.name}`);
    }
  }
});

test("the functions server refuses an AI the entry rules only: every function, on and off, as a person and as an AI", () => {
  const part = crearFunciones();
  part.enlace.conectar({ normas: { fija: false, activa: () => true, poner: () => {} }, presentes: [...FUNCIONES, "avatar"] });
  let tick = 0, heard: string[] = [], caller = 0;
  let rt: ServerRuntime | undefined; // the piece already publishes while the runtime is being built
  rt = new ServerRuntime([part], {
    players: () => [1, 2], position: () => ({ x: 0, y: 0, z: 0 }), tick: () => tick, puede: () => true,
    log: (l) => assert.doesNotMatch(l, /falló/),
    who: (e) => (e === 1 ? { id: "ana", nombre: "Ana" } : { id: "ia-lia", nombre: "Lia" }),
    send: (e, bytes) => {
      const ev = e === caller ? rt?.catalog.features[0]!.events.find((x) => x.index === featureIndex(bytes)) : undefined;
      if (ev) heard.push(`${ev.name} ${decodeFeatureMessage(bytes, ev.fields)!.motivo ?? ""}`.trim());
    },
  });
  const poner = rt.catalog.features[0]!.intents.find((x) => x.name === "poner")!;
  for (const [quien, ia] of [[1, false], [2, true]] as const) for (const funcion of FUNCIONES) for (const activa of [false, true]) {
    heard = []; caller = quien; tick += 1000;
    assert.ok(rt.receive(quien, encodeFeatureMessage(poner.index, poner.fields, { funcion, activa })));
    rt.tick();
    assert.deepEqual(heard, [ia && funcion === "normas" ? `rechazado ${NORMAS_PERSONAS}` : "cambiada"], `${ia ? "AI" : "person"} ${funcion} ${activa}`);
  }
});

test("what each piece declares is the table of today, and it arrives with the catalog", () => {
  for (const f of decodeCatalog(encodeCatalog(catalogo))!.features) for (const e of f.intents) assert.deepEqual(careOf(e), CUIDADOS[`${f.id}.${e.name}`] ?? {}, `${f.id}.${e.name}`);
  for (const f of catalogo.features) for (const e of f.events) assert.deepEqual(careOf(e as IntentCare), {}, `${f.id}.${e.name}`);
});

test("a care that names no field or value of its verb, or says nothing, keeps the piece out", () => {
  const issues = (care: object): string[] => defineFeature({ id: "prueba", version: 1, describe: "x", intents: { hacer: {
    describe: "x", spoken: "x", fields: explica({ cual: { kind: "enum", values: ["a"] } }, { cual: "x" }), ...care as IntentCare } } }).issues.map((i) => i.path);
  const bad: [string, object][] = [
    ["reserved", { reserved: {} }], ["reserved", { reserved: { tool: "t", why: "w" } }],
    ["peopleOnly", { peopleOnly: { field: "cual", value: "b", why: "w" } }], ["peopleOnly", { peopleOnly: { field: "no", value: "a", why: "w" } }], ["peopleOnly", { peopleOnly: { field: "cual", value: "a", why: " " } }],
    ["confirm", { confirm: "" }],
    ["wholeEntry", { wholeEntry: {} }], ["wholeEntry", { wholeEntry: { key: "k", keyField: "cual" } }], ["wholeEntry", { wholeEntry: { keyField: "no" } }], ["wholeEntry", { wholeEntry: { key: "k", fixed: { no: 1 } } }],
  ];
  for (const [key, care] of bad) assert.deepEqual(issues(care), [`prueba.intents.hacer.${key}`], JSON.stringify(care));
  assert.deepEqual(issues({ reserved: { why: "w" }, peopleOnly: { field: "cual", value: "a", why: "w" }, confirm: "c", wholeEntry: { keyField: "cual", fixed: { cual: "a" } } }), []);
});
