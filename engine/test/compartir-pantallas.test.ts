// «Who may share on screens»: the world's setting (moderators by default, or everyone). Headless: real instance, real pages, the real
// writer of aventura/ficha.json, the real web-screens piece and a stand-in for the video monitors.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { conFicha, defineFeature, serverPart } from "../packages/feature/src/index.ts";
import { PANTALLA_MOTIVO, PANTALLA_VP8 } from "../packages/net/src/index.ts";
import { setBody } from "../packages/sim/src/index.ts";
import { fx } from "../packages/core/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { agenteDe } from "../packages/instance/src/identidad.ts";
import { crearFichaViva } from "../packages/server/src/ficha-viva.ts";
import { leerFicha, validarFicha } from "../packages/server/src/aventura.ts";
import { crearFichaMundo } from "../features/ficha-mundo/server.ts";
import { crearCliente as crearFichaCliente } from "../features/ficha-mundo/client.ts";
import { crearWeb } from "../features/web/server.ts";
import { crearCliente as crearWebCliente } from "../features/web/client.ts";
import { INVITADO_RAFAGA } from "../features/web/feature.ts";
import { keeper } from "./util/base.ts";
import { carpeta as temporal } from "./util/tmp.ts";

const ORIGINAL = JSON.stringify({ formato: "ficha@1", nombre: "Plaza", notas: "se queda" });
const carpeta = (texto = ORIGINAL) => { const dir = temporal("compartir-"); writeFileSync(join(dir, "ficha.json"), texto); return dir; };
const texto = (dir: string) => readFileSync(join(dir, "ficha.json"), "utf8");
const monitores = defineFeature({
  id: "objetos", version: 1, describe: "Monitores de prueba.",
  intents: { poner: { describe: "Pone los monitores.", spoken: "poner", fields: {} }, remove: { describe: "Remove a screen.", spoken: "remove", fields: {} } },
  state: { describe: "Cosas.", fields: { tipo: { kind: "enum", values: ["video", "imagen"], default: "video" }, x: { kind: "fixed", min: -100, max: 100, step: 0.1, default: 0 }, y: { kind: "fixed", min: -100, max: 100, step: 0.1, default: 0 }, z: { kind: "fixed", min: -100, max: 100, step: 0.1, default: 0 } } },
});

