import { test } from "node:test";
import assert from "node:assert/strict";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { ClientPart, Msg, PlacedObject, ViewHooks } from "../packages/feature/src/index.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import { crearCliente, dibujoConFuentes } from "../features/objetos/client.ts";
import { escucharFuentes } from "../features/objetos/fuentes-video.ts";
import { escucharReproduccion } from "../features/objetos/reproduccion.ts";
import type { Obra } from "../features/objetos/obra.ts";

const video = (nombre: string, x = 0): Msg => ({ nombre, modelo: nombre.repeat(64), tipo: "video", ext: nombre === "a" ? "webm" : "mp4", x, y: 1, z: 0, ry: 0, decorado: false });
function vista() {
  const cosas = new Map<string, PlacedObject>();
  const view: ViewHooks = { label() {}, bounce() {}, place(k, o) { if (o) cosas.set(k, o); else cosas.delete(k); } };
  return { view, cosas };
}
function mundo(activo: (sha: string, ext: string) => boolean = () => true, playlists?: unknown) {
  let permiso = true;
  const inst = new Instance({ seed: 1, capacity: 4, k: 4, snapshotEvery: 2, features: [crearObjetos(undefined, [], [], "en", [], [], undefined, undefined, playlists)], activo, puede: (_, accion) => permiso && accion === "construir" });
  const conexiones: (() => void)[] = [];
  function pagina() {
    const { view, cosas } = vista(), cli = crearCliente(), owner = conexiones.length;
    let t = inst.join(owner), receive: (bytes: Uint8Array) => void = () => assert.fail();
    const s = new ClientSession({ sentBytes: 0, send: (bytes, reliable) => t.send(bytes, reliable),
      onMessage(fn) { receive = fn; t.onMessage(fn); } }, { features: [cli.part as ClientPart], view });
    function reconnect(offline: () => void) {
      inst.disconnect(s.entity); s.desconectar(); offline();
      t = inst.join(owner); t.onMessage(receive); pump();
    }
    const no: string[] = [], hechos: string[] = [];
    s.features.tap((_, e, m) => { if (e === "rechazado") no.push(String(m.motivo)); if (e === "hecho") hechos.push(String(m.id)); });
    conexiones.push(() => t.flush());
    function pump() { for (let i = 0; i < 5; i++) { for (const flush of conexiones) flush(); inst.tick(); } }
    pump();
    const pide = (v: string, m: Msg = {}) => { assert.ok(s.features.send("objetos", v, m).ok); pump(); return hechos.at(-1)!; };
    const une = (id: string, fuente: string) => { assert.ok(cli.constructor.vincularVideo(id, fuente).ok); pump(); };
    const mandar = (id: string, accion: "play" | "pausa" | "posicion", ms = 0) => {
      assert.ok(cli.constructor.mandarVideo(id, accion, ms).ok); pump();
      return cli.constructor.relojVideo(id);
    };
    return { cosas, pide, une, no, mandar, reconnect, pump, editor: cli.constructor, events: () => s.features.log, ver: (id: string) => cli.constructor.objeto(id)! };
  }
  const p = pagina(), b = p.pide("colocar", video("b", 12)), a = p.pide("colocar", video("a")), c = p.pide("colocar", video("c"));
  assert.equal(p.cosas.size, 3);
  return { p, a, b, c, pagina, revocar: () => { permiso = false; } };
}

const replacement = (id: string) => ({ id, anterior: `${"a".repeat(64)}.webm`, modelo: "b".repeat(64), ext: "mp4", proporcion: 1000000, op: 42 });

