// figuras: the training dummies are drawn as standing people (house avatars, CC0) instead of painted blocks, and the QA world's round
// figures stand level with a mouth. Presentation only: the hit volume (the sheet's box), the blows and the armour are untouched.
// What this reads: the client's asking (view.figura / figuraGolpe, the block as a stand-in until the avatar arrives), the pure
// rules of the figure (height, lean), the species → avatar table (licences) and the QA Range template's round figures.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import type { FiguraVista, PlacedObject } from "../packages/feature/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { crearLucha } from "../features/lucha/server.ts";
import { crearCliente } from "../features/lucha/client.ts";
import { BESTIARIO } from "../features/lucha/bestiario.ts";
import { FIGURAS } from "../features/lucha/figuras.ts";
import { ENFRIAMIENTO_TICKS } from "../features/lucha/feature.ts";
import { BRAZOS_RAD, CORONA, GOLPE_RAD, GOLPE_S, escalaPara, inclinacion } from "../packages/render/src/figuras-medidas.ts";
import { urlAvatarDeCasa } from "../apps/plaza/catalogo-avatares.ts";
import catalogo from "../activos/avatares/catalogo.json" with { type: "json" };

const sign = signer("una-clave-de-prueba-larga");
type Keeper = GuestKeeper & { token: string | null };
const keeper = (): Keeper => { const k = { token: null as string | null, load: () => k.token, save: (t: string) => { k.token = t; } }; return k; };
const M = { id: "m1", especie: "muneco-armadura", x: 10, z: 0, y: 0 }, KEY = "c:m1";

type Llamada = { key: string; f: FiguraVista | null };
/** A world with one dummy and a view that may offer figures: `lista` = the avatar has arrived (view.figura answers true). */
function mundo(o: { vista: boolean; reducido?: boolean } = { vista: true }) {
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: [crearLucha({ criaturas: [M], semilla: 7 })], log: () => {}, identitySign: sign });
  const hora = { now: 1_000_000 };
  const placed: { key: string; o: PlacedObject | null }[] = [], llamadas: Llamada[] = [], golpes: string[] = [], oyentes: (() => void)[] = [];
  const est = { lista: false };
  const t = inst.join(0), cli = crearCliente(undefined, () => hora.now);
  const view = {
    label() {}, bounce() {}, tag() {}, numero() {}, here: () => ({ x: 11, y: 0, z: 0 }), movimientoReducido: () => o.reducido === true,
    place: (key: string, p: PlacedObject | null) => { placed.push({ key, o: p }); },
    ...(o.vista ? {
      figura: (key: string, f: FiguraVista | null, listo?: () => void) => { llamadas.push({ key, f }); if (listo) oyentes.push(listo); return f !== null && est.lista; },
      figuraGolpe: (key: string) => { golpes.push(key); },
    } : {}),
  };
  const s = new ClientSession(t, { features: [cli.part], identity: keeper(), view });
  const pump = (n = 1) => { for (let i = 0; i < n; i++) { hora.now += 50; t.flush(); inst.tick(); t.flush(); } };
  pump(2); inst.sim.tf.cols.x[s.entity] = fx(11); inst.sim.tf.cols.z[s.entity] = fx(0); pump(12);
  return { inst, l: cli.lucha, pump, placed, llamadas, golpes, est, llegada: () => { est.lista = true; for (const fn of oyentes.splice(0)) fn(); } };
}
const ultimoPlace = (w: { placed: { key: string; o: PlacedObject | null }[] }, key: string) => [...w.placed].reverse().find((p) => p.key === `lucha:${key}`)?.o;

