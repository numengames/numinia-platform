// A video's surface, whole path: the server decides and keeps it (with permission over BOTH things), the page's drawing carries it, and the
// renderer's link puts it on the real cargarVideo with a fake <video>, again after every reload. No GPU: nothing here says how it looks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import * as THREE from "three/webgpu";
import { Instance } from "../packages/instance/src/index.ts";
import { emitirAgente, today } from "../packages/instance/src/identidad.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { Cuerpo } from "../packages/agent/src/index.ts";
import type { ClientPart, Msg } from "../packages/feature/src/index.ts";
import { FileStorage } from "../packages/server/src/datos.ts";
import { signer } from "../packages/server/src/secret.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import { aDibujo, crearCliente } from "../features/objetos/client.ts";
import { objetos } from "../features/objetos/feature.ts";
import { cargarVideo, ponerGrafo } from "../packages/render/src/medios.ts";
import type { Opciones } from "../packages/render/src/medios.ts";
import { geometriaCurva } from "../packages/render/src/medios-superficie.ts";
import { crearSuperficiesVideo } from "../packages/render/src/vista/superficie-video.ts";
import type { SuperficiePedida } from "../packages/render/src/vista/superficie-video.ts";
import type { Gltf, Slot } from "../packages/render/src/vista/ranura.ts";
import { cajaSinCurva, escalasPara, medidasDeMonitor } from "../apps/plaza/pantalla-medidas.ts";
import { arcoValido, eleccionDe, mallasQueCaben, modelosPara } from "../apps/plaza/pantalla-superficie.ts";
import { carpeta } from "./util/tmp.ts";

// ---------- the server ----------

const VIDEO = "a".repeat(64), MODELO = "b".repeat(64), O = { x: 0, y: 0, z: 0 };
/** A row as a world saved it before this change: no surface field at all. */
const fila = (key: string, tipo: "video" | "modelo") => JSON.stringify({ t: "2026-12-05T00:00:00.000Z", v: objetos.version, op: "s", key, value: {
  modelo: tipo === "video" ? VIDEO : MODELO, x: 1, y: 0, z: 2, rx: 0, ry: 0, rz: 0, sx: 2, sy: 2, sz: 2, nombre: key, decorado: false, fijado: false, animar: true, tipo, ext: tipo === "video" ? "mp4" : "glb", oculto: false, volumen: 1,
  solido: false, colision: "ninguna", bx0: 0, by0: 0, bz0: 0, bx1: 0, by1: 0, bz1: 0, alcance: "burbuja", radio: 8, grupo: "auto", huecoAncho: 0, huecoAlto: 0, huecoLleno: false, enlace: "" } });
const viejo = () => { const dir = carpeta("media-aplicar-"); writeFileSync(join(dir, "objetos.jsonl"), [fila("v1", "video"), fila("v2", "video"), fila("m1", "modelo")].join("\n") + "\n"); return dir; };

const sign = signer("una-clave-de-prueba-larga"), NOW = Date.parse("2026-12-23T00:00:00Z");
function mundo(dir: string, puede = (_quien: string | undefined, accion: string): boolean => accion === "construir") {
  const disco = new FileStorage(dir);
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: [crearObjetos(undefined, [], [], "en")], storage: disco, now: () => NOW, identitySign: sign,
    agentes: { sign, nombre: (id) => id }, activo: () => true, log: () => {}, puede: (w, accion) => puede(w?.id, accion) });
  const t = inst.join(0), cli = crearCliente(), rech: string[] = [], pasos: (() => void)[] = [() => t.flush()];
  const s = new ClientSession(t, { features: [cli.part as ClientPart], view: { label() {}, bounce() {}, place() {}, here: () => O } });
  s.features.tap((f, e, m) => { if (f === "objetos" && e === "rechazado") rech.push(String(m.motivo)); });
  const pump = (n = 3) => { for (let i = 0; i < n; i++) { for (const p of pasos) p(); inst.tick(); for (const p of pasos) p(); } };
  pump();
  const ia = () => {
    const ti = inst.join(1), c = new Cuerpo(ti, emitirAgente(sign, "alfa", today(NOW))), no: string[] = [], hechos: string[] = [];
    c.s.features.tap((f, e, m) => { if (f === "objetos" && e === "rechazado") no.push(String(m.motivo)); if (f === "objetos" && e === "hecho") hechos.push(String(m.id)); });
    pasos.push(() => { ti.flush(); c.paso(); }); pump(6);
    return { no, hechos, pide: (verbo: string, m: Msg) => { assert.ok(c.s.features.send("objetos", verbo, m).ok, verbo); pump(6); } };
  };
  return { cli, pump, rech, disco, ia, ver: (id: string) => s.features.stateOf("objetos").get(id)!, claves: () => [...s.features.stateOf("objetos").keys()], pide: (verbo: string, m: Msg) => { s.features.send("objetos", verbo, m); pump(); } };
}
const dibujo = (o: Msg) => (aDibujo(o) as { superficie?: SuperficiePedida }).superficie;
const EN_MALLA = { forma: "malla", destino: "m1", malla: "Screen" } as const;