test("replace a pinned curved screen in place; undo and redo preserve independent edits", () => {
  const { p, a, b, pagina } = mundo();
  p.pide("mover", { id:a, x:1, y:2, z:3, rx:0, ry:45, rz:0, sx:3, sy:2, sz:1 });
  p.pide("superficie", { id:a, superficie:"curva", superficieArco:90 });
  p.pide("fijar", { id:a, fijado:true });
  const before = p.ver(a), other = p.ver(b), q = pagina();
  assert.equal(before.superficieArco, 90);
  p.pide("sustituirVideo", { ...replacement(a), proporcion:1333333 });
  assert.deepEqual(p.no, []);
  assert.ok(p.events().some(e => e.event === "hecho" && e.msg.id === a && e.msg.op === 42));
  const after = { ...before, modelo: "b".repeat(64), ext: "mp4", sx:4 };
  assert.deepEqual(q.ver(a), after); assert.deepEqual(p.ver(b), other); assert.equal(p.cosas.size, 3);
  assert.equal(q.cosas.get(a)?.model, after.modelo);
  q.pide("nombrar", {id:a, nombre:"Renamed"});
  p.pide("deshacer"); assert.deepEqual(p.ver(a), {...before, nombre:"Renamed"});
  p.pide("rehacer"); assert.deepEqual(pagina().ver(a), {...after, nombre:"Renamed"});
});

test("same aspect keeps every transform; undo cannot replace a newer file or bypass a revoked grant", () => {
  const { p, a, pagina, revocar } = mundo(), q = pagina(), before = p.ver(a);
  p.pide("sustituirVideo", replacement(a));
  assert.deepEqual(p.ver(a), { ...before, modelo: "b".repeat(64), ext: "mp4" });
  q.pide("sustituirVideo", { ...replacement(a), anterior: `${"b".repeat(64)}.mp4`, modelo: "c".repeat(64) });
  p.pide("deshacer"); assert.match(p.no.pop()!, /changed/);
  revocar(); q.pide("deshacer"); assert.ok(q.no.pop());
  assert.equal(p.ver(a).modelo, "c".repeat(64));
});

test("file replacement refuses missing assets, stale screens, mirrors and revoked building rights", () => {
  const { p, a, b, revocar } = mundo(sha => sha !== "f".repeat(64));
  const before = p.ver(a);
  for (const change of [{modelo:"f".repeat(64)}, {anterior:"stale"}, {proporcion:1000000000}]) {
    p.pide("sustituirVideo", {...replacement(a), ...change}); assert.ok(p.no.pop());
  }
  p.une(b,a); p.pide("sustituirVideo", replacement(a)); assert.match(p.no.pop()!, /mirrors/);
  p.une(b,""); revocar(); p.pide("sustituirVideo", replacement(a)); assert.ok(p.no.pop());
  assert.deepEqual(p.ver(a), before);
});

test("paused playlist seeks cross loops before a late join and the same session recovers after a track change", () => {
  const first = "d".repeat(64), second = "e".repeat(64);
  const { p, a, b, pagina } = mundo(undefined, [{ id: "o2", bucle: true, pistas: [
    { archivo: first + ".mp4", duracion: 2000 }, { archivo: second + ".webm", duracion: 3000 },
  ] }]);
  assert.equal(a, "o2"); p.une(b, a);
  for (let i = 0; i < 4; i++) p.pump();
  assert.equal(p.cosas.get(b)?.model, first);
  p.mandar(a, "pausa");
  const paused = p.mandar(a, "posicion", 14750)!;
  assert.equal(paused.ms, 2750); assert.equal(paused.sonando, false);
  const late = pagina();
  assert.deepEqual(late.editor.relojVideo(a), paused);
  for (const id of [a, b]) assert.equal(late.cosas.get(id)?.model, second);
  late.reconnect(() => { p.mandar(a, "play"); p.pump(); p.mandar(a, "pausa"); });
  const resumed = p.editor.relojVideo(a)!;
  assert.equal(resumed.sonando, false); assert.ok(resumed.ms < 1000);
  assert.deepEqual(late.editor.relojVideo(a), resumed);
  for (const id of [a, b]) assert.equal(late.cosas.get(id)?.model, first);
});