test("figura: until the avatar arrives the block stands in; once it has, the block goes and the figure stands where the dummy is", () => {
  const w = mundo();
  assert.ok(w.llamadas.length > 0, "the page asked for a figure");
  const f = w.llamadas.at(-1)!.f!;
  assert.equal(w.llamadas.at(-1)!.key, `lucha:${KEY}`);
  assert.deepEqual({ avatar: f.avatar, x: f.x, y: f.y, z: f.z, ry: f.ry }, { avatar: "polybot", x: 10, y: 0, z: 0, ry: 180 });
  assert.equal(f.alto, BESTIARIO["muneco-armadura"].caja.alto, "as tall as its hit box");
  assert.ok(ultimoPlace(w, KEY), "while the file is on its way the block is drawn");
  w.llegada();
  assert.equal(ultimoPlace(w, KEY), null, "the file came: the block is taken away");
  assert.equal(w.llamadas.at(-1)!.f !== null, true);
});

test("figura: the other dummy is the skeleton; a creature with no figure never asks", () => {
  assert.deepEqual(Object.keys(FIGURAS).sort(), Object.entries(BESTIARIO).filter(([, f]) => f.entrenamiento).map(([id]) => id).sort(), "every training dummy has a figure and nothing else does");
  assert.equal(FIGURAS["muneco-entrenamiento"].avatar, "skelly");
  const w = mundo();
  assert.ok(w.llamadas.every((c) => c.key === `lucha:${KEY}`));
});

test("figura: a blow leans the figure (no white flash on a block that is not drawn); «reduce motion» leaves it still", () => {
  const w = mundo(); w.llegada();
  const antes = w.placed.length;
  w.l.golpear(KEY); w.pump(2);
  assert.ok(w.golpes.includes(`lucha:${KEY}`), "the figure was told it was hit");
  assert.equal(w.placed.slice(antes).some((p) => p.o && (p.o as { color?: string }).color === "#ffffff"), false, "the block is not flashed while the figure stands");
  const q = mundo({ vista: true, reducido: true }); q.llegada();
  q.l.golpear(KEY); q.pump(2);
  assert.deepEqual(q.golpes, [], "with reduce motion nothing moves");
});

test("figura: a page whose view cannot draw figures keeps the block, hit flash included", () => {
  const w = mundo({ vista: false });
  assert.equal(w.llamadas.length, 0);
  const b = ultimoPlace(w, KEY);
  assert.ok(b && b.sy === BESTIARIO["muneco-armadura"].caja.alto, "the block at the box's height");
  const antes = w.placed.length;
  w.l.golpear(KEY); w.pump(2);
  assert.ok(w.placed.slice(antes).some((p) => p.o && (p.o as { color?: string }).color === "#ffffff"), "the old flash still happens");
  w.pump(ENFRIAMIENTO_TICKS);
});

test("figura: height and lean are plain numbers", () => {
  assert.ok(Math.abs(escalaPara(1.5, 1.8) * 1.5 * CORONA - 1.8) < 1e-9, "the crown reaches the asked height");
  assert.equal(escalaPara(0, 1.8), 1, "a model with no head bone is left as it is");
  assert.equal(inclinacion(0), 0);
  assert.equal(inclinacion(GOLPE_S), 0, "the lean starts from the upright");
  assert.ok(Math.abs(inclinacion(GOLPE_S / 2) - GOLPE_RAD) < 1e-9, "its peak is halfway");
  assert.ok(inclinacion(GOLPE_S * 0.1) < inclinacion(GOLPE_S * 0.5), "and it comes back");
  assert.ok(BRAZOS_RAD > 1 && BRAZOS_RAD < 1.5, "the arms hang from the T-pose (about 70°)");
});

test("figura: the avatars are house ones with a free licence, found by id in the whole catalogue", () => {
  for (const f of Object.values(FIGURAS)) {
    const m = catalogo.modelos.find((x) => x.id === f.avatar);
    assert.ok(m, `${f.avatar} is in the house catalogue`);
    assert.equal(m!.licencia, "CC0");
    assert.equal(urlAvatarDeCasa("http://h", new URLSearchParams(), f.avatar), `http://h/a/${m!.sha256}.vrm`);
  }
  assert.equal(urlAvatarDeCasa("http://h", new URLSearchParams(), "nadie"), null);
  assert.equal(urlAvatarDeCasa("http://h", new URLSearchParams("sinavatares"), "skelly"), null, "?sinavatares = capsules only");
});

