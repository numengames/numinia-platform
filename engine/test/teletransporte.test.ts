// N16: teletransporte — go next to someone connected now («ir con quien está conectado ahora», no account), a photo's
// place when the world allows it, and the light that takes you and leaves you (variants decided by the server).
import { test } from "node:test";
import assert from "node:assert/strict";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { TICK_HZ, createSim, sitioLibre, setSolids, setMesh, PISO_SIN_SUELO, BOUND } from "../packages/sim/src/index.ts";
import { terrenoMalla } from "../packages/sim/src/terreno-malla.ts";
import { alturaBase } from "../packages/relieve/src/espacio-base.ts";
import { fx, fxToFloat } from "../packages/core/src/index.ts";
import chatServer from "../features/chat/server.ts";
import { crearCliente as crearChat } from "../features/chat/client.ts";
import { crearTeletransporte, rumboHacia, siNo, normal } from "../features/teletransporte/server.ts";
import { crearCliente as crearViaje } from "../features/teletransporte/client.ts";
import type { Destello } from "../features/teletransporte/client.ts";
import { teletransporte, huellaDe, ESPERA_S, DESMATERIALIZAR_TICKS, FOTO_VENTANA_S } from "../features/teletransporte/feature.ts";
import { leerAparicionFoto } from "../features/entorno/esquema.ts";
import { conMundo } from "../features/mundo.ts";
import { crearRoles } from "../packages/server/src/roles-mundo.ts";
import { keeper } from "./util/base.ts";

const sign = signer("una-clave-de-prueba-larga");
const ADMIN = "codigo-de-administracion-largo";

/** A headless world with chat, roles and teletransporte: n people with identities. */
function mundo(n: number, o: { foto?: boolean } = {}) {
  const log: string[] = [];
  const reloj = { ms: Date.parse("2026-10-18T22:00:00Z") };
  const roles = crearRoles({ construir: false, admin: ADMIN, firmar: sign, cerrar: (e) => inst.disconnect(e), ahora: () => reloj.ms, log: (l) => log.push(l) });
  const inst: Instance = new Instance({ seed: 1, capacity: 32, k: 50, snapshotEvery: 2, features: [chatServer, crearTeletransporte(o), roles.part], log: (l) => log.push(l), identitySign: sign, puede: (who, accion) => roles.puede(who, accion) });
  const entrar = (i: number) => {
    const t = inst.join(i), c = crearChat(() => reloj.ms), v = crearViaje();
    const luces: Destello[] = [];
    v.alDestello((d) => luces.push(d));
    const s = new ClientSession(t, { features: [c.part, v.part], identity: keeper() });
    return { t, s, chat: c.chat, v, luces };
  };
  const gente = Array.from({ length: n }, (_, i) => entrar(i));
  const pump = (ticks = 2) => { for (let k = 0; k < ticks; k++) { for (const c of gente) c.t.flush(); inst.tick(); for (const c of gente) c.t.flush(); reloj.ms += 1000 / TICK_HZ; } };
  const nombre = (p: { s: ClientSession }) => inst.who(p.s.entity)!.nombre;
  const avisos = (p: (typeof gente)[number]) => p.chat.lineas.filter((l) => l.tipo === "aviso").map((l) => l.texto);
  const ultimo = (p: (typeof gente)[number]) => avisos(p).at(-1) ?? "";
  const decir = (p: (typeof gente)[number], texto: string) => { assert.deepEqual(p.chat.decir(texto), { ok: true }, texto); pump(TICK_HZ + 2); };
  const pos = (p: { s: ClientSession }) => { const e = p.s.entity; return { x: fxToFloat(inst.sim.tf.cols.x[e]), y: fxToFloat(inst.sim.tf.cols.y[e]), z: fxToFloat(inst.sim.tf.cols.z[e]) }; };
  const poner = (p: { s: ClientSession }, x: number, z: number) => { const e = p.s.entity; inst.sim.tf.cols.x[e] = fx(x); inst.sim.tf.cols.z[e] = fx(z); };
  return { inst, gente, pump, nombre, ultimo, decir, pos, poner, log };
}
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

