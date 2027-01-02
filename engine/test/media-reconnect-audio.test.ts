// A reconnection forgets every placed thing and places it again (FeatureClient.reiniciar): the screen is a new medium with the same key.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Group } from "three/webgpu";
import type { Grafo } from "../packages/render/src/medios.ts";
import type { Slot } from "../packages/render/src/vista/ranura.ts";

// The person already clicked the page before the connection dropped. gesto.ts listens at import time, so the imports come after.
const gestures: (() => void)[] = [];
Object.assign(globalThis, { addEventListener: (_: string, fn: () => void) => { gestures.push(fn); } });
const { ponerGrafo } = await import("../packages/render/src/medios.ts");
const { crearCargaMedios } = await import("../packages/render/src/vista/carga-medios.ts");
gestures[0]!();

function setup() {
  const edges = () => {
    const to = new Set<unknown>();
    return { to, gain: { value: 1 }, connect(n: unknown) { to.add(n); }, disconnect(n?: unknown) { if (n) to.delete(n); else to.clear(); } };
  };
  const streams: ReturnType<typeof edges>[] = [], gains: ReturnType<typeof edges>[] = [];
  const ctx = { createGain: edges, createPanner: edges, createMediaElementSource: edges,
    createMediaStreamSource() { const n = edges(); streams.push(n); return n; } };
  ponerGrafo({ nucleo: { ctx: () => ctx }, conectar(_: unknown, g: ReturnType<typeof edges>) { gains.push(g); return g; } } as unknown as Grafo);
  Object.assign(globalThis, { document: { createElement: () => ({
    videoWidth: 640, videoHeight: 480, duration: 10, paused: true, currentTime: 0, muted: false, volume: 1,
    canPlayType: () => "probably", setAttribute() {}, removeAttribute() {}, load() {},
    pause() { this.paused = true; }, play() { this.paused = false; return Promise.resolve(); },
    addEventListener(event: string, fn: () => void) { if (event === "loadedmetadata") queueMicrotask(fn); },
  }) } });
  const things = new Map<string, Slot>();
  let done: () => void;
  const media = crearCargaMedios({ things, assetUrl: m => `${m}.glb`, nivel: () => "A", verOcultos: () => false,
    radioDe: () => 1, empieza() {}, acaba: () => done() });
  async function place(key: string) {
    const s: Slot = { group: new Group(), loaded: false, failed: false, model: "file.mp4", want: {
      model: "file", kind: "video", ext: "mp4", animate: false, x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1 } };
    things.set(key, s);
    await new Promise<void>(resolve => { done = resolve; media.cargarMedio(key, s); });
    return s;
  }
  function remove(key: string) { const s = things.get(key)!; media.retirarSalida(s); s.medio!.soltar(); things.delete(key); }
  async function frame(s: Slot) {
    s.medio!.actualizar(s.group, { x: 0, y: 0, z: 0 }, { volume: 1, hidden: false, reach: "todos", radius: 8 });
    await new Promise(resolve => setImmediate(resolve));
  }
  return { ...media, place, remove, frame, streams, gains };
}
const capture = () => Object.assign(new EventTarget(), { active: true,
  getVideoTracks: () => [Object.assign(new EventTarget(), { readyState: "live" })], getAudioTracks: () => [{}] }) as unknown as MediaStream;

test("a reconnected screen plays the new live sound once and keeps a voluntary mute, volume and pause", async () => {
  const b = setup();
  let s = await b.place("o1");
  await b.frame(s);
  assert.ok(b.pantallaEnVivo("o1", capture(), true)); await b.frame(s);
  s.medio!.controlVideo!.fijarVolumen(0.4);
  s.medio!.controlVideo!.alternarSilencio();
  s.medio!.controlVideo!.alternarPausa(); await b.frame(s);

  b.remove("o1"); // the connection was lost: everything mirrored is forgotten
  assert.equal(b.streams[0]!.to.size, 0, "the old live source is disconnected");
  s = await b.place("o1"); await b.frame(s);
  const c = s.medio!.controlVideo!;
  assert.deepEqual([c.silenciado(), c.volumen(), c.pausado()], [true, 0.4, true]);
  assert.ok(b.pantallaEnVivo("o1", capture(), true)); await b.frame(s);
  c.alternarPausa(); await b.frame(s); await b.frame(s); // a paused screen plugs nothing until it resumes
  assert.deepEqual(b.streams.map(n => n.to.size), [0, 1], "one live source, the new one");
  assert.equal(b.gains.at(-1)!.gain.value, 0, "still muted");
  c.alternarSilencio(); await b.frame(s);
  assert.equal(b.gains.at(-1)!.gain.value, 0.4, "the sound comes back at the chosen volume");

  b.remove("o1");
  const other = await b.place("o2");
  assert.deepEqual([other.medio!.controlVideo!.silenciado(), other.medio!.controlVideo!.volumen()], [false, 1], "choices belong to one screen");
  b.remove("o2");
});

test("without a choice a reconnected screen is audible", async () => {
  const b = setup();
  let s = await b.place("o1"); await b.frame(s);
  b.remove("o1");
  s = await b.place("o1"); await b.frame(s);
  assert.ok(b.pantallaEnVivo("o1", capture(), true)); await b.frame(s);
  assert.deepEqual(b.streams.map(n => n.to.size), [1]);
  assert.equal(b.gains.at(-1)!.gain.value, 1);
  b.remove("o1");
});
