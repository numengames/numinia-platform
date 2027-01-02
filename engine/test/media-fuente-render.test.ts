// One video source on several screens: the real cargarVideo with a fake <video> and a fake audio graph.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { cargarVideo, crearFuentesVideo, desfasesDeVideos, ponerGrafo, fijarRelojMundo } from "../packages/render/src/medios.ts";
import type { FuentesVideo, Grafo, Opciones } from "../packages/render/src/medios.ts";

const O: Opciones = { hidden: false, volume: 1, reach: "todos", radius: 8 };
const LEJOS: Opciones = { ...O, reach: "burbuja" };

function falsoVideo(falla: boolean) {
  return {
    videoWidth: 1600, videoHeight: 900, duration: 10, currentTime: 0, paused: true, ended: false, muted: false, volume: 1,
    src: "", srcObject: null as unknown, loads: 0, error: null,
    setAttribute() {}, removeAttribute() { this.src = ""; }, load() { this.loads++; }, pause() { this.paused = true; },
    play() { this.paused = false; return Promise.resolve(); },
    addEventListener(e: string, f: () => void) { if (e === (falla ? "error" : "loadedmetadata")) queueMicrotask(f); },
  };
}

function falsoGrafo() {
  type Nodo = { tipo: string; salidas: Set<unknown>; gain: { value: number }; connect(a: unknown): void; disconnect(a?: unknown): void };
  const nodos: Nodo[] = [];
  const nodo = (tipo: string) => {
    const n = {
      tipo, salidas: new Set<unknown>(), gain: { value: 1 }, setPosition() {},
      connect(a: unknown) { n.salidas.add(a); }, disconnect(a?: unknown) { if (a) n.salidas.delete(a); else n.salidas.clear(); },
    };
    nodos.push(n);
    return n;
  };
  const ctx = { createGain: () => nodo("gain"), createPanner: () => nodo("panner"), createMediaElementSource: () => nodo("elemento"), createMediaStreamSource: () => nodo("flujo") };
  const grafo = { nucleo: { ctx: () => ctx }, voces: {}, conectar: () => ({}) } as unknown as Grafo;
  return { grafo, de: (tipo: string) => nodos.filter((n) => n.tipo === tipo) };
}

function preparar(falla = false, grafo: Grafo | null = null) {
  const videos: ReturnType<typeof falsoVideo>[] = [], gestos: (() => void)[] = [];
  Object.assign(globalThis, { document: { createElement: () => { const v = falsoVideo(falla); videos.push(v); return v; } } });
  ponerGrafo(grafo);
  const montar = async (fuentes: FuentesVideo, id?: string, url = "x.mp4") => {
    const medio = await cargarVideo(url, () => false, { trasGesto: (f) => gestos.push(f), ...(id ? { fuente: { id, fuentes } } : {}) });
    const grupo = new THREE.Group(); grupo.add(medio.obj);
    const pantalla = medio.obj.children[0] as THREE.Mesh;
    return {
      medio, grupo, pantalla,
      mapa: () => (pantalla.material as THREE.MeshBasicMaterial).map!,
      hoja: () => pantalla.children.find((c) => c.renderOrder === 1) as THREE.Mesh | undefined,
      cuadro: (o: Opciones = O, oyente = { x: 0, y: 0, z: 0 }) => medio.actualizar(grupo, oyente, o),
    };
  };
  return { videos, gestos, montar };
}
const gastado = (x: THREE.Texture) => { const r = { veces: 0 }; x.addEventListener("dispose" as never, () => { r.veces++; }); return r; };
const flujo = (audio = true) => {
  const parados = { veces: 0 };
  return { parados, stream: { getAudioTracks: () => (audio ? [{ stop: () => parados.veces++ }] : []), getTracks: () => [{ stop: () => parados.veces++ }] } as unknown as MediaStream };
};
const mapaHoja = (h: THREE.Mesh | undefined) => (h!.material as THREE.MeshBasicMaterial).map!;
const turno = () => new Promise((ok) => setImmediate(ok));

