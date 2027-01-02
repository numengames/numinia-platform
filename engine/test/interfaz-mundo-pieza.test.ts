// floating screens, layer 2 (story B1): the world's owner fixes where the screens sit for everybody; entorno/interfaz.json.
// Headless: a real instance + real pages + the real file reader and writer (packages/server/src/mundo.ts) on a temp dir, and one test through a
// real server with /dueño. The server checks `mandar`, validates with leerInterfaz (the failure comes back with its path), writes atomically and
// tells every page; a restart reads the file back, tolerantly.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { ESQUEMA_INTERFAZ, interfazVacia, leerInterfazTolerante } from "../packages/feature/src/sitios.ts";
import { AVISOS_EN } from "../packages/feature/src/avisos-en.ts";
import type { InterfazMundo } from "../packages/feature/src/sitios.ts";
import { escribirMundo, leerMundo } from "../packages/server/src/mundo.ts";
import { crearInterfazMundo, NO_PUEDE, serializar } from "../features/interfaz-mundo/server.ts";
import { crearCliente } from "../features/interfaz-mundo/client.ts";
import { MAX_BYTES, interfazMundo, partir, unir } from "../features/interfaz-mundo/feature.ts";
import { keeper, sleep } from "./util/base.ts";
import { carpeta as carpetaTemporal } from "./util/tmp.ts";

const CAPA: InterfazMundo = { marcos: { "hud.misiones": [40, -20] }, ocultos: ["hud.reloj"], paneles: { gente: { fx: 0.9, fy: 0.1 }, frases: { fx: 0.5, fy: 0.5 } }, vr: { menu: { dist: 1.2, alto: 1.4, giro: -0.3 } } };
const carpeta = (contenido?: unknown) => {
  const dir = carpetaTemporal("interfaz-mundo-");
  if (contenido !== undefined) writeFileSync(join(dir, "interfaz.json"), typeof contenido === "string" ? contenido : JSON.stringify(contenido));
  return dir;
};
const leer = (dir: string) => JSON.parse(readFileSync(join(dir, "interfaz.json"), "utf8"));

/** A world as the composition root wires it: the piece with the folder's reader and writer (none = no folder), `n` pages, `puede(e)` = may this entity «mandar». */
function mundo(dir: string | null, n: number, puede: (e: number) => boolean = () => true, io?: { leer?: (f: string) => unknown; escribir?: (f: string, d: unknown) => void }) {
  const log: string[] = [];
  const parte = crearInterfazMundo(dir ? { leer: leerMundo(dir, (l) => log.push(l)), escribir: escribirMundo(dir, (l) => log.push(l)), ...io } : undefined);
  const inst = new Instance({ seed: 3, capacity: 8, k: 50, snapshotEvery: 2, features: [parte], log: (l) => log.push(l), aparicion: { x: 0, z: 0, radio: 1 }, puede: (_w, accion, e) => accion === "mandar" && puede(e) });
  const pages = Array.from({ length: n }, (_, i) => {
    const t = inst.join(i), c = crearCliente();
    const s = new ClientSession(t, { features: [c.part], view: { label() {}, bounce() {} }, avisosEn: AVISOS_EN }); // as the page does
    return { t, s, f: c.fuente };
  });
  const pump = (ticks = 4) => { for (let i = 0; i < ticks; i++) { for (const p of pages) p.t.flush(); inst.tick(); for (const p of pages) p.t.flush(); } };
  pump();
  return { inst, pages, pump, log };
}
const eventos = (s: ClientSession, ev: string) => s.features.log.filter((l) => l.feature === "interfaz-mundo" && l.event === ev);
/** Sends text as the page's `fijar` would, WITHOUT the page's own check (so the server's check is what answers). */
const mandarCrudo = (s: ClientSession, texto: string) => s.features.send("interfaz-mundo", "fijar", partir(texto) ?? {});

test("the declaration meets the plug's rules; a layer cuts into pieces and joins back", () => {
  assert.deepEqual(interfazMundo.issues, []);
  const t = serializar(CAPA);
  assert.deepEqual(JSON.parse(t), { marcos: CAPA.marcos, ocultos: CAPA.ocultos, paneles: CAPA.paneles, vr: CAPA.vr });
  assert.equal(unir(partir(t)!), t);
  assert.equal(partir("x".repeat(MAX_BYTES + 1)), null);
  assert.equal(unir(partir("x".repeat(MAX_BYTES))!).length, MAX_BYTES);
  assert.equal(serializar(interfazVacia()), "");
});

