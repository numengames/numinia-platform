// H1 (sleeping worlds): one person's connection is closed after MOTOR_INACTIVO_MIN minutes (default 30) without REAL activity.
// A personal notice goes out one minute before and any real activity cancels it; the close is explicit (never reconnects by itself)
// and explains itself. Heartbeats, neutral inputs and automatic traffic never count. Fake clock for the logic, real sockets for the door.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { cierreSinVuelta } from "../packages/client/src/reconexion.ts";
import { CIERRE_INACTIVO, MSG, decodeInactivo, decodeLatido, encodeInactivo, encodeInput, encodeLatido, loopbackPair } from "../packages/net/src/index.ts";
import { BTN_JUMP, BTN_RUN } from "../packages/sim/src/index.ts";
import { AVISO_INACTIVO_MS, INACTIVO_MIN_DEFECTO, crearVigiaInactividad, limiteInactivoMs } from "../packages/server/src/inactividad.ts";
import { crearDetector, escucharActividad, hayEntradaDeMando, textoAviso, textoCierre } from "../apps/plaza/inactividad.ts";
import { WebSocket } from "ws";
import { startServer } from "../packages/server/src/server.ts";
import { codigo } from "./util/fuente.ts";

const MIN = 60_000;

// ---- wire ----
test("wire: INACTIVO is 3 bytes (seconds left, or «cancelled»), the close has its own code and never reconnects; LATIDO carries «real activity» in an optional third byte", () => {
  assert.equal(MSG.INACTIVO, 20);
  assert.equal(CIERRE_INACTIVO, 4009);
  assert.deepEqual([...encodeInactivo(60)], [MSG.INACTIVO, 0, 60]);
  assert.deepEqual(decodeInactivo(encodeInactivo(60)), { segundos: 60 });
  assert.deepEqual(decodeInactivo(encodeInactivo(null)), { cancelado: true });
  assert.equal(decodeInactivo(new Uint8Array([MSG.INACTIVO, 1])), null);
  assert.equal(decodeInactivo(new Uint8Array([MSG.PING, 0, 5])), null);
  assert.deepEqual([...encodeLatido()], [MSG.LATIDO, 0], "no activity: the heartbeat is the two bytes it always was");
  assert.deepEqual([...encodeLatido(false, true)], [MSG.LATIDO, 0, 1]);
  assert.deepEqual(decodeLatido(encodeLatido(true, true)), { oculta: true, activo: true });
  assert.deepEqual(decodeLatido(encodeLatido(true)), { oculta: true });
  assert.equal(cierreSinVuelta(CIERRE_INACTIVO), true, "the page does not take the place back by itself");
});

// ---- server settings ----
test("MOTOR_INACTIVO_MIN: default 30 minutes, 0 turns it off, fractions allowed, nonsense falls back to the default", () => {
  assert.equal(INACTIVO_MIN_DEFECTO, 30);
  assert.equal(limiteInactivoMs(undefined), 30 * MIN);
  assert.equal(limiteInactivoMs(""), 30 * MIN);
  assert.equal(limiteInactivoMs("45"), 45 * MIN);
  assert.equal(limiteInactivoMs("0.5"), 30_000);
  assert.equal(limiteInactivoMs("0"), 0);
  assert.equal(limiteInactivoMs("-3"), 30 * MIN);
  assert.equal(limiteInactivoMs("mucho"), 30 * MIN);
  assert.equal(limiteInactivoMs(5), 5 * MIN);
  assert.equal(AVISO_INACTIVO_MS, MIN, "the personal notice comes one minute before");
});

