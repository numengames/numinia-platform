// QA mode brings the engine's checklist as an adventure to any world (packages/server/src/qa-aventura.ts). One step per test; answering «How did it go?» at the judge
// (Passes / Partly / Fails) is the verdict of that test. The answer carries `qa: { prueba, veredicto }`, the server tells the page (event `prueba`)
// and the page reports it to the session log, which keeps it only on a server in QA mode. Here: the adventure, the server reader, the format check, the plug
// (the answer reaches the page) and the session log (QA mode only, only known verdicts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { fx } from "../packages/core/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { aventuraQA, CLAVES_QA, giroDePnj, JUECES_QA, leerPuestosQA, MISIONES_QA, pasosDeMision, PENDIENTES_QA, PUESTOS_FICHERO } from "../packages/server/src/qa-aventura.ts";
import { writeQaCatalog } from "../packages/cli/src/qa-catalog.ts";
import { lectorAventura } from "../packages/server/src/aventura.ts";
import { INSTRUCCION_EN } from "../features/pesca/instrucciones.ts";
import { MAX_PRUEBAS_PER_SESSION, Sesiones, SHAPES, VEREDICTOS_PRUEBA } from "../packages/server/src/sesiones.ts";
import { cargarAventura, leerPnj, VEREDICTOS_QA } from "../features/misiones/formato.ts";
import { crearMisiones } from "../features/misiones/server.ts";
import { crearCliente } from "../features/misiones/client.ts";

const cargada = (idioma = "en") => { const q = aventuraQA(idioma, { x: 10, z: -4 }); const r = cargarAventura({ misiones: q.misiones, pnj: q.pnj, cosas: [] }); assert.deepEqual(r.issues, []); return r.aventura; };

