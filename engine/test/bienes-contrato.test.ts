// bienes: the server contract, driven with raw intents and a stand-in for the quests' «concedido» event (no client part, no quest world).
// The whole path over real quests (chest → one good → every tab, restart), wearing, trusting another world's signer and the receipt
// maths are in test/bienes.test.ts; here the edges: what a grant with missing pieces does, that one grant is one good, that `llevar`
// and `traer` refuse malformed or foreign input without touching the store, that `ver` only ever shows the asker's own goods, the
// rate limits, and the check route's input forms.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { crearRecibos, leerRecibo } from "../packages/server/src/recibos.ts";
import { defineFeature, serverPart } from "../packages/feature/src/index.ts";
import { crearBienes } from "../features/bienes/server.ts";
import { keeper } from "./util/base.ts";

type Ev = { event: string; msg: Record<string, unknown> };
const SECRETO = "una-clave-de-prueba-larga";
const MODELO = "b".repeat(64);
const T = { kind: "text", maxBytes: 64, default: "" } as const;
/** Stands in for the quests: the intent `dar` says «concedido» with whatever fields a test names (the real one is server-only). */
const misiones = serverPart(defineFeature({
  id: "misiones", version: 1, level: "base", describe: "stand-in for the quests: says a reward was granted",
  intents: { dar: { describe: "test: grant a reward", spoken: "dar", fields: { jugador: { ...T, describe: "test field" }, mision: { ...T, describe: "test field" }, objeto: { ...T, describe: "test field" }, nombre: { ...T, describe: "test field" }, descripcion: { ...T, describe: "test field" }, modelo: { ...T, describe: "test field" }, licencia: { ...T, describe: "test field" } } } },
  events: { concedido: { describe: "granted", fields: { jugador: T, mision: T, objeto: T, nombre: T, descripcion: T, modelo: T, licencia: T }, announce: "silent" } },
}), (api) => { api.on("dar", (_e, m) => { api.emit("concedido", { ...m } as never, "server"); }); });

function mundo(o: { secreto?: string | null } = {}) {
  const secreto = o.secreto === undefined ? SECRETO : o.secreto;
  const log: string[] = [];
  const recibos = secreto ? crearRecibos(secreto, "mundo.test") ?? undefined : undefined;
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: [misiones, crearBienes({ confianza: () => [] })], log: (l) => log.push(l),
    identitySign: signer("guest-tokens-secret-xx"), sign: signer(secreto ?? undefined), recibos: recibos as never, activo: (sha) => sha === MODELO });
  const pages: { t: ReturnType<Instance["join"]>; s: ClientSession; ev: Ev[] }[] = [];
  let n = 0;
  const abrir = (k: GuestKeeper = keeper()) => {
    const t = inst.join(n++), ev: Ev[] = [], s = new ClientSession(t, { identity: k });
    s.features.tap((f, event, msg) => { if (f === "bienes") ev.push({ event, msg: msg as Record<string, unknown> }); });
    const p = { t, s, ev, k }; pages.push(p); return p;
  };
  const pump = (ticks = 2) => { for (let i = 0; i < ticks; i++) { for (const p of pages) p.t.flush(); inst.tick(); for (const p of pages) p.t.flush(); } };
  const dar = (jugador: string, mas: Record<string, string> = {}) => { pages[0].s.features.send("misiones", "dar", { jugador, mision: "cofre", objeto: "brujula", nombre: "Brújula", descripcion: "Una brújula.", modelo: MODELO, licencia: "CC0-1.0", ...mas } as never); pump(3); };
  return { inst, abrir, pump, dar, log };
}
const evs = (p: { ev: Ev[] }, event: string) => p.ev.filter((x) => x.event === event).map((x) => x.msg);
const send = (p: { s: ClientSession }, intent: string, msg: Record<string, unknown>) => { try { p.s.features.send("bienes", intent, msg as never); } catch { /* refused before sending: also fine */ } };
const quien = (p: { s: ClientSession }) => p.s.who!.id;

