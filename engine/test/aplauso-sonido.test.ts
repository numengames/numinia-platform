// PAL1 · the «Aplaudir» gesture has its own sound (`aplauso`, CC0, made by tools/aplauso-sintetizar.ts). The server plays it where the
// clapper stands, to whoever is within OYE_M, once per gesture; no other gesture sounds; the files are the ones the catalogue names.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import gestosServer from "../features/gestos/server.ts";
import { crearSonido } from "../features/sonido/server.ts";
import { OYE_M } from "../features/sonido/feature.ts";
import { COMPARTIDOS } from "../apps/plaza/sonidos.ts";
import { VARIANTES, generar, SR } from "../tools/aplauso-sintetizar.ts";
import catalogo from "../features/sonido/catalogo.json" with { type: "json" };

const RAIZ = join(import.meta.dirname, "..");
const keeper = (id: string): GuestKeeper => ({ load: () => id, save: () => {} });

type Evento = { feature: string; event: string; msg: Record<string, unknown> };
function mundo(donde: [number, number][]) {
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, log: () => {}, identitySign: signer("una-clave-de-prueba-larga"), puede: () => true, features: [gestosServer, crearSonido({})] });
  const pages = donde.map((_, i) => {
    const t = inst.join(i), s = new ClientSession(t, { identity: keeper(`p${i}`) }), vistos: Evento[] = [];
    s.features.tap((feature, event, msg) => vistos.push({ feature, event, msg }));
    return { t, s, vistos };
  });
  const pump = (n = 2) => { for (let i = 0; i < n; i++) { for (const p of pages) p.t.flush(); inst.tick(); for (const p of pages) p.t.flush(); } };
  pump();
  donde.forEach(([x, z], i) => { const e = pages[i].s.entity; inst.sim.tf.cols.x[e] = fx(x); inst.sim.tf.cols.z[e] = fx(z); });
  pump();
  const suena = (i: number) => pages[i].vistos.filter((v) => v.feature === "sonido" && v.event === "suena" && v.msg.sonido === "aplauso").map((v) => v.msg);
  return { pages, pump, suena };
}

test("aplauso: clapping sounds once, where the clapper stands, for those within range and not for those far away", () => {
  const W = mundo([[0, 0], [10, 0], [5 * OYE_M, 0]]);
  W.pages[0].s.features.send("gestos", "hacer", { gesto: "aplaudir" });
  W.pump(3);
  assert.equal(W.suena(0).length, 1, "the clapper hears it");
  assert.equal(W.suena(1).length, 1, "so does the one beside");
  assert.equal(W.suena(2).length, 0, "the one far away does not");
  const m = W.suena(1)[0];
  assert.equal(m.espacial, true, "heard where it happens, not in the head");
  assert.ok(Math.abs(Number(m.x)) < 1 && Math.abs(Number(m.z)) < 1, "at the clapper");
  assert.equal(W.suena(0)[0].semilla, m.semilla, "one seed: the same round of claps on every page");
});

test("aplauso: other gestures make no sound of the house", () => {
  const W = mundo([[0, 0], [10, 0]]);
  for (const gesto of ["saludar", "bailar"]) { W.pages[0].s.features.send("gestos", "hacer", { gesto }); W.pump(30); }
  const sonidos = W.pages[1].vistos.filter((v) => v.feature === "sonido" && v.event === "suena");
  assert.deepEqual(sonidos, [], "only the clap has a sound");
});

test("aplauso: the page does not play it by itself (the server sends it)", () => {
  assert.ok(COMPARTIDOS.includes("aplauso"));
});

test("aplauso: the catalogue row is CC0, own work, with three variants whose files are what it says", () => {
  const s = (catalogo as { sonidos: { id: string; licencia: string; autor: string[]; bus: string; texto: string; variantes: { fichero: string; sha256: string; bytes: number; respaldo: string; respaldo_sha256: string }[] }[] }).sonidos.find((x) => x.id === "aplauso");
  assert.ok(s, "no «aplauso» row");
  assert.equal(s.licencia, "CC0-1.0");
  assert.equal(s.bus, "efectos");
  assert.deepEqual(s.autor, ["Numinia (obra propia)"]);
  assert.equal(s.variantes.length, VARIANTES.length);
  for (const v of s.variantes) {
    assert.equal(createHash("sha256").update(readFileSync(join(RAIZ, v.fichero))).digest("hex"), v.sha256);
    assert.equal(createHash("sha256").update(readFileSync(join(RAIZ, v.respaldo))).digest("hex"), v.respaldo_sha256);
  }
});

test("aplauso: the synthesis is deterministic and holds four separate claps ~0.3 s apart in every variant", () => {
  for (const v of VARIANTES) {
    const a = generar(v), b = generar(v);
    assert.deepEqual(a, b, "same samples every run");
    // envelope in 5 ms windows; a clap = a window above 40 % of the peak that crosses up, at least 0.15 s after the last one
    const w = Math.round(0.005 * SR), env: number[] = [];
    for (let i = 0; i + w <= a.length; i += w) { let m = 0; for (let k = 0; k < w; k++) m = Math.max(m, Math.abs(a[i + k])); env.push(m); }
    const pico = Math.max(...env), ataques: number[] = [];
    env.forEach((m, i) => { if (m > pico * 0.4 && (i === 0 || env[i - 1] <= pico * 0.4) && (!ataques.length || i * 0.005 - ataques[ataques.length - 1] > 0.15)) ataques.push(i * 0.005); });
    assert.equal(ataques.length, 4, `four claps, found ${ataques.length}`);
    for (let i = 1; i < 4; i++) assert.ok(ataques[i] - ataques[i - 1] > 0.26 && ataques[i] - ataques[i - 1] < 0.36, `gap ${i}: ${ataques[i] - ataques[i - 1]}`);
    assert.ok(pico <= 0.8 + 1e-6 && pico > 0.5, `peak about −2 dBFS: ${pico}`);
  }
  assert.notDeepEqual(generar(VARIANTES[0]), generar(VARIANTES[1]), "variants differ");
});