test("server: a video saved before surfaces is flat, and nothing new reaches the renderer", () => {
  const W = mundo(viejo());
  assert.equal(W.ver("v1").superficie, "plana"); assert.equal("superficie" in aDibujo(W.ver("v1")), false);
});

test("server: curve and mesh are kept, undone in one step, left alone by the other verbs and still there after a restart", async () => {
  const dir = viejo(), W = mundo(dir), c = W.cli.constructor;
  assert.deepEqual(c.superficie({ forma: "curva", arco: 60 }, "v1"), { ok: true }); W.pump();
  assert.deepEqual(dibujo(W.ver("v1")), { forma: "curva", arco: 60 });
  c.superficie(EN_MALLA, "v1"); W.pump();
  assert.deepEqual(dibujo(W.ver("v1")), EN_MALLA); assert.equal(W.ver("v1").superficieArco, 0, "one surface at a time");
  W.pide("girar", { id: "v1", grados: 90 }); assert.deepEqual(dibujo(W.ver("v1")), EN_MALLA);
  await W.disco.flush();
  assert.deepEqual(dibujo(mundo(dir).ver("v1")), EN_MALLA);
  W.pide("deshacer", {}); W.pide("deshacer", {});
  assert.deepEqual(dibujo(W.ver("v1")), { forma: "curva", arco: 60 });
  c.superficie({ forma: "plana" }, "v1"); W.pump(); assert.equal(dibujo(W.ver("v1")), undefined);
  assert.deepEqual(W.rech, []);
});

test("server: only a video, only onto a model that is there, a named mesh, and one video per mesh; a copy starts flat", () => {
  const W = mundo(viejo()), c = W.cli.constructor;
  const no = (s: Parameters<typeof c.superficie>[0], id: string, por: RegExp) => { const n = W.rech.length, antes = JSON.stringify(W.ver(id)); c.superficie(s, id); W.pump(); assert.match(W.rech[n] ?? "", por); assert.equal(JSON.stringify(W.ver(id)), antes); };
  no({ forma: "curva", arco: 30 }, "m1", /not a video/);
  no({ forma: "malla", destino: "nope", malla: "Screen" }, "v1", /nope/);
  no({ forma: "malla", destino: "v2", malla: "Screen" }, "v1", /3D model/);
  no({ forma: "malla", destino: "m1", malla: "" }, "v1", /Choose which mesh/);
  c.superficie(EN_MALLA, "v1"); W.pump();
  no(EN_MALLA, "v2", /already shows the video «v1»/);
  const antes = new Set(W.claves()); W.pide("duplicar", { id: "v1" });
  const copia = W.claves().find((k) => !antes.has(k))!;
  assert.equal(W.ver(copia).tipo, "video"); assert.equal(dibujo(W.ver(copia)), undefined);
});