test("teletransporte: declared for people and agents; helpers", () => {
  assert.deepEqual(teletransporte.issues, []);
  assert.ok(teletransporte.describe.includes("conectado"));
  assert.equal(siNo("Sí"), true); assert.equal(siNo("off"), false); assert.equal(siNo("quizá"), null);
  assert.equal(normal("  Ána  María "), "ana maria");
  assert.equal(rumboHacia(0, 0, 0, 5), 0); assert.equal(rumboHacia(0, 0, 5, 0), 2); assert.equal(rumboHacia(0, 0, -5, -5), 5);
  // entorno.json aparicionFoto: off when absent, a wrong value says how to fix it
  assert.deepEqual(leerAparicionFoto({}), { ok: true, value: false });
  assert.deepEqual(leerAparicionFoto({ aparicionFoto: true }), { ok: true, value: true });
  const ko = leerAparicionFoto({ aparicionFoto: "sí" });
  assert.ok(!ko.ok && ko.issues[0].path === "entorno.aparicionFoto");
});

test("sitioLibre: the point, else rings from the heading you came from; never inside a solid nor off a ledge", () => {
  const s = createSim(1, 4);
  assert.deepEqual(sitioLibre(s, fx(3), 0, fx(4), [0]), { x: fx(3), y: 0, z: fx(4) });
  // a 2×2 m box on the point: the ring's first heading (+x, rumbo 2) is free
  setSolids(s, new Int32Array([fx(2), 0, fx(3), fx(4), fx(2), fx(5)]));
  const p = sitioLibre(s, fx(3), 0, fx(4), [0, 1.5], 2)!;
  assert.ok(p && fxToFloat(p.x) > 4 && p.y === 0, "beside the box, on the ground");
  // a person standing ON the box (y = 2): the ring around them on the box top is a 2 m drop off; caida 1 refuses it, 3 accepts
  const encima = sitioLibre(s, fx(3), fx(2), fx(4), [0.6], 0, 1);
  assert.ok(encima && encima.y === fx(2), "on the box top beside them");
  assert.equal(sitioLibre(s, fx(3), fx(2), fx(4), [5], 0, 1), null, "5 m away is the ground, 2 m down: not with caida 1");
  assert.ok(sitioLibre(s, fx(3), fx(2), fx(4), [5], 0, 3));
  assert.equal(sitioLibre(s, BOUND, 0, 0, [0]), null, "the world's edge");
});

test("teletransporte: Gente lists who is here now; ir puts you next to them, never on top, after the light", () => {
  const W = mundo(3);
  const [A, B, C] = W.gente;
  W.pump(4);
  W.poner(A, 0, 0); W.poner(B, 30, -40); W.poner(C, -50, 10);
  W.pump(2);
  assert.deepEqual(A.v.pedirGente(), { ok: true });
  W.pump(3);
  assert.deepEqual(A.v.estado.gente.map((g) => g.nombre).sort(), [W.nombre(B), W.nombre(C)].sort(), "everyone but you");
  assert.equal(A.v.estado.todos, 2);
  // ux2-gente: each one comes with a tag of their identity (16 hex), the page's key for a friend; never the id itself
  const huellas = A.v.estado.gente.map((g) => g.huella);
  assert.ok(huellas.every((h) => /^[0-9a-f]{16}$/.test(h)) && huellas[0] !== huellas[1], JSON.stringify(huellas));
  assert.deepEqual(new Set(huellas), new Set([B, C].map((p) => huellaDe(W.inst.who(p.s.entity)!.id))));
  assert.ok(!A.v.estado.gente.some((g) => g.huella.includes(W.inst.who(B.s.entity)!.id)));
  assert.equal(huellaDe("abcdefghijkl"), huellaDe("abcdefghijkl"), "the same identity, the same tag");
  assert.ok(A.v.activo());
  assert.equal(A.v.foto(), false, "a photo's place is off unless the world says so");
  const antes = W.pos(A);
  assert.deepEqual(A.v.ir(B.s.entity), { ok: true });
  W.pump(2);
  const sale = A.luces.find((d) => d.tipo === "sale")!;
  assert.ok(sale && sale.quien === A.s.entity && dist(sale, antes) < 0.1, "the light takes you where you stand");
  assert.ok(sale.variante >= 0 && sale.variante <= 2);
  assert.ok(dist(W.pos(A), antes) < 0.5, "you have not moved yet");
  W.pump(DESMATERIALIZAR_TICKS + 2);
  const b = W.pos(B), a = W.pos(A), d = dist(a, b);
  assert.ok(d >= 1 && d <= 3.2, `next to them (${d.toFixed(2)} m)`);
  assert.ok(a.x < b.x && a.z > b.z, "on the side you came from");
  const llega = B.luces.find((l) => l.tipo === "llega" && l.quien === A.s.entity)!;
  assert.ok(llega && llega.variante === sale.variante, "who is there sees you arrive, with the same look");
  assert.ok(!C.luces.some((l) => l.tipo === "llega"), "far away, nobody sees it");
  assert.equal(A.v.estado.viaje?.ok, true);
  assert.match(A.v.estado.viaje!.texto, /Estás junto a/);
  // A's own page follows its body (snapshot + reconcile)
  W.pump(6);
  assert.ok(dist(A.s.selfPosition(1), b) < 3.5, "the page shows you there");
  // again at once: wait
  assert.deepEqual(A.v.ir(C.s.entity), { ok: true });
  W.pump(3);
  assert.match(A.v.estado.viaje!.texto, /Espera \d+ s/);
  W.pump(ESPERA_S * TICK_HZ);
  A.v.ir(C.s.entity);
  W.pump(DESMATERIALIZAR_TICKS + 4);
  assert.ok(dist(W.pos(A), W.pos(C)) <= 3.2, "after the wait you may go again");
});