test("bienes contract: a grant missing its guest, quest or object is ignored; a complete one gives exactly one good with a valid receipt, and only to its owner's tabs", () => {
  const W = mundo(); const a = W.abrir(), b = W.abrir(); W.pump(3);
  for (const falta of ["jugador", "mision", "objeto"]) { W.dar(quien(a), { [falta]: "" }); }
  assert.deepEqual([evs(a, "recibido"), evs(b, "recibido")], [[], []], "nothing given for an incomplete grant");
  W.dar(quien(a));
  assert.deepEqual(evs(a, "recibido"), [{ nombre: "Brújula" }]);
  assert.deepEqual(evs(b, "recibido"), [], "the other guest hears nothing");
  const bien = evs(a, "bien").at(-1)!;
  assert.match(String(bien.id), /^[0-9a-f]{24}$/);
  assert.equal(bien.verse, true); assert.equal(bien.ajeno, false);
  const lectura = leerRecibo(`${bien.r1}${bien.r2}${bien.r3}`);
  assert.ok(lectura.ok, "the receipt reads and verifies");
  assert.deepEqual([lectura.recibo.dueno, lectura.recibo.id, lectura.recibo.mision], [quien(a), bien.id, "cofre"]);
  assert.deepEqual(evs(b, "bien"), []);
});

test("bienes contract: the same grant twice is still one good (same id, one «recibido»); another guest or another object is another good", () => {
  const W = mundo(); const a = W.abrir(), b = W.abrir(); W.pump(3);
  W.dar(quien(a)); W.dar(quien(a)); W.dar(quien(a));
  assert.equal(evs(a, "recibido").length, 1, "told once");
  assert.equal(evs(a, "bien").length, 1, "sent once");
  W.dar(quien(a), { objeto: "mapa", nombre: "Mapa" });
  W.dar(quien(b));
  assert.deepEqual(evs(a, "bien").map((m) => m.nombre), ["Brújula", "Mapa"]);
  assert.deepEqual(evs(b, "bien").map((m) => m.nombre), ["Brújula"]);
  const ids = [...evs(a, "bien"), ...evs(b, "bien")].map((m) => m.id);
  assert.equal(new Set(ids).size, 3, "three grants, three different ids (nobody can guess another's)");
});

test("bienes contract: `ver` shows only the asker's goods, says how many and the world's public key, and holds its rate (burst 3)", () => {
  const W = mundo(); const a = W.abrir(), b = W.abrir(); W.pump(3);
  W.dar(quien(a)); W.dar(quien(a), { objeto: "mapa", nombre: "Mapa" });
  const antes = evs(a, "inventario").length;
  for (let i = 0; i < 9; i++) send(a, "ver", {});
  W.pump(3);
  assert.equal(evs(a, "inventario").length - antes, 3, "only the burst gets through");
  const inv = evs(a, "inventario").at(-1)!;
  assert.equal(inv.n, 2);
  assert.match(String(inv.emisor), /^ed25519:/);
  send(b, "ver", {}); W.pump(3);
  assert.equal(evs(b, "inventario").at(-1)!.n, 0, "B sees none of A's");
  assert.deepEqual(evs(b, "bien"), []);
});

test("bienes contract: `llevar` with a malformed, unknown or someone else's good id is refused with a notice and wears nothing; naming another owner changes nothing", () => {
  const W = mundo(); const a = W.abrir(), b = W.abrir(); W.pump(3);
  W.dar(quien(a));
  const suyo = String(evs(a, "bien")[0].id);
  for (const id of ["zz", "A".repeat(24), "0".repeat(24), suyo.slice(0, 23), suyo.toUpperCase()]) { send(b, "llevar", { id, donde: "mano" }); W.pump(20); }
  send(b, "llevar", { id: suyo, donde: "mano", dueno: quien(b), jugador: quien(b) }); W.pump(20);
  assert.equal(evs(b, "aviso").length, 6, "each refusal is told");
  assert.ok(evs(b, "aviso").every((m) => /no es tuyo/.test(String(m.texto))));
  assert.equal([...W.inst.features.allState()].filter(([k]) => k.startsWith("bienes:p:")).length, 0, "nobody wears anything");
  send(a, "llevar", { id: suyo, donde: "mano" }); W.pump(3);
  assert.equal([...W.inst.features.allState()].filter(([k]) => k.startsWith("bienes:p:")).length, 1, "the owner can");
  send(b, "llevar", { id: "", donde: "" }); W.pump(3);
  assert.equal([...W.inst.features.allState()].filter(([k]) => k.startsWith("bienes:p:")).length, 1, "B taking off «nothing» does not take A's off");
  send(a, "llevar", { id: "", donde: "" }); W.pump(3);
  assert.equal([...W.inst.features.allState()].filter(([k]) => k.startsWith("bienes:p:")).length, 0);
});