/** A world with `n` pages; page 0 rules it (mandar, dirigir), the others are plain guests. Monitors m1 and m2 near, `lejos` far. */
function mundo(n: number, dir = carpeta()) {
  const reloj = { ms: 1_000_000 };
  const viva = crearFichaViva({ aventura: dir, ficha: leerFicha(dir).ficha, maxPlayers: 100, tieneImagen: () => true, dentro: () => 0, log: () => {} });
  const ficha = crearFichaMundo();
  assert.ok(conFicha(ficha));
  ficha.ficha.conectar({ ajustes: viva.ajustes, cambiar: viva.cambiar, compartir: viva.compartir });
  const web = crearWeb({ dominios: ["numinia.org"], pantallas: [], probar: async () => null, reloj: () => reloj.ms });
  const objetos = serverPart(monitores, (api) => {
    api.on("remove", () => { api.state.delete("m1"); });
    api.on("poner", () => { api.state.set("m1", { tipo: "video", x: 0, y: 1, z: -3 }); api.state.set("m2", { tipo: "video", x: 3, y: 1, z: -3 }); api.state.set("lejos", { tipo: "video", x: 80, y: 1, z: 0 }); });
  });
  let jefe = -1;
  const inst: Instance = new Instance({ seed: 5, capacity: 8, k: 50, snapshotEvery: 2, features: [ficha, web, objetos], log: () => {}, identitySign: signer("una-clave-de-prueba-larga"), aparicion: { x: 0, z: 0, radio: 1 }, puede: (_w, accion, e) => { if (jefe === -1) jefe = e; /* the first one in rules the world */ return e === jefe && (accion === "mandar" || accion === "dirigir"); } });
  const gente = Array.from({ length: n }, (_, i) => {
    const t = inst.join(i), f = crearFichaCliente(), w = crearWebCliente();
    const s = new ClientSession(t, { features: [f.part, w.part], identity: keeper() });
    const fines: number[] = [];
    s.onPantallaEstado = (e) => { if (!e.vivo) fines.push(e.motivo); };
    return { t, s, aj: f.ajustes, web: w.web, fines };
  });
  const pump = (k = 4) => { for (let i = 0; i < k; i++) { for (const p of gente) p.t.flush(); inst.tick(); for (const p of gente) p.t.flush(); reloj.ms += 50; } };
  pump();
  assert.equal(jefe, gente[0]!.s.entity);
  for (const p of gente) setBody(inst.sim, p.s.entity, { x: fx(0), y: 0, z: 0, vy: 0, air: 0, buf: 0 });
  gente[0]!.s.features.send("objetos", "poner", {});
  pump(12);
  const poner = (i: number, en: string, url = "https://numinia.org/a", extra: { id?: string } = {}) => { const p = gente[i]!; p.web.estado.ultimoRechazo = ""; p.web.poner({ url, titulo: "T", x: 0, y: 1, z: 0, en, ...extra }); pump(); return p.web.estado.ultimoRechazo; };
  const quitar = (i: number, id: string) => { const p = gente[i]!; p.web.estado.ultimoRechazo = ""; p.web.quitar(id); pump(); return p.web.estado.ultimoRechazo; };
  const enMonitor = (en: string) => gente[0]!.web.pantallas().find((p) => (p as { en?: string }).en === en);
  const abrir = (quien: "moderadores" | "todos") => { gente[0]!.aj.compartir(quien); pump(12); };
  const pasa = (ms: number) => { reloj.ms += ms; };
  return { dir, inst, gente, pump, poner, quitar, enMonitor, abrir, pasa, viva };
}

test("live request: a human moderator grants one session one screen and can stop it immediately", () => {
  const W = mundo(3), [host, guest, other] = W.gente;
  guest!.aj.live.request("m1"); W.pump();
  assert.equal(guest!.aj.live.mine?.outcome, "pending");
  const ticket = guest!.aj.live.mine!.ticket;
  assert.equal(host!.aj.live.inbox.get(ticket)?.applicant, guest!.s.entity);
  assert.equal(other!.aj.live.inbox.size, 0);
  other!.aj.live.decide(ticket, "allow"); guest!.aj.live.decide(ticket, "allow"); W.pump();
  assert.equal(guest!.aj.live.allowed("m1"), false);
  host!.aj.live.decide(ticket, "allow"); W.pump();
  assert.equal(guest!.aj.live.allowed("m1"), true);
  assert.equal(guest!.aj.estado.compartir, false);
  assert.equal(guest!.aj.estado.puede, false);
  assert.match(W.poner(1, "m1"), /dueños del mundo/);
  other!.s.pantallaEmpezar("m1", PANTALLA_VP8, 640, 360);
  guest!.s.pantallaEmpezar("m2", PANTALLA_VP8, 640, 360); W.pump();
  assert.equal(W.inst.pantallasVivas.vivas().length, 0);
  guest!.s.pantallaEmpezar("m1", PANTALLA_VP8, 640, 360); W.pump();
  assert.equal(W.inst.pantallasVivas.deClave("m1")?.emisor, guest!.s.entity);
  host!.aj.live.decide(ticket, "deny"); W.pump();
  assert.equal(guest!.aj.live.allowed("m1"), true, "a late denial is not a revocation");
  host!.aj.live.decide(ticket, "revoke"); W.pump();
  assert.equal(W.inst.pantallasVivas.vivas().length, 0);
  assert.equal(guest!.aj.live.mine?.outcome, "revoked");
  assert.equal(host!.aj.live.inbox.size, 0);
  assert.equal(texto(W.dir), ORIGINAL);
});

