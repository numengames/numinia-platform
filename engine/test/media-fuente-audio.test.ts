import { test } from "node:test";
import assert from "node:assert/strict";
import { Group } from "three/webgpu";
import { cargarVideo, crearFuentesVideo, ponerGrafo, type Grafo } from "../packages/render/src/medios.ts";

function video() {
  return {
    videoWidth: 640, videoHeight: 480, duration: 10, paused: true, currentTime: 0, muted: false, volume: 1, srcObject: null,
    setAttribute() {}, removeAttribute() {}, load() {}, pause() { this.paused = true; },
    play() { this.paused = false; return Promise.resolve(); },
    addEventListener(event: string, fn: () => void) { if (event === "loadedmetadata") queueMicrotask(fn); },
  };
}
function node() {
  const edges = new Set<unknown>();
  return { edges, gain: { value: 1 }, connect(to: unknown) { edges.add(to); }, disconnect(to?: unknown) { if (to) edges.delete(to); else edges.clear(); } };
}
function setup(graph = true) {
  const videos: ReturnType<typeof video>[] = [], gestures: (() => void)[] = [];
  const files: ReturnType<typeof node>[] = [], streams: typeof files = [], outputs: typeof files = [];
  const fuentes = crearFuentesVideo();
  const stream = { getAudioTracks: () => [{}], getTracks: () => [{ stop: () => assert.fail("the caller owns the track") }] } as unknown as MediaStream;
  Object.assign(globalThis, { document: { createElement() { const v = video(); videos.push(v); return v; } } });
  const ctx = {
    createGain: node, createPanner: node,
    createMediaElementSource() { const n = node(); files.push(n); return n; },
    createMediaStreamSource() { const n = node(); streams.push(n); return n; },
  };
  ponerGrafo(graph ? { nucleo: { ctx: () => ctx }, conectar(_: unknown, gain: ReturnType<typeof node>) { outputs.push(gain); return gain; } } as unknown as Grafo : null);
  async function screen(espejo: boolean, audio?: boolean, soloAudio = false) {
    const m = await cargarVideo("a.mp4", undefined, { fuente: { id: "A", fuentes, espejo, soloAudio, ...(audio === undefined ? {} : { audio }) }, trasGesto: fn => gestures.push(fn) });
    const g = new Group(); g.add(m.obj);
    const frame = (volume = 1) => m.actualizar(g, g.position, { volume, hidden: false, reach: "todos", radius: 8 });
    const atHeight = (y: number) => m.actualizar(g, { x: 0, y, z: 0 }, { volume: 1, hidden: false, reach: "burbuja", radius: 3 });
    return { m, frame, atHeight, controls: m.controlVideo!, live: (hear = false) => m.enVivo!(stream, hear) };
  }
  return { screen, videos, files, streams, fuentes, gesture: () => gestures.forEach(fn => fn()), gains: () => outputs.map(n => n.gain.value) };
}

test("each linked output fades to silence at its own vertical boundary for files and live streams", async () => {
  const b = setup(), a = await b.screen(false), c = await b.screen(true, true, true);
  a.frame(); c.frame(); await Promise.resolve(); b.gesture();
  for (const live of [false, true]) {
    if (live) { a.live(true); c.live(true); }
    a.atHeight(0); c.atHeight(3.01); assert.deepEqual(b.gains(), [1, 0]);
    c.atHeight(-2.7); assert.ok(Math.abs(b.gains()[1] - 0.5) < 1e-6);
    a.atHeight(-3); c.frame(); assert.deepEqual(b.gains(), [0, 1]);
  }
  a.m.soltar(); c.m.soltar();
});