test("QA mode's adventure loads in both languages: one step per test, each answered with three QA verdicts, skippable", () => {
  for (const idioma of ["en", "es"]) {
    const A = cargada(idioma);
    const pasos = MISIONES_QA.flatMap((id) => A.misiones.get(id)!.pasos.map((p) => ({ mision: id, id: p.id, juez: A.pnjs.get((p as { pnj: string }).pnj)! })));
    assert.deepEqual(pasos.map((p) => p.id), [...CLAVES_QA], "every test of the list is a step, in order, none twice");
    assert.ok(CLAVES_QA.length >= 16);
    assert.equal(JUECES_QA.length, 26, "shared screens, gamepad, wait in chain, movement, world and device, desktop screens, headset screens, reusable pieces, reading, effects, jump pads and looks, music, nature and signs, the body, actions, editing and windows, the AI console, games, voice, mechanisms, directing, continuity, the last round, windows and lists, VR fishing, headset hands and wrist");
    for (const clave of ["ficha-junto", "ventanas-sitio", "conversacion-arrastra", "editar-ventanas", "fijar-mundo", "avisos-mision", "tres-capas", "asa-gafas", "menu-gafas", "conversacion-gafas", "tarjeta-gafas", "sitio-gafas", "fijar-mundo-gafas"]) assert.ok(CLAVES_QA.includes(clave), `the floating-screens test «${clave}» is on the list`);
    for (const j of JUECES_QA) assert.ok(A.pnjs.get(j)!.dialogo.entradas.length <= 16, `${j}: a person holds at most 16 dialogue entries`);
    for (const p of pasos) {
      const nodo = p.juez.dialogo.nodos[`prueba-${p.id}`];
      assert.ok(nodo, `the judge has a node for ${p.id}`);
      const conVeredicto = nodo.opciones.filter((o) => o.qa);
      assert.deepEqual(conVeredicto.map((o) => o.qa), VEREDICTOS_QA.map((veredicto) => ({ prueba: p.id, veredicto })), `${p.id}: one answer per verdict`);
      for (const o of nodo.opciones) assert.deepEqual(o.accion, { tipo: "avanzar_paso", mision: p.mision }, `${p.id}: answering completes the step`);
      assert.ok(nodo.opciones.some((o) => !o.qa), `${p.id}: it can be skipped`);
      assert.match(nodo.texto, /\?/, "it asks");
      assert.ok(p.juez.dialogo.entradas.some((e) => e.nodo === `prueba-${p.id}` && e.si[0]?.paso === p.id), `${p.id}: the judge asks it when its step is the one to do`);
    }
    assert.deepEqual(JUECES_QA.map((j) => A.pnjs.get(j)!.posicion), [{ x: 13, y: 0, z: -4 }, { x: 7, y: 0, z: -4 }, { x: 10, y: 0, z: -1 }, { x: 10, y: 0, z: -7 }, { x: 16, y: 0, z: -4 }, { x: 4, y: 0, z: -4 }, { x: 10, y: 0, z: 2 }, { x: 16, y: 0, z: 2 }, { x: 4, y: 0, z: 2 }, { x: 10, y: 0, z: -10 }, { x: 4, y: 0, z: -10 }, { x: 16, y: 0, z: -10 }, { x: 22, y: 0, z: -4 }, { x: 13, y: 0, z: -1 }, { x: 22, y: 0, z: 2 }, { x: 22, y: 0, z: -10 }, { x: -2, y: 0, z: -4 }, { x: -2, y: 0, z: 2 }, { x: -2, y: 0, z: -10 }, { x: -8, y: 0, z: -4 }, { x: 28, y: 0, z: -4 }, { x: 28, y: 0, z: 2 }, { x: 28, y: 0, z: -10 }, { x: 34, y: 0, z: -4 }, { x: 34, y: 0, z: 2 }, { x: 34, y: 0, z: -10 }], "the twenty-six judges stand by where people appear, none on another's spot");
    const q = aventuraQA(idioma), palabras: string[] = [];
    const recoger = (v: unknown, clave = ""): void => { if (typeof v === "string") { if (["titulo", "descripcion", "texto", "nombre", "oficio", "aceptada", "completada"].includes(clave)) palabras.push(v); } else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) recoger(x, k); };
    for (const f of [...q.misiones, ...q.pnj]) recoger(JSON.parse(f.texto));
    assert.ok(palabras.length > 40);
    assert.equal(palabras.some((w) => /misi[oó]n|quest/i.test(w)), false, "what people read says «adventure» (or neither)");
  }
  assert.match(cargada("es").misiones.get(MISIONES_QA[0])!.titulo, /Pruebas de QA/);
  assert.match(cargada("fr").misiones.get(MISIONES_QA[0])!.titulo, /QA tests/, "other languages read the English checklist");
});

test("the continuity judge: its adventure holds the four pieces of the 1.0 route, within one person's 16 dialogue entries, in plain words and with help marked", () => {
  const CLAVES = { vuelta: ["vuelta-corte-corto", "vuelta-una-figura", "vuelta-corte-largo", "vuelta-nadie-hereda", "vuelta-reinicio"], obra: ["obra-cancelar", "obra-una-vez", "obra-otra-persona"], puerta: ["puerta-aviso", "puerta-reintentar", "puerta-salir", "puerta-tope"], vivero: ["vivero-rechazo", "vivero-vuelta"] };
  assert.deepEqual(pasosDeMision("qa-pruebas-continuidad"), Object.values(CLAVES).flat(), "the four pieces, in order, none twice");
  assert.equal(new Set(CLAVES_QA).size, CLAVES_QA.length, "no key is on the list twice");
  for (const idioma of ["en", "es"]) {
    const A = cargada(idioma), j = A.pnjs.get("qa-juez-continuidad")!;
    assert.ok(j.dialogo.entradas.length <= 16, "a person holds at most 16 dialogue entries");
    assert.equal(A.misiones.get("qa-pruebas-continuidad")!.pasos.length, Object.values(CLAVES).flat().length);
    for (const clave of Object.values(CLAVES).flat()) assert.match(j.dialogo.nodos[`prueba-${clave}`].texto, /\?/, `${clave} asks`);
  }
  // what a person cannot do alone in the range says so: the steps that need the Workshop are marked «with help» / «con ayuda»
  const en = aventuraQA("en"), es = aventuraQA("es");
  const ayuda = (q: typeof en, re: RegExp) => ["vuelta-reinicio", "obra-una-vez", "vivero-rechazo", "vivero-vuelta"].every((c) => re.test(JSON.parse(q.pnj.find((f) => f.fichero === "pnj/qa-juez-continuidad.json")!.texto).dialogo.nodos[`prueba-${c}`].texto));
  assert.ok(ayuda(en, /a step with help/) && ayuda(es, /paso con ayuda/), "the steps only the Workshop can set up say so");
});

