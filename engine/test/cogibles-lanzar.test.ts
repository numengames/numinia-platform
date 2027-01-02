// TIR1: throwing what you carry. The server clamps charge and aim, flies the thing (gravity, one step per tick) and leaves it where it
// lands; the page only says how hard and where. Headless like test/interacciones.test.ts (in-memory world, pages pumped by 20 Hz ticks).
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { PlacedObject } from "../packages/feature/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import chatServer from "../features/chat/server.ts";
import { cogibles, NADIE, LANZAR_V_MIN, LANZAR_V_MAX, LANZAR_VUELO_MAX_S } from "../features/cogibles/feature.ts";
import { crearCogibles, velocidadDeLanzamiento } from "../features/cogibles/server.ts";
import type { Velocidad } from "../features/cogibles/server.ts";
import { crearCliente } from "../features/cogibles/client.ts";
import { crearRastroMano, fuerzaDeMano, LANZAR_MANO_MIN_MS } from "../packages/render/src/mano-lanzamiento.ts";
import { rumboDeCamara, fuerzaDeCarga, CARGA_S, FUERZA_TOQUE } from "../apps/plaza/lanzar.ts";
import { ACCIONES } from "../apps/plaza/teclas.ts";
import { keeper } from "./util/base.ts";

const sign = signer("una-clave-de-prueba-larga");
const PELOTA = { id: "pelota", nombre: "Pelota", x: 0, z: 0, radio: 2 };

function mundo(n: number) {
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: [chatServer, crearCogibles({ cosas: [PELOTA] })], log: () => {}, identitySign: sign });
  const pages = Array.from({ length: n }, (_, i) => {
    const t = inst.join(i), c = crearCliente();
    const placed = new Map<string, PlacedObject | null>();
    const s = new ClientSession(t, { identity: keeper(), features: [...c.parts], view: { label() {}, bounce() {}, place: (k, o) => { placed.set(k, o); } } });
    return { t, s, c: c.cogibles, placed };
  });
  const pump = (ticks = 2) => { for (let i = 0; i < ticks; i++) { for (const c of pages) c.t.flush(); inst.tick(); for (const c of pages) c.t.flush(); } };
  const place = (e: number, x: number, z: number) => { inst.sim.tf.cols.x[e] = fx(x); inst.sim.tf.cols.z[e] = fx(z); };
  return { inst, pages, pump, place };
}
const eventos = (s: ClientSession, ev: string) => s.features.log.filter((l) => l.feature === "cogibles" && l.event === ev);
const v = (r: Velocidad | string): Velocidad => { assert.equal(typeof r, "object", String(r)); return r as Velocidad; };

test("TIR1: the declaration meets the plug's rules and the throw has its accessible path", () => {
  assert.deepEqual(cogibles.issues, []);
  assert.equal(cogibles.intents?.lanzar?.spoken, "lanzar la cosa");
  assert.ok(cogibles.events?.aterriza?.announce, "the landing is announced");
  assert.ok(cogibles.state?.card?.actions?.includes("lanzar"), "the card lists the verb");
  assert.ok(ACCIONES.some((a) => a.id === "lanzar" && a.defecto.includes("Semicolon")), "a key in the table");
});

test("TIR1: the server clamps the speed by the charge and the aim to a safe slope", () => {
  const flojo = v(velocidadDeLanzamiento(-50, 1, 0, 0)), fuerte = v(velocidadDeLanzamiento(9999, 1, 0, 0)), medio = v(velocidadDeLanzamiento(50, 1, 0, 0));
  assert.ok(Math.abs(flojo.rapidez - LANZAR_V_MIN) < 1e-9 && Math.abs(fuerte.rapidez - LANZAR_V_MAX) < 1e-9, "charge outside 0-100 is clamped");
  assert.ok(medio.rapidez > flojo.rapidez && medio.rapidez < fuerte.rapidez);
  for (const [dx, dy, dz] of [[1, 5, 0], [0.3, -5, 1], [-200, 3, 99], [0, 1, 0.1]]) {
    const r = v(velocidadDeLanzamiento(100, dx, dy, dz)), speed = Math.hypot(r.vx, r.vy, r.vz);
    assert.ok(speed <= LANZAR_V_MAX + 1e-9, `never faster than the cap: ${speed}`);
    assert.ok(r.vy / speed <= 0.85 + 1e-9 && r.vy / speed >= -0.5 - 1e-9, "the slope stays between -30° and 58°");
  }
  const lado = v(velocidadDeLanzamiento(100, -3, 0, 4)); // a direction of any length: only its way counts
  assert.ok(Math.abs(lado.vx / lado.vz + 0.75) < 1e-9);
  for (const [x, y, z] of [[NaN, 0, 0], [0, 0, 0], [0.01, 0.01, 0.01], [0, 1, 0], [0, -1, 0], [Infinity, 0, 1]]) assert.equal(typeof velocidadDeLanzamiento(50, x, y, z), "string", `refused: ${x} ${y} ${z}`);
});