test("third person: the person, not the orbiting camera, decides who is inside a screen's bubble; in XR the listener does", async () => {
  for (const graph of [true, false]) {
    const b = setup(graph);
    let person: { x: number; y: number; z: number } | null = { x: 0, y: 0, z: 5.3 };
    const m = await cargarVideo("a.mp4", undefined, { persona: () => person, trasGesto: fn => fn() });
    const g = new Group(); g.add(m.obj);
    const frame = (z: number, volume = 1) => m.actualizar(g, { x: 0, y: 0, z }, { volume, hidden: false, reach: "burbuja", radius: 8 });
    const heard = (live: boolean) => graph ? b.gains()[0] : b.videos[live ? 1 : 0]!.volume;
    frame(10.5); await Promise.resolve();
    for (const live of [false, true]) {
      if (live) m.enVivo!({ getAudioTracks: () => [{}] } as unknown as MediaStream, true);
      person = { x: 0, y: 0, z: 5.3 }; frame(10.5); assert.equal(heard(live), 1, "camera outside, person inside");
      frame(10.5, 0); assert.equal(heard(live), 0, "a screen the world mutes stays mute");
      person = { x: 0, y: 0, z: 9 }; frame(5); assert.equal(heard(live), 0, "person outside, camera inside");
      person = null; frame(5); assert.equal(heard(live), 1); frame(10.5); assert.equal(heard(live), 0, "no person given: the listener");
    }
    m.soltar();
  }
});

test("an audio-only output never exposes a picture during live sharing or through full screen", async () => {
  const b = setup(), speaker = await b.screen(true, true, true), image = await b.screen(false, false);
  speaker.frame(); image.frame(); await Promise.resolve(); b.gesture();
  assert.equal(image.controls.audioAvailable!(), false);
  assert.equal(speaker.m.fuente!(), null);
  speaker.live(); assert.equal(speaker.controls.audioAvailable!(), false);
  speaker.live(true); speaker.frame(0.4);
  assert.equal(speaker.controls.audioAvailable!(), true);
  assert.deepEqual(b.gains(), [0.4]);
  speaker.controls.setPanorama!(360); assert.equal(speaker.controls.panorama!(), null);
  const plane = speaker.m.obj.children[0] as import("three/webgpu").Mesh;
  assert.equal((plane.material as import("three/webgpu").Material).visible, false);
  assert.ok(plane.children.every(child => !child.visible));
  assert.equal(speaker.m.fuente!(), null); assert.ok(image.m.fuente!());
  b.fuentes.revocar("A"); speaker.frame(); assert.equal(speaker.m.fuente!(), null);
  speaker.m.soltar(); image.m.soltar();
});

test("a mirror loaded first never becomes an audible origin, even after the origin leaves", async () => {
  const b = setup(), mirror = await b.screen(true), off = await b.screen(false, false);
  mirror.controls.alternarSilencio(); mirror.controls.fijarVolumen(1);
  mirror.frame(); off.frame(); await Promise.resolve();
  assert.equal(b.files.length, 0);
  assert.ok(mirror.controls.silenciado() && off.controls.silenciado());
  const origin = await b.screen(false);
  origin.frame(); await Promise.resolve(); b.gesture(); origin.frame();
  assert.equal(b.videos.length, 1);
  assert.deepEqual(b.gains(), [1]);
  assert.equal(b.files[0]!.edges.size, 1);
  origin.m.soltar(); mirror.frame();
  assert.equal(b.files[0]!.edges.size, 0);
  assert.equal(b.videos[0]!.paused, false);
  mirror.m.soltar(); off.m.soltar(); assert.equal(b.fuentes.cuantas(), 0);
});

test("explicit outputs share a file node and clock but not personal gain or mute", async () => {
  const b = setup(), a = await b.screen(false), c = await b.screen(true, true);
  a.frame(); c.frame(); await Promise.resolve(); b.gesture();
  a.controls.fijarVolumen(0.5); c.controls.fijarVolumen(0.25);
  a.frame(0.5); c.frame(0.5);
  assert.equal(b.files.length, 1);
  assert.deepEqual(b.gains(), [0.25, 0.125]);
  c.controls.alternarSilencio(); a.frame(); c.frame();
  assert.deepEqual(b.gains(), [0.5, 0]);
  assert.equal(a.controls.silenciado(), false);
  a.controls.alternarPausa(); assert.ok(c.controls.pausado());
  a.m.soltar(); c.m.soltar();
});