test("personal panoramas face inward, keep the horizon readable and leave the linked screen and clock alone", async () => {
  const { videos, montar } = preparar(), sources = crearFuentesVideo();
  const a = await montar(sources, "a"), b = await montar(sources, "a");
  const control = a.medio.controlVideo!, texture = b.mapa();
  a.grupo.scale.set(3, 5, 2);
  a.medio.relojVideo!({ sonando: false, desdeMs: 0, ms: 3100 });
  a.medio.superficie!({ forma: "curva", arco: 90 });
  const original = a.pantalla.geometry;
  let releases = 0;
  for (const degrees of [180, 360] as const) {
    control.setPanorama!(degrees); a.cuadro(); b.cuadro();
    assert.equal(control.panorama!(), degrees);
    assert.equal(b.medio.controlVideo!.panorama!(), 0);
    assert.equal(videos.length, 1);
    assert.ok(videos[0].paused && Math.abs(videos[0].currentTime - 3.1) < 1e-6);
    const dome = a.medio.obj.children[2] as THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
    assert.equal(dome.material.map, texture);
    assert.equal((a.pantalla.material as THREE.Material).visible, false);
    assert.equal(dome.userData.sinCaja, true);
    const radius = dome.scale.clone().multiply(a.grupo.scale);
    assert.ok(Math.abs(radius.x - radius.y) < 1e-6 && Math.abs(radius.y - radius.z) < 1e-6);
    const geo = dome.geometry, row = geo.parameters.widthSegments + 1, centre = 12 * row + (row - 1) / 2;
    const point = (i: number) => new THREE.Vector3().fromBufferAttribute(geo.attributes.position, i);
    assert.ok(point(centre).z < -0.999 && point(centre + 1).x > 0);
    assert.ok(point(centre - row).y > 0);
    assert.equal(geo.attributes.uv.getX(centre), 0.5);
    assert.ok(Math.abs(point(12 * row).z - (degrees === 360 ? 1 : 0)) < 1e-6);
    const index = geo.index!;
    for (let i = 0; i < index.count; i += 3) {
      const p = point(index.getX(i)), q = point(index.getX(i + 1)), r = point(index.getX(i + 2));
      assert.ok(q.sub(p).cross(r.sub(p)).dot(p) < 0);
    }
    geo.addEventListener("dispose", () => releases++);
    dome.material.addEventListener("dispose", () => releases++);
    control.setPanorama!(degrees); a.cuadro();
    assert.equal(a.medio.obj.children[2], dome);
  }
  control.setPanorama!(0); a.cuadro();
  assert.equal(releases, 4);
  assert.equal(a.pantalla.geometry, original);
  assert.ok((a.pantalla.material as THREE.Material).visible);
  a.medio.soltar(); b.medio.soltar();
});

test("panorama follows a live texture resize and revocation; a web cover cancels projection", async () => {
  const { videos, montar } = preparar(), sources = crearFuentesVideo(), a = await montar(sources, "a");
  const file = a.mapa(), control = a.medio.controlVideo!;
  control.setPanorama!(360);
  a.medio.enVivo!(flujo().stream); a.cuadro();
  const dome = a.medio.obj.children[2] as THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  const old = dome.material.map!;
  assert.ok(old !== file && old === mapaHoja(a.hoja()) && !a.hoja()!.visible);
  videos[1].videoWidth = 1280; a.cuadro();
  assert.ok(dome.material.map !== old && dome.material.map === mapaHoja(a.hoja()));
  sources.revocar("a"); assert.equal(dome.material.map, file);
  a.medio.monitor!.tapar(true); control.setPanorama!(180);
  assert.equal(control.panorama!(), null); assert.equal(dome.parent, null);
  assert.equal(a.medio.fuente!(), null);
  a.medio.monitor!.tapar(false); assert.equal(control.panorama!(), 0);
  control.setPanorama!(180); a.medio.soltar(); control.setPanorama!(360);
  assert.equal(a.medio.obj.children.length, 2);
});

