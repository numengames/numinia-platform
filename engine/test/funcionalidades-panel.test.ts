// Features window (separate from Environment): the model, the switch contract, the split of the two windows, and — against a real server over a
// real WebSocket — that ENABLING a function is not USING it: the switch makes the verbs available, it never casts, throws or collects.
// Pure parts run with no DOM; the drawing is checked on the source (no function or piece switch is left in Environment) and in the browser leg
// tools/e2e-piernas/funciones-interruptores.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ClientSession } from "../packages/client/src/index.ts";
import { webSocketClient } from "../packages/net/src/index.ts";
import { fx } from "../packages/core/src/index.ts";
import { startServer } from "../packages/server/src/server.ts";
import { leerMundo, escribirMundo } from "../packages/server/src/mundo.ts";
import { conMundo } from "../features/mundo.ts";
import partes from "../features/servidor.ts";
import { FUNCIONES } from "../features/funciones/feature.ts";
import type { Funcion } from "../features/funciones/feature.ts";
import { dardos } from "../features/dardos/feature.ts";
import { pesca } from "../features/pesca/feature.ts";
import { cerradura } from "../features/cerradura/feature.ts";
import { teletransporte } from "../features/teletransporte/feature.ts";
import { frases } from "../features/frases/feature.ts";
import { FRASES, VERBOS_DE, filasFunciones } from "../features/funciones/panel.ts";
import { crearCliente as clienteFunciones } from "../features/funciones/client.ts";
import { crearCliente as clientePesca } from "../features/pesca/client.ts";
import { seccion } from "../packages/render/src/menu-secciones.ts";
import { crearTeclas } from "../apps/plaza/teclas.ts";
import { CONTRATO_INTERRUPTOR, atributosInterruptor, crearFila, visualDe } from "../apps/plaza/interruptor-ui.ts";
import { modeloFuncionalidades } from "../apps/plaza/funcionalidades-logica.ts";
import { keeper, sleep } from "./util/base.ts";
import { carpeta } from "./util/tmp.ts";
import { codigo } from "./util/fuente.ts";

const fuente = (ruta: string): string => readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8");
const TODAS: Record<Funcion, boolean> = { normas: true, dardos: true, pesca: false, canasta: true, cerradura: true, teletransporte: true, frases: true, "elegir-avatar": false, clave: true, lucha: true, puertas: true, botones: true, cogibles: true, contadores: true, movedores: true, ancestros: true, gestos: true, director: true, franjas: true, llamar: true, despertar: true };
const PIEZAS = [
  { id: "dados", etiqueta: "Dice", titulo: "t", activa: true, puede: true },
  { id: "asientos", etiqueta: "Seats", titulo: "t", activa: false, puede: true },
  { id: "espejo", etiqueta: "Mirror", titulo: "t", activa: false, puede: false },
];

// ---- the model ----

test("features model: the world's functions and the pieces are two groups, in the panel's order, with the server's state", () => {
  const m = modeloFuncionalidades({ funciones: { actual: TODAS, fija: {} }, puedeConstruir: true, piezas: PIEZAS, idioma: "en" });
  assert.deepEqual(m.grupos.map((g) => g.id), ["funciones", "piezas"]);
  assert.deepEqual(m.grupos[0].filas.map((f) => f.funcion), [...FUNCIONES]);
  assert.deepEqual(m.grupos[0].filas.map((f) => f.estado.activa), FUNCIONES.map((f) => TODAS[f]));
  assert.deepEqual(m.grupos[0].filas.map((f) => f.visual), FUNCIONES.map((f) => (TODAS[f] ? "encendido" : "apagado")));
  assert.deepEqual(m.grupos[1].filas.map((f) => f.id), ["dados", "asientos"], "a piece the server does not let you switch is not shown");
  assert.equal(m.grupos[0].titulo, "Features of this world");
  assert.equal(m.hayFilas, true);
});