test("TIR1: a thrown thing leaves the hand, flies, lands meters away, stays, and everyone is told", () => {
  const { pages: [a, b], pump, place } = mundo(2);
  pump(3);
  place(a.s.entity, 0, 1); place(b.s.entity, 3, 1); pump(4);
  assert.ok(a.c.coger("pelota").ok); pump(3);
  assert.deepEqual(a.c.mias(), ["pelota"]);
  assert.ok(a.s.features.actions().some((x) => x.id === "lanzar" && x.disponible?.() === true), "the Throw action is on offer while carrying");
  assert.ok(a.c.lanzar(100, { x: 0, y: 0.5, z: -1 }).ok); pump(2);
  const aire = b.c.lista()[0];
  assert.equal(aire.portador, NADIE, "out of the hand"); assert.equal(aire.radio, 0, "nobody may take it in the air");
  assert.ok(aire.y > 1 && aire.z < 1, `in the air, ahead of the thrower: y ${aire.y}, z ${aire.z}`);
  assert.deepEqual(a.c.mias(), [], "the hand is empty");
  assert.ok(b.c.coger("pelota").ok); pump(2);
  assert.match(String(eventos(b.s, "rechazado").at(-1)?.msg.motivo), /por el aire/, "it cannot be taken mid-flight");
  const zs: number[] = [];
  for (let i = 0; i < 60 && (b.c.lista()[0].radio === 0); i++) { pump(1); zs.push(b.c.lista()[0].z); }
  const c = b.c.lista()[0];
  assert.equal(c.radio, 2, "landed: it can be taken again"); assert.equal(c.y, 0, "on the floor");
  assert.ok(zs.every((z, i) => i === 0 || z <= zs[i - 1] + 1e-9), "it only went forward");
  const d = Math.hypot(c.x - 0, c.z - 1);
  assert.ok(d > 5 && d < 30, `lands meters away, within the cap: ${d.toFixed(1)} m`);
  assert.ok(Math.abs(c.x) < 1, "straight ahead (aim -z)");
  const antes = { x: c.x, z: c.z }; pump(20);
  assert.deepEqual({ x: b.c.lista()[0].x, z: b.c.lista()[0].z }, antes, "and it stays where it landed");
  assert.equal(eventos(b.s, "cambio").at(-1)?.msg.que, "lanzada", "the throw was told");
  const ater = eventos(a.s, "aterriza").at(-1)?.msg;
  assert.match(String(ater?.texto), /Pelota cae a \d+ m/); assert.equal(Number(ater?.metros), Math.round(d), "the distance told is from where it was thrown");
  assert.ok(a.s.features.announcements.some((x) => x.feature === "cogibles" && /cae a/.test(x.text)), "the landing is announced (accessibility)");
  assert.equal((b.placed.get("cogibles:pelota") as PlacedObject).y, 0 + 0.4 / 2, "drawn on the floor again");
});

test("TIR1 VR: a hand's velocity (metres per second, not a unit vector) is scaled before it is sent, and the throw goes its way", () => {
  const { pages: [a], pump, place } = mundo(1);
  pump(3); place(a.s.entity, 0, 0); pump(4);
  assert.ok(a.c.coger("pelota").ok); pump(3);
  const r = a.c.lanzar(63, { x: -3.98, y: 0.4, z: 0 });
  assert.equal(r.ok, true, JSON.stringify(r)); pump(2);
  assert.deepEqual(a.c.mias(), [], "it left the hand");
  for (let i = 0; i < 200 && a.c.lista()[0].radio === 0; i++) pump(1);
  assert.ok(a.c.lista()[0].x < -3, `it went the way the hand moved (-x): ${a.c.lista()[0].x}`);
});