test("teletransporte: no room next to them, or they left: you come back where you were; solids are never entered", () => {
  const W = mundo(3);
  const [A, B, C] = W.gente;
  W.pump(4);
  W.poner(A, 0, 0); W.poner(B, 40, 40); W.poner(C, -40, 40);
  W.pump(2);
  // B stands in a pit of walls: a 14×14 m block with B's cell carved by height (B on the ground, the block 3 m high around)
  const pared = (x0: number, z0: number, x1: number, z1: number) => [fx(x0), 0, fx(z0), fx(x1), fx(3), fx(z1)];
  setSolids(W.inst.sim, new Int32Array([...pared(33, 33, 47, 39.6), ...pared(33, 40.4, 47, 47), ...pared(33, 39.6, 39.6, 40.4), ...pared(40.4, 39.6, 47, 40.4)]));
  const antes = W.pos(A);
  A.v.ir(B.s.entity);
  W.pump(DESMATERIALIZAR_TICKS + 4);
  assert.ok(dist(W.pos(A), antes) < 0.5, "nothing moved");
  assert.equal(A.v.estado.viaje?.ok, false);
  assert.match(A.v.estado.viaje!.texto, /No hay sitio libre junto a/);
  assert.ok(A.luces.some((l) => l.tipo === "llega" && dist(l, antes) < 0.5), "the light leaves you where you were");
  // C leaves while A's light holds them
  W.pump(ESPERA_S * TICK_HZ);
  A.v.ir(C.s.entity);
  W.pump(2);
  W.inst.disconnect(C.s.entity);
  W.gente.splice(2, 1);
  W.pump(DESMATERIALIZAR_TICKS + 4);
  assert.ok(dist(W.pos(A), antes) < 0.5);
  assert.match(A.v.estado.viaje!.texto, /se ha ido/);
  // asking for someone who is not here, or yourself
  A.v.ir(9999); W.pump(3);
  assert.match(A.v.estado.viaje!.texto, /ya no está conectada/);
  A.v.ir(A.s.entity); W.pump(3);
  assert.match(A.v.estado.viaje!.texto, /contigo/);
});

test("teletransporte: /ir <nombre> from the chat; who will not be found is neither listed nor reachable", () => {
  const W = mundo(3);
  const [A, B, C] = W.gente;
  W.pump(4);
  W.poner(A, 0, 0); W.poner(B, 20, 0); W.poner(C, -20, 0);
  W.decir(A, "/ir");
  assert.match(W.ultimo(A), /Conectados ahora \(2\)/);
  W.decir(C, "/encontrable no");
  assert.match(W.ultimo(C), /Nadie puede ir junto a ti/);
  assert.equal(C.v.estado.encontrable, false);
  W.decir(A, "/ir");
  assert.match(W.ultimo(A), /Conectados ahora \(1\)/);
  W.decir(A, `/ir ${W.nombre(C)}`);
  assert.match(W.ultimo(A), /No hay nadie conectado que se llame/);
  A.v.ir(C.s.entity); W.pump(3);
  assert.match(A.v.estado.viaje!.texto, /no se deja encontrar/);
  W.decir(A, `/ir ${W.nombre(B).toUpperCase()}`);
  W.pump(DESMATERIALIZAR_TICKS + 4);
  assert.match(W.ultimo(A), /Estás junto a/);
  assert.ok(dist(W.pos(A), W.pos(B)) <= 3.2);
  assert.ok(A.chat.lineas.every((l) => l.tipo !== "aviso" || !/Estás junto/.test(l.texto)) === false);
  assert.ok(B.chat.lineas.every((l) => l.tipo !== "aviso" || !/Estás junto/.test(l.texto)), "answers only to who typed");
  // the help mentions it
  W.decir(B, "/ayuda");
  assert.match(W.ultimo(B), /\/ir <nombre>/);
});

