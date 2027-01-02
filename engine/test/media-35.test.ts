// Sound emitters with their own area (features/objetos `area`, packages/render/src/area-sonora.ts, medios.ts): the server decides and keeps the
// area, a world saved before it sounds as it did, and what is heard stops at the shape's limits, the storey above included. The audio core and
// the voice pool are the real ones over a fake AudioContext: nothing here says how it sounds in a browser, only which graph is built and its gains.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as THREE from "three/webgpu";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { ClientPart } from "../packages/feature/src/index.ts";
import { FileStorage } from "../packages/server/src/datos.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import { aDibujo, crearCliente } from "../features/objetos/client.ts";
import { objetos, LIMITES_AREA } from "../features/objetos/feature.ts";
import { bordeUtil, dibujoDeArea, nivelEnArea, type AreaSonora } from "../packages/render/src/area-sonora.ts";
import { ALTO_M, colocacion, distanciaAlBorde } from "../packages/render/src/burbujas-politica.ts";
import { crearNucleo } from "../packages/render/src/audio/nucleo.ts";
import { crearVoces } from "../packages/render/src/audio/voces.ts";
import { conectar } from "../packages/render/src/audio/oyente.ts";
import { cargarSonido, ponerGrafo, RADIO_SONIDO_MAX, type Opciones } from "../packages/render/src/medios.ts";
import { crearCargaMedios } from "../packages/render/src/vista/carga-medios.ts";
import { carpeta } from "./util/tmp.ts";

const AREA = (p: Partial<AreaSonora> = {}): AreaSonora => ({ forma: "cilindro", altura: 3, escucha: "uniforme", inicio: 0.5, borde: 0, ...p });
const O = { x: 0, y: 0, z: 0 };
const EARS = 1.6;

// ---------- the shape ----------

test("area: each shape is heard inside and silent just outside its limits", () => {
  const at = (a: AreaSonora, x: number, y: number) => nivelEnArea(a, 5, O, { x, y, z: 0 });
  const esfera = AREA({ forma: "esfera" }), cupula = AREA({ forma: "cupula" }), cilindro = AREA();
  assert.equal(at(esfera, 4.99, 0), 1); assert.equal(at(esfera, 5.01, 0), 0);
  assert.equal(at(esfera, 0, -4.9), 1, "a sphere also reaches below its source"); assert.equal(at(esfera, 0, 5.01), 0);
  assert.equal(at(cupula, 0, 4.99), 1); assert.equal(at(cupula, 4, 4), 0); assert.equal(at(cupula, 0, -1), 0, "a dome has nothing below its floor");
  assert.equal(at(cilindro, 4.99, 2.9), 1, "a cylinder keeps its radius up to the top"); assert.equal(at(cilindro, 5.01, 1), 0);
  assert.equal(at(cilindro, 0, 3.01), 0); assert.equal(at(cilindro, 0, -1), 0);
});

test("area: another storey, above or below, hears nothing; a taller cylinder does reach it", () => {
  const above = { x: 0, y: 3 + EARS, z: 0 }, below = { x: 0, y: -3 + EARS, z: 0 };
  assert.equal(nivelEnArea(AREA(), 8, O, { x: 0, y: EARS, z: 0 }), 1);
  for (const escucha of ["uniforme", "espacial"] as const) for (const p of [above, below]) assert.equal(nivelEnArea(AREA({ escucha }), 8, O, p), 0);
  assert.equal(nivelEnArea(AREA({ altura: 6 }), 8, O, above), 1);
});

test("area: the soft edge goes from full to nothing without a step, at the wall and at the top", () => {
  const a = AREA({ altura: 10, borde: 2 });
  let antes = 1;
  for (let x = 0; x <= 5.2; x += 0.05) {
    const v = nivelEnArea(a, 5, O, { x, y: 1, z: 0 });
    assert.ok(v <= antes + 1e-9 && antes - v < 0.05, `a step at ${x.toFixed(2)} m: ${antes} -> ${v}`); antes = v;
  }
  assert.equal(antes, 0);
  assert.equal(nivelEnArea(a, 5, O, { x: 3, y: 1, z: 0 }), 1);
  assert.equal(nivelEnArea(a, 5, O, { x: 0, y: 9, z: 0 }), 0.5, "halfway through the edge at the top");
  assert.equal(bordeUtil(AREA({ altura: 3, borde: 50 }), 20), 1.5, "an edge wider than the shape still leaves full volume somewhere");
});