test("live audio needs per-output consent; changing it reuses the element and revocation releases all edges", async () => {
  const b = setup(), a = await b.screen(false), mirror = await b.screen(true), extra = await b.screen(true, true);
  a.frame(); mirror.frame(); extra.frame(); await Promise.resolve(); b.gesture();
  a.live(); mirror.live(true); extra.live();
  assert.equal(b.streams.length, 0);
  a.live(true); extra.live(true); a.live(false);
  assert.equal(b.streams.length, 1);
  assert.equal(b.streams[0]!.edges.size, 1);
  extra.m.soltar(); assert.equal(b.streams[0]!.edges.size, 0);
  mirror.m.soltar(); a.live(true); a.live(false); a.live(true);
  assert.equal(b.videos.length, 2);
  assert.equal(b.streams.length, 1);
  b.fuentes.revocar("A");
  assert.equal(b.streams[0]!.edges.size, 0);
  assert.equal(b.videos[1]!.srcObject, null);
  assert.equal(a.m.monitor!.enVivo(), false);
  a.m.soltar(); a.m.soltar(); assert.equal(b.fuentes.cuantas(), 0);
});

test("without Web Audio a silent live mirror cannot mute a file or retain another output's consent", async () => {
  const b = setup(false), a = await b.screen(false), mirror = await b.screen(true), extra = await b.screen(true, true);
  a.frame(); mirror.frame(); extra.frame(); await Promise.resolve();
  mirror.live(true); extra.live(true); a.frame(0.5); mirror.frame(); extra.frame(0.25);
  const [file, live] = b.videos;
  assert.ok(file!.muted && live!.muted);
  b.gesture();
  assert.deepEqual([file!.muted, file!.volume, live!.muted, live!.volume], [false, 0.5, false, 0.25]);
  extra.live(false); assert.ok(live!.muted);
  extra.live(true); extra.frame(); assert.ok(!live!.muted);
  extra.m.soltar(); assert.ok(live!.muted);
  a.m.soltar(); assert.ok(file!.muted);
  mirror.m.soltar();
});

test("a live node cannot bypass the first gesture through an already connected file gain", async () => {
  const b = setup(), a = await b.screen(false);
  a.frame(); await Promise.resolve(); a.frame(); a.live(true);
  assert.deepEqual(b.gains(), [0]);
  a.frame(); assert.deepEqual(b.gains(), [0]);
  b.gesture(); a.frame(); assert.deepEqual(b.gains(), [1]);
  a.m.soltar();
});

test("release before graph setup or gesture cannot revive a revoked stream", async () => {
  const b = setup(), a = await b.screen(false);
  a.live(true); a.frame(); b.fuentes.revocar("A"); a.m.soltar();
  await Promise.resolve(); b.gesture();
  assert.equal(b.files.length + b.streams.length, 0);
  assert.ok(b.videos.every(v => v.paused && v.muted && !v.srcObject));
});

test("a live picture and speaker suspend the unused file until an output needs it again", async () => {
  const b = setup(), image = await b.screen(false, false), speaker = await b.screen(true, true, true);
  image.frame(); speaker.frame(); await Promise.resolve(); b.gesture();
  const file = b.videos[0]!;
  image.live(); image.frame(); speaker.frame(); assert.equal(file.paused, false);
  speaker.live(true); image.frame(); speaker.frame();
  assert.equal(file.paused, true);
  assert.equal(b.videos.length, 2); assert.equal(b.streams.length, 1);
  assert.equal(b.streams[0]!.edges.size, 1);
  b.fuentes.revocar("A"); image.frame(); speaker.frame();
  assert.equal(file.paused, false); assert.equal(b.videos[1]!.srcObject, null);
  assert.equal(b.streams[0]!.edges.size, 0);
  image.m.soltar(); speaker.m.soltar();
});