test("server: undo does not take back a mesh that somebody else's video holds now", () => {
  const W = mundo(viejo(), () => true), c = W.cli.constructor, a = W.ia();
  c.superficie(EN_MALLA, "v1"); W.pump(); c.superficie({ forma: "plana" }, "v1"); W.pump();
  const malla = { id: "v2", superficie: "malla", superficieArco: 0, superficieDestino: "m1", superficieMalla: "Screen" };
  a.pide("superficie", malla); assert.deepEqual(dibujo(W.ver("v2")), EN_MALLA, a.no.join());
  W.pide("deshacer", {}); assert.match(W.rech.at(-1) ?? "", /already shows the video «v2»/); assert.equal(W.ver("v1").superficie, "plana");
  a.pide("superficie", { ...malla, superficie: "plana" });
  W.pide("deshacer", {}); assert.deepEqual(dibujo(W.ver("v1")), EN_MALLA, "the step was kept for when the mesh is free");
});

test("server: a video and its model deleted together come back together; if the model is gone for good, the video comes back flat", () => {
  const W = mundo(viejo(), () => true), c = W.cli.constructor, a = W.ia();
  c.superficie(EN_MALLA, "v1"); W.pump();
  W.pide("borrar", { id: "v1", lote: "g1" }); W.pide("borrar", { id: "m1", lote: "g1" }); assert.equal(W.ver("m1"), undefined);
  W.pide("deshacer", {}); assert.ok(W.ver("m1")); assert.deepEqual(dibujo(W.ver("v1")), EN_MALLA, W.rech.join());
  W.pide("borrar", { id: "v1", lote: "" }); a.pide("borrar", { id: "m1", lote: "" }); assert.equal(W.ver("m1"), undefined, a.no.join());
  W.pide("deshacer", {}); assert.equal(W.ver("v1").superficie, "plana"); assert.deepEqual(W.rech, []);
});

test("server: who may not build changes nothing", () => {
  const W = mundo(viejo(), () => false);
  W.pide("superficie", { id: "v1", superficie: "curva", superficieArco: 60, superficieDestino: "", superficieMalla: "" });
  assert.equal(W.ver("v1").superficie, "plana");
});

test("server: an AI needs permission over both: its own video does not go onto another's model, nor back onto it by undoing", () => {
  let ajeno = false;
  const W = mundo(viejo(), (_q, accion) => accion === "construir" || (accion === "construir-ajeno" && ajeno)), a = W.ia();
  a.pide("colocar", { modelo: VIDEO, x: 0, y: 0, z: 0, ry: 0, nombre: "suyo", decorado: false, tipo: "video", ext: "mp4" });
  const id = a.hechos.at(-1)!, pedir = (v: string, superficie = "malla") => a.pide("superficie", { id: v, superficie, superficieArco: 0, superficieDestino: superficie === "malla" ? "m1" : "", superficieMalla: superficie === "malla" ? "Screen" : "" });
  assert.equal(W.ver(id)?.tipo, "video", a.no.join());
  pedir(id); assert.match(a.no.at(-1) ?? "", /cannot change what is not its own/); assert.equal(W.ver(id).superficie, "plana");
  pedir("v1"); assert.equal(W.ver("v1").superficie, "plana", "nor another's video");
  ajeno = true; pedir(id); assert.equal(W.ver(id).superficie, "malla");
  pedir(id, "plana"); ajeno = false;
  const n = a.no.length; a.pide("deshacer", {});
  assert.equal(W.ver(id).superficie, "plana"); assert.equal(a.no.length, n + 1);
});

// ---------- the renderer's link ----------

const OPC: Opciones = { hidden: false, volume: 0, reach: "todos", radius: 8 };
const espera = () => new Promise<void>((ok) => setImmediate(ok));
const falsoVideo = () => ({ videoWidth: 1600, videoHeight: 900, duration: 10, currentTime: 0, paused: true, ended: false, muted: false, volume: 1,
  setAttribute() {}, removeAttribute() {}, load() {}, pause() { this.paused = true; }, play() { this.paused = false; return Promise.resolve(); },
  addEventListener(e: string, f: () => void) { if (e === "loadedmetadata") queueMicrotask(f); } });