test("area: espacial starts to fall at `inicio`; uniforme does not fall", () => {
  const p = (x: number) => ({ x, y: 1, z: 0 }), e = AREA({ escucha: "espacial", inicio: 0.5 });
  assert.equal(nivelEnArea(e, 10, O, p(5)), 1); assert.equal(nivelEnArea(e, 10, O, p(7.5)), 0.5);
  assert.equal(nivelEnArea(AREA(), 10, O, p(7.5)), 1);
  assert.equal(nivelEnArea(AREA({ escucha: "espacial", inicio: 1 }), 10, O, p(9.9)), 1, "1 = only the edge lowers it");
});

test("area: broken numbers are silence, never NaN", () => {
  for (const v of [nivelEnArea(AREA(), NaN, O, O), nivelEnArea(AREA(), 5, O, { x: NaN, y: 0, z: 0 }), nivelEnArea(AREA({ altura: NaN }), 5, O, O), nivelEnArea(AREA({ borde: NaN }), 5, O, O)]) assert.ok(v === 0 || v === 1, String(v));
});

test("area: what is drawn is what is heard, and the AIs' bubbles keep their size", () => {
  const c = dibujoDeArea(AREA({ altura: 4 }), 5);
  assert.equal(c.dy + c.sy / 2, 4, "the top of the drawing is the height asked for"); assert.equal(c.sx, 5);
  assert.equal(dibujoDeArea(AREA({ forma: "esfera" }), 5).dy, 0);
  assert.deepEqual(colocacion("cilindro", 5), colocacion("cilindro", 5, ALTO_M));
  assert.equal(distanciaAlBorde("cilindro", 5, O, { x: 0, y: ALTO_M + 1, z: 0 }), 1);
  assert.equal(LIMITES_AREA.radio[1], RADIO_SONIDO_MAX, "the editor's top radius is the one the renderer plays");
});

// ---------- the server ----------

const SONIDO = "a".repeat(64);
/** A row as a world saved it before this change: no area field at all. */
const fila = (key: string, tipo: "sonido" | "modelo") => JSON.stringify({ t: "2026-12-05T00:00:00.000Z", v: objetos.version, op: "s", key, value: {
  modelo: SONIDO, x: 1, y: 0, z: 2, rx: 0, ry: 0, rz: 0, sx: 6, sy: 6, sz: 6, nombre: key, decorado: false, fijado: false, animar: true, tipo, ext: tipo === "sonido" ? "mp3" : "glb", oculto: true, volumen: 0.5,
  solido: false, colision: "ninguna", bx0: 0, by0: 0, bz0: 0, bx1: 0, by1: 0, bz1: 0, alcance: "burbuja", radio: 8, grupo: "auto", huecoAncho: 0, huecoAlto: 0, huecoLleno: false, enlace: "" } });

function mundo(dir: string, construye = true) {
  const disco = new FileStorage(dir);
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: [crearObjetos(undefined, [], [], "en")], storage: disco, puede: (_w, accion) => construye && accion === "construir" });
  const t = inst.join(0), cli = crearCliente(), rech: string[] = [];
  const s = new ClientSession(t, { features: [cli.part as ClientPart], view: { label() {}, bounce() {}, place() {}, here: () => O } });
  s.features.tap((f, e, m) => { if (f === "objetos" && e === "rechazado") rech.push(String(m.motivo)); });
  const pump = () => { for (let i = 0; i < 3; i++) { t.flush(); inst.tick(); t.flush(); } };
  pump();
  return { s, cli, pump, rech, disco, ver: (id: string) => s.features.stateOf("objetos").get(id)! };
}
const viejo = () => { const dir = carpeta("media-35-"); writeFileSync(join(dir, "objetos.jsonl"), [fila("a1", "sonido"), fila("a2", "modelo")].join("\n") + "\n"); return dir; };