test("teletransporte: owners and who directs switch it off; a visitor cannot", () => {
  const W = mundo(3);
  const [A, B, C] = W.gente;
  W.pump(4);
  assert.equal(A.v.estado.puede, false);
  W.decir(B, "/teletransporte no");
  assert.match(W.ultimo(B), /dueños, la administración y quien dirige/);
  assert.ok(C.v.activo());
  W.decir(A, `/dueño ${ADMIN}`);
  W.pump(3);
  assert.equal(A.v.estado.puede, true);
  W.decir(A, "/teletransporte no");
  assert.match(W.ultimo(A), /apagado en este mundo/);
  assert.equal(C.v.activo(), false, "everyone's page knows");
  C.v.ir(B.s.entity); W.pump(3);
  assert.equal(C.v.estado.viaje?.ok, false);
  assert.match(C.v.estado.viaje!.texto, /lo han apagado/);
  // whoever directs (Moderación: manage-rituals) may switch it back
  W.decir(A, `/dar ${W.nombre(B)} Moderación`);
  W.pump(3);
  assert.equal(B.v.estado.puede, true);
  assert.deepEqual(B.v.permitir(true), { ok: true });
  W.pump(3);
  assert.ok(C.v.activo());
  W.decir(C, "/teletransporte");
  assert.match(W.ultimo(C), /está encendido/);
});

test("teletransporte: a photo's place only when the world allows it, once, on arrival, on a free spot", () => {
  const no = mundo(1);
  no.pump(4);
  const [P] = no.gente;
  const antes = no.pos(P);
  P.v.aparecerEnFoto(12, 0.5, -7);
  no.pump(DESMATERIALIZAR_TICKS + 4);
  assert.ok(dist(no.pos(P), antes) < 0.5, "a world that does not say so: you stay at the spawn");
  assert.match(P.v.estado.viaje!.texto, /no deja aparecer/);

  const W = mundo(2, { foto: true });
  W.pump(4);
  const [A, B] = W.gente;
  assert.ok(A.v.foto());
  A.v.aparecerEnFoto(12, 0.5, -7);
  W.pump(DESMATERIALIZAR_TICKS + 4);
  assert.ok(dist(W.pos(A), { x: 12, z: -7 }) < 0.2, "at the photo's place");
  assert.match(A.v.estado.viaje!.texto, /donde se hizo la foto/);
  A.v.aparecerEnFoto(-30, 0.5, 30);
  W.pump(DESMATERIALIZAR_TICKS + 4);
  assert.ok(dist(W.pos(A), { x: 12, z: -7 }) < 0.2, "only once");
  // a photo's place does not count as a trip: you may go to someone right away
  A.v.ir(B.s.entity);
  W.pump(DESMATERIALIZAR_TICKS + 4);
  assert.ok(dist(W.pos(A), W.pos(B)) <= 3.2);
  // late: only in the first seconds
  W.pump(FOTO_VENTANA_S * TICK_HZ + 2);
  B.v.aparecerEnFoto(5, 0.5, 5);
  W.pump(DESMATERIALIZAR_TICKS + 4);
  assert.match(B.v.estado.viaje!.texto, /solo vale al entrar/);
});

test("teletransporte: the world folder's entorno.json turns the photo's place on (off when absent or wrong)", () => {
  const estado = (entorno: unknown) => {
    const log: string[] = [];
    const fs = conMundo([crearTeletransporte()], (f) => (f === "entorno.json" ? entorno : undefined), (l) => log.push(l));
    const inst = new Instance({ seed: 1, capacity: 4, k: 50, snapshotEvery: 2, features: fs, log: () => {} });
    return { foto: [...inst.features.allState()].find(([k]) => k === "teletransporte:mundo")?.[1].foto, log };
  };
  assert.equal(estado({ schema: "numinia-engine/entorno@1", aparicionFoto: true }).foto, true);
  assert.equal(estado({ schema: "numinia-engine/entorno@1" }).foto, false);
  assert.equal(estado(undefined).foto, false);
  const mal = estado({ schema: "numinia-engine/entorno@1", aparicionFoto: 1 });
  assert.equal(mal.foto, false);
  assert.match(mal.log.join("\n"), /aparicionFoto/);
});