// ---------- the QA Range's round figures: level, facing the plaza, with a mouth ----------
type Linea = { op: string; key: string; value: Record<string, unknown> & { nombre?: string; modelo?: string; x?: number; y?: number; z?: number; ry?: number } };
const filas = readFileSync(new URL("../plantillas/qa-range/datos/objetos.jsonl", import.meta.url), "utf8").trim().split("\n").map((l) => JSON.parse(l) as Linea);
const objetos = filas.filter((l) => l.op === "s");
const biblioteca = JSON.parse(readFileSync(new URL("../features/objetos/biblioteca.json", import.meta.url), "utf8")).modelos as { id: string; modelo: string }[];
const casa = (id: string) => biblioteca.find((b) => b.id === id)!.modelo;

test("QA Range: the six round figures stand at one height, turned to the plaza", () => {
  const f = objetos.filter((o) => /^(Big r|R)ound figure/.test(String(o.value.nombre)) && !/ boca$/.test(String(o.value.nombre)));
  assert.equal(f.length, 6);
  assert.deepEqual([...new Set(f.map((o) => o.value.y))], [0.255], "same base height: their lowest point (0.2353 under the origin) rests on the 0.02 floor");
  assert.deepEqual([...new Set(f.map((o) => o.value.ry))], [0], "the face looks +z, towards where people come from");
});

test("QA Range: every rich figure has its mouth, in the same pose; the black-and-white one has its own", () => {
  const cuerpos = objetos.filter((o) => [casa("bolita-rica-ambar"), casa("bolita-rica-turquesa"), casa("bolita-rica-coral"), casa("bolita-rica-verde"), casa("bolita-rica-mayor")].includes(String(o.value.modelo)));
  assert.equal(cuerpos.length, 5);
  for (const c of cuerpos) {
    const boca = objetos.find((o) => o.value.nombre === `${c.value.nombre} boca`);
    assert.ok(boca, `${c.value.nombre} has a mouth`);
    assert.equal(boca!.value.modelo, casa("bolita-rica-boca"));
    assert.deepEqual([boca!.value.x, boca!.value.y, boca!.value.z, boca!.value.ry], [c.value.x, c.value.y, c.value.z, c.value.ry], "the same pose as the body");
    assert.ok(String(boca!.value.nombre).length <= 60);
  }
  assert.equal(objetos.filter((o) => o.value.modelo === casa("bolita-rica-boca")).length, 5, "the smile is not added to the black-and-white one");
});

test("QA Range: the smiles were appended, no existing id moved", () => {
  const ids = objetos.map((o) => o.key), boca = objetos.filter((o) => / boca$/.test(String(o.value.nombre))).map((o) => o.key);
  assert.equal(new Set(ids).size, ids.length, "ids are unique");
  const DESPUES = ["Dice tower", "Dice tray table", "Sign: dice", "Sign: mechanisms", "Sign: directing", "Sign: ursa corner"]; // appended after the mouths, so no id moved
  const fin = objetos.findIndex((o) => o.value.nombre === DESPUES[DESPUES.length - 1]) + 1; // the auditorium's pieces were appended after this one
  assert.deepEqual(ids.slice(fin - 5 - DESPUES.length, fin - DESPUES.length), boca, "the mouths are the five things before the ones appended after them");
  assert.deepEqual(ids.slice(fin - DESPUES.length, fin).map((k) => objetos.find((o) => o.key === k)?.value.nombre), DESPUES, "the dice tower, its table and the signs of the places added later came after the mouths");
  assert.equal(objetos.find((o) => o.key === "o8")?.value.nombre, "Round figure, black and white, on black", "o8 is still the same thing");
  assert.equal(objetos.find((o) => o.key === "od")?.value.nombre, "Big round figure on blue");
  assert.equal(filas.find((l) => l.key === "siguiente")?.value as unknown, ids.length + 1, "the next free id follows the last mouth");
});