test("server: a sound saved before areas loads as `auto` and is drawn exactly as before", () => {
  const W = mundo(viejo()), o = W.ver("a1");
  assert.equal(o.areaForma, "auto"); assert.equal(o.sx, 6); assert.equal(o.volumen, 0.5);
  assert.equal("area" in aDibujo(o), false, "no area reaches the renderer: the sphere of always");
});

test("server: the area is set in one step, kept by the other verbs, undone in one step and still there after a restart", async () => {
  const dir = viejo(), W = mundo(dir);
  assert.deepEqual(W.cli.constructor.area({ forma: "cilindro", radio: 9, altura: 4.5, escucha: "uniforme", borde: 2 }, "a1"), { ok: true }); W.pump();
  const puesta = { forma: "cilindro", altura: 4.5, escucha: "uniforme", inicio: 0.5, borde: 2 };
  assert.deepEqual((aDibujo(W.ver("a1")) as { area?: unknown }).area, puesta);
  const nine = (v: unknown) => assert.ok(Math.abs(Number(v) - 9) < 1e-9, String(v)); // the scale is rounded to its step in floating point
  nine(W.ver("a1").sx); nine(W.ver("a1").sy);
  W.s.features.send("objetos", "girar", { id: "a1", grados: 90 }); W.pump();
  W.cli.constructor.area({ altura: 6 }, "a1"); W.pump();
  assert.deepEqual((aDibujo(W.ver("a1")) as { area?: unknown }).area, { ...puesta, altura: 6 }, "only what was given changed");
  nine(W.ver("a1").sx); /* no radius given: the one it has */ assert.equal(W.ver("a1").volumen, 0.5);
  W.s.features.send("objetos", "deshacer", {}); W.pump();
  assert.equal(W.ver("a1").areaAltura, 4.5);
  await W.disco.flush();
  assert.match(readFileSync(join(dir, "objetos.jsonl"), "utf8"), /"areaForma":"cilindro"/);
  assert.deepEqual((aDibujo(mundo(dir).ver("a1")) as { area?: unknown }).area, puesta);
});

test("server: who may not build changes nothing, and only a sound has an area", () => {
  const cerrado = mundo(viejo(), false);
  cerrado.s.features.send("objetos", "area", { id: "a1", areaForma: "cupula", areaAltura: 3, areaEscucha: "espacial", areaInicio: 0.5, areaBorde: 1, radio: 20 }); cerrado.pump();
  assert.equal(cerrado.ver("a1").areaForma, "auto"); assert.equal(cerrado.ver("a1").sx, 6);
  const W = mundo(viejo());
  W.cli.constructor.area({ forma: "cupula" }, "a2"); W.pump();
  assert.equal(W.ver("a2").areaForma, "auto"); assert.match(W.rech.join(), /«a2» is not a sound/);
  assert.equal(W.cli.constructor.area({ forma: "cupula" }, "nope").ok, false);
});

// ---------- the audio ----------