test("teletransporte: MVL1 — a marked site of the map; your own height, a free spot nearby, no name repeated", () => {
  const W = mundo(2);
  const [A, B] = W.gente;
  W.pump(4);
  W.poner(A, 0, 0);
  const antes = W.pos(A);
  assert.deepEqual(A.v.irAPunto(20, -15, "La fuente"), { ok: true });
  W.pump(2);
  const sale = A.luces.find((d) => d.tipo === "sale")!;
  assert.ok(sale && dist(sale, antes) < 0.1, "the light takes you where you stand, like going to someone");
  W.pump(DESMATERIALIZAR_TICKS + 4);
  assert.ok(dist(W.pos(A), { x: 20, z: -15 }) < 0.2, "you stand at the site");
  assert.equal(W.pos(A).y, antes.y, "your own height, not the site's (the map has no y)");
  assert.equal(A.v.estado.viaje?.ok, true);
  assert.match(A.v.estado.viaje!.texto, /Has llegado en La fuente\./);
  // the same cooldown as going to someone (one trip every ESPERA_S)
  A.v.irAPunto(5, 5, "Otro sitio");
  W.pump(3);
  assert.match(A.v.estado.viaje!.texto, /Espera \d+ s/);
  // off: no one may go to a site either
  W.pump(ESPERA_S * TICK_HZ);
  W.decir(B, `/dueño ${ADMIN}`);
  W.decir(B, "/teletransporte no");
  A.v.irAPunto(1, 1, ""); W.pump(3);
  assert.equal(A.v.estado.viaje?.ok, false);
  assert.match(A.v.estado.viaje!.texto, /lo han apagado/);
});

test("teletransporte: v8 — a map site on the espacio base's relief (a hill above, a cleft below) is reached; the failure is told", () => {
  // Quest 3S: «el teletransporte no funciona». «Ir a su lado» worked everywhere; «Ir» to a map site tried the ground only within a
  // step of the TRAVELLER's height, so on the base's relief most sites answered «No hay sitio libre» (and the headset showed nothing).
  const W = mundo(1);
  const [A] = W.gente;
  setMesh(W.inst.sim, terrenoMalla({ semilla: 42, tamano: 200, plaza: 12, estanque: false, base: true }).bvh, PISO_SIN_SUELO);
  W.pump(4);
  W.poner(A, 0, 0);
  const sitios: { x: number; z: number; h: number }[] = [];
  for (const [x, z] of [[60, 30], [-50, 70], [20, -80], [-70, -40], [80, -10], [-30, 60], [10, 90], [-85, 20]]) sitios.push({ x, z, h: alturaBase(42, x, z) });
  assert.ok(sitios.some((s) => s.h > 3) && sitios.some((s) => s.h < -1), `the sample has a hill and a cleft: ${sitios.map((s) => s.h.toFixed(1))}`);
  for (const s of sitios) {
    W.pump(ESPERA_S * TICK_HZ + 4);
    W.poner(A, 0, 0); W.inst.sim.tf.cols.y[A.s.entity] = 0;
    assert.deepEqual(A.v.irAPunto(s.x, s.z, "Sitio"), { ok: true });
    W.pump(DESMATERIALIZAR_TICKS + 4);
    assert.equal(A.v.estado.viaje?.ok, true, `site (${s.x}, ${s.z}) at ${s.h.toFixed(1)} m: ${A.v.estado.viaje?.texto}`);
    const p = W.pos(A);
    assert.ok(dist(p, s) < 2.1, `you stand at the site (${s.x}, ${s.z}): ${dist(p, s).toFixed(2)} m`);
    assert.ok(Math.abs(p.y - alturaBase(42, p.x, p.z)) < 0.5, `on the ground there (${p.y.toFixed(2)} vs ${alturaBase(42, p.x, p.z).toFixed(2)})`);
  }
});

test("trip look: leaves in 180 ms, arrives in 220 ms, the blink out 120 ms / back 200 ms, the whole trip under a second", async () => {
  const P = await import("../packages/render/src/teletransporte-politica.ts");
  assert.equal(P.SALE_S, 0.18); assert.equal(P.LLEGA_S, 0.22); assert.equal(P.PARPADEO_SALE_S, 0.12); assert.equal(P.PARPADEO_VUELTA_S, 0.2);
  const hueco = DESMATERIALIZAR_TICKS / TICK_HZ; // the server's two moments (`sale`, `llega`) are this far apart
  assert.ok(hueco + P.LLEGA_S <= P.TOTAL_MAX_S, `what others see: ${(hueco + P.LLEGA_S).toFixed(2)} s`);
  assert.ok(hueco + P.PARPADEO_VUELTA_S <= P.TOTAL_MAX_S, `what the traveller sees: ${(hueco + P.PARPADEO_VUELTA_S).toFixed(2)} s`);
  assert.ok(P.SALE_S < hueco && P.PARPADEO_SALE_S < hueco, "the body and the blink are done before the server moves the person");
  assert.ok(P.luzDura("sale") < 1 && P.luzDura("llega") < 1, "a light never lasts a second");
  assert.equal(P.LUCES_MAX.D, 0); assert.equal(P.CHISPAS.D, 0);
  assert.ok(P.LUCES_MAX.B <= 3 && P.CHISPAS.B < P.CHISPAS.A, "Quest: fewer lights and sparks");
  assert.equal(P.varianteDe(7), 0); assert.equal(P.varianteDe("2"), 2);
});