test("features model: permissions are the server's — no «construir» = no function rows; a piece shows only to who may; nothing = the empty line, never a blank panel", () => {
  const sin = modeloFuncionalidades({ funciones: { actual: TODAS, fija: {} }, puedeConstruir: false, piezas: [], idioma: "es" });
  assert.equal(sin.hayFilas, false); assert.deepEqual(sin.grupos, []);
  assert.match(sin.vacio, /permiso de construir o de dirigir/);
  const soloPiezas = modeloFuncionalidades({ funciones: { actual: TODAS, fija: {} }, puedeConstruir: false, piezas: PIEZAS });
  assert.deepEqual(soloPiezas.grupos.map((g) => g.id), ["piezas"], "who directs but cannot build still sees the pieces they may switch");
  assert.doesNotThrow(() => modeloFuncionalidades(null as never));
  assert.equal(modeloFuncionalidades(undefined as never).hayFilas, false);
});

test("features model: a function fixed by the server is shown with its state, blocked, and says so; a request in flight is «waiting» until the server answers", () => {
  const e = { funciones: { actual: { normas: false, dardos: true }, fija: { normas: true } }, puedeConstruir: true, piezas: [], idioma: "es" };
  const [normas, dardos] = modeloFuncionalidades(e).grupos[0].filas;
  assert.equal(normas.visual, "bloqueado"); assert.equal(normas.estado.pulsable, false); assert.equal(normas.estado.activa, false);
  assert.ok(normas.notas.includes("Lo fija el servidor."));
  assert.equal(dardos.visual, "encendido");
  const espera = modeloFuncionalidades({ ...e, esperando: new Set(["funcion-dardos"]) }).grupos[0].filas[1];
  assert.equal(espera.visual, "esperando"); assert.equal(espera.estado.activa, true, "waiting does not move the state: it is still the server's");
  assert.equal(visualDe({ activa: true, esperando: true, pulsable: false }), "bloqueado", "blocked wins over waiting");
});

test("enabling is not using: every row says what enabling makes available and that the switch performs no verb; the group says it once", () => {
  for (const idioma of ["es", "en"] as const) {
    const m = modeloFuncionalidades({ funciones: { actual: TODAS, fija: {} }, puedeConstruir: true, piezas: PIEZAS, idioma });
    for (const g of m.grupos) for (const f of g.filas) {
      assert.ok(f.uso.length > 20, `${f.id}: has a use line`);
      assert.ok(f.ayuda.includes(f.uso), `${f.id}: the screen reader hears it`);
    }
    assert.equal(m.aviso, FRASES[idioma]["uso.aviso"]);
    assert.match(m.aviso, idioma === "es" ? /no lanza ni recoge/ : /does not cast or collect/);
  }
  const en = Object.fromEntries(modeloFuncionalidades({ funciones: { actual: TODAS, fija: {} }, puedeConstruir: true, piezas: [], idioma: "en" }).grupos[0].filas.map((f) => [f.funcion, f.uso]));
  assert.match(en.pesca!, /casts and reels in nothing/); assert.match(en.dardos!, /throws none/);
});

test("the verbs a function enables are the pieces' declared intents (the table cannot drift); the switch itself is `funciones.poner`, a different intent", () => {
  const feats = { dardos, pesca, cerradura, teletransporte, frases } as const;
  for (const [f, decl] of Object.entries(feats)) {
    const intents = Object.keys(decl.intents ?? {});
    for (const v of VERBOS_DE[f as Funcion]) assert.ok(intents.includes(v), `${f}.${v} is an intent of the piece`);
    assert.ok(!intents.includes("poner") || f === "cerradura", `${f}: enabling is not one of the piece's own verbs`);
  }
  assert.deepEqual(VERBOS_DE.normas, []);
  assert.deepEqual(Object.keys(VERBOS_DE).sort(), [...FUNCIONES].sort());
  assert.ok(VERBOS_DE.pesca.includes("lanzar") && VERBOS_DE.pesca.includes("recoger"), "casting and collecting are the verbs of the piece");
  assert.ok(!VERBOS_DE.pesca.includes("poner"));
  assert.ok(filasFunciones({ actual: TODAS, fija: {}, puede: true }).every((r) => r.uso.length > 0));
});