test("a guest (no «mandar») is refused: no file appears and every page stays as it was", () => {
  const dir = carpeta();
  const { pages: [a, b], pump } = mundo(dir, 2, () => false);
  assert.equal(a.f.puede(), false);
  assert.deepEqual(a.f.actual(), {});
  assert.ok(a.f.guardar(CAPA).ok, "the page only checks the message's shape");
  pump();
  assert.equal(eventos(a.s, "rechazado").at(-1)?.msg.motivo, NO_PUEDE);
  assert.deepEqual(readdirSync(dir), [], "nothing written, nothing left behind");
  assert.deepEqual(b.f.actual(), {});
});

test("who rules fixes the layer: the file is written (with schema, atomically), every page gets it at once, a listener is told", () => {
  const dir = carpeta();
  const { pages: [a, b], pump } = mundo(dir, 2);
  assert.equal(a.f.puede(), true);
  let avisos = 0; b.f.alCambiar(() => { avisos++; });
  assert.ok(a.f.guardar(CAPA).ok); pump();
  assert.deepEqual(leer(dir), { schema: ESQUEMA_INTERFAZ, ...CAPA });
  assert.deepEqual(readdirSync(dir), ["interfaz.json"], "no temporary file left behind");
  for (const p of [a, b]) assert.deepEqual(leerInterfazTolerante(p.f.actual()), CAPA);
  assert.equal(avisos, 1);
  assert.equal(eventos(b.s, "cambiado").at(-1)?.msg.entradas, 5);
  assert.ok(b.s.features.announcements.some((x) => /Los sitios de las pantallas del mundo cambiaron \(5 fijados\)/.test(x.text) && x.en === "The world's screen spots changed (5 fixed)"), "announced to everybody, in Spanish with its English");
});