// ---- the clock (pure) ----
test("vigía: warns one minute before, closes at the limit, each once; activity cancels the notice and starts the clock over", () => {
  const v = crearVigiaInactividad({ limiteMs: 30 * MIN });
  const ultima = 1000;
  assert.deepEqual(v.barrer(ultima + 29 * MIN - 1, [{ entity: 7, ultima }]), { avisar: [], cancelar: [], cerrar: [] });
  const a = v.barrer(ultima + 29 * MIN, [{ entity: 7, ultima }]);
  assert.deepEqual(a, { avisar: [{ entity: 7, segundos: 60 }], cancelar: [], cerrar: [] });
  assert.deepEqual(v.barrer(ultima + 29 * MIN + 1000, [{ entity: 7, ultima }]), { avisar: [], cancelar: [], cerrar: [] }, "told once");
  const c = v.barrer(ultima + 29 * MIN + 2000, [{ entity: 7, ultima: ultima + 29 * MIN + 1500 }]);
  assert.deepEqual(c, { avisar: [], cancelar: [7], cerrar: [] }, "real activity cancels");
  const u2 = ultima + 29 * MIN + 1500;
  assert.deepEqual(v.barrer(u2 + 30 * MIN - 1, [{ entity: 7, ultima: u2 }]).cerrar, [], "a new full period");
  const f = v.barrer(u2 + 30 * MIN, [{ entity: 7, ultima: u2 }]);
  assert.deepEqual(f.cerrar, [7]);
  assert.deepEqual(v.barrer(u2 + 30 * MIN + 250, [{ entity: 7, ultima: u2 }]).cerrar, [], "closed once while its close is in flight");
});

test("vigía: a person that jumps straight past the warning (a stalled server) is still closed, with no useless notice; a reused entity number is judged fresh", () => {
  const v = crearVigiaInactividad({ limiteMs: 10 * MIN });
  assert.deepEqual(v.barrer(10 * MIN, [{ entity: 1, ultima: 0 }]), { avisar: [], cancelar: [], cerrar: [1] });
  assert.deepEqual(v.barrer(10 * MIN + 500, []), { avisar: [], cancelar: [], cerrar: [] }, "gone: forgotten");
  assert.deepEqual(v.barrer(10 * MIN + 1000, [{ entity: 1, ultima: 10 * MIN + 900 }]), { avisar: [], cancelar: [], cerrar: [] }, "same number, a new person");
});

test("vigía: tiny limits (tests) warn halfway, never before the person arrived", () => {
  const v = crearVigiaInactividad({ limiteMs: 2000 });
  assert.deepEqual(v.barrer(900, [{ entity: 1, ultima: 0 }]).avisar, []);
  assert.deepEqual(v.barrer(1000, [{ entity: 1, ultima: 0 }]).avisar, [{ entity: 1, segundos: 1 }]);
  assert.deepEqual(v.barrer(2000, [{ entity: 1, ultima: 0 }]).cerrar, [1]);
});

// ---- what counts (instance, fake clock) ----
function mundo(n: number) {
  const reloj = { ms: 1000 };
  const inst = new Instance({ seed: 3, capacity: 8, k: 8, snapshotEvery: 2, reloj: () => reloj.ms });
  const gente = Array.from({ length: n }, () => {
    const [s, c] = loopbackPair(); inst.connect(s); const p = new ClientSession(c); c.flush();
    return { p, c, s, e: p.entity, oir: () => s.flush(), ultima: () => inst.actividadPersonas().find((x) => x.entity === p.entity)?.ultima };
  });
  return { inst, reloj, gente };
}

test("instance: arrival starts the clock even before a first heartbeat", () => {
  const W = mundo(2), [pagina, mudo] = W.gente;
  pagina.p.latido(false); pagina.oir();
  assert.deepEqual(W.inst.actividadPersonas().map((x) => x.entity), [pagina.e, mudo.e]);
  assert.equal(pagina.ultima(), 1000);

});

test("instance: heartbeats, pings, neutral inputs and a held run key are NOT activity; a step, a jump or a page that says «activity» is", () => {
  const W = mundo(1), [a] = W.gente;
  a.p.latido(false); a.oir();
  const t0 = a.ultima()!;
  W.reloj.ms += 5000; a.p.latido(false); a.p.ping(); a.p.tick(0, 0, 0); a.p.tick(0, 0, BTN_RUN); a.oir();
  assert.equal(a.ultima(), t0, "automatic traffic and neutral inputs change nothing");
  W.reloj.ms += 5000; a.p.tick(0, 0, BTN_JUMP); a.oir();
  assert.equal(a.ultima(), t0 + 10_000, "a jump is a person");
  W.reloj.ms += 5000; a.p.tick(10, 0, 0); a.oir();
  assert.equal(a.ultima(), t0 + 15_000, "a step is a person");
  W.reloj.ms += 5000; a.p.latido(false, true); a.oir();
  assert.equal(a.ultima(), t0 + 20_000, "the page saw a key, a click, a touch or a controller press");
  W.reloj.ms += 5000; a.c.send(encodeInput(9, 0, 0, 0), false); a.c.send(encodeLatido(true), true); a.oir();
  assert.equal(a.ultima(), t0 + 20_000, "a hidden tab's heartbeat is no activity either");
});