test("blocked autoplay waits for one gesture, then offers a local retry at the current loop point", async () => {
  const { montar, videos, gestos } = preparar(), sources = crearFuentesVideo();
  const a = await montar(sources, "a"), b = await montar(sources, "a");
  const video = videos[0], control = b.medio.controlVideo!;
  let now = 1000, attempts = 0;
  fijarRelojMundo(() => now);
  video.play = () => {
    if (++attempts <= 2) return Promise.reject(new DOMException("Denied", "NotAllowedError"));
    video.paused = false; return Promise.resolve();
  };
  try {
    a.medio.relojVideo!({ sonando: true, desdeMs: now, ms: 9850 });
    a.cuadro(); b.cuadro(); await turno();
    assert.equal(attempts, 1);
    for (const gesture of gestos.splice(0)) gesture();
    await turno(); a.cuadro(); b.cuadro();
    assert.equal(attempts, 2);
    assert.equal(control.playbackBlocked?.(), true);
    assert.equal(control.pausado(), false);
    now += 2300;
    control.alternarPausa(); await turno();
    assert.equal(attempts, 3); assert.equal(video.paused, false);
    assert.equal(control.playbackBlocked?.(), false);
    assert.ok(Math.abs(video.currentTime - 2.15) < 1e-6);
    control.alternarPausa(true);
    assert.equal(video.paused, false, "a stale retry cannot pause a newly unlocked decoder");
  } finally { a.medio.soltar(); b.medio.soltar(); fijarRelojMundo(null); }
});

test("a delayed decoder wraps the shared seek and personal controls cannot override server pause", async () => {
  const { montar, videos } = preparar(), fuentes = crearFuentesVideo();
  const a = await montar(fuentes, "a"), b = await montar(fuentes, "a");
  let ahora = 8000;
  fijarRelojMundo(() => ahora);
  try {
    a.medio.relojVideo!({ sonando: true, desdeMs: 2000, ms: 7850 }); b.cuadro();
    assert.equal(videos.length, 1); assert.ok(Math.abs(videos[0].currentTime - 3.85) < 1e-6);
    assert.deepEqual(desfasesDeVideos(), [0]);
    b.medio.relojVideo!({ sonando: false, desdeMs: ahora, ms: 3900 });
    ahora += 5000;
    a.medio.controlVideo!.parar(); a.medio.controlVideo!.alternarPausa(); a.cuadro(); b.cuadro();
    assert.ok(videos[0].paused); assert.ok(Math.abs(videos[0].currentTime - 3.9) < 1e-6);
    a.medio.relojVideo!({ sonando: true, desdeMs: ahora, ms: 3900 }); b.cuadro(); assert.equal(videos[0].paused, false);
  } finally { a.medio.soltar(); b.medio.soltar(); fijarRelojMundo(null); }
});

test("linked screens share one decoding and one texture; the last one out frees it, once", async () => {
  const { videos, montar } = preparar(), fuentes = crearFuentesVideo(), antes = desfasesDeVideos(0).length;
  const [a, b] = await Promise.all([montar(fuentes, "s1"), montar(fuentes, "s1")]); // the second joins while still loading
  assert.equal(videos.length, 1);
  assert.equal(a.mapa(), b.mapa());
  assert.notEqual(a.pantalla.material, b.pantalla.material);
  const tex = gastado(a.mapa());
  a.cuadro(); b.cuadro();
  assert.equal(videos[0]!.paused, false);
  assert.equal(desfasesDeVideos(0).length, antes + 1);
  a.medio.soltar(); a.medio.soltar();
  assert.equal(tex.veces, 0);
  assert.equal(fuentes.cuantas(), 1);
  assert.equal(videos[0]!.src, "x.mp4");
  assert.equal(videos[0]!.paused, false, "the other screen keeps playing");
  b.medio.soltar();
  assert.deepEqual([tex.veces, videos[0]!.src, videos[0]!.paused, fuentes.cuantas()], [1, "", true, 0]);
});

test("nothing is linked by URL, by registry alone, or by the same id on two files or two worlds", async () => {
  const { videos, montar } = preparar(), mundo = crearFuentesVideo(), otro = crearFuentesVideo();
  const todas = [await montar(mundo), await montar(mundo), await montar(mundo, "s1"), await montar(mundo, "s2"), await montar(otro, "s1"), await montar(mundo, "s1", "y.mp4")];
  assert.equal(videos.length, 6);
  assert.equal(new Set(todas.map((t) => t.mapa())).size, 6);
  for (const t of todas) t.medio.soltar();
  assert.equal(mundo.cuantas() + otro.cuantas(), 0);
});