test("the server's check answers with the failing path; the file and the pages stay as they were", () => {
  const dir = carpeta();
  const { pages: [a, b], pump } = mundo(dir, 2);
  a.f.guardar(CAPA); pump();
  const antes = readFileSync(join(dir, "interfaz.json"), "utf8");
  const rechazado = (texto: string, re: RegExp) => { mandarCrudo(a.s, texto); pump(25); assert.match(String(eventos(a.s, "rechazado").at(-1)?.msg.motivo), re); assert.equal(readFileSync(join(dir, "interfaz.json"), "utf8"), antes); };
  rechazado('{"paneles":{"gente":{"fx":2,"fy":0.1}}}', /paneles\.gente: expected \{"fx"/);
  rechazado('{"vr":{"menu":{"dist":9,"alto":1,"giro":0}}}', /vr\.menu/);
  rechazado('{"marcos":{"Mal Id":[1,2]}}', /marcos\.Mal Id/);
  rechazado('{"marcos":{"a":[1]},"ocultos":[3]}', /marcos\.a.*ocultos\.0|ocultos\.0.*marcos\.a|marcos\.a/);
  rechazado('{"schema":"otra/cosa@1"}', /schema/);
  rechazado("{ no es json", /not valid JSON/);
  rechazado("[]", /expected an object/);
  assert.deepEqual(leerInterfazTolerante(b.f.actual()), CAPA, "the page still has the last good layer");
  // the page's own check says why at once and sends nothing
  const r = a.f.guardar({ ...CAPA, paneles: { gente: { fx: 3, fy: 0 } } });
  assert.equal(r.ok, false); assert.match((r as { why: string }).why, /paneles\.gente/);
});

test("«Remove the world's layer»: an empty layer writes the file without entries and the pages say nothing again", () => {
  const dir = carpeta();
  const { pages: [a, b], pump } = mundo(dir, 2);
  a.f.guardar(CAPA); pump();
  assert.ok(a.f.guardar(interfazVacia()).ok); pump();
  assert.deepEqual(leer(dir), { schema: ESQUEMA_INTERFAZ, marcos: {}, ocultos: [], paneles: {}, vr: {} });
  for (const p of [a, b]) assert.deepEqual(p.f.actual(), {});
});

test("a restart reads the file back; a page that arrives later gets the layer", () => {
  const dir = carpeta();
  const m1 = mundo(dir, 1); m1.pages[0].f.guardar(CAPA); m1.pump();
  const m2 = mundo(dir, 1);
  assert.deepEqual(leerInterfazTolerante(m2.pages[0].f.actual()), CAPA);
  assert.deepEqual(m2.log.filter((l) => l.includes("interfaz.json")), []);
});

test("a file with a wrong entry still starts: the entry is dropped and logged with its path, the rest stays", () => {
  const dir = carpeta({ schema: ESQUEMA_INTERFAZ, paneles: { gente: { fx: 0.2, fy: 0.3 }, frases: { fx: 7, fy: 0 } }, ocultos: ["hud.reloj", 5], vr: "no" });
  const { pages: [a], log } = mundo(dir, 1);
  assert.deepEqual(leerInterfazTolerante(a.f.actual()), { marcos: {}, ocultos: ["hud.reloj"], paneles: { gente: { fx: 0.2, fy: 0.3 } }, vr: {} });
  const l = log.join("\n");
  assert.match(l, /interfaz\.json: paneles\.frases/); assert.match(l, /interfaz\.json: ocultos\.1/); assert.match(l, /interfaz\.json: vr:/);
  // a broken file (not JSON) is the reader's business: logged there, the layer starts empty
  const roto = carpeta("{ no es json");
  const m = mundo(roto, 1);
  assert.deepEqual(m.pages[0].f.actual(), {}); assert.match(m.log.join("\n"), /no es JSON válido/);
});

test("a layer over the wire's size is not used and says so; one just under it travels whole", () => {
  const grande: InterfazMundo = interfazVacia();
  for (let i = 0; i < 64; i++) { grande.marcos[`marco-largo-${i}`] = [-1234, 1234]; grande.paneles[`panel-largo-${i}`] = { fx: 0.123, fy: 0.456 }; grande.vr[`vr-largo-${i}`] = { dist: 1.2345, alto: 1.2345, giro: -1.2345 }; }
  assert.ok(serializar(grande).length > MAX_BYTES, "this one cannot travel");
  const dir = carpeta({ schema: ESQUEMA_INTERFAZ, ...grande });
  const m = mundo(dir, 1);
  assert.deepEqual(m.pages[0].f.actual(), {}); assert.match(m.log.join("\n"), /over 1000 bytes/);
  const r = m.pages[0].f.guardar(grande); assert.equal(r.ok, false); assert.match((r as { why: string }).why, /1000/);
  const justo: InterfazMundo = interfazVacia();
  for (let i = 0; i < 8; i++) justo.vr[`pantalla-numero-${i}`] = { dist: 1.2345, alto: 1.2345, giro: -1.2345 };
  for (let i = 0; i < 6; i++) justo.paneles[`pantalla-numero-${i}`] = { fx: 0.123, fy: 0.456 };
  const n = serializar(justo).length; assert.ok(n > 700 && n <= MAX_BYTES, `size ${n}`);
  assert.ok(m.pages[0].f.guardar(justo).ok); m.pump();
  assert.deepEqual(leerInterfazTolerante(m.pages[0].f.actual()), justo);
  assert.deepEqual(leerInterfazTolerante(leer(dir)), justo);
});

test("a file that cannot be written: refused with a reason, the state does not change", () => {
  const dir = carpeta();
  const { pages: [a], pump, log } = mundo(dir, 1, () => true, { escribir: () => { throw Object.assign(new Error("disco lleno"), { code: "ENOSPC" }); } });
  a.f.guardar(CAPA); pump();
  assert.match(String(eventos(a.s, "rechazado").at(-1)?.msg.motivo), /could not be written \(ENOSPC.*nothing changed/);
  assert.deepEqual(a.f.actual(), {});
  assert.match(log.join("\n"), /no pude escribir interfaz\.json.*disco lleno/);
});

test("without a world folder the layer lasts until restart (guardado: false), still for every page", () => {
  const { pages: [a, b], pump } = mundo(null, 2);
  assert.ok(a.f.guardar(CAPA).ok); pump();
  assert.deepEqual(leerInterfazTolerante(b.f.actual()), CAPA);
  assert.equal(a.s.features.stateOf("interfaz-mundo").get("interfaz")?.guardado, false);
});

test("the accessible path: the verb is spoken, every event announces or is silent, the layer is in the catalogue", () => {
  assert.equal(interfazMundo.intents!.fijar.spoken, "fijar las pantallas del mundo");
  assert.equal(interfazMundo.events!.permiso.announce, "silent");
  assert.ok(typeof interfazMundo.events!.cambiado.announce === "object" && typeof interfazMundo.events!.rechazado.announce === "object");
});

// ---- through a real server: real sockets, /dueño for the right to rule, the piece as the composition root (`conMundo`) wires it ----
import { webSocketClient } from "../packages/net/src/index.ts";
import { startServer } from "../packages/server/src/server.ts";
import partes from "../features/servidor.ts";
import { conMundo } from "../features/mundo.ts";
import { crearCliente as crearChat } from "../features/chat/client.ts";

const ADMIN = "codigo-de-administracion-largo";
const espera = async (f: () => boolean) => { const t0 = performance.now(); while (!f() && performance.now() - t0 < 6000) await sleep(20); return f(); };

test("through a real server: a guest cannot, the owner can; B sees it at once; a restart on the same folder reads it back", async () => {
  const dir = carpeta();
  const arrancar = async () => startServer({ port: 0, host: "127.0.0.1", statsMs: 60_000, log: () => {}, secret: "una-clave-de-prueba-larga", admin: ADMIN, features: conMundo(partes, leerMundo(dir, () => {}), () => {}, escribirMundo(dir, () => {})), motor: { build: "dev", commit: "0".repeat(40), imagen: "" } });
  const abiertos: { t: { close(): void } }[] = [];
  const pagina = async (srv: Awaited<ReturnType<typeof arrancar>>) => {
    const t = webSocketClient(`ws://127.0.0.1:${srv.port}/ws`), f = crearCliente(), chat = crearChat();
    const s = new ClientSession(t, { identity: keeper(), features: [f.part, chat.part], view: { label() {}, bounce() {} } });
    await t.opened; assert.ok(await espera(() => s.who !== null && f.fuente.actual() !== undefined), "identified and told the layer");
    abiertos.push({ t });
    return { t, s, f: f.fuente, chat: chat.chat };
  };
  const casi: InterfazMundo = interfazVacia();
  for (let i = 0; i < 8; i++) casi.vr[`pantalla-numero-${i}`] = { dist: 1.2345, alto: 1.2345, giro: -1.2345 };
  for (let i = 0; i < 6; i++) casi.paneles[`pantalla-numero-${i}`] = { fx: 0.123, fy: 0.456 };
  const srv = await arrancar();
  try {
    const a = await pagina(srv), b = await pagina(srv);
    assert.equal(a.f.puede(), false);
    a.f.guardar(CAPA); await sleep(400);
    assert.equal(existsSync(join(dir, "interfaz.json")), false, "refused: nothing written");
    assert.deepEqual(a.chat.decir(`/dueño ${ADMIN}`), { ok: true });
    assert.ok(await espera(() => a.f.puede()), "the owner is told it may");
    assert.ok(a.f.guardar(CAPA).ok);
    assert.ok(await espera(() => JSON.stringify(leerInterfazTolerante(b.f.actual())) === JSON.stringify(CAPA)), "B sees the layer");
    assert.deepEqual(leer(dir), { schema: ESQUEMA_INTERFAZ, ...CAPA });
    // a layer at the wire's size still passes the server's 1024-byte frame cap (the whole message, not only the text)
    const largo = serializar(casi).length; assert.ok(largo > 800 && largo <= MAX_BYTES, `size ${largo}`);
    assert.ok(a.f.guardar(casi).ok);
    assert.ok(await espera(() => JSON.stringify(leerInterfazTolerante(b.f.actual())) === JSON.stringify(casi)), "B sees the big layer: the frame was not refused");
  } finally { for (const p of abiertos) p.t.close(); await srv.close(); }
  const srv2 = await arrancar();
  try {
    const c = await pagina(srv2);
    assert.deepEqual(leerInterfazTolerante(c.f.actual()), casi, "after a restart the new page gets the last saved layer");
  } finally { for (const p of abiertos) p.t.close(); await srv2.close(); }
});
