import { test } from "node:test";
import assert from "node:assert/strict";
import { getEventListeners } from "node:events";
import { Group, type Mesh, type Material, type Texture } from "three/webgpu";
import { crearCargaMedios, type FuentePantalla } from "../packages/render/src/vista/carga-medios.ts";
import type { Slot } from "../packages/render/src/vista/ranura.ts";

const origin = { id: "A", espejo: false }, mirror = { id: "A", espejo: true };
const stream = capture().media;
function setup() {
  let files = 0;
  Object.assign(globalThis, { document: { createElement: () => ({
    videoWidth: 640, videoHeight: 480, duration: 10, paused: true, currentTime: 0,
    canPlayType: () => "probably", setAttribute() {}, removeAttribute() {}, load() {}, pause() {}, play: async () => {},
    addEventListener(event: string, fn: () => void) { if (event === "loadedmetadata") { files++; queueMicrotask(fn); } },
  }) } });
  return () => files;
}
function view() {
  const things = new Map<string, Slot>();
  let done: () => void;
  const media = crearCargaMedios({ things, assetUrl: m => `${m}.glb`, nivel: () => "A", verOcultos: () => false,
    radioDe: () => 1, empieza() {}, acaba: () => done() });
  function place(key: string, fuenteVideo?: FuentePantalla) {
    const s: Slot = { group: new Group(), loaded: false, failed: false, model: "file.mp4", want: {
      model: "file", kind: "video", ext: "mp4", animate: false, x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1,
      ...(fuenteVideo ? { fuenteVideo } : {}),
    } };
    things.set(key, s); return s;
  }
  function load(key: string) {
    const s = things.get(key)!;
    return new Promise<void>(resolve => { done = resolve; media.cargarMedio(key, s); });
  }
  function update(s: Slot, link: FuentePantalla) {
    const before = s.want;
    s.want = { ...before, fuenteVideo: link };
    if (!media.actualizarSalida(s, before)) return false;
    s.medio?.soltar(); s.medio = undefined; s.group.clear(); s.loaded = false;
    return true;
  }
  return { ...media, place, load, update, close: () => things.forEach(s => { media.retirarSalida(s); s.medio?.soltar(); }) };
}

test("a queued file swap keeps the curve, physical size, element and personal controls", async () => {
  setup(); const v = view(), s = v.place("screen"); await v.load("screen");
  const m = s.medio!, mesh = m.obj.children[0] as Mesh;
  m.superficie!({ forma: "curva", arco: -90 });
  const geometry = mesh.geometry, material = mesh.material as Material;
  const texture = () => material.userData.pantalla.muestra.value as Texture;
  const old = texture(), video = old.image as HTMLVideoElement;
  let disposed = 0; old.addEventListener("dispose", () => disposed++);
  m.controlVideo!.fijarVolumen(0.25); m.controlVideo!.alternarPausa();
  s.group.position.set(1, 2, 3); s.group.rotation.y = 0.75;
  const width = mesh.scale.x * s.want.sx, before = s.want;
  s.want = { ...before, model: "wide", sx: 0.5 }; s.group.scale.x = s.want.sx;
  assert.ok(v.queueReplacement(s, before, "wide.mp4"));
  assert.equal(mesh.scale.x * s.group.scale.x, width); assert.equal(s.loaded, false);
  Object.assign(video, { videoWidth: 1280 }); await v.load("screen");
  assert.equal(s.loaded, true); assert.equal(s.medio, m); assert.equal(s.group.children.length, 1);
  assert.equal(mesh.geometry, geometry); assert.equal(mesh.material, material);
  assert.equal(mesh.scale.x * s.group.scale.x, width); assert.equal(mesh.scale.y, 1);
  assert.deepEqual(s.group.position.toArray(), [1, 2, 3]); assert.equal(s.group.rotation.y, 0.75);
  assert.equal(texture().image, video); assert.equal(video.src, "wide.mp4"); assert.equal(disposed, 1);
  assert.equal(m.controlVideo!.volumen(), 0.25); assert.equal(m.controlVideo!.pausado(), true);
  const linked = v.place("copy", mirror); await v.load("copy");
  assert.equal(v.queueReplacement(linked, linked.want, "other.mp4"), false);
  v.close();
});

test("the newest anchor wins during metadata loading and seeking does not reload the file", async () => {
  const files = setup(), v = view(), s = v.place("m", mirror);
  const loading = v.load("m");
  const seek = (ms: number) => v.update(s, { ...mirror, reloj: { sonando: false, desdeMs: 2000, ms } });
  assert.equal(seek(12000), false);
  await loading;
  const file = (s.medio!.obj.children[0] as unknown as { material: { map: { image: HTMLVideoElement } } }).material.map.image;
  assert.equal(file.currentTime, 2);
  assert.equal(seek(4500), false); assert.equal(file.currentTime, 4.5);
  assert.equal(files(), 1); v.close();
});

test("the loader shares only explicit links in one view and does not promote a mirror loaded first", async () => {
  const files = setup(), a = view(), b = view();
  const m = a.place("m", mirror), o = a.place("o", origin);
  await a.load("m"); await a.load("o");
  assert.equal(files(), 1);
  assert.equal(m.medio!.controlVideo!.silenciado(), true);
  assert.equal(o.medio!.controlVideo!.silenciado(), false);
  for (const key of ["x", "y"]) { a.place(key); assert.equal(a.pantallaEnVivo(key, stream), false); await a.load(key); }
  b.place("o", origin); await b.load("o");
  assert.equal(files(), 4);
  a.close(); b.close();
});