test("the file decodes while any screen needs it, whatever the order; the personal controls are the source's", async () => {
  const { videos, montar } = preparar(), fuentes = crearFuentesVideo();
  const a = await montar(fuentes, "s1"), b = await montar(fuentes, "s1"), v = videos[0]!;
  const lejos = { x: 500, y: 0, z: 0 };
  a.cuadro(); b.cuadro(); a.cuadro(LEJOS, lejos);
  assert.equal(v.paused, false);
  a.medio.monitor!.tapar(true); a.cuadro(); b.cuadro();
  assert.equal(v.paused, false);
  b.cuadro(LEJOS, lejos);
  assert.equal(v.paused, true);
  b.cuadro(); a.medio.controlVideo!.alternarPausa(); b.cuadro();
  assert.equal(b.medio.controlVideo!.pausado(), true);
  assert.equal(v.paused, true);
  a.medio.soltar(); b.medio.soltar();
});

test("without an audio graph the loudest screen sets the volume and the gesture is still asked for", async () => {
  const { videos, gestos, montar } = preparar(), fuentes = crearFuentesVideo();
  const a = await montar(fuentes, "s1"), b = await montar(fuentes, "s1"), v = videos[0]!;
  await turno();
  const mudo = { ...O, volume: 0 };
  a.cuadro(); b.cuadro(mudo); a.cuadro(); b.cuadro(mudo);
  assert.equal(v.volume, 1);
  assert.equal(v.muted, true);
  for (const g of gestos) g();
  assert.equal(v.muted, false);
  const fuera = { ...LEJOS, volume: 1 }, lejos = { x: 500, y: 0, z: 0 };
  const c = await montar(fuentes, "s1");
  await turno();
  c.cuadro(); c.cuadro(fuera, lejos); a.cuadro(mudo); b.cuadro(mudo);
  assert.equal(v.muted, true);
  c.cuadro();
  for (const g of gestos) g();
  assert.deepEqual([v.muted, v.volume], [false, 1], "a screen that comes back is heard again");
  c.medio.soltar(); a.medio.soltar(); b.cuadro(mudo);
  assert.deepEqual([v.volume, v.muted], [0, true]);
  b.medio.soltar();
});

test("sound: one element node, a chain per screen, and releasing one leaves the other plugged", async () => {
  const g = falsoGrafo(), { montar } = preparar(false, g.grafo), fuentes = crearFuentesVideo();
  const a = await montar(fuentes, "s1"), b = await montar(fuentes, "s1");
  a.cuadro(); b.cuadro({ ...O, volume: 0.25 }); await turno(); a.cuadro(); b.cuadro({ ...O, volume: 0.25 });
  const [elemento] = g.de("elemento");
  assert.equal(g.de("elemento").length, 1);
  assert.equal(g.de("panner").length, 2);
  assert.equal(elemento!.salidas.size, 2);
  const salidas = () => g.de("gain").filter((n) => n.salidas.size === 0).map((n) => n.gain.value).sort();
  assert.deepEqual(salidas(), [0.25, 1]); // the two output gains (`conectar` is faked, so nothing leaves them)
  a.medio.soltar();
  assert.equal(elemento!.salidas.size, 1);
  b.medio.soltar();
  assert.equal(elemento!.salidas.size, 0);
});