type Nodo = { tipo: string; sale: Nodo[]; [k: string]: unknown };
type Param = { value: number };
function banco() {
  const nodos: Nodo[] = [], arranques: number[] = [];
  const param = (value: number) => ({ value, setValueAtTime(x: number) { this.value = x; }, setTargetAtTime(x: number) { this.value = x; } });
  const nodo = (tipo: string, extra: Record<string, unknown> = {}): Nodo => { const n: Nodo = { tipo, sale: [], connect(d: Nodo) { n.sale.push(d); return d; }, disconnect() { n.sale.length = 0; }, ...extra }; nodos.push(n); return n; };
  const ctx = {
    state: "running", currentTime: 0, sampleRate: 48000, destination: nodo("destino"), listener: {},
    createGain: () => nodo("gain", { gain: param(1) }),
    createBiquadFilter: () => nodo("filtro", { type: "", frequency: param(350), Q: param(1) }),
    createPanner: () => nodo("panner", { rolloffFactor: 1, positionX: param(0), positionY: param(0), positionZ: param(0) }),
    createBufferSource: () => nodo("fuente", { buffer: null, loop: false, playbackRate: param(1), onended: null, start() { arranques.push(1); }, stop() {} }),
    createMediaElementSource: () => nodo("medio"),
    createDynamicsCompressor: () => nodo("limitador", { threshold: param(0), knee: param(30), ratio: param(12), attack: param(0), release: param(0) }),
    decodeAudioData: async () => ({ length: 48000 * 5, duration: 5, numberOfChannels: 1, sampleRate: 48000 }),
    suspend: async () => {}, resume: async () => {}, addEventListener() {},
  };
  const nucleo = crearNucleo({ crear: () => ctx as unknown as AudioContext, hayGesto: () => true, trasGesto: (fn) => fn(), enCadaGesto: () => {}, visibilidad: () => false });
  const voces = crearVoces({ nucleo, nivel: "A", traer: async () => new ArrayBuffer(64), medio: () => elemento() as unknown as HTMLMediaElement });
  ponerGrafo({ nucleo, voces, conectar });
  /** The gain of the voice itself: what the last source started is plugged into. */
  const nivel = () => ((nodos.filter((n) => n.tipo === "fuente" || n.tipo === "medio").at(-1)!.sale[0] as unknown as { gain: Param }).gain.value);
  return { nodos, arranques, voces, nivel, panners: () => nodos.filter((n) => n.tipo === "panner") };
}
const elemento = (duration = 5) => ({ src: "", crossOrigin: "", preload: "", loop: false, muted: false, volume: 1, currentTime: 0, paused: true, duration, error: null, play() { this.paused = false; return Promise.resolve(); }, pause() { this.paused = true; }, load() {}, setAttribute() {}, removeAttribute() {}, addEventListener() {}, removeEventListener() {} });
const OPC = (p: Partial<Opciones> = {}): Opciones => ({ hidden: false, volume: 1, reach: "burbuja", radius: 8, bus: "musica", ...p });
const cosa = (radio: number) => { const g = new THREE.Group(); g.scale.setScalar(radio); return g; };
const espera = () => new Promise<void>((ok) => setTimeout(ok, 0));

for (const dur of [5, 600]) test(`audio: walking through an area moves the gain of the same voice, leaving it stops it (${dur} s file)`, async () => {
  const b = banco();
  let area: AreaSonora | undefined = AREA({ altura: 3, borde: 2 });
  const m = cargarSonido("s.mp3", () => false, { area: () => area, medio: () => elemento(dur) as unknown as HTMLMediaElement, ahora: () => 1_000_000_000, monotono: () => 0 });
  const g = cosa(10), en = (x: number, y = EARS, o = OPC({ volume: 0.8 })) => m.actualizar(g, { x, y, z: 0 }, o);
  for (let i = 0; i < 4; i++) { en(0, 1.5); await espera(); }
  assert.equal(b.voces.estado().reales, 1);
  assert.equal(b.panners().length, 0, "uniforme: no panner, so no left or right");
  const lleno = b.nivel(), voces = b.nodos.length;
  en(9, 1.5);
  assert.ok(b.nivel() > 0 && b.nivel() < lleno, "inside the soft edge it is lower");
  assert.equal(b.nodos.length, voces, "and it is the same voice: nothing was rebuilt");
  en(0, 3 + EARS); assert.equal(b.voces.estado().reales, 0, "the storey above hears nothing");
  en(0, 3 + EARS, OPC({ reach: "zona" })); await espera(); await espera(); assert.equal(b.voces.estado().reales, 1, "«the whole zone» ignores the shape, as always");
  en(0, 1.5); await espera(); await espera();
  area = AREA({ escucha: "espacial" }); en(0, 1.5); await espera(); await espera();
  assert.equal(b.panners().length, 1, "espacial, changed live: now it has a direction");
  assert.equal(b.panners()[0].rolloffFactor, 0, "the area sets the volume; the panner must not lower it twice");
  area = undefined; en(0, 1.5); await espera(); await espera();
  assert.equal(b.panners().at(-1)!.rolloffFactor, 3, "back to `auto`: the sphere of always");
  m.soltar(); assert.equal(b.voces.estado().reales, 0);
});