test("TIR1: harder goes farther; nothing carried, a missing aim and a straight-up throw are refused with a reason", () => {
  const { pages: [a], pump, place } = mundo(1);
  pump(3); place(a.s.entity, 0, 0); pump(4);
  a.c.lanzar(50, { x: 0, y: 0, z: -1 }); pump(2);
  assert.match(String(eventos(a.s, "rechazado").at(-1)?.msg.motivo), /No llevas nada/);
  assert.ok(a.c.coger("pelota").ok); pump(3);
  a.c.lanzar(50, { x: 0, y: 0, z: 0 }); pump(2);
  assert.match(String(eventos(a.s, "rechazado").at(-1)?.msg.motivo), /Apunta/);
  a.c.lanzar(50, { x: 0, y: 1, z: 0 }); pump(2);
  assert.match(String(eventos(a.s, "rechazado").at(-1)?.msg.motivo), /Apunta/);
  assert.deepEqual(a.c.mias(), ["pelota"], "a refused throw keeps the thing in the hand");
  const alcance = (fuerza: number): number => {
    assert.ok(a.c.lanzar(fuerza, { x: 1, y: 0.4, z: 0 }).ok); pump(1);
    for (let i = 0; i < 200 && a.c.lista()[0].radio === 0; i++) pump(1);
    const c = a.c.lista()[0], d = Math.hypot(c.x, c.z);
    place(a.s.entity, c.x, c.z); pump(3); assert.ok(a.c.coger("pelota").ok); pump(3); assert.deepEqual(a.c.mias(), ["pelota"]);
    place(a.s.entity, 0, 0); pump(1);
    return d;
  };
  const poco = alcance(10), mucho = alcance(100);
  assert.ok(mucho > poco * 2, `more charge, more distance: ${poco.toFixed(1)} → ${mucho.toFixed(1)} m`);
  assert.ok(mucho < 40, "never past the published cap");
});

test("TIR1: the flight ends by itself and a thrower who leaves does not stop it", () => {
  const { inst, pages: [a, b], pump, place } = mundo(2);
  pump(3); place(a.s.entity, 0, 0); place(b.s.entity, 5, 0); pump(4);
  assert.ok(a.c.coger("pelota").ok); pump(3);
  assert.ok(a.c.lanzar(100, { x: 0, y: 1, z: -1 }).ok); pump(1);
  inst.disconnect(a.s.entity);
  for (let i = 0; i < LANZAR_VUELO_MAX_S * 20 + 5 && b.c.lista()[0].radio === 0; i++) pump(1);
  assert.ok(b.c.lista()[0].radio > 0, "landed although the thrower left");
  assert.equal(b.c.lista()[0].portador, NADIE);
});

test("TIR1: the simulation never hears of it (its fingerprint is the same with and without a throw)", () => {
  const con = mundo(1), sin = (() => { const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: [chatServer], identitySign: sign }); const t = inst.join(0); return { inst, pump: (n = 2) => { for (let i = 0; i < n; i++) { t.flush(); inst.tick(); t.flush(); } }, place: (e: number, x: number, z: number) => { inst.sim.tf.cols.x[e] = fx(x); inst.sim.tf.cols.z[e] = fx(z); } }; })();
  con.pump(3); sin.pump(3);
  con.place(con.pages[0].s.entity, 0, 0); sin.place(con.pages[0].s.entity, 0, 0); con.pump(2); sin.pump(2);
  con.pages[0].c.coger("pelota"); con.pump(3); sin.pump(3);
  con.pages[0].c.lanzar(80, { x: 0, y: 0.5, z: -1 }); con.pump(60); sin.pump(60);
  assert.equal(con.inst.hash(), sin.inst.hash());
});

test("TIR1 VR: the hand's velocity over the last ~100 ms, a glitch or a stall starts the reading over", () => {
  const r = crearRastroMano();
  assert.equal(r.velocidad(0), null, "no history");
  for (let t = 0; t <= 200; t += 20) r.muestra(t, t / 1000 * 3, 1, -(t / 1000) * 4); // 3 m/s right, 4 m/s forward
  const m = r.velocidad(200)!;
  assert.ok(Math.abs(m.x - 3) < 1e-6 && Math.abs(m.z + 4) < 1e-6 && Math.abs(m.rapidez - 5) < 1e-6, JSON.stringify(m));
  assert.equal(r.velocidad(200 + 400), null, "a stale reading is no reading");
  const q = crearRastroMano(); q.muestra(0, 0, 1, 0); q.muestra(20, 5, 1, 0); q.muestra(40, 5, 1, 0); // 250 m/s in 20 ms: a tracking glitch
  assert.equal(q.velocidad(40), null, "after a glitch the history starts over");
  const s = crearRastroMano(); s.muestra(0, 0, 0, 0); s.muestra(500, 1, 0, 0); s.muestra(520, 1, 0, 0);
  assert.equal(s.velocidad(520), null, "a stalled frame is not a flick");
  assert.equal(fuerzaDeMano(0), 0); assert.equal(fuerzaDeMano(1000), 100); assert.ok(fuerzaDeMano(LANZAR_MANO_MIN_MS) > 10 && fuerzaDeMano(LANZAR_MANO_MIN_MS) < 30, "a gentle toss is a gentle throw");
});