test("the last round's judge: first W, short orders, characters, big restores, placing and restart in one list of 14, in plain words and with help marked", () => {
  const CLAVES = ["paso-una-w", "paso-w-bajo-fundido", "paso-palanca-visor", "orden-chat", "orden-zona", "orden-barra", "orden-boton", "orden-voz", "ursa-acompana", "ursa-sin-avisos", "mundo-grande-sin-tirones", "subidas-rotas-seguidas", "colocar-una-vez", "reinicio-sitio"];
  assert.deepEqual(pasosDeMision("qa-pruebas-ronda3"), CLAVES, "the tests of the round, in order, none twice");
  assert.ok(CLAVES.length <= 14 && CLAVES.every((c) => c.length <= 25), "within the judge's 14 tests and the keys' 25 bytes");
  for (const idioma of ["en", "es"]) {
    const A = cargada(idioma), j = A.pnjs.get("qa-juez-ronda3")!;
    assert.ok(j.dialogo.entradas.length <= 16, "a person holds at most 16 dialogue entries");
    assert.equal(A.misiones.get("qa-pruebas-ronda3")!.pasos.length, CLAVES.length);
    assert.ok(Buffer.byteLength(j.descripcion ?? "") <= 140, "the description fits 140 bytes");
    for (const clave of CLAVES) assert.match(j.dialogo.nodos[`prueba-${clave}`].texto, /\?/, `${clave} asks`);
  }
  const en = aventuraQA("en"), es = aventuraQA("es");
  const ayuda = (q: typeof en, re: RegExp) => ["paso-palanca-visor", "orden-voz", "mundo-grande-sin-tirones", "subidas-rotas-seguidas", "colocar-una-vez", "reinicio-sitio"].every((c) => re.test(JSON.parse(q.pnj.find((f) => f.fichero === "pnj/qa-juez-ronda3.json")!.texto).dialogo.nodos[`prueba-${c}`].texto));
  assert.ok(ayuda(en, /step with help/) && ayuda(es, /paso con ayuda/), "the steps that need someone else say so");
});