test("linked playback: pause, seek before world uptime, late listeners and server timed resume", () => {
  const { p, a, b, c, pagina, revocar } = mundo();
  p.une(b, a);
  const pausa = p.mandar(a, "pausa")!;
  assert.equal(pausa.sonando, false); assert.equal(pausa.ms, pausa.desdeMs);
  const quieto = p.mandar(a, "posicion", 73456)!;
  assert.equal(quieto.ms, 73456); assert.equal(quieto.sonando, false);
  const tarde = pagina();
  assert.deepEqual(tarde.editor.relojVideo(a), quieto);
  p.une(c, a);
  const play = p.mandar(a, "play")!;
  assert.equal(play.ms, quieto.ms); assert.equal(play.sonando, true);
  const otra = pagina();
  for (const q of [p, tarde, otra]) for (const k of [a, b, c]) assert.deepEqual(q.cosas.get(k)?.fuenteVideo?.reloj, play);
  const fin = p.mandar(a, "pausa")!;
  assert.ok(fin.ms > play.ms); assert.equal(fin.ms, play.ms + fin.desdeMs - play.desdeMs);
  assert.equal(p.editor.mandarVideo(a, "posicion", -1).ok, false);
  p.mandar(b, "play"); assert.ok(p.no.pop());
  revocar(); tarde.mandar(a, "play"); assert.ok(tarde.no.pop());
  assert.deepEqual(otra.editor.relojVideo(a), fin);
});

test("transport is not an edit; undoing the last link discards its clock even for a later join", () => {
  const { p, a, b, pagina } = mundo();
  p.mandar(a, "play"); assert.ok(p.no.pop());
  p.une(b, a); p.mandar(a, "pausa"); p.pide("deshacer");
  assert.equal(p.editor.relojVideo(a), undefined);
  p.pide("rehacer"); assert.equal(p.ver(b).fuenteVideo, a);
  assert.equal(pagina().editor.relojVideo(a), undefined);
  p.mandar(a, "pausa"); p.pide("borrar", { id: b });
  p.pide("deshacer"); p.une(b, a);
  assert.equal(pagina().editor.relojVideo(a), undefined);
});

test("one world file, two silent mirrors, independent placement and a late page", () => {
  const { p, a, b, c, pagina } = mundo();
  p.une(b, a); p.une(c, a);
  assert.deepEqual(p.no, []);
  const tarde = pagina();
  for (const q of [p, tarde]) {
    assert.deepEqual(q.cosas.get(a)?.fuenteVideo, { id: a, espejo: false });
    for (const k of [b, c]) {
      const d = q.cosas.get(k)!;
      assert.deepEqual(d.fuenteVideo, { id: a, espejo: true, audio: false });
      assert.equal(d.model, video("a").modelo); assert.equal(d.ext, "webm");
      assert.equal(q.ver(k).fuenteVideo, a);
    }
    assert.equal(q.cosas.get(b)?.x, 12); assert.equal(q.ver(b).modelo, video("b").modelo);
  }
  const copia = p.pide("duplicar", { id: b });
  assert.equal(p.ver(copia).fuenteVideo, "");
  p.une(b, ""); assert.equal(tarde.cosas.get(b)?.model, video("b").modelo);
  p.pide("borrar", { id: a });
  assert.equal(p.ver(c).fuenteVideo, ""); assert.equal(tarde.cosas.get(c)?.model, video("c").modelo);
  p.pide("deshacer"); assert.equal(p.cosas.get(a)?.fuenteVideo, undefined);
});

test("invalid endpoints, chains, cycles and revoked permissions cannot change a link", () => {
  const { p, a, b, c, revocar } = mundo();
  const imagen = p.pide("colocar", { ...video("d"), tipo: "imagen", ext: "png" });
  p.une(b, a);
  for (const [k, f] of [[a, a], [c, b], [a, b], [a, c], [b, imagen], [imagen, c], [b, "absent"], ["absent", a]]) {
    p.une(k, f); assert.ok(p.no.pop()); assert.equal(p.ver(b).fuenteVideo, a);
  }
  p.pide("deshacer"); assert.equal(p.ver(b).fuenteVideo, "");
  p.pide("rehacer"); assert.equal(p.ver(b).fuenteVideo, a);
  revocar(); p.une(b, ""); p.une(c, a); p.pide("deshacer");
  assert.equal(p.no.length, 3); assert.equal(p.ver(b).fuenteVideo, a); assert.equal(p.ver(c).fuenteVideo, "");
});