test("TIR1 PC: charge grows with the time the key is held; the camera's aim becomes a world direction", () => {
  assert.equal(fuerzaDeCarga(0), FUERZA_TOQUE); assert.equal(fuerzaDeCarga(CARGA_S), 100); assert.equal(fuerzaDeCarga(99), 100);
  assert.ok(fuerzaDeCarga(CARGA_S / 2) > FUERZA_TOQUE && fuerzaDeCarga(CARGA_S / 2) < 100);
  const delante = rumboDeCamara(0, 0.31, false); // yaw 0 looks along -z
  assert.ok(delante.z < -0.9 && Math.abs(delante.x) < 1e-9 && delante.y > 0, "forward and a little up");
  const izq = rumboDeCamara(Math.PI / 2, 0.31, false); // turned left = -x
  assert.ok(izq.x < -0.9 && Math.abs(izq.z) < 1e-6);
  assert.ok(rumboDeCamara(0, -0.6, false).y > rumboDeCamara(0, 0.6, false).y, "looking up throws higher");
  assert.ok(Math.abs(Math.hypot(delante.x, delante.y, delante.z) - 1) < 1e-9, "a unit vector");
});

test("TIR1: a wall in the line of the throw (the world's collision mesh) stops it: it falls where it hit", () => {
  const { inst, pages: [a], pump, place } = mundo(1);
  pump(3); place(a.s.entity, 0, 0); pump(4);
  const pedidos: number[] = [];
  (inst as unknown as { rayo: unknown }).rayo = (_e: number, _dir: unknown, max: number) => { pedidos.push(max); return { x: 0, y: 1, z: -4, nx: 0, ny: 0, nz: 1, distancia: 4 }; };
  assert.ok(a.c.coger("pelota").ok); pump(3);
  assert.ok(a.c.lanzar(100, { x: 0, y: 0.3, z: -1 }).ok); pump(1);
  for (let i = 0; i < 200 && a.c.lista()[0].radio === 0; i++) pump(1);
  const c = a.c.lista()[0];
  assert.equal(pedidos.length, 1, "one ray at the throw, none per tick");
  assert.ok(c.radio > 0 && -c.z < 4, `it stopped at the wall, not 15 m on: z ${c.z}`);
});

test("TIR1 VR: the hands' «lanzar» event is not a trigger pull (it must not start «using» what is in reach)", async () => {
  const { montarXR } = await import("../apps/plaza/xr.ts");
  let mano: (e: never) => void = () => {}, empezar = 0;
  const view = { vr: { active: true, pagina: "mision" as const, dialogo() {}, nota() {}, onElegir() {}, onAtras() {} }, ar: { state: "off" }, manos: { reglas() {}, on: (f: (e: never) => void) => { mano = f; }, vibrar() {} }, llevar() {}, llevando: () => ({}) };
  const misiones = { estado: { nota: "" }, libro: () => [], objetivos: () => [], dialogo: () => null, elegir: () => ({ ok: true as const }), adios: () => ({ ok: true as const }), usar: () => ({ ok: true as const }), ofrece: () => true, alCambiar: () => () => {} };
  montarXR({ session: { features: { use: () => ({ ok: true as const }) } }, view, misiones, interaccion: { actual: () => ({ prompt: "coger Caja" }), usar: () => ({ ok: true }), mirar() {}, mantener: { empezar() { empezar++; }, soltar() {} } } } as never);
  mano({ tipo: "lanzar", lado: "der", vx: 1, vy: 1, vz: -3, rapidez: 3.3 } as never);
  assert.equal(empezar, 0, "a throw gesture starts nothing");
  mano({ tipo: "gatillo", lado: "der" } as never);
  assert.equal(empezar, 1, "while a real trigger pull still does");
});