test("the 2026-12-22 batch: three judges (windows and lists, VR fishing, headset hands and wrist), no key twice, each within 14 tests, the wait rule stays out until its world rule exists, AR and games untouched", () => {
  const POR_JUEZ = {
    "qa-pruebas-ventanas": ["cerrar-aspa", "tip-constructor-raton", "tip-constructor-teclado", "tip-sin-titulo", "tip-lista-raton", "tip-lista-teclado", "tip-borde", "tip-idioma", "tip-tactil", "restaurar-pregunta", "restaurar-confirma", "listas-catalogo", "contadores-mapa", "entradas"],
    "qa-pruebas-pesca-vr": ["vr-pesca-mango", "vr-pesca-lanzar", "vr-pesca-recoger", "vr-pesca-sedal", "vr-pesca-aflojar", "vr-pesca-escape", "vr-pesca-cambio", "vr-pesca-picada", "vr-pesca-bolsa", "vr-pesca-ritmo", "vr-pesca-apuntar", "vr-pesca-remar", "vr-pesca-reloj", "vr-relleno-luz"],
    "qa-pruebas-manos-vr": ["vr-ayuda-entrar", "vr-ayuda-apuntar", "vr-ayuda-remar", "vr-ayuda-saltar", "vr-ayuda-omitir", "vr-ayuda-muneca", "vr-ayuda-cambio", "vr-ayuda-mandos", "reloj-abrir", "reloj-menu-contraste", "reloj-suelo", "reloj-estados", "reloj-iconos", "reloj-dedo"],
  } as const;
  for (const [mision, claves] of Object.entries(POR_JUEZ)) {
    assert.deepEqual(pasosDeMision(mision), [...claves], `${mision}: the tests, in order`);
    assert.ok(pasosDeMision(mision).length <= 14, `${mision}: within one judge's 14 tests`);
    assert.ok(claves.every((c) => Buffer.byteLength(c) <= 25), `${mision}: keys within 25 bytes`);
  }
  assert.deepEqual(pasosDeMision("qa-pruebas-espera"), ["cable-espera", "script-cuenta", "boton-sin-dibujo"], "the wait rule now exists in the QA Range (test/cable-espera-qa.test.ts): its test is on the list with its own judge, beside the undrawn button");
  assert.equal(PENDIENTES_QA.some((p) => p.clave === "cable-espera"), false, "and it does not wait for anything");
  assert.equal(new Set(CLAVES_QA).size, CLAVES_QA.length, "no key twice");
  for (const k of ["vr-guia-entrar", "vr-pesca-coger", "vr-pesca-devolver", "vr-pesca-rotura", "reloj-agua", "reloj-menu-estados", "tip-igual-que-web"]) assert.equal(CLAVES_QA.includes(k), false, `${k} is a duplicate or merged: not on the list`);
  for (const k of ["ar-mesa-pesca", "pesca-ar", "mesa-ar-sesion", "dardos-lanzar"]) assert.ok(CLAVES_QA.includes(k), `${k} (AR / games) is still there`);
  assert.equal(pasosDeMision("qa-pruebas-juegos").length, 14, "the games judge is as it was");
  for (const idioma of ["en", "es"]) {
    const A = cargada(idioma);
    for (const j of ["qa-juez-ventanas", "qa-juez-pesca-vr", "qa-juez-manos-vr"]) {
      const p = A.pnjs.get(j)!;
      assert.ok(p.dialogo.entradas.length <= 16, `${j}: at most 16 dialogue entries`);
      assert.ok(Buffer.byteLength(p.descripcion ?? "") <= 140, `${j}: the description fits 140 bytes`);
    }
  }
  // the sentence the VR fishing test quotes is the one the rod says
  const sedal = JSON.parse(aventuraQA("en").pnj.find((f) => f.fichero === "pnj/qa-juez-pesca-vr.json")!.texto).dialogo.nodos["prueba-vr-pesca-sedal"].texto as string;
  assert.ok(sedal.includes(INSTRUCCION_EN.tensa.split(",")[0]), "the «Let go» line is the rod's own");
});

test("the music judge holds the cut-network load test, in plain words and with help marked", () => {
  assert.ok(CLAVES_QA.includes("carga-sin-red") && CLAVES_QA.filter((k) => k === "carga-sin-red").length === 1);
  const deJuez = (idioma: string) => { const A = cargada(idioma), j = A.pnjs.get("qa-juez-musica")!; return { A, j, claves: pasosDeMision("qa-pruebas-musica") }; };
  for (const idioma of ["en", "es"]) {
    const { A, j, claves } = deJuez(idioma);
    assert.equal(claves.length, 13, "the music judge now holds 13 tests");
    assert.ok(claves.includes("carga-sin-red"));
    assert.ok(j.dialogo.entradas.length <= 16, "a person holds at most 16 dialogue entries");
    assert.ok(Buffer.byteLength(j.descripcion ?? "") <= 140, "the description fits 140 bytes");
    assert.match(j.dialogo.nodos["prueba-carga-sin-red"].texto, /\?/, "it asks");
    assert.equal(A.misiones.get("qa-pruebas-musica")!.pasos.length, 13);
  }
  const texto = (q: ReturnType<typeof aventuraQA>) => JSON.parse(q.pnj.find((f) => f.fichero === "pnj/qa-juez-musica.json")!.texto).dialogo.nodos["prueba-carga-sin-red"].texto as string;
  assert.match(texto(aventuraQA("en")), /step with help/);
  assert.match(texto(aventuraQA("es")), /paso con ayuda/);
});