test("playback checks each output, mesh and file; only subscribers and the sender receive clock data", () => {
  const datos = new Map<string, Msg>([["a", video("a")], ["b", { ...video("b"), fuenteVideo: "a", superficie: "malla", superficieDestino: "mesh" }]]);
  let denegado = "", disponible = true, rechazos = 0;
  const mensajes: { data: Msg; only: number[] }[] = [];
  const verbs = new Map<string, (from: number, m: Msg) => void>();
  let salir!: (id: number) => void;
  escucharReproduccion({ api: {
    on: (k: string, fn: (from: number, m: Msg) => void) => verbs.set(k, fn), onLeave: (fn: typeof salir) => { salir = fn; },
    state: { keys: () => [...datos.keys()], get: (k: string) => datos.get(k) }, tick: () => 10, activo: () => disponible,
    emit: (_: string, data: Msg, scope: { only: number[] }) => mensajes.push({ data, only: scope.only }),
  }, puede: () => true, tx: (k: string) => k, rechazar: () => { rechazos++; }, suyo: (_: number, k: string) => k !== denegado } as unknown as Obra);
  const play = () => verbs.get("mandarVideo")!(1, { id: "a", accion: "play" });
  for (denegado of ["a", "b", "mesh"]) play();
  denegado = ""; disponible = false; play();
  assert.equal(rechazos, 4); assert.equal(mensajes.length, 0);
  disponible = true; verbs.get("seguirVideos")!(2, {}); verbs.get("seguirVideos")!(3, {}); salir(3); play();
  assert.deepEqual(mensajes, [{ data: { id: "a", sonando: true, desde: 10, ms: 500 }, only: [2, 1] }]);
});

test("ownership is required on the destination, previous and next sources; corrupt saved links are dropped", () => {
  const datos = new Map<string, Msg>([["a", video("a")], ["b", { ...video("b"), fuenteVideo: "c" }], ["c", { ...video("c"), fuenteVideo: "b" }]]);
  let denegado = "";
  const f = escucharFuentes({ api: { state: { keys: () => [...datos.keys()], get: (k: string) => datos.get(k), set: (k: string, v: Msg) => datos.set(k, v) }, activo: () => true, on() {} },
    tx: (k: string) => k, suyo: (_: number, k: string) => k !== denegado } as unknown as Obra);
  assert.equal(datos.get("b")!.fuenteVideo, ""); assert.equal(datos.get("c")!.fuenteVideo, "");
  for (denegado of ["a", "b", "c"]) assert.equal(f.admite(1, "b", { ...video("b"), fuenteVideo: "a" }, "c"), "ajeno");
  denegado = "mesh";
  assert.equal(f.admite(1, "b", { ...video("b"), superficie: "malla", superficieDestino: "mesh" }, "c"), "ajeno");
  assert.equal(f.reemplazo(1, "a", { ...video("a"), superficie: "malla", superficieDestino: "mesh" }, replacement("a").anterior, { ...video("b"), sx: 1 }), "ajeno");
});

test("late origin and withdrawal: no stale placement, no inherited link, no copied private metadata", () => {
  const { view, cosas } = vista(), datos = new Map<string, Msg>();
  const dibujar = dibujoConFuentes({ view, state: { keys: () => [], get: k => datos.get(k), onChange() {} } });
  const cambia = (k: string, v?: Msg) => { if (v) datos.set(k, v); else datos.delete(k); dibujar(k, v); };
  cambia("b", { ...video("b"), fuenteVideo: "a" }); assert.equal(cosas.size, 0);
  cambia("a", { ...video("a"), enlace: "private-marker", nombre: "private-marker" });
  assert.equal(cosas.get("b")?.model, video("a").modelo); assert.ok(!JSON.stringify(cosas.get("b")).includes("private-marker"));
  cambia("a"); assert.equal(cosas.size, 0);
  cambia("b"); cambia("b", video("b")); cambia("a", video("a"));
  assert.equal(cosas.get("b")?.fuenteVideo, undefined); assert.equal(cosas.get("a")?.fuenteVideo, undefined);
});