test("only granted outputs join a live source, including queued screens; revocation wins over a pending load", async () => {
  setup(); const v = view();
  const a = v.place("a", origin), b = v.place("b", mirror), c = v.place("c", mirror);
  v.fuenteEnVivo("A", stream, [{ key: "a" }, { key: "b" }]);
  await v.load("a"); await v.load("b"); await v.load("c");
  assert.ok(a.medio!.monitor!.enVivo());
  assert.equal(a.medio!.fuente!()!.video, b.medio!.fuente!()!.video);
  assert.equal(c.medio!.monitor!.enVivo(), false);
  v.fuenteEnVivo("A", stream, [{ key: "b" }]);
  assert.equal(a.medio!.monitor!.enVivo(), false);
  assert.ok(b.medio!.monitor!.enVivo());
  const d = v.place("d", mirror), pending = v.load("d");
  assert.ok(v.pantallaEnVivo("d", stream)); v.revocarFuente("A"); await pending;
  for (const s of [b, d]) assert.equal(s.medio!.monitor!.enVivo(), false);
  v.close();
});

test("an output policy reload keeps the grant but a relink drops it and rejects stale completions", async () => {
  setup(); const v = view(), s = v.place("a", origin);
  v.pantallaEnVivo("a", stream);
  const old = v.load("a"); assert.ok(v.update(s, mirror)); await old;
  assert.equal(s.loaded, false);
  await v.load("a"); assert.ok(s.medio!.monitor!.enVivo());
  assert.equal(v.update(s, { ...mirror }), false);
  assert.ok(v.update(s, { ...mirror, audio: true })); await v.load("a");
  assert.equal(s.medio!.controlVideo!.silenciado(), false);
  assert.ok(s.medio!.monitor!.enVivo());
  assert.ok(v.update(s, { ...mirror, id: "B" })); await v.load("a");
  assert.equal(s.medio!.monitor!.enVivo(), false);
  v.close();
});

test("replacing a placement with the same key and file never inherits its stream or pending download", async () => {
  setup(); const v = view(); v.place("a", origin); v.pantallaEnVivo("a", stream);
  const pending = v.load("a"), next = v.place("a", origin); await pending;
  assert.equal(next.loaded, false); await v.load("a");
  assert.equal(next.medio!.monitor!.enVivo(), false); v.close();
});

function capture() {
  const video = Object.assign(new EventTarget(), { readyState: "live", kind: "video" });
  const media = Object.assign(new EventTarget(), {
    active: true, getVideoTracks: () => [video], getAudioTracks: () => [{}],
  }) as unknown as MediaStream;
  return { media, video, watchers: () => getEventListeners(video, "ended").length };
}

test("video ending with audio still active releases the speaker, screen and pending grant, not a replacement", async () => {
  setup(); const v = view(), first = capture(), next = capture();
  const a = v.place("a", origin), b = v.place("b", { ...mirror, soloAudio: true, audio: true });
  const c = v.place("c", mirror), d = v.place("d", mirror);
  await v.load("a"); await v.load("b"); await v.load("c");
  v.fuenteEnVivo("A", first.media, ["a", "b", "c", "d"].map(key => ({ key, oir: true })));
  const live = a.medio!.fuente!()!.video;
  v.pantallaEnVivo("c", next.media);
  const pending = v.load("d");
  first.video.readyState = "ended"; first.video.dispatchEvent(new Event("ended"));
  await pending;
  assert.deepEqual([a, b, c, d].map(s => s.medio!.monitor!.enVivo()), [false, false, true, false]);
  assert.equal(live.srcObject, null); assert.equal(first.watchers(), 0);
  assert.equal(v.pantallaEnVivo("a", first.media), false);
  next.media.dispatchEvent(new Event("inactive"));
  assert.equal(c.medio!.monitor!.enVivo(), false); assert.equal(next.watchers(), 0);
  v.close();
});

test("one end listener survives partial withdrawal and leaves on revocation or final removal", () => {
  setup(); const v = view(), x = capture();
  const a = v.place("a", origin), b = v.place("b", mirror);
  const grant = () => v.fuenteEnVivo("A", x.media, [{ key: "a" }, { key: "b" }]);
  grant(); grant(); assert.equal(x.watchers(), 1);
  v.revocarFuente("A"); assert.equal(x.watchers(), 0);
  grant(); v.retirarSalida(a); assert.equal(x.watchers(), 1);
  v.retirarSalida(b); assert.equal(x.watchers(), 0);
  assert.equal(getEventListeners(x.media, "inactive").length, 0);
  assert.equal(getEventListeners(x.media, "removetrack").length, 0);
});

test("a silent track stop and video removal both cancel grants, but removing audio keeps the picture", async () => {
  setup(); const v = view(), x = capture(), y = capture();
  const a = v.place("a", origin); await v.load("a");
  v.pantallaEnVivo("a", x.media);
  x.video.readyState = "ended"; // MediaStreamTrack.stop() does not fire ended.
  v.revisarDirectos();
  assert.equal(a.medio!.monitor!.enVivo(), false); assert.equal(x.watchers(), 0);
  v.pantallaEnVivo("a", y.media);
  const remove = (track: unknown) => y.media.dispatchEvent(Object.assign(new Event("removetrack"), { track }));
  remove({ kind: "audio" }); assert.ok(a.medio!.monitor!.enVivo());
  remove(y.video); assert.equal(a.medio!.monitor!.enVivo(), false); assert.equal(y.watchers(), 0);
  v.close();
});