async function medioNuevo() {
  Object.assign(globalThis, { document: { createElement: falsoVideo } }); ponerGrafo(null);
  return cargarVideo("x.mp4", () => false, { trasGesto: () => {} });
}
/** The file as the loader reads it: a named mesh with UVs and another without. */
function fichero(): Gltf {
  const scene = new THREE.Group(), cara = new THREE.Mesh(new THREE.PlaneGeometry(2, 1), new THREE.MeshStandardMaterial()), pie = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
  cara.name = "Screen"; pie.name = "Foot"; pie.geometry.deleteAttribute("uv"); scene.add(cara, pie);
  return { scene, animations: [] };
}
async function banco(tela?: { repintar: (s: Slot) => void; quitarTela: (m: THREE.Mesh) => void }) {
  const things = new Map<string, Slot>(), leidos: string[] = [], dados: Gltf[] = [];
  let t = 0, roto = false;
  const sup = crearSuperficiesVideo({ things, leer: async (m) => { if (roto) throw new Error("404"); leidos.push(m); const g = fichero(); dados.push(g); return g; },
    preparar: (_o, listo) => listo(), sombras: () => true, repintar: () => {}, quitarTela: () => {}, ...tela, ahora: () => t });
  const want = (p: object) => ({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1, animate: false, ...p }) as never as Slot["want"];
  const video = async (key: string, superficie?: SuperficiePedida) => {
    const medio = await medioNuevo(), group = new THREE.Group(); group.add(medio.obj);
    const s: Slot = { group, want: want({ model: "v", kind: "video", ...(superficie ? { superficie } : {}) }), model: "v.glb", loaded: true, failed: false, medio };
    things.set(key, s); return s;
  };
  /** As objetos.ts leaves it: a merged copy with no names, drawn with others of its kind. */
  const fundida = () => new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
  const modelo = (key: string, model = "mueble") => {
    const group = new THREE.Group(), copia = fundida(); group.add(copia);
    const s: Slot = { group, want: want({ model }), model: `${model}.glb`, loaded: true, failed: false, horneado: true, partes: [] };
    things.set(key, s); return { s, copia };
  };
  const cuadro = () => { let falta = false; for (const [k, s] of things) if (s.want.kind === "video" && s.medio) { falta = sup.mirar(k, s) || falta; s.medio.actualizar(s.group, null, OPC); } sup.limpiar(); return falta; };
  const listo = async () => { for (let i = 0; i < 6; i++) { cuadro(); await espera(); } return cuadro(); };
  return { things, sup, leidos, dados, video, modelo, fundida, cuadro, listo, want, avanzar: (ms: number) => { t += ms; }, romper: (si: boolean) => { roto = si; } };
}
const cara = (s: Slot) => s.group.children.flatMap((h) => h.children).find((h) => h.name === "Screen") as THREE.Mesh | undefined;
const conVideo = (m: THREE.Mesh | undefined) => !!(m?.material as THREE.Material | undefined)?.userData.pantalla;
const plana = (s: Slot) => (s.medio!.obj.children[0] as THREE.Mesh);
const MALLA: SuperficiePedida = { forma: "malla", destino: "m", malla: "Screen" };

test("render: a flat video asks for nothing; a curve is put, changed, taken away, and put back when the video loads again", async () => {
  const b = await banco(), v = await b.video("v"), g = plana(v).geometry;
  assert.equal(b.cuadro(), false); assert.equal(b.sup.estado("v"), null); assert.equal(plana(v).geometry, g);
  v.want = b.want({ model: "v", kind: "video", superficie: { forma: "curva", arco: 60 } });
  b.cuadro(); assert.equal(b.sup.estado("v"), "puesta"); assert.notEqual(plana(v).geometry, g);
  const sesenta = plana(v).geometry; b.cuadro(); assert.equal(plana(v).geometry, sesenta, "nothing is rebuilt while it does not change");
  v.want = b.want({ model: "v", kind: "video", superficie: { forma: "curva", arco: -90 } }); b.cuadro(); assert.notEqual(plana(v).geometry, sesenta);
  v.medio!.soltar(); v.medio = undefined; b.cuadro(); assert.equal(b.sup.estado("v"), null);
  v.medio = await medioNuevo(); const otra = plana(v).geometry; b.cuadro(); assert.notEqual(plana(v).geometry, otra, "the new file is curved too");
  v.want = b.want({ model: "v", kind: "video" }); b.cuadro(); assert.equal(plana(v).geometry, otra);
});

