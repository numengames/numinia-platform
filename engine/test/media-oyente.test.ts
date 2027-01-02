// Who is inside a sound's area (the person, not an orbiting camera; the head in XR) and the inspector's area controls. The object pipeline,
// the loader, the audio core and the voice pool are the real ones over a fake AudioContext and a fake DOM: nothing here says how it sounds or looks.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { crearObjetos } from "../packages/render/src/vista/objetos.ts";
import { crearNucleo } from "../packages/render/src/audio/nucleo.ts";
import { crearVoces } from "../packages/render/src/audio/voces.ts";
import { conectar } from "../packages/render/src/audio/oyente.ts";
import { ponerGrafo } from "../packages/render/src/medios.ts";
import { OIDO_M, type AreaSonora } from "../packages/render/src/area-sonora.ts";
import { LIMITES_AREA } from "../features/objetos/feature.ts";
import { crearControlesArea } from "../apps/plaza/constructor-area.ts";
import type { CambioArea } from "../apps/plaza/constructor-tipos.ts";

function ponerAudio() {
  const param = (value: number) => ({ value, setValueAtTime(x: number) { this.value = x; }, setTargetAtTime(x: number) { this.value = x; } });
  const nodo = (extra: Record<string, unknown> = {}) => ({ connect(d: unknown) { return d; }, disconnect() {}, ...extra });
  const ctx = {
    state: "running", currentTime: 0, sampleRate: 48000, destination: nodo(), listener: {},
    createGain: () => nodo({ gain: param(1) }),
    createBiquadFilter: () => nodo({ type: "", frequency: param(350), Q: param(1) }),
    createPanner: () => nodo({ positionX: param(0), positionY: param(0), positionZ: param(0) }),
    createBufferSource: () => nodo({ buffer: null, loop: false, playbackRate: param(1), onended: null, start() {}, stop() {} }),
    createMediaElementSource: () => nodo(),
    createDynamicsCompressor: () => nodo({ threshold: param(0), knee: param(30), ratio: param(12), attack: param(0), release: param(0) }),
    decodeAudioData: async () => ({ length: 48000 * 5, duration: 5, numberOfChannels: 1, sampleRate: 48000 }),
    suspend: async () => {}, resume: async () => {}, addEventListener() {},
  };
  const nucleo = crearNucleo({ crear: () => ctx as unknown as AudioContext, hayGesto: () => true, trasGesto: (fn) => fn(), enCadaGesto: () => {}, visibilidad: () => false });
  const voces = crearVoces({ nucleo, nivel: "A", traer: async () => new ArrayBuffer(64), medio: () => elemento() as unknown as HTMLMediaElement });
  ponerGrafo({ nucleo, voces, conectar });
  return voces;
}
const elemento = () => ({ src: "", crossOrigin: "", preload: "", loop: false, volume: 1, currentTime: 0, paused: true, duration: 5, error: null, play() { this.paused = false; return Promise.resolve(); }, pause() { this.paused = true; }, load() {}, setAttribute() {}, removeAttribute() {}, addEventListener() {}, removeEventListener() {} });
const espera = () => new Promise<void>((ok) => setTimeout(ok, 0));

test("third person and XR: through the page's object loader, the person (in XR the head) decides who is inside", async () => {
  const voces = ponerAudio();
  const g = globalThis as { Audio?: unknown; document?: unknown }, AudioDeAntes = g.Audio, documentDeAntes = g.document;
  g.Audio = function () { return elemento(); };
  g.document = { createElement: () => ({ canPlayType: () => "maybe" }) };
  try {
    let yo = { x: 0, y: 0, z: 0 }, xr = false;
    const area: AreaSonora = { forma: "cilindro", altura: 3, escucha: "uniforme", inicio: 0.5, borde: 0 };
    const group = new THREE.Group(); group.scale.setScalar(6);
    const want = { kind: "sonido", ext: "mp3", model: "s.glb", area };
    const slot = { group, want, model: want.model, loaded: false, failed: false } as never as import("../packages/render/src/vista/ranura.ts").Slot;
    const objetos = crearObjetos({ things: new Map([["objetos:s", slot]]), assetUrl: (m: string) => `/a/${m}`, nivel: () => "A", verOcultos: () => false,
      yo: () => yo, enXR: () => xr, distancia2: () => 0, lejosDeMi: () => 0 } as never);
    objetos.esperando.add("objetos:s"); objetos.pumpPronto();
    for (let i = 0; i < 50 && !slot.medio; i++) await espera();
    assert.ok(slot.medio, "the loader brought the sound");
    /** Frames with the listener (the camera, or in XR the head) at `o`: how many voices play. */
    const oir = async (o: { x: number; y: number; z: number }) => { for (let i = 0; i < 4; i++) { slot.medio!.actualizar(group, o, { hidden: false, volume: 1, reach: "burbuja", radius: 8 }); await espera(); } return voces.estado().reales; };
    const fuera = { x: 14, y: 6, z: 0 }, dentro = { x: 0, y: 1, z: 0 };
    assert.equal(await oir(fuera), 1, "the camera orbits outside, you are inside");
    yo = { x: 8, y: 0, z: 0 };
    assert.equal(await oir(dentro), 0, "you walked out, the camera stayed in");
    yo = { x: 0, y: 3, z: 0 };
    assert.equal(await oir(dentro), 0, "you are upstairs");
    yo = { x: 0, y: 0, z: 0 };
    assert.equal(await oir(fuera), 1, "you came back");
    xr = true;
    assert.equal(await oir(fuera), 0, "in XR the head counts, wherever the body point is");
    yo = { x: 8, y: 0, z: 0 };
    assert.equal(await oir({ x: 0, y: OIDO_M, z: 0 }), 1);
    slot.medio!.soltar();
  } finally { g.Audio = AudioDeAntes; g.document = documentDeAntes; ponerGrafo(null); }
});