test("the first step guides a keyboard user to the cube and leaves visual checks to the tester", () => {
  assert.equal(CLAVES_QA.filter((k) => k === "primer-paso").length, 1);
  for (const idioma of ["es", "en"]) {
    const A = cargada(idioma), es = idioma === "es";
    const efectos = A.pnjs.get("qa-juez-efectos")!.dialogo;
    assert.ok(efectos.nodos["prueba-pantalla-viaje"], "the full effects judge keeps the loading screen check");
    const paso = A.misiones.get("qa-pruebas-musica")!.pasos.find((p) => p.id === "primer-paso");
    assert.ok(paso?.tipo === "habla_con" && paso.pnj === "qa-juez-musica");
    assert.match(paso.texto, es ? /suelte W.*avatar.*suelo.*cubo rojo/ : /release W.*avatar.*ground.*red cube/);
    assert.match(paso.texto, /\bE\b.*\bQ\b.*(Mecanismos|Mechanisms)/, "leave the shared cube at arrival before walking away");
    const dialogo = A.pnjs.get(paso.pnj)!.dialogo;
    assert.match(dialogo.nodos["prueba-primer-paso"].texto, es ? /sin saltos.*cartel/i : /without jumps.*sign/i);
    assert.match(dialogo.nodos.oferta.texto, es ? /El primer paso/ : /The first step/);
  }
});