test("trip look: others see the body narrow to a line, hide, and grow back to exactly 1", async () => {
  const P = await import("../packages/render/src/teletransporte-politica.ts");
  const c = { sale: 10, llega: 10.6 };
  assert.deepEqual(P.cuerpoAjeno(c, 9.9, false), { sx: 1, sy: 1, visible: true, fin: false }, "before: untouched");
  assert.equal(P.cuerpoAjeno(c, 10, false).sx, 1);
  let antes = 1;
  for (let t = 10; t < 10 + P.SALE_S; t += 0.01) { const b = P.cuerpoAjeno(c, t, false); assert.ok(b.visible && b.sx <= antes + 1e-9 && b.sx >= P.LINEA_XZ && b.sy >= 1 && b.sy <= P.LINEA_Y + 1e-9, `leaving at ${t}`); antes = b.sx; }
  assert.ok(antes < 0.2, `almost a line at the end of the leaving (${antes.toFixed(3)})`);
  for (const t of [10 + P.SALE_S + 0.001, 10.3, 10.59]) assert.equal(P.cuerpoAjeno(c, t, false).visible, false, `hidden at ${t}`);
  const llega0 = P.cuerpoAjeno(c, 10.6, false);
  assert.ok(llega0.visible && Math.abs(llega0.sx - P.LINEA_XZ) < 1e-9 && Math.abs(llega0.sy - P.LINEA_Y) < 1e-9, "arrives as the line");
  let previo = 0;
  for (let t = 10.6; t < 10.6 + P.LLEGA_S; t += 0.01) { const b = P.cuerpoAjeno(c, t, false); assert.ok(b.visible && b.sx >= previo - 1e-9 && b.sx <= 1 + 1e-9, `arriving at ${t}`); previo = b.sx; }
  const fin = P.cuerpoAjeno(c, 10.6 + P.LLEGA_S, false);
  assert.deepEqual(fin, { sx: 1, sy: 1, visible: true, fin: true }, "back to exactly 1, cycle over");
  assert.equal(P.cuerpoAjeno(c, 99, false).sx, 1);
  // the second moment never came: not hidden for ever
  assert.equal(P.cuerpoAjeno({ sale: 10, llega: null }, 10.5, false).visible, false);
  assert.deepEqual(P.cuerpoAjeno({ sale: 10, llega: null }, 10 + P.OCULTO_MAX_S, false), { sx: 1, sy: 1, visible: true, fin: true });
  // someone seen only arriving (their leaving was out of sight) grows from the line
  assert.ok(P.cuerpoAjeno({ sale: -Infinity, llega: 5 }, 5.05, false).sx < 0.6);
  // the person's own body: seen until the blink is dark, hidden meanwhile, back at the arrival
  assert.equal(P.cuerpoPropio(c, 10.05).visible, true); assert.equal(P.cuerpoPropio(c, 10.3).visible, false);
  assert.equal(P.cuerpoPropio(c, 10.6).visible, true); assert.equal(P.cuerpoPropio(c, 10.6).sx, 1);
});