test("live request: denial is final, rate limited and never authorizes a stream", () => {
  const W = mundo(2), [host, guest] = W.gente;
  guest!.aj.live.request("m1"); W.pump();
  const ticket = guest!.aj.live.mine!.ticket;
  host!.aj.live.decide(ticket, "deny"); W.pump();
  assert.equal(guest!.aj.live.mine?.outcome, "denied");
  guest!.aj.live.request("m2"); host!.aj.live.decide(ticket, "allow"); W.pump();
  assert.equal(guest!.aj.live.mine?.outcome, "slow");
  guest!.s.pantallaEmpezar("m1", PANTALLA_VP8, 640, 360); W.pump();
  assert.equal(guest!.fines.at(-1), PANTALLA_MOTIVO.noPermitido);
  assert.equal(host!.aj.live.inbox.size, 0);
});

test("live request: cancellation, range, disconnection and AI identities invalidate requests", () => {
  const W = mundo(5), [host, guest, far, bot, gone] = W.gente;
  W.inst.conns.find(c => c.entity === bot!.s.entity)!.who = agenteDe("bot", "Bot");
  bot!.aj.live.request("m1"); far!.aj.live.request("lejos"); guest!.aj.live.request("m1"); W.pump();
  assert.equal(host!.aj.live.inbox.size, 1);
  const ticket = guest!.aj.live.mine!.ticket;
  guest!.aj.live.request("m1", true); W.pump();
  host!.aj.live.decide(ticket, "allow"); W.pump();
  assert.equal(guest!.aj.live.mine?.outcome, "cancelled");
  gone!.aj.live.request("m2"); W.pump();
  const e = gone!.s.entity;
  host!.aj.live.decide(gone!.aj.live.mine!.ticket, "allow"); W.pump();
  assert.equal(W.inst.features.canShareLive(e, "m2"), true);
  W.inst.disconnect(e); W.pump();
  assert.equal(W.inst.features.canShareLive(e, "m2"), false);
  assert.equal(host!.aj.live.inbox.size, 0);
});

test("live request: walking away, expiry and a changed world policy invalidate stale tickets", () => {
  const W = mundo(3), [host, guest, walker] = W.gente;
  guest!.aj.live.request("m1"); walker!.aj.live.request("m2"); W.pump();
  const ticket = guest!.aj.live.mine!.ticket;
  setBody(W.inst.sim, walker!.s.entity, { x: fx(80), y: 0, z: 0, vy: 0, air: 0, buf: 0 });
  host!.aj.live.decide(walker!.aj.live.mine!.ticket, "allow"); W.pump();
  assert.equal(walker!.aj.live.mine?.outcome, "cancelled");
  W.pump(1220);
  assert.equal(host!.aj.live.inbox.size, 0);
  guest!.aj.live.request("m1"); W.pump();
  assert.notEqual(guest!.aj.live.mine!.ticket, ticket);
  host!.aj.live.decide(ticket, "allow"); W.pump();
  assert.equal(guest!.aj.live.mine?.outcome, "pending");
  W.abrir("todos"); W.abrir("moderadores");
  assert.equal(guest!.aj.live.mine?.outcome, "cancelled");
  assert.equal(host!.aj.live.inbox.size, 0);
});