test("render: a merged model shows a whole copy with the video on its mesh, and gets its usual look back", async () => {
  const b = await banco(), { s: m, copia } = b.modelo("m"), partes = m.partes, v = await b.video("v", MALLA);
  assert.equal(b.cuadro(), true, "on its way: frames keep coming");
  assert.equal(await b.listo(), false);
  assert.equal(b.sup.estado("v"), "puesta"); assert.ok(conVideo(cara(m))); assert.equal(copia.visible, false);
  assert.equal(m.partes, undefined, "no lote nor pinned mesh draws it without the video"); assert.equal(cara(m)!.castShadow, true);
  assert.deepEqual(b.leidos, ["mueble.glb"]);
  v.want = b.want({ model: "v", kind: "video" }); let sueltas = 0; b.dados[0].scene.traverse((o) => { (o as THREE.Mesh).geometry?.addEventListener("dispose", () => { sueltas++; }); });
  b.cuadro();
  assert.equal(copia.visible, true); assert.equal(m.partes, partes); assert.deepEqual(m.group.children, [copia]); assert.equal(sueltas, 2, "its memory is given back");
});

test("render: the target loaded again keeps the video: another level of detail, another file, gone and back", async () => {
  const b = await banco(), { s: m } = b.modelo("m"); const v = await b.video("v", MALLA);
  await b.listo();
  m.group.clear(); const fina = b.fundida(); m.group.add(fina); m.partes = []; // H13: the whole model replaced the lighter level
  b.cuadro(); assert.ok(conVideo(cara(m))); assert.equal(fina.visible, false); assert.equal(b.leidos.length, 1, "the same file is not read twice");
  m.group.clear(); m.model = "otro.glb"; m.loaded = false; b.cuadro(); // place() with another file
  assert.equal(b.sup.estado("v"), "cargando"); assert.equal((plana(v).material as THREE.Material).visible, true, "flat meanwhile, never nowhere");
  m.group.add(b.fundida()); m.loaded = true; await b.listo(); assert.ok(conVideo(cara(m))); assert.deepEqual(b.leidos, ["mueble.glb", "otro.glb"]);
  b.things.delete("m"); b.cuadro(); assert.equal(b.sup.estado("v"), "fallo"); assert.equal((plana(v).material as THREE.Material).visible, true);
  const { s: vuelve } = b.modelo("m"); await b.listo(); assert.ok(conVideo(cara(vuelve)), "undoing the delete brings it back");
  b.things.delete("v"); b.cuadro(); assert.equal(conVideo(cara(vuelve)), false); assert.equal(cara(vuelve), undefined);
});

test("render: a mesh that is not there, or a file that does not load, leaves the video flat; two videos share one copy", async () => {
  const b = await banco(), aviso = console.warn; console.warn = () => {};
  try {
    const { s: m } = b.modelo("m"), v = await b.video("v", { ...MALLA, malla: "Foot" });
    await b.listo(); assert.equal(b.sup.estado("v"), "fallo"); assert.equal((plana(v).material as THREE.Material).visible, true);
    const w = await b.video("w", MALLA); await b.listo(); assert.equal(b.sup.estado("w"), "puesta"); assert.equal(b.leidos.length, 1);
    v.want = b.want({ model: "v", kind: "video", superficie: MALLA }); b.cuadro(); assert.equal(b.sup.estado("v"), "fallo", "the mesh is taken");
    w.want = b.want({ model: "v", kind: "video" }); b.cuadro(); b.avanzar(2001); b.cuadro(); assert.equal(b.sup.estado("v"), "puesta", "free now"); assert.ok(conVideo(cara(m)));
    b.romper(true); b.modelo("n", "roto"); v.want = b.want({ model: "v", kind: "video", superficie: { ...MALLA, destino: "n" } });
    await b.listo(); assert.equal(b.sup.estado("v"), "fallo"); assert.equal(cara(m), undefined);
  } finally { console.warn = aviso; }
});