// ---- the switch contract ----

test("switch contract: role, which attribute carries which state, tokens, sizes and focus are one table; the web's switch follows the same words", () => {
  assert.equal(CONTRATO_INTERRUPTOR.role, "switch");
  assert.deepEqual([...CONTRATO_INTERRUPTOR.estados], ["encendido", "apagado", "esperando", "bloqueado"]);
  assert.equal(CONTRATO_INTERRUPTOR.objetivoTactilPx, 44);
  const on = atributosInterruptor({ activa: true }, { etiquetaId: "x-etiqueta", ayuda: "h" });
  assert.deepEqual(on.atributos, { role: "switch", "aria-checked": "true", "aria-busy": "false", "aria-labelledby": "x-etiqueta", "aria-description": "h" });
  assert.equal(on.propiedades.disabled, false);
  assert.equal(atributosInterruptor({ activa: false, esperando: true, pulsable: false }, { etiquetaId: "y" }).propiedades.disabled, true);
  const css = fuente("apps/plaza/entorno-ventana.css"), comunes = fuente("apps/plaza/libro-secciones.css");
  for (const frag of ["[role=switch]", "[aria-checked=true]", "[aria-busy=true]", "var(--n-accion)", "var(--n-accion-tinta)"]) assert.ok(css.includes(frag), frag);
  for (const frag of [".lb-btn:disabled", ":focus-visible", "outline: 2px solid", "min-height: var(--n-control)"]) assert.ok(comunes.includes(frag), frag);
  assert.match(fuente("apps/plaza/tema.css"), /--n-control:\s*44px/);
  assert.doesNotMatch(css, /#[0-9a-f]{6}\b|transition:|animation:/i, "the house palette, no animated knob");
});

/** A stand-in element: enough DOM for crearFila (no browser, no library). */
import { Nodo } from "./util/dom-falso.ts";

test("switch row: a labelled button, named for its label, painted from the state; pressing only asks (the state does not change by itself)", (t) => {
  const previo = globalThis.document;
  t.after(() => { if (previo) globalThis.document = previo; else Reflect.deleteProperty(globalThis, "document"); });
  const oyentes: Record<string, (e: { detail: number }) => void> = {};
  Object.assign(globalThis, { document: { createElement: (tag: string) => Object.assign(new Nodo(tag), {
    addEventListener: (tipo: string, fn: (e: { detail: number }) => void) => { oyentes[tipo] = fn; },
  }) } });
  let pulsado = 0, puntero = true;
  const f = crearFila({ id: "funcion-pesca", etiqueta: "Fishing", titulo: "tip", alPulsar: (p) => { pulsado++; puntero = p; } });
  const b = Object.assign(f.boton, { oyentes });
  assert.ok(f.fila.classList.contains("lb-ajuste") && b.classList.contains("lb-btn"));
  assert.equal(f.texto.htmlFor, b.id);
  assert.equal(b.id, "funcion-pesca-interruptor"); assert.equal(f.texto.id, "funcion-pesca-etiqueta"); assert.equal(b.type, "button");
  assert.equal(b.getAttribute("role"), "switch"); assert.equal(b.getAttribute("aria-labelledby"), "funcion-pesca-etiqueta");
  assert.equal(b.getAttribute("aria-checked"), "false");
  b.oyentes.click({ detail: 1 }); assert.equal(puntero, true);
  b.oyentes.click({ detail: 0 }); assert.equal(puntero, false, "pressed with a key: the page keeps the focus on the switch"); assert.equal(pulsado, 2); assert.equal(b.getAttribute("aria-checked"), "false", "a press does not flip it: only the server's answer does");
  f.aplicar({ activa: true, esperando: true }, "help");
  assert.equal(b.getAttribute("aria-checked"), "true"); assert.equal(b.getAttribute("aria-busy"), "true"); assert.equal(b.getAttribute("aria-description"), "help");
  f.aplicar({ activa: true, pulsable: false });
  assert.equal(b.disabled, true); assert.equal(b.getAttribute("aria-description"), null);
});

// ---- the split ----

test("split: Environment keeps nature and the space's settings; functions and piece switches have their own window, button and key", () => {
  const s = seccion("funcionalidades");
  assert.deepEqual([s.es, s.en, s.botones[0]], ["Funcionalidades", "Features", "funcionalidades-abrir"]);
  assert.ok(!s.aparatos.includes("movil"), "setting a world up is for the computer and the headset");
  assert.equal(crearTeclas(null).accion("funcionalidades")?.defecto.length, 0, "a key can be chosen; none is taken by default");
  const entorno = fuente("apps/plaza/entorno.ts");
  for (const rastro of ["funciones-mundo", "filasFunciones", "ponerFuncion", "funcion-", "filasPieza", "Pieza[]", "features/funciones"]) assert.equal(codigo("apps/plaza/entorno.ts").includes(rastro), false, `entorno.ts no longer has «${rastro}»`);
  for (const queda of ["naturaleza-interruptor", "espacio-base-interruptor", "solAltura", "nieblaCerca", "vientoFuerza", "exposicion", "suelo"]) assert.ok(entorno.includes(queda), `entorno.ts keeps «${queda}»`);
  const main = fuente("apps/plaza/montar-piezas.ts");
  assert.match(main, /montarFuncionalidades\(\{ padre: v\.ventanaFuncionalidades\(\)\.cuerpo, ventana: v\.ventanaFuncionalidades\(\), puedeConstruir/);
  assert.match(main, /montarEntorno\(ambiente, elementos, view, interruptorNaturaleza, v\.ventanaEntorno\(\)\.cuerpo, interruptorBase, constructor, \{ subir/, "Environment is mounted with no functions and no pieces");
  const nueva = fuente("apps/plaza/funcionalidades.ts");
  assert.match(nueva, /crearFila\(/); assert.match(nueva, /paginasMundo\(/);
  assert.match(nueva, /ventana\?\.sincronizar\(modelo\.hayFilas\)/, "the button shows only to who the server lets switch something");
  assert.match(nueva, /FUNCIONES\.map/, "every function of the engine, not a copy of the list");
  assert.match(entorno, /crearFila\(/, "Environment draws its switches with the same contract");
  assert.match(entorno, /paginasMundo\(/);
});

// ---- against a real server: enabling is not using ----

const espera = async (f: () => boolean, ms = 5000) => { const t0 = performance.now(); while (!f() && performance.now() - t0 < ms) await sleep(10); return f(); };

test("enabling fishing is not casting: the switch turns the verbs on; nothing is cast or collected until a person does it, and the server decides who may switch", async () => {
  const raiz = carpeta("feat-"), entorno = join(raiz, "entorno");
  mkdirSync(entorno, { recursive: true });
  writeFileSync(join(entorno, "funciones.json"), JSON.stringify({ schema: "numinia-engine/funciones@1", pesca: false }));
  const abrir = async (construir: "todos" | "nadie") => startServer({
    port: 0, host: "127.0.0.1", statsMs: 60000, log: () => {}, secret: "una-clave-de-prueba-larga", construir, entorno, datos: null, subidas: null,
    features: conMundo(partes, leerMundo(entorno, () => {}), () => {}, escribirMundo(entorno, () => {})),
  });
  const llegar = async (srv: Awaited<ReturnType<typeof abrir>>, donde: { x: number; z: number }) => {
    const t = webSocketClient(`ws://127.0.0.1:${srv.port}/ws`), f = clienteFunciones(), p = clientePesca();
    const s = new ClientSession(t, { identity: keeper(), features: [f.part, ...p.parts] });
    await t.opened; assert.ok(await espera(() => s.who !== null), "identified");
    srv.inst.sim.tf.cols.x[s.entity] = fx(donde.x); srv.inst.sim.tf.cols.z[s.entity] = fx(donde.z);
    return { t, s, f: f.interruptores, p: p.pesca, ev: (feature: string, event: string) => s.features.log.filter((l) => l.feature === feature && l.event === event).map((l) => l.msg) };
  };
  const ESTANQUE = { x: 18, z: -14 };
  const srv = await abrir("todos");
  try {
    const a = await llegar(srv, ESTANQUE);
    assert.ok(await espera(() => a.f.actual().pesca === false), "the world starts with fishing off");
    // the model the drawer draws from the server's state: off, pressable, and it says what enabling does and does not do
    const fila = () => modeloFuncionalidades({ funciones: { actual: a.f.actual(), fija: {} }, puedeConstruir: true, piezas: [], idioma: "en" }).grupos[0].filas.find((f) => f.funcion === "pesca")!;
    assert.equal(fila().visual, "apagado"); assert.match(fila().uso, /casts and reels in nothing/);
    assert.equal(a.p.lanzar("estanque").ok, false, "off: the verb is not available");

    // ENABLE: the drawer's switch → `funciones.poner`
    assert.deepEqual(a.f.ponerFuncion("pesca", true), { ok: true });
    assert.ok(await espera(() => a.f.actual().pesca === true && a.p.sitios().length === 1), "enabled: the pond appears with no reload");
    assert.equal(fila().visual, "encendido");
    await sleep(400);
    assert.equal(a.p.estado().fase, "nada", "enabling did NOT cast: the person is not fishing");
    assert.equal(a.p.flotadores().length, 0, "enabling put no float in the water");
    assert.equal(a.ev("pesca", "lanzado").length, 0, "no cast event was sent by the switch");
    assert.equal(a.ev("pesca", "captura").length, 0, "nothing was collected");
    assert.equal(JSON.parse(readFileSync(join(entorno, "funciones.json"), "utf8")).pesca, true, "the switch is written to the world");

    // USE: casting and collecting are the person's own verbs, separate intents
    assert.equal(a.p.ofrece("pesca", "estanque"), true, "now «E: fish» is offered");
    assert.deepEqual(a.p.lanzar("estanque"), { ok: true });
    assert.ok(await espera(() => a.p.estado().fase === "espera" && a.p.flotadores().length === 1), "casting is a separate act and it works");
    a.p.soltar(); // leave the line: the person stops (the verb that collects the line without a fish)
    assert.ok(await espera(() => a.p.estado().fase === "nada"), "collecting the line is the person's verb too");
    assert.equal(a.f.actual().pesca, true, "casting and collecting never changed the switch");

    // DISABLE: the verb goes away; the server refuses a rogue cast
    assert.deepEqual(a.f.ponerFuncion("pesca", false), { ok: true });
    assert.ok(await espera(() => a.f.actual().pesca === false && a.p.sitios().length === 0));
    assert.equal(fila().visual, "apagado");
    a.t.close();
  } finally { await srv.close(); }

  // who may switch is the server's call, not the page's
  const cerrado = await abrir("nadie");
  try {
    const v = await llegar(cerrado, ESTANQUE);
    assert.ok(await espera(() => v.f.actual().pesca !== undefined));
    v.f.ponerFuncion("pesca", false);
    assert.ok(await espera(() => v.ev("funciones", "rechazado").length >= 1), "refused by the server");
    assert.match(String(v.ev("funciones", "rechazado")[0].motivo), /permiso de construir/);
    const antes = v.f.actual().pesca;
    await sleep(200);
    assert.equal(v.f.actual().pesca, antes, "the state did not move");
    const m = modeloFuncionalidades({ funciones: { actual: v.f.actual(), fija: {} }, puedeConstruir: false, piezas: [], idioma: "es" });
    assert.equal(m.hayFilas, false, "and the drawer shows no function to someone who may not build");
    v.t.close();
  } finally { await cerrado.close(); }
});