test("live request: reusing a deleted key never restores a grant; even a privileged AI cannot approve", () => {
  const W = mundo(3), [host, guest, other] = W.gente;
  guest!.aj.live.request("m1"); W.pump();
  host!.aj.live.decide(guest!.aj.live.mine!.ticket, "allow"); W.pump();
  assert.ok(guest!.aj.live.allowed("m1"));
  host!.s.features.send("objetos", "remove", {});
  host!.s.features.send("objetos", "poner", {}); W.pump();
  assert.equal(guest!.aj.live.mine?.outcome, "revoked");
  guest!.s.pantallaEmpezar("m1", PANTALLA_VP8, 640, 360); W.pump();
  assert.equal(guest!.fines.at(-1), PANTALLA_MOTIVO.noPermitido);
  other!.aj.live.request("m2"); W.pump();
  assert.equal(other!.aj.live.mine?.outcome, "pending");
  W.inst.conns.find(c => c.entity === host!.s.entity)!.who = agenteDe("mod", "Bot");
  host!.aj.live.decide(other!.aj.live.mine!.ticket, "allow"); W.pump(24);
  assert.equal(other!.aj.live.mine?.outcome, "absent");
  assert.equal(other!.aj.live.allowed("m2"), false);
});

test("an old sheet without the field means moderators; saving other settings neither adds it nor changes it", () => {
  const dir = carpeta();
  const viva = crearFichaViva({ aventura: dir, ficha: leerFicha(dir).ficha, maxPlayers: 100, tieneImagen: () => true, dentro: () => 0, log: () => {} });
  assert.equal(viva.ajustes().compartir, "moderadores");
  const otros = { nombre: "Otra", portada: "", avatar: "", aforo: 0 };
  assert.ok(viva.cambiar(otros, "t").ok);
  assert.deepEqual(JSON.parse(texto(dir)), { formato: "ficha@1", nombre: "Otra", notas: "se queda" });
  assert.ok(viva.compartir("todos", "t").ok);
  assert.equal(leerFicha(dir).ficha?.compartir, "todos", "a restart reads it back");
  for (const c of [otros, { ...otros, compartir: "" }, { ...otros, nombre: "Tercera" }]) {
    assert.ok(viva.cambiar(c, "t").ok);
    assert.equal(viva.ajustes().compartir, "todos", "a save that does not carry it keeps it");
  }
  assert.equal(JSON.parse(texto(dir)).compartir, "todos");
  assert.equal(viva.cambiar({ ...otros, compartir: "cualquiera" }, "t").ok, false);
  assert.ok(viva.compartir("moderadores", "t").ok);
  assert.equal("compartir" in JSON.parse(texto(dir)), false, "the default leaves the file");
  assert.ok(!validarFicha({ formato: "ficha@1", nombre: "x", compartir: "nadie" }).ok);
});

test("by default a guest is told so, puts no link and shares nothing; only who rules may change the setting", () => {
  const W = mundo(2);
  const [A, B] = W.gente;
  assert.equal(A!.aj.estado.compartir, true);
  assert.equal(B!.aj.estado.compartir, false);
  assert.equal(B!.web.estado.monitores, false);
  assert.match(W.poner(1, "m1"), /dueños del mundo/);
  assert.ok(B!.s.pantallaEmpezar("m1", PANTALLA_VP8, 640, 360), "a hand-made start message");
  W.pump();
  assert.equal(B!.fines.at(-1), PANTALLA_MOTIVO.noPermitido);
  assert.equal(W.inst.pantallasVivas.vivas().length, 0);
  B!.aj.compartir("todos"); W.pump();
  assert.match(B!.aj.estado.ultimoRechazo, /quien manda/);
  assert.equal(W.viva.ajustes().compartir, "moderadores");
});

test("opened to everyone: it reaches every page live; closing it ends the guest's share with the reason, links stay", () => {
  const W = mundo(2);
  const [, B] = W.gente;
  W.abrir("todos");
  assert.equal(B!.aj.estado.compartir, true);
  assert.equal(B!.web.estado.monitores, true);
  assert.equal(B!.web.estado.puede, false);
  assert.equal(W.poner(1, "m1"), "");
  assert.ok(B!.s.pantallaEmpezar("m2", PANTALLA_VP8, 640, 360));
  W.pump();
  assert.equal(W.inst.pantallasVivas.vivas().length, 1);
  W.abrir("moderadores");
  assert.equal(W.inst.pantallasVivas.vivas().length, 0);
  assert.equal(B!.fines.at(-1), PANTALLA_MOTIVO.noPermitido);
  assert.equal(B!.aj.estado.compartir, false);
  assert.ok(W.enMonitor("m1"), "the link already put stays");
  assert.match(W.quitar(1, W.enMonitor("m1")!.id), /dueños del mundo/);
});