test("audio: with the person known, the person decides who is inside, not the camera behind them", async () => {
  const b = banco();
  let persona = { x: 0, y: EARS, z: 0 };
  const m = cargarSonido("s.mp3", () => false, { persona: () => persona, area: () => AREA(), medio: () => elemento() as unknown as HTMLMediaElement, ahora: () => 1_000_000_000, monotono: () => 0 });
  const camara = { x: 0, y: 3.5, z: 0 }, g = cosa(6);
  for (let i = 0; i < 4; i++) { m.actualizar(g, camara, OPC()); await espera(); }
  assert.equal(b.voces.estado().reales, 1, "the camera is over the ceiling, the person is inside");
  persona = { x: 0, y: 3 + EARS, z: 0 };
  m.actualizar(g, { x: 0, y: 1, z: 0 }, OPC());
  assert.equal(b.voces.estado().reales, 0, "the person is upstairs, wherever the camera is");
  m.soltar();
});

test("audio: the skin shows the area upright and in metres whatever the turn and scale of the thing", () => {
  ponerGrafo(null);
  const m = cargarSonido("s.mp3", () => false, { grafo: () => new Promise(() => {}), area: () => AREA({ altura: 4 }) });
  const g = cosa(6); g.position.set(3, 1, 0); g.rotation.set(1, 0.5, 0.2); g.add(m.obj);
  m.actualizar(g, O, OPC());
  g.updateMatrixWorld(true);
  const caja = new THREE.Box3().setFromObject(m.obj, true), c = dibujoDeArea(AREA({ altura: 4 }), 6);
  assert.ok(Math.abs(caja.max.y - 5) < 1e-6, `top at ${caja.max.y}`); assert.ok(Math.abs(caja.min.y - (1 + c.dy - c.sy / 2)) < 1e-6);
  assert.ok(Math.abs(caja.max.x - 9) < 0.05, `side at ${caja.max.x}`);
  m.soltar();
});

test("whole path: what the server keeps reaches the voice through the page's own loader", async () => {
  const b = banco(), W = mundo(viejo());
  const g = globalThis as { Audio?: unknown; document?: unknown }, AudioDeAntes = g.Audio, documentDeAntes = g.document;
  g.Audio = function () { return elemento(5); };
  g.document = { createElement: () => ({ canPlayType: () => "maybe" }) }; // «can this browser play .mp3?»
  try {
    W.cli.constructor.area({ forma: "cilindro", altura: 3, radio: 6, escucha: "uniforme", borde: 0 }, "a1"); W.pump();
    const want = aDibujo(W.ver("a1")), group = cosa(want.sx); group.position.set(want.x, want.y, want.z);
    const slot = { group, want, model: want.model, loaded: false, failed: false } as never as import("../packages/render/src/vista/ranura.ts").Slot;
    const carga = crearCargaMedios({ things: new Map([["objetos:a1", slot]]), assetUrl: (x) => `/a/${x}.glb`, nivel: () => "A" as never, verOcultos: () => false, radioDe: () => 1, empieza() {}, acaba() {} });
    carga.cargarMedio("objetos:a1", slot);
    for (let i = 0; i < 50 && !slot.medio; i++) await espera();
    assert.ok(slot.medio, "the loader brought the sound");
    const oir = async (y: number) => { for (let i = 0; i < 4; i++) { slot.medio!.actualizar(group, { x: want.x, y, z: want.z }, OPC({ volume: want.volume })); await espera(); } return b.voces.estado().reales; };
    assert.equal(await oir(EARS), 1); assert.equal(b.panners().length, 0);
    assert.equal(await oir(3 + EARS), 0, "the storey above");
    slot.medio!.soltar();
  } finally { g.Audio = AudioDeAntes; g.document = documentDeAntes; }
});