test("live stream: one element and texture for the screens that show it; leaving one does not cut the others", async () => {
  const g = falsoGrafo(), { videos, montar } = preparar(false, g.grafo), fuentes = crearFuentesVideo(), s = flujo();
  const a = await montar(fuentes, "s1"), b = await montar(fuentes, "s1"), c = await montar(fuentes, "s1");
  for (const t of [a, b, c]) t.cuadro();
  await turno();
  a.medio.enVivo!(s.stream, true); b.medio.enVivo!(s.stream, true);
  for (const t of [a, b, c]) t.cuadro();
  assert.equal(videos.length, 2, "the file and the stream");
  assert.equal(g.de("flujo").length, 1);
  assert.equal(g.de("flujo")[0]!.salidas.size, 2);
  assert.equal(mapaHoja(a.hoja()), mapaHoja(b.hoja()));
  assert.equal(c.hoja(), undefined, "a linked screen shows the capture only when asked to");
  const tex = gastado(mapaHoja(a.hoja())), directo = videos[1]!;
  a.medio.enVivo!(null);
  assert.equal(g.de("flujo")[0]!.salidas.size, 1);
  assert.deepEqual([tex.veces, directo.srcObject, directo.paused, !!b.hoja()], [0, s.stream, false, true]);
  b.medio.soltar();
  assert.deepEqual([tex.veces, directo.srcObject, directo.paused], [1, null, true]);
  assert.equal(g.de("flujo")[0]!.salidas.size, 0);
  assert.equal(s.parados.veces, 0, "tracks belong to the caller");
  a.medio.soltar(); c.medio.soltar();
});

test("live stream resize: every screen and curved surface has the new texture before the old one goes", async () => {
  const { videos, montar } = preparar(), fuentes = crearFuentesVideo(), s = flujo(false);
  const a = await montar(fuentes, "s1"), b = await montar(fuentes, "s1");
  b.medio.superficie!({ forma: "curva", arco: 60 });
  a.medio.enVivo!(s.stream); b.medio.enVivo!(s.stream);
  a.cuadro(); b.cuadro();
  const vieja = mapaHoja(a.hoja()), enCurva = () => (b.pantalla.material as THREE.Material).userData.pantalla.muestra.value;
  assert.equal(enCurva(), vieja);
  let alSoltar: unknown[] = [];
  vieja.addEventListener("dispose" as never, () => { alSoltar = [mapaHoja(a.hoja()), mapaHoja(b.hoja()), enCurva()]; });
  videos[1]!.videoWidth = 800; videos[1]!.videoHeight = 800;
  a.cuadro(); // only one screen has had its frame
  const nueva = mapaHoja(a.hoja());
  assert.notEqual(nueva, vieja);
  assert.deepEqual(alSoltar, [nueva, nueva, nueva]);
  a.medio.soltar(); b.medio.soltar();
});

test("revoking cuts the capture on every screen of that source and no other", async () => {
  const { videos, montar } = preparar(), fuentes = crearFuentesVideo(), s = flujo(), t = flujo();
  const a = await montar(fuentes, "s1"), b = await montar(fuentes, "s1"), c = await montar(fuentes, "s2"), d = await montar(fuentes);
  a.medio.enVivo!(s.stream); b.medio.enVivo!(s.stream); c.medio.enVivo!(t.stream); d.medio.enVivo!(s.stream);
  assert.equal(videos.length, 6, "three files and three live elements: the unlinked screen has its own");
  fuentes.revocar("s1");
  assert.deepEqual([a.hoja(), b.hoja()], [undefined, undefined]);
  assert.ok(c.hoja() && d.hoja());
  assert.equal(videos.filter((v) => v.srcObject === s.stream).length, 1);
  assert.equal(a.medio.fuente!(), null);
  assert.equal((a.pantalla.material as THREE.MeshBasicMaterial).color.getHex(), 0xffffff);
  for (const m of [a, b, c, d]) m.medio.soltar();
  assert.ok(videos.every((v) => !v.srcObject && !v.src), "nothing is left decoding");
});

test("a file that does not load leaves nothing behind and can be tried again", async () => {
  const roto = preparar(true), fuentes = crearFuentesVideo(), antes = desfasesDeVideos(0).length;
  const dos = await Promise.allSettled([roto.montar(fuentes, "s1"), roto.montar(fuentes, "s1")]);
  assert.deepEqual(dos.map((r) => r.status), ["rejected", "rejected"]);
  assert.deepEqual([fuentes.cuantas(), roto.videos.length, roto.videos[0]!.src], [0, 1, ""]);
  const sano = preparar();
  const a = await sano.montar(fuentes, "s1");
  a.cuadro();
  assert.equal(desfasesDeVideos(0).length, antes + 1);
  a.medio.soltar();
});