test("a guest under «everyone»: own monitor link only; never somebody else's, a free-standing one, the allow-list, a far or unlisted one", () => {
  const W = mundo(3);
  const [A, B, C] = W.gente;
  W.abrir("todos");
  assert.match(W.poner(1, ""), /monitor/, "no free-standing screens");
  assert.match(W.poner(1, "m1", "https://ejemplo.com/"), /lista/);
  assert.equal(B!.web.estado.ultimoDominio, "", "not offered to add the site");
  B!.web.dominioPoner("ejemplo.com"); W.pump();
  assert.match(W.poner(1, "m1", "https://ejemplo.com/"), /lista/, "the allow-list is untouched");
  assert.match(W.poner(1, "lejos"), /lejos/);
  assert.equal(W.poner(0, "m2", "https://numinia.org/moderador"), "");
  assert.match(W.poner(1, "m2"), /no es tuya/);
  assert.match(W.quitar(1, W.enMonitor("m2")!.id), /no es tuya/);
  assert.equal(W.poner(1, "m1"), "");
  const mio = W.enMonitor("m1")!.id;
  assert.deepEqual(B!.web.estado.mias, [mio]);
  assert.deepEqual(C!.web.estado.mias, []);
  // another guest cannot pass for the first: nothing a message carries says who put it
  assert.match(W.quitar(2, mio), /no es tuya/);
  assert.match(W.poner(2, "m1", "https://numinia.org/c", { id: mio }), /no es tuya/);
  C!.s.features.send("web", "quitar", { id: mio, quien: "x", dueno: "x" } as never); W.pump();
  assert.ok(W.enMonitor("m1"));
  assert.equal(W.quitar(1, mio), "");
  assert.equal(W.enMonitor("m1"), undefined);
  // a moderator replaces a guest's link, which then stops being the guest's
  W.pasa(60_000);
  W.poner(1, "m1");
  W.poner(0, "m1", "https://numinia.org/moderador2");
  assert.match(W.quitar(1, W.enMonitor("m1")!.id), /no es tuya/);
  assert.equal(W.quitar(0, W.enMonitor("m1")!.id), "");
  assert.ok(A);
});

test("a guest's links are rate limited", () => {
  const W = mundo(2);
  W.abrir("todos");
  W.pasa(60_000);
  for (let i = 0; i < INVITADO_RAFAGA; i++) assert.equal(W.poner(1, "m1", `https://numinia.org/${i}`), "");
  assert.match(W.poner(1, "m1", "https://numinia.org/de-mas"), /espera/);
  W.pasa(10_000);
  assert.equal(W.poner(1, "m1", "https://numinia.org/luego"), "");
});

test("an AI gains nothing when the world lets everyone share: no link, no share, and it is told so", () => {
  const W = mundo(2);
  const B = W.gente[1]!;
  W.inst.conns.find((c) => c.entity === B.s.entity)!.who = agenteDe("robot", "Robot");
  W.abrir("todos");
  assert.equal(B.aj.estado.compartir, false);
  assert.equal(B.web.estado.monitores, false);
  assert.match(W.poner(1, "m1"), /dueños del mundo/);
  assert.ok(B.s.pantallaEmpezar("m2", PANTALLA_VP8, 640, 360));
  W.pump();
  assert.equal(B.fines.at(-1), PANTALLA_MOTIVO.noPermitido);
  assert.equal(W.inst.pantallasVivas.vivas().length, 0);
});