test("instance: the notice and the cancel reach only that person, and the page hears them", () => {
  const W = mundo(2), [a, b] = W.gente;
  const oidos: Array<number | null> = []; a.p.onInactivo = (s) => oidos.push(s);
  const otros: Array<number | null> = []; b.p.onInactivo = (s) => otros.push(s);
  W.inst.avisarInactividad(a.e, 60); a.c.flush(); b.c.flush();
  W.inst.avisarInactividad(a.e, null); a.c.flush(); b.c.flush();
  assert.deepEqual(oidos, [60, null]);
  assert.deepEqual(otros, []);
});

// ---- the page ----
test("page: keyboard, pointer, wheel and touch are activity; a mouse that does not really move is not; the detector says it once per beat", () => {
  const d = crearDetector();
  assert.equal(d.tomar(), false);
  const objetivo = new EventTarget(); escucharActividad(objetivo, d);
  const ev = (tipo: string, extra: Record<string, unknown> = {}) => objetivo.dispatchEvent(Object.assign(new Event(tipo), extra));
  ev("pointermove", { clientX: 100, clientY: 100, pointerType: "mouse" });
  assert.equal(d.tomar(), true, "the first move after nothing is a move");
  ev("pointermove", { clientX: 101, clientY: 100, pointerType: "mouse" });
  assert.equal(d.tomar(), false, "one pixel of jitter is not a person");
  ev("pointermove", { clientX: 140, clientY: 100, pointerType: "mouse" });
  assert.equal(d.tomar(), true);
  assert.equal(d.tomar(), false, "taken: starts over");
  for (const t of ["keydown", "pointerdown", "wheel", "touchstart", "touchmove"]) { ev(t); assert.equal(d.tomar(), true, t); }
  ev("visibilitychange"); ev("keyup"); assert.equal(d.tomar(), false, "other events are not activity");
});

test("page: a controller (XR or gamepad) counts when a button is held or a stick is pushed, not when it rests or drifts a little", () => {
  const reposo = { axes: [0.02, -0.05, 0, 0], buttons: [{ pressed: false }, { pressed: false }] };
  assert.equal(hayEntradaDeMando([reposo, null]), false);
  assert.equal(hayEntradaDeMando([{ ...reposo, buttons: [{ pressed: true }] }]), true, "trigger / squeeze / a face button");
  assert.equal(hayEntradaDeMando([{ ...reposo, axes: [0, 0, 0.8, 0] }]), true, "thumbstick");
  assert.equal(hayEntradaDeMando([]), false);
});

test("page: the notice is readable in both languages with a number a person can follow, and the close says why and how to come back", () => {
  const en = textoAviso(60, "en"), es = textoAviso(60, "es");
  assert.match(en, /60 seconds/); assert.match(en, /press any key|move/i);
  assert.match(es, /60 segundos/); assert.match(es, /pulsa|mueve/i);
  assert.match(textoAviso(1, "en"), /1 second\b/); assert.match(textoAviso(1, "es"), /1 segundo\b/);
  const c = textoCierre("inactivo 30", "en"), cs = textoCierre("inactivo 30", "es");
  assert.match(c, /30 minutes/); assert.match(c, /reload/i);
  assert.match(cs, /30 minutos/); assert.match(cs, /vuelve a cargar/i);
  assert.match(textoCierre("inactivo 0.5", "en"), /30 seconds/, "fractions (tests) read as seconds");
  assert.match(textoCierre("", "es"), /inactividad/i, "a reason we cannot read still explains itself");
});