test("the offline catalogue: only what is asked for is written, a world's own files are kept, and the server's reader then finds them", () => {
  const dir = mkdtempSync(join(tmpdir(), "qa-catalog-"));
  try {
    const own = `misiones/${MISIONES_QA[0]}.json`;
    mkdirSync(join(dir, "misiones"));
    writeFileSync(join(dir, own), "SUYA");
    assert.deepEqual(lectorAventura(dir)("pnj"), [], "nobody is there until the catalogue is written");
    const r = writeQaCatalog(dir, { lang: "en", center: { x: 0, z: 2 } });
    assert.deepEqual(r.kept, [own]);
    assert.equal(r.written.length, JUECES_QA.length * 2 - 1);
    assert.equal(readFileSync(join(dir, own), "utf8"), "SUYA", "a world's own file of that name wins");
    const read = lectorAventura(dir);
    assert.deepEqual(read("pnj").map((f) => f.fichero).sort(), JUECES_QA.map((j) => `pnj/${j}.json`).sort());
    assert.deepEqual(read("misiones").map((f) => f.fichero).sort(), MISIONES_QA.map((m) => `misiones/${m}.json`).sort());
    assert.deepEqual(read("cosas"), []);
    assert.equal(writeQaCatalog(dir).written.length, 0, "a second run writes nothing");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("the format: `qa` takes a known verdict and a test key, and a bad one says how to fix it", () => {
  const con = (qa: unknown) => leerPnj({ formato: "pnj@1", id: "j", nombre: "J", posicion: { x: 0, z: 0 }, dialogo: { entradas: [{ nodo: "a" }], nodos: { a: { texto: "¿Cómo ha ido?", opciones: [{ texto: "Pasa", qa }] } } } });
  const ok = con({ prueba: "escaleras", veredicto: "pasa" });
  assert.ok(ok.ok && ok.value.dialogo.nodos.a.opciones[0].qa?.prueba === "escaleras");
  const issues = (r: ReturnType<typeof con>) => (r.ok ? [] : r.issues.map((i) => `${i.path}: ${i.message}`));
  assert.ok(issues(con({ prueba: "escaleras", veredicto: "bien" })).some((s) => /opciones\[0\]\.qa\.veredicto: uno de: pasa, en_parte, no_pasa/.test(s)));
  assert.ok(issues(con({ prueba: "Escaleras!", veredicto: "pasa" })).some((s) => /opciones\[0\]\.qa\.prueba: un id/.test(s)));
  assert.ok(issues(con({ prueba: "x", veredicto: "pasa", otro: 1 })).some((s) => /otro/.test(s)));
  assert.ok(issues(con("pasa")).length > 0);
  const sin = leerPnj({ formato: "pnj@1", id: "j", nombre: "J", posicion: { x: 0, z: 0 }, dialogo: { entradas: [{ nodo: "a" }], nodos: { a: { texto: "Hola", opciones: [{ texto: "Adiós" }] } } } });
  assert.ok(sin.ok && !("qa" in sin.value.dialogo.nodos.a.opciones[0]), "absent stays absent");
});

// ---------- over the real plug: the answer reaches the page that chose it ----------
const sign = signer("una-clave-de-prueba-larga");
const keeper = (): GuestKeeper => { const k = { token: null as string | null, load: () => k.token, save: (t: string) => { k.token = t; } }; return k; };

test("over the plug: answering at the judge completes the step and tells only that page the verdict (the skip says nothing)", () => {
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: crearMisiones({ aventura: (() => { const q = aventuraQA("en", { x: 10, z: -4 }); return { misiones: q.misiones, pnj: q.pnj, cosas: [] }; })(), reloj: () => Date.parse("2026-12-07T10:00:00Z") }), log: () => {}, identitySign: sign });
  const cli = crearCliente(), otro = crearCliente();
  const t1 = inst.join(0), t2 = inst.join(1);
  const s1 = new ClientSession(t1, { features: cli.parts, identity: keeper(), view: { label() {}, bounce() {}, place() {}, tag() {}, marcador() {} } });
  new ClientSession(t2, { features: otro.parts, identity: keeper(), view: { label() {}, bounce() {}, place() {}, tag() {}, marcador() {} } });
  const pump = (n = 2) => { for (let i = 0; i < n; i++) { t1.flush(); t2.flush(); inst.tick(); t1.flush(); t2.flush(); } };
  pump(3);
  inst.sim.tf.cols.x[s1.entity] = fx(11); inst.sim.tf.cols.z[s1.entity] = fx(-4); // by the judge
  pump(12);
  const vistas: [string, string][] = [], ajenas: [string, string][] = [];
  cli.misiones.alPrueba((p, v) => vistas.push([p, v]));
  otro.misiones.alPrueba((p, v) => ajenas.push([p, v]));
  const habla = (opcion: number) => { cli.misiones.hablar(JUECES_QA[0]); pump(3); cli.misiones.elegir(opcion); pump(3); };
  habla(1); // «Start the QA tests»
  assert.equal(cli.misiones.libro().length, 1, "the adventure is accepted");
  cli.misiones.adios(); pump(2);
  habla(1); // andar: Passes
  habla(2); // correr: Partly
  habla(3); // salto: Fails
  habla(4); // doble-salto: Skip it
  assert.deepEqual(vistas, [["andar", "pasa"], ["correr", "en_parte"], ["salto", "no_pasa"]]);
  assert.deepEqual(ajenas, [], "nobody else hears of it");
  assert.equal(cli.misiones.libro()[0].paso, 4, "four steps done, the fifth is next");
});

// ---------- the session log ----------
const tmp = () => join(process.env.TMPDIR ?? "/tmp", `qa-aventura-${process.pid}-${Math.random().toString(36).slice(2)}`);

test("the session log keeps a `prueba` report only with the QA mark, a plain key and a known verdict, within its own budget", async () => {
  assert.deepEqual([...VEREDICTOS_PRUEBA], [...VEREDICTOS_QA], "the page's and the server's lists are the same");
  assert.ok("prueba" in SHAPES);
  const dir = tmp();
  const s = new Sesiones({ dir, now: () => Date.parse("2026-12-07T10:00:00Z") });
  s.abrir(1);
  assert.equal(s.informe(1, { k: "prueba", clave: "escaleras", veredicto: "pasa", qa: "movimiento" }), true);
  assert.equal(s.informe(1, { k: "prueba", clave: "escaleras", veredicto: "pasa" }), false, "no QA mark (a server not in QA mode drops it): not written");
  assert.equal(s.informe(1, { k: "prueba", clave: "escaleras", veredicto: "genial", qa: "x" }), false, "unknown verdict");
  assert.equal(s.informe(1, { k: "prueba", clave: "Esca leras", veredicto: "pasa", qa: "x" }), false, "not a plain key");
  assert.equal(s.informe(1, { k: "prueba", veredicto: "pasa", qa: "x" }), false, "no key");
  assert.equal(s.informe(1, { k: "prueba", clave: "escaleras", veredicto: "no_pasa", qa: "x", extra: "no" }), true, "the latest is another line; unknown keys are cut");
  for (let i = 0; i < MAX_PRUEBAS_PER_SESSION; i++) s.informe(1, { k: "prueba", clave: "andar", veredicto: "pasa", qa: "x" });
  assert.equal(s.informe(1, { k: "prueba", clave: "andar", veredicto: "pasa", qa: "x" }), false, "the budget is its own");
  assert.equal(s.informe(1, { k: "pulso", modo: "plano", cuadros: 600 }), true, "and it does not push out the pulses");
  await s.vaciar();
  const fichero = readdirSync(dir).find((f) => /^sesiones-.*\.jsonl$/.test(f))!;
  const lineas = readFileSync(join(dir, fichero), "utf8").trim().split("\n").map((l) => JSON.parse(l) as Record<string, unknown>);
  assert.deepEqual(lineas.slice(0, 2).map((l) => [l.k, l.clave, l.veredicto, l.qa, "extra" in l]), [["prueba", "escaleras", "pasa", "movimiento", false], ["prueba", "escaleras", "no_pasa", "x", false]]);
  assert.ok(lineas.every((l) => typeof l.sesion === "string" && typeof l.t === "string"));
});

// ---------- where a world stands its judges (qa-puestos.json) ----------
test("a world can stand each judge where it wants (qa-puestos.json): named judges move, the rest keep their default spot, a bad file is ignored with a log line", () => {
  const dir = mkdtempSync(join(tmpdir(), "qa-puestos-"));
  const logs: string[] = [];
  try {
    assert.deepEqual(leerPuestosQA(dir, (l) => logs.push(l)), {}, "no file: no spots");
    writeFileSync(join(dir, PUESTOS_FICHERO), JSON.stringify({ [JUECES_QA[0]]: { x: -33, z: -2, giro: 90 }, [JUECES_QA[1]]: { x: 5, z: 6 }, "qa-juez-nadie": { x: 1, z: 1 }, [JUECES_QA[2]]: { x: "uno", z: 2 } }));
    const p = leerPuestosQA(dir, (l) => logs.push(l));
    assert.deepEqual(p, { [JUECES_QA[0]]: { x: -33, z: -2, giro: 90 }, [JUECES_QA[1]]: { x: 5, z: 6 } });
    assert.ok(logs.some((l) => /qa-juez-nadie.*no es un juez/.test(l)), "an unknown judge says what the ids are");
    assert.ok(logs.some((l) => new RegExp(`${JUECES_QA[2]}.*necesita x y z`).test(l)), "a bad spot says how to fix it");
    const q = aventuraQA("en", { x: 10, z: -4 }, p), R = cargarAventura({ misiones: q.misiones, pnj: q.pnj, cosas: [] });
    assert.deepEqual(R.issues, []);
    const A = R.aventura;
    assert.deepEqual(A.pnjs.get(JUECES_QA[0])!.posicion, { x: -33, y: 0, z: -2 }, "moved: absolute, not relative to where people appear");
    assert.equal(A.pnjs.get(JUECES_QA[0])!.giro, 90);
    assert.deepEqual(A.pnjs.get(JUECES_QA[1])!.posicion, { x: 5, y: 0, z: 6 });
    assert.deepEqual(A.pnjs.get(JUECES_QA[3])!.posicion, { x: 10, y: 0, z: -7 }, "not named: the default offset from where people appear");
    const out = join(dir, "written");
    mkdirSync(out);
    writeFileSync(join(out, PUESTOS_FICHERO), readFileSync(join(dir, PUESTOS_FICHERO)));
    writeQaCatalog(out, { lang: "en", center: { x: 10, z: -4 } });
    assert.equal(JSON.parse(readFileSync(join(out, `pnj/${JUECES_QA[0]}.json`), "utf8")).posicion.x, -33, "the offline catalogue uses them");
    writeFileSync(join(dir, PUESTOS_FICHERO), "{ not json");
    logs.length = 0;
    assert.deepEqual(leerPuestosQA(dir, (l) => logs.push(l)), {});
    assert.ok(logs.some((l) => /JSON no válido/.test(l)));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("the QA Range template stands each judge at the end of its district's path, and every judge is named in its qa-puestos.json", () => {
  const dir = new URL("../plantillas/qa-range/aventura/", import.meta.url).pathname;
  const p = leerPuestosQA(dir);
  assert.deepEqual(Object.keys(p).sort(), [...JUECES_QA].sort(), "every judge has a spot");
  for (const j of JUECES_QA) assert.ok(Math.hypot(p[j].x, p[j].z) > 25, `${j} is out at its district, not in the arrival plaza`);
});

test("every judge of the QA Range template loads as a person: a heading past 180° (the template says 270 and 220) is wrapped into -180…180, the same direction", () => {
  const dir = new URL("../plantillas/qa-range/aventura/", import.meta.url).pathname;
  const p = leerPuestosQA(dir);
  assert.ok(Object.values(p).some((e) => (e.giro ?? 0) > 180), "the template still says «270»: the reader keeps what the file says, the adventure wraps it");
  const q = aventuraQA("en", { x: 0, z: 2 }, p), R = cargarAventura({ misiones: q.misiones, pnj: q.pnj, cosas: [] });
  assert.deepEqual(R.issues, [], "the template's own spots pass the pnj@1 format (a judge refused at load would take its adventure with it)");
  for (const j of JUECES_QA) assert.ok(R.aventura.pnjs.has(j), `${j} is loaded`);
  for (const m of MISIONES_QA) assert.ok(R.aventura.misiones.has(m), `${m} is loaded`);
  assert.equal(R.aventura.pnjs.get("qa-juez-pantallas")!.giro, -90, "270° is -90°");
  assert.equal(R.aventura.pnjs.get("qa-juez-musica")!.giro, -140, "220° is -140°");
  assert.deepEqual([0, 90, 180, -180, 270, 220, -270, 360, -450, 725].map(giroDePnj), [0, 90, 180, 180, -90, -140, 90, 0, -90, 5]);
});

test("the voice judge holds the world pieces that need a file edited: in plain words, with help marked, within 160 bytes and 14 tests", () => {
  const CLAVES = ["fauna-sola", "avatar-por-defecto"];
  const claves = pasosDeMision("qa-pruebas-voz");
  assert.ok(claves.length <= 14);
  for (const [idioma, ayuda] of [["en", /step with help/], ["es", /paso con ayuda/]] as const) {
    const j = cargada(idioma).pnjs.get("qa-juez-voz")!;
    assert.ok(j.dialogo.entradas.length <= 16, "a person holds at most 16 dialogue entries");
    for (const clave of CLAVES) {
      assert.ok(claves.includes(clave), clave);
      assert.match(j.dialogo.nodos[`prueba-${clave}`].texto, ayuda);
      assert.match(j.dialogo.nodos[`prueba-${clave}`].texto, /\?/);
    }
  }
});

test("the appearing test: one person finishes it by reloading, in both languages, without touching the range's arrival point", () => {
  assert.ok(pasosDeMision("qa-pruebas-voz").includes("aparecer-suelo"));
  for (const [idioma, recarga, suelo] of [["en", /reload the page three times/, /plaza floor/], ["es", /recarga la página tres veces/, /suelo de la plaza/]] as const) {
    const texto = cargada(idioma).pnjs.get("qa-juez-voz")!.dialogo.nodos["prueba-aparecer-suelo"].texto;
    assert.match(texto, recarga);
    assert.match(texto, suelo);
  }
  const entorno = JSON.parse(readFileSync("plantillas/qa-range/entorno/entorno.json", "utf8")) as { aparicion: unknown };
  assert.deepEqual(entorno.aparicion, { x: 0, z: 2, radio: 1, giro: 0 });
});