type Falso = { tag: string; hijos: Falso[]; value: string; hidden: boolean; min: string; max: string; textContent: string; oyentes: Record<string, () => void>; [k: string]: unknown };
function ponerDom() {
  const todos: Falso[] = [];
  const g = globalThis as { document?: unknown }, antes = g.document;
  g.document = { activeElement: null, createElement: (tag: string) => {
    const e: Falso = { tag, hijos: [], value: "", hidden: false, min: "", max: "", textContent: "", oyentes: {}, dataset: {},
      append(...h: Falso[]) { e.hijos.push(...h); }, setAttribute() {}, addEventListener(n: string, f: () => void) { e.oyentes[n] = f; } };
    todos.push(e); return e;
  } };
  return { todos, quitar: () => { g.document = antes; } };
}

test("inspector: shows only what applies to a sound's area and sends one bounded change per control", () => {
  const dom = ponerDom();
  try {
    const enviado: CambioArea[] = [], avisos: string[] = [];
    const c = crearControlesArea((x) => enviado.push(x), (t) => avisos.push(t));
    const de = (tag: string) => dom.todos.filter((e) => e.tag === tag);
    const [forma, escucha] = de("select"), [altura, borde, inicio] = de("input"), [lForma, lEscucha, lAltura, lInicio, lBorde] = de("label"), caja = c.el as unknown as Falso;
    const ver = () => [lForma, lEscucha, lAltura, lInicio, lBorde].map((l) => !l.hidden);
    const o = { id: "a1", tipo: "sonido", areaForma: "auto", areaEscucha: "espacial", areaAltura: 3, areaInicio: 0.5, areaBorde: 1, alcance: "burbuja" };
    c.pintar({ id: "m", tipo: "modelo" }); assert.equal(caja.hidden, true);
    c.pintar(o); assert.equal(caja.hidden, false); assert.deepEqual(ver(), [true, false, false, false, false]);
    c.pintar({ ...o, areaForma: "cilindro" }); assert.deepEqual(ver(), [true, true, true, true, true]);
    c.pintar({ ...o, areaForma: "cupula", areaEscucha: "uniforme" }); assert.deepEqual(ver(), [true, true, false, false, true]);
    assert.deepEqual([altura, borde, inicio].map((i) => [Number(i.min), Number(i.max)]), [LIMITES_AREA.altura, LIMITES_AREA.borde, LIMITES_AREA.inicio].map((p) => [...p]));
    forma.value = "cilindro"; forma.oyentes.change();
    escucha.value = "uniforme"; escucha.oyentes.change();
    altura.value = "400"; altura.oyentes.change();
    borde.value = "2"; borde.oyentes.change();
    inicio.value = "0.25"; inicio.oyentes.input(); assert.equal(enviado.length, 4, "dragging the slider sends nothing"); inicio.oyentes.change();
    assert.deepEqual(enviado, [{ forma: "cilindro" }, { escucha: "uniforme" }, { altura: 50 }, { borde: 2 }, { inicio: 0.25 }]);
    altura.value = ""; altura.oyentes.change();
    assert.equal(enviado.length, 5); assert.equal(avisos.length, 1);
  } finally { dom.quitar(); }
});