// ---- the door (real sockets) ----
const MOTOR = { build: "dev", commit: "0".repeat(40), imagen: "" };
const abre = (port: number) => new Promise<WebSocket>((ok, ko) => { const ws = presentado(new WebSocket(`ws://127.0.0.1:${port}/ws`)); ws.on("open", () => ok(ws)); ws.on("error", ko); });
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
function vigilar(ws: WebSocket) {
  const o = { avisos: [] as Array<{ t: number; s: number | null }>, cierre: null as null | { t: number; code: number; reason: string }, t0: performance.now() };
  ws.on("message", (d, bin) => { if (!bin) return; const b = new Uint8Array(d as Buffer); if (b[0] === MSG.INACTIVO) { const m = decodeInactivo(b); o.avisos.push({ t: performance.now() - o.t0, s: m && "segundos" in m ? m.segundos : null }); } });
  ws.on("close", (code, reason) => { o.cierre = { t: performance.now() - o.t0, code, reason: reason.toString() }; });
  return o;
}

test("door (real sockets): idle and silent connections time out, a moving visitor stays", async () => {
  const srv = await startServer({ port: 0, host: "127.0.0.1", log: () => {}, statsMs: 60_000, inactivoMin: 0.05, motor: MOTOR }); // 3 s
  const [dormido, activo, bot] = [await abre(srv.port), await abre(srv.port), await abre(srv.port)];
  const d = vigilar(dormido), a = vigilar(activo), b = vigilar(bot);
  let seq = 0;
  const latir = setInterval(() => { dormido.send(encodeLatido()); activo.send(encodeLatido()); dormido.send(encodeInput(++seq & 0xffff, 0, 0, 0)); }, 200);
  const paso = setInterval(() => activo.send(encodeInput(++seq & 0xffff, 40, 0, 0)), 500);
  try {
    await espera(5000);
    assert.ok(d.cierre, "the idle page was closed");
    assert.equal(d.cierre!.code, CIERRE_INACTIVO);
    assert.match(d.cierre!.reason, /^idle 0\.05$/);
    assert.ok(d.cierre!.t >= 2800 && d.cierre!.t < 4800, `closed at the limit (${Math.round(d.cierre!.t)} ms)`);
    assert.equal(d.avisos.length, 1, "warned once");
    assert.ok(d.avisos[0].s !== null && d.avisos[0].s >= 1 && d.avisos[0].s <= 2, `seconds left (${d.avisos[0].s})`);
    assert.ok(d.avisos[0].t < d.cierre!.t - 800, "the notice comes well before the close");
    assert.equal(a.cierre, null, "walking is a person");
    assert.deepEqual(a.avisos, []);
    assert.equal(b.cierre?.code, CIERRE_INACTIVO, "an open socket alone cannot keep a world alive");
    assert.equal(srv.metrics().conectados, 1);
  } finally { clearInterval(latir); clearInterval(paso); for (const ws of [dormido, activo, bot]) ws.close(); await srv.close(); }
});

test("door (real sockets): activity after the notice cancels it and the person stays; MOTOR_INACTIVO_MIN=0 never closes anybody", async () => {
  const srv = await startServer({ port: 0, host: "127.0.0.1", log: () => {}, statsMs: 60_000, inactivoMin: 0.05, motor: MOTOR });
  const ws = await abre(srv.port), w = vigilar(ws);
  const latir = setInterval(() => ws.send(encodeLatido()), 200);
  try {
    await espera(2300); // past the notice (1.5 s), before the limit (3 s)
    assert.equal(w.avisos.length, 1); assert.equal(w.cierre, null);
    ws.send(encodeLatido(false, true)); // a key, a click, a controller press
    await espera(1000);
    assert.deepEqual(w.avisos.map((x) => x.s !== null), [true, false], "the notice, then its cancel");
    assert.equal(w.cierre, null, "past the ORIGINAL limit and still here: the clock started over");
  } finally { clearInterval(latir); ws.close(); await srv.close(); }
  const off = await startServer({ port: 0, host: "127.0.0.1", log: () => {}, statsMs: 60_000, inactivoMin: 0, motor: MOTOR });
  const w2 = await abre(off.port), x = vigilar(w2);
  const l2 = setInterval(() => w2.send(encodeLatido()), 200);
  try { await espera(1500); assert.equal(x.cierre, null); assert.deepEqual(x.avisos, []); } finally { clearInterval(l2); w2.close(); await off.close(); }
});