test("trip look: the traveller's blink goes dark in 120 ms, holds, comes back in 200 ms, never a flash", async () => {
  const P = await import("../packages/render/src/teletransporte-politica.ts");
  const c = { sale: 10, llega: 10.6 };
  assert.equal(P.parpadeo(c, 9.99), 0); assert.equal(P.parpadeo(c, 10), 0);
  let antes = 0;
  for (let t = 10; t <= 10 + P.PARPADEO_SALE_S + 1e-9; t += 0.005) { const o = P.parpadeo(c, t); assert.ok(o >= antes - 1e-9 && o <= 1, `going dark at ${t}`); antes = o; }
  assert.ok(Math.abs(P.parpadeo(c, 10 + P.PARPADEO_SALE_S) - 1) < 1e-9, "black at 120 ms");
  assert.equal(P.parpadeo(c, 10.4), 1); assert.equal(P.parpadeo(c, 10.599), 1);
  assert.ok(Math.abs(P.parpadeo(c, 10.6) - 1) < 1e-9, "still black the moment the server puts you there");
  for (let t = 10.6; t <= 10.6 + P.PARPADEO_VUELTA_S; t += 0.005) { const o = P.parpadeo(c, t); assert.ok(o <= antes + 1e-9 && o >= 0, `coming back at ${t}`); antes = o; }
  assert.equal(P.parpadeo(c, 10.6 + P.PARPADEO_VUELTA_S), 0, "clear again after 200 ms");
  assert.ok(P.parpadeo(c, 10.6 + P.PARPADEO_VUELTA_S / 2) > 0.2 && P.parpadeo(c, 10.6 + P.PARPADEO_VUELTA_S / 2) < 0.8);
  // it arrives before the blink reached black: the way back starts from where it was
  const pronto = { sale: 10, llega: 10.06 };
  assert.ok(P.parpadeo(pronto, 10.06) > 0 && P.parpadeo(pronto, 10.06) < 1);
  assert.ok(P.parpadeo(pronto, 10.1) < P.parpadeo(pronto, 10.06), "and it goes on clearing");
  assert.equal(P.parpadeo({ sale: 10, llega: null }, 10 + P.OCULTO_MAX_S), 0, "no arrival: never black for ever");
});

test("trip look: the column and the ring are crisp, short, and with «reduce motion» only fade", async () => {
  const P = await import("../packages/render/src/teletransporte-politica.ts");
  for (const tipo of ["sale", "llega"] as const) {
    const dura = tipo === "sale" ? P.SALE_S + P.COLUMNA_SALE_FUNDE_S : P.LLEGA_S + P.COLUMNA_LLEGA_FUNDE_S;
    assert.ok(P.luzDura(tipo) >= dura);
    assert.deepEqual(P.columna(dura, tipo, false), { alto: 0, ancho: 0, alfa: 0 }, `${tipo}: nothing left at the end`);
    const sube = P.columna(P.COLUMNA_SUBE_S / 2, tipo, false);
    assert.ok(sube.alto > 0 && sube.alto < 1, `${tipo}: rises`);
    assert.equal(P.columna(P.COLUMNA_SUBE_S + 0.01, tipo, false).alto, 1);
    assert.ok(P.columna(0.1, tipo, false).alfa === 1, "full opacity while it stands (flat colours, not glow)");
    // reduced: no rise, no narrowing, a fade in and out
    for (let i = 0; i < dura * 100 - 1e-6; i++) { const t = i / 100, r = P.columna(t, tipo, true); assert.ok(r.alto === 1 && r.ancho === 1 && r.alfa >= 0 && r.alfa <= 1, `${tipo} reduced at ${t}`); }
    assert.ok(P.columna(0, tipo, true).alfa === 0 && P.columna(dura / 2, tipo, true).alfa > 0.9 && P.columna(dura - 0.01, tipo, true).alfa < 0.2);
  }
  assert.ok(P.columna(P.SALE_S + P.COLUMNA_SALE_FUNDE_S * 0.9, "sale", false).ancho < 0.5, "at the leaving end the column narrows as it fades");
  assert.equal(P.anillo(0, false).radio, 0.4); assert.equal(P.anillo(P.ANILLO_S, false).alfa, 0);
  for (let t = 0; t < P.ANILLO_S; t += 0.01) assert.equal(P.anillo(t, true).radio, 1, "reduced: the ring does not spread");
  // reduced motion: nobody's body narrows, it is cut
  const c = { sale: 0, llega: 0.6 };
  for (let t = 0; t < 1; t += 0.01) { const b = P.cuerpoAjeno(c, t, true); assert.ok(!b.visible || (b.sx === 1 && b.sy === 1), `reduced at ${t}`); }
  assert.equal(P.cuerpoAjeno(c, 0.3, true).visible, false);
});