test("render: a fabric on the model never changes the UVs under the video, and dresses the mesh again when the video leaves", async () => {
  const paño = new THREE.MeshStandardMaterial(); let repintados = 0;
  const vestir = (m: THREE.Mesh) => { m.userData.propio ??= m.material; m.userData.geoPropia ??= m.geometry; m.geometry = (m.userData.geoPropia as THREE.BufferGeometry).clone(); m.material = paño; };
  const b = await banco({ repintar: () => { repintados++; }, quitarTela: (m) => { if (m.userData.geoPropia) m.geometry = m.userData.geoPropia; } });
  const { s: m } = b.modelo("m"), v = await b.video("v", MALLA); m.want = b.want({ model: "mueble", tela: "lino" }); await b.listo();
  const c = cara(m)!, propia = c.geometry, suyo = c.userData.propio ?? null;
  vestir(c); c.userData.propio = suyo ?? new THREE.MeshStandardMaterial(); b.cuadro(); // telas.ts dresses it late, once the fabric has loaded
  assert.equal(c.geometry, propia); assert.ok(conVideo(c));
  const w = await b.video("w", { ...MALLA, malla: "Foot" }); b.cuadro(); // another video keeps the copy alive (its mesh has no UVs)
  const n = repintados; v.want = b.want({ model: "v", kind: "video" }); b.cuadro();
  assert.equal(repintados, n + 1); assert.equal(c.material, c.userData.propio); assert.equal(w.medio !== undefined, true);
});

test("render: a web page over it is flat, and the mesh takes the video back when it goes", async () => {
  const b = await banco(), { s: m } = b.modelo("m"), v = await b.video("v", MALLA); await b.listo();
  v.medio!.monitor!.tapar(true); b.cuadro(); assert.equal(conVideo(cara(m)), false);
  v.medio!.monitor!.tapar(false); b.cuadro(); assert.ok(conVideo(cara(m)));
});

test("render: the editor's list has only named meshes with UVs, and reads the file once", async () => {
  const b = await banco(); b.modelo("m"); await b.video("v");
  assert.deepEqual(await b.sup.mallas("m"), ["Screen"]); await b.sup.mallas("m"); assert.equal(b.leidos.length, 1);
  assert.deepEqual(await b.sup.mallas("v"), []); assert.deepEqual(await b.sup.mallas("nope"), []);
});

// ---------- the panel's decisions ----------

test("panel: the width of a curved screen is its arc, so asking for metres gives the scale it would have flat", () => {
  const p = geometriaCurva(120); p.computeBoundingBox();
  const { min, max } = p.boundingBox!, caja = cajaSinCurva([min.x, -0.5, 0, max.x, 0.5, 0.1], 120);
  assert.ok(Math.abs(caja[3] - caja[0] - 1) < 1e-6);
  assert.deepEqual(escalasPara(caja, { ancho: 3, alto: 2 }), { sx: 3, sy: 2 }); assert.deepEqual(medidasDeMonitor(caja, { sx: 3, sy: 2 }), { ancho: 3, alto: 2 });
  assert.deepEqual(cajaSinCurva([-1, 0, 0, 1, 1, 0.1], 0), [-1, 0, 0, 1, 1, 0.1]);
});

test("panel: it reads the saved surface, offers the models near the video and never drops the one in use", () => {
  const cosa = (id: string, x: number, tipo = "modelo") => ({ id, tipo, x, y: 0, z: 0 }), lista = [cosa("far", 90), cosa("b", 5), cosa("a", 2), cosa("s", 1, "sonido"), cosa("used", 80)];
  const video = { x: 0, y: 0, z: 0, superficie: "malla", superficieDestino: "used", superficieMalla: "Screen" };
  assert.deepEqual(modelosPara(video, lista).map((c) => c.id), ["a", "b", "used"]);
  assert.deepEqual(eleccionDe(video), { forma: "malla", destino: "used", malla: "Screen" }); assert.deepEqual(eleccionDe({}), { forma: "plana" });
  assert.deepEqual(mallasQueCaben(["ok", "ñ".repeat(33)]), ["ok"]);
  assert.deepEqual([60, -180, 0, 181, NaN].map(arcoValido), [true, true, false, false, false]);
});