test("bienes contract: `traer` pieces — a piece out of range, a lone piece, or pieces that do not make a receipt answer nothing or «not valid», and add nothing", () => {
  const W = mundo(); const a = W.abrir(); W.pump(3);
  send(a, "traer", { parte: 3, partes: 2, t: "x" }); W.pump(3);
  send(a, "traer", { parte: 1, partes: 3, t: "x" }); W.pump(3);
  send(a, "traer", { parte: 0, partes: 3, t: "x" }); W.pump(3);
  assert.deepEqual(evs(a, "traido"), [], "an incomplete or out-of-range set says nothing yet");
  send(a, "traer", { parte: 1, partes: 3, t: "y" }); W.pump(3);
  send(a, "traer", { parte: 2, partes: 3, t: "z" }); W.pump(3);
  const r = evs(a, "traido");
  assert.equal(r.length, 1, "complete: checked once");
  assert.equal(r[0].ok, false); assert.equal(r[0].dado, false);
  assert.match(String(r[0].motivo), /no vale/);
  assert.equal(evs(a, "bien").length, 0, "nothing was added");
  // a restart of the set (piece 0 again, or another `partes`) drops what was waiting
  send(a, "traer", { parte: 0, partes: 2, t: "a" }); W.pump(3);
  send(a, "traer", { parte: 0, partes: 2, t: "b" }); W.pump(3);
  send(a, "traer", { parte: 1, partes: 2, t: "c" }); W.pump(3);
  assert.equal(evs(a, "traido").length, 2);
  send(a, "traer", { parte: 0, partes: 2, t: "a" }); W.pump(3);
  send(a, "traer", { parte: 1, partes: 3, t: "c" }); W.pump(3);
  send(a, "traer", { parte: 2, partes: 3, t: "d" }); W.pump(3);
  assert.equal(evs(a, "traido").length, 2, "pieces of a different count never join an older set");
});

test("bienes contract: `traer` is the guest's own — pieces sent by one person never complete another's set", () => {
  const W = mundo(); const a = W.abrir(), b = W.abrir(); W.pump(3);
  send(a, "traer", { parte: 0, partes: 2, t: "a" }); W.pump(3);
  send(b, "traer", { parte: 1, partes: 2, t: "b" }); W.pump(3);
  assert.deepEqual([evs(a, "traido"), evs(b, "traido")], [[], []]);
});

test("bienes contract: the check route takes the bare receipt or the downloaded file and answers 422 to anything else, never naming an owner", () => {
  const W = mundo(); const a = W.abrir(); W.pump(3);
  W.dar(quien(a));
  const b = evs(a, "bien")[0], token = `${b.r1}${b.r2}${b.r3}`;
  const http = (cuerpo: string) => W.inst.features.http("POST", "/bienes/comprobar", {}, cuerpo) as { status?: number; body: Record<string, unknown> };
  const bare = http(token), file = http(JSON.stringify({ recibo: token }));
  for (const h of [bare, file]) { assert.equal(h.body.ok, true); assert.equal(h.body.nuestro, true); assert.equal(h.body.confiado, false); assert.equal(h.body.nombre, "Brújula"); assert.equal(h.body.mundo, "mundo.test"); }
  assert.ok(!JSON.stringify(bare.body).includes(quien(a)), "never says who");
  for (const malo of ["", "   ", "nb1.", "nb1.garbage", "{", "[]", JSON.stringify({ recibo: 5 }), JSON.stringify({ otro: token }), "null"]) {
    const h = http(malo);
    assert.equal(h.status, 422, JSON.stringify(malo));
    assert.equal(h.body.ok, false);
    assert.equal(typeof h.body.motivo, "string");
  }
  assert.equal(http(`  ${token}\n`).body.ok, true, "surrounding whitespace is fine");
});