test("trip look (view): bodies narrow and come back, the blink quad is drawn only while dark, nothing runs when idle, tier D draws no light", async () => {
  const THREE = await import("three/webgpu");
  const { crearTeletransporte } = await import("../packages/render/src/teletransporte.ts");
  const mundo = new THREE.Group();
  let nivel: "A" | "D" = "D", reducido = false;
  const t = crearTeletransporte({ world: mundo, nivel: () => nivel, reducido: () => reducido, ahora: () => 0 });
  const mirar = (k: number | "self") => { let r: [number, number, boolean] | null = null; t.paraCada((q, sx, sy, v) => { if (q === k) r = [sx, sy, v]; }); return r as [number, number, boolean] | null; };
  assert.equal(t.ocupado(), false); t.actualizar(0.05); assert.equal(mundo.children.length, 0, "nothing is built until someone travels");
  // tier D: no light, the body still narrows and hides
  t.lanzar({ tipo: "sale", x: 0, y: 0, z: 0, variante: 0, clave: 7 });
  assert.equal(t.estado().activas, 0); assert.equal(t.estado().saltadas, 1); assert.equal(t.estado().cargada, false);
  t.actualizar(0.1); const medio = mirar(7)!; assert.ok(medio[2] && medio[0] < 1 && medio[0] > 0.08, `narrowing: ${medio}`);
  t.actualizar(0.1); assert.equal(mirar(7)![2], false); assert.equal(t.estado().ocultos, 1);
  t.lanzar({ tipo: "llega", x: 5, y: 0, z: 5, variante: 0, clave: 7 });
  t.actualizar(0.01); assert.ok(mirar(7)![0] < 0.5, "arrives as a line");
  for (let i = 0; i < 4; i++) t.actualizar(0.1);
  assert.equal(mirar(7), null, "after the arrival nothing is left to apply: the body is exactly as it was");
  assert.equal(t.ocupado(), false);
  // reduced motion: cut, never narrowed
  reducido = true;
  t.lanzar({ tipo: "sale", x: 0, y: 0, z: 0, variante: 0, clave: 8 }); t.actualizar(0.1);
  assert.deepEqual(mirar(8), [1, 1, true]); t.actualizar(0.2); assert.equal(mirar(8)![2], false);
  t.lanzar({ tipo: "llega", x: 3, y: 0, z: 3, variante: 0, clave: 8 }); for (let i = 0; i < 4; i++) t.actualizar(0.1);
  reducido = false;
  // tier A with the traveller: the light and the blink quad come from the lazily loaded drawing
  nivel = "A";
  t.lanzar({ tipo: "sale", x: 1, y: 0, z: 1, variante: 1, clave: "self" });
  for (let i = 0; i < 100 && !t.estado().cargada; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(t.estado().cargada, true, "the drawing loads with the first trip");
  t.actualizar(0.07); t.actualizar(0.07);
  const velo = mundo.children.find((o) => o.name === "teletransporte-parpadeo") as InstanceType<typeof THREE.Mesh>;
  assert.ok(velo && velo.visible, "the blink quad shows while the view is dark");
  assert.ok(t.estado().oscuro > 0.9 && t.estado().activas === 1);
  assert.equal(mirar("self")![2], false, "your own body is hidden in the dark");
  t.lanzar({ tipo: "llega", x: 9, y: 0, z: 9, variante: 1, clave: "self" });
  t.actualizar(0.05); assert.equal(t.estado().activas, 2);
  for (let i = 0; i < 5; i++) t.actualizar(0.1);
  assert.equal(velo.visible, false, "clear again: the quad is not drawn");
  assert.equal(t.estado().activas, 0); assert.equal(t.ocupado(), false);
  // a busy device: no frame runs between `sale` and `llega` (0.6 s of wall time): the blink still goes dark, it is not cut to nothing
  let ms = 0;
  const lento = crearTeletransporte({ world: new THREE.Group(), nivel: () => "D", ahora: () => ms });
  lento.lanzar({ tipo: "sale", x: 0, y: 0, z: 0, variante: 0, clave: "self" });
  ms += 600; lento.lanzar({ tipo: "llega", x: 4, y: 0, z: 4, variante: 0, clave: "self" });
  assert.ok(lento.estado().picos.oscuro > 0.9, "the peak is taken at the server moment, even with no frame");
  lento.reiniciarPicos(); assert.equal(lento.estado().picos.oscuro, 0);
  lento.actualizar(0.016); assert.ok(lento.estado().oscuro > 0.9, `still dark at the arrival: ${lento.estado().oscuro}`);
  for (let i = 0; i < 20; i++) lento.actualizar(0.016);
  assert.equal(lento.estado().oscuro, 0); assert.equal(lento.ocupado(), false);
  // the light group is reused, not rebuilt: a second trip adds no objects
  const hijos = mundo.children.length;
  t.lanzar({ tipo: "sale", x: 2, y: 0, z: 2, variante: 0, clave: 3 }); t.actualizar(0.1);
  assert.equal(mundo.children.length, hijos);
});