// ---- the page's wiring ----
import { readFileSync } from "node:fs";
import { montarInactividad } from "../apps/plaza/inactividad.ts";
import { presentado } from "./presentarse.ts";

test("page wiring: the heartbeat carries «a person acted» once per gesture, the notice shows and hides with the server's words, the button counts as a gesture, the headset panel gets the line", () => {
  const el = () => { const e: Record<string, unknown> = { style: {}, hidden: false, children: [] as unknown[], attrs: {} as Record<string, string> };
    e.append = (...c: unknown[]) => { (e.children as unknown[]).push(...c); }; e.setAttribute = (k: string, v: string) => { (e.attrs as Record<string, string>)[k] = v; }; return e; };
  let modal = false;
  const doc = { hidden: false, body: { appendChild: (c: unknown) => { (doc as unknown as { puesto: unknown }).puesto = c; } },
    createElement: (tag: string) => tag === "dialog" ? Object.assign(el(), { showModal() { modal = true; }, close() { modal = false; } }) : el() };
  const ventana = Object.assign(new EventTarget(), { document: doc, navigator: { getGamepads: () => [] as unknown[] } });
  const latidos: Array<[boolean, boolean]> = [];
  const session = { latido: (oculta?: boolean, activo?: boolean) => { latidos.push([!!oculta, !!activo]); }, onInactivo: null as ((s: number | null) => void) | null };
  let xr: { inputSources: Array<{ gamepad: { axes: number[]; buttons: Array<{ pressed: boolean }> } }> } | null = null;
  const ia = montarInactividad({ session, ventana: ventana as never, sesionXR: () => xr, idioma: () => "en" });
  ia.latir(); assert.deepEqual(latidos.pop(), [false, false], "nothing happened: a plain beat");
  ventana.dispatchEvent(new Event("keydown")); ia.latir(); ia.latir();
  assert.deepEqual(latidos.slice(-2), [[false, true], [false, false]], "one gesture, said once");
  xr = { inputSources: [{ gamepad: { axes: [0, 0], buttons: [{ pressed: true }] } }] }; ia.latir();
  assert.deepEqual(latidos.pop(), [false, true], "a headset controller button");
  xr = null;
  assert.equal(ia.lineaVR(), null);
  session.onInactivo!(60);
  const caja = (doc as unknown as { puesto: { hidden: boolean; children: Array<{ textContent?: string; onclick?: () => void }> } }).puesto;
  assert.equal(caja.hidden, false); assert.match(caja.children[0].textContent!, /60 seconds/);
  assert.equal(modal, true, "the warning must also work above avatar selection");
  assert.match(ia.lineaVR()!, /seconds/, "the headset panel says it too");
  latidos.length = 0; caja.children[2].onclick!();
  assert.deepEqual(latidos, [[false, true]], "the button is a gesture and says so at once");
  assert.equal(caja.hidden, true);
  assert.equal(modal, false);
  session.onInactivo!(30); assert.equal(caja.hidden, false); session.onInactivo!(null); assert.equal(caja.hidden, true, "the server's cancel hides it");
  assert.equal(ia.lineaVR(), null); ia.cerrado();
});

test("page wiring: the plaza uses the detector for its heartbeat and answers the explicit close without reconnecting", () => {
  const main = readFileSync(new URL("../apps/plaza/main.ts", import.meta.url), "utf8");
  assert.match(main, /montarInactividad\(/); assert.match(main, /inactividad!?\.latir\(\)/);
  assert.doesNotMatch(codigo("apps/plaza/main.ts"), /session\.latido\(document\.hidden\)/, "the old direct heartbeat is gone: every beat goes through the detector");
  assert.match(main, /c\.code === CIERRE_INACTIVO/); assert.match(main, /textoCierre\(c\.reason/);
});
