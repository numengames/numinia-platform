// A sound that comes out of a thing is carried only by whoever could move it by hand. Moving, turning, scaling, deleting or undoing the THING never
// moves a sound that is somebody else's (for an AI) or pinned, and that sound never keeps the thing from being changed. Real roles, synthetic world.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Instance } from "../packages/instance/src/index.ts";
import { emitirAgente, today } from "../packages/instance/src/identidad.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { Cuerpo } from "../packages/agent/src/index.ts";
import type { Msg } from "../packages/feature/src/index.ts";
import { crearRoles } from "../packages/server/src/roles-mundo.ts";
import { FileStorage } from "../packages/server/src/datos.ts";
import { signer } from "../packages/server/src/secret.ts";
import chat from "../features/chat/server.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import { crearDirector } from "../features/director/server.ts";
import { crearEspacioBase } from "../features/espaciobase/server.ts";
import { carpeta } from "./util/tmp.ts";

const ADMIN = "codigo-de-administracion-largo", sign = signer("una-clave-de-prueba-larga"), NOW = Date.parse("2026-12-23T00:00:00Z");
const AUDIO = "a".repeat(64), MODELO = "b".repeat(64), CARTEL = "c".repeat(64), PLANO = "d".repeat(64);
const PX: Record<string, { ancho: number; alto: number }> = { [CARTEL]: { ancho: 1000, alto: 1000 }, [PLANO]: { ancho: 4000, alto: 1000 } };
const ESCENA = { fichero: "1-plano.json", texto: JSON.stringify({ schema: "numinia-engine/escena@1", nombre: "plan", mapa: { obra: `${PLANO}.png` } }) };

function mundo(dir = carpeta("media-emisor-permisos-")) {
  const ahora = () => NOW, disco = new FileStorage(dir);
  const roles = crearRoles({ construir: true, admin: ADMIN, firmar: sign, ahora, idioma: "en", log: () => {} });
  const inst = new Instance({ seed: 3, capacity: 16, k: 8, snapshotEvery: 2, aparicion: { x: 0, z: 0, radio: 1 }, identitySign: sign, now: ahora, storage: disco,
    agentes: { sign, nombre: (id) => id }, puede: roles.puede, activo: () => true, medidas: (h) => PX[h] ?? null, log: () => {},
    features: [chat, crearObjetos(undefined, [], [], "en"), crearDirector({ escenas: [ESCENA], idioma: "en" }), crearEspacioBase(null, {}, "en"), roles.part] });
  const pasos: (() => void)[] = [];
  const pump = (n = 6) => { for (let i = 0; i < n; i++) { for (const p of pasos) p(); inst.tick(); for (const p of pasos) p(); } };
  const ver = (id: string): Msg => new Map(inst.features.allState()).get(`objetos:${id}`) as Msg;
  const claves = () => [...inst.features.allState()].map(([k]) => k).filter((k) => k.startsWith("objetos:")).map((k) => k.slice(8));
  let sitios = 0;
  const conectar = (s: ClientSession, paso: () => void) => {
    const no: string[] = [], hechos: string[] = [];
    s.features.tap((f, e, m) => { if (e === "rechazado") no.push(String(m.motivo)); if (f === "objetos" && e === "hecho") hechos.push(String(m.id)); });
    pasos.push(paso); pump();
    const pide = (verbo: string, m: Msg = {}, feature = "objetos") => { assert.ok(s.features.send(feature, verbo, m).ok, verbo); pump(); };
    const pon = (tipo: "sonido" | "modelo" | "imagen", x: number, z = 0) => {
      const n = hechos.length;
      pide("colocar", { modelo: tipo === "sonido" ? AUDIO : tipo === "imagen" ? CARTEL : MODELO, x, y: 0, z, ry: 0, nombre: tipo, decorado: false, tipo, ext: tipo === "sonido" ? "mp3" : tipo === "imagen" ? "png" : "glb" });
      assert.equal(hechos.length, n + 1, no.join()); return hechos.at(-1)!;
    };
    const cambio = (id: string, c: Msg): Msg => { const o = ver(id); return { id, x: o.x, y: o.y, z: o.z, rx: o.rx, ry: o.ry, rz: o.rz, sx: o.sx, sy: o.sy, sz: o.sz, ...c }; };
    const mover = (id: string, c: Msg, lote = "") => pide("mover", { ...cambio(id, c), lote });
    /** Hang the sound from the thing, `x` metres to its side. */
    const colgar = (son: string, cosa: string, x: number) => { pide("emisor", { id: son, emisor: "objeto", objeto: cosa }); mover(son, { x: Number(ver(cosa).x) + x }); assert.equal(ver(son).emisorObjeto, cosa); };
    return { no, pide, pon, mover, cambio, colgar, fijar: (id: string, fijado = true) => pide("fijar", { id, fijado }), orden: (texto: string) => pide("decir", { texto }, "chat") };
  };
  const persona = () => {
    let token: string | null = null;
    const t = inst.join(sitios++), s = new ClientSession(t, { identity: { load: () => token, save: (x) => { token = x; } } });
    return conectar(s, () => { t.flush(); s.tick(0, 0); });
  };
  const ia = (id: string) => { const t = inst.join(sitios++), c = new Cuerpo(t, emitirAgente(sign, id, today(NOW))); return conectar(c.s, () => { t.flush(); c.paso(); }); };
  return { persona, ia, ver, claves, pump, disco };
}
const n2 = (v: unknown) => Math.round(Number(v) * 100) / 100 + 0;
const sitio = (o: Msg) => [n2(o.x), n2(o.y), n2(o.z)];
type W = ReturnType<typeof mundo>;
/** An AI's thing at x = 5 with a sound 1 m to its side: the person's (`ajeno`), or its own pinned by it (`fijado`), or its own and free (`propio`). */
function escena(caso: "ajeno" | "fijado" | "propio", W: W = mundo()) {
  const p = W.persona(), a = W.ia("alfa"), cosa = a.pon("modelo", 5), son = caso === "ajeno" ? p.pon("sonido", 1) : a.pon("sonido", 1);
  (caso === "ajeno" ? p : a).colgar(son, cosa, 1);
  if (caso === "fijado") a.fijar(son);
  assert.deepEqual([p.no, a.no], [[], []]); assert.deepEqual(sitio(W.ver(son)), [6, 0, 0]);
  return { W, p, a, cosa, son };
}

for (const caso of ["ajeno", "fijado"] as const) {
  test(`${caso}: move, turn, scale and companion move change the thing; the sound stays, still linked; each undo and redo too`, () => {
    const { W, a, cosa, son } = escena(caso), otra = a.pon("modelo", 8);
    const quieto = (que: string) => { assert.deepEqual(sitio(W.ver(son)), [6, 0, 0], que); assert.equal(W.ver(son).emisorObjeto, cosa, que); assert.equal(W.ver(son).fijado, caso === "fijado", que); };
    const alPrincipio = JSON.stringify(W.ver(son));
    const actos: [string, () => void, (o: Msg) => unknown, unknown][] = [
      ["mover", () => a.mover(cosa, { x: 15 }), (o) => n2(o.x), 15],
      ["girar", () => a.pide("girar", { id: cosa, grados: 90 }), (o) => n2(o.ry), 90],
      ["escala", () => a.mover(cosa, { sx: 2, sy: 2, sz: 2 }), (o) => n2(o.sx), 2],
      ["moverCon", () => a.pide("moverCon", { ...a.cambio(cosa, { z: 7 }), con: otra, syCon: 1 }), (o) => n2(o.z), 7],
      ["moverCon as companion", () => a.pide("moverCon", { ...a.cambio(otra, { z: -7 }), con: cosa, syCon: 1 }), (o) => n2(o.z), -7],
    ];
    for (const [que, hacer, leer, vale] of actos) { hacer(); assert.equal(leer(W.ver(cosa)), vale, que); quieto(que); }
    for (const _ of actos) { a.pide("deshacer"); quieto("deshacer"); }
    assert.deepEqual(sitio(W.ver(cosa)), [5, 0, 0]); assert.equal(JSON.stringify(W.ver(son)), alPrincipio, "undone, the sound is byte for byte what it was");
    for (const _ of actos) { a.pide("rehacer"); quieto("rehacer"); }
    assert.equal(n2(W.ver(cosa).z), -7);
    assert.deepEqual(a.no, [], "nothing the thing's own builder did was refused");
  });

  test(`${caso}: deleting the thing is allowed and leaves the sound loose in its place; undo brings the thing back without moving it`, () => {
    const { W, a, cosa, son } = escena(caso);
    a.mover(cosa, { x: 9 }); a.pide("borrar", { id: cosa });
    assert.equal(W.ver(cosa), undefined); assert.equal(W.ver(son).emisorObjeto, ""); assert.deepEqual(sitio(W.ver(son)), [6, 0, 0]);
    a.pide("deshacer"); assert.deepEqual(sitio(W.ver(cosa)), [9, 0, 0]); assert.deepEqual(sitio(W.ver(son)), [6, 0, 0]);
    assert.equal(W.ver(son).emisorObjeto, caso === "fijado" ? cosa : "", "it links again only a sound it may change");
    a.pide("deshacer"); assert.deepEqual([sitio(W.ver(cosa)), sitio(W.ver(son))], [[5, 0, 0], [6, 0, 0]]);
    a.pide("rehacer"); a.pide("rehacer"); assert.equal(W.ver(cosa), undefined); assert.deepEqual(sitio(W.ver(son)), [6, 0, 0]);
    assert.deepEqual(a.no, []);
  });

  test(`${caso}: in a group, in both orders, the thing moves, the sound is refused by its own rule and stays; one undo takes the group back`, () => {
    for (const antes of [true, false]) {
      const { W, a, cosa, son } = escena(caso), otra = a.pon("modelo", 8);
      const ids = antes ? [son, cosa, otra] : [cosa, otra, son];
      for (const id of ids) a.mover(id, { x: n2(W.ver(id).x) + 10 }, "g1");
      assert.deepEqual([cosa, otra, son].map((id) => n2(W.ver(id).x)), [15, 18, 6]); assert.equal(a.no.length, 1);
      a.pide("deshacer"); assert.deepEqual([cosa, otra, son].map((id) => n2(W.ver(id).x)), [5, 8, 6]);
      a.pide("rehacer"); assert.deepEqual([cosa, otra, son].map((id) => n2(W.ver(id).x)), [15, 18, 6]);
      for (const id of ids) a.pide("borrar", { id, lote: "g2" });
      assert.deepEqual(W.claves(), [son]); assert.deepEqual(sitio(W.ver(son)), [6, 0, 0]); assert.equal(a.no.length, 2);
      a.pide("deshacer"); assert.deepEqual([cosa, otra, son].map((id) => n2(W.ver(id).x)), [15, 18, 6]);
    }
  });
}

test("allowed: its own free sound goes with the thing in every change, undo and redo; a person carries anybody's free sound", () => {
  const { W, p, a, cosa, son } = escena("propio");
  a.mover(cosa, { x: 15 }); assert.deepEqual(sitio(W.ver(son)), [16, 0, 0]);
  a.pide("girar", { id: cosa, grados: 90 }); assert.deepEqual(sitio(W.ver(son)), [15, 0, -1]);
  a.mover(cosa, { sx: 3, sy: 3, sz: 3 }); assert.deepEqual(sitio(W.ver(son)), [15, 0, -3]);
  for (const x of [[15, 0, -1], [16, 0, 0], [6, 0, 0]]) { a.pide("deshacer"); assert.deepEqual(sitio(W.ver(son)), x); }
  a.pide("rehacer"); assert.deepEqual(sitio(W.ver(son)), [16, 0, 0]);
  p.mover(cosa, { x: 0 }); assert.deepEqual(sitio(W.ver(son)), [1, 0, 0]);
  assert.deepEqual([p.no, a.no], [[], []]);
});

test("a still sound keeps its link: whoever may move it carries it again from where it is, and so does the AI with the owner's yes", () => {
  const { W, p, a, cosa, son } = escena("ajeno");
  a.mover(cosa, { x: 15 }); p.mover(cosa, { x: 20 }); assert.deepEqual(sitio(W.ver(son)), [11, 0, 0]);
  p.orden(`/dueño ${ADMIN}`); W.pump(30); p.orden("/ia-ajeno sí");
  a.mover(cosa, { x: 21 }); assert.deepEqual(sitio(W.ver(son)), [12, 0, 0]);
  p.fijar(son); a.mover(cosa, { x: 30 }); p.mover(cosa, { x: 31 }); assert.deepEqual(sitio(W.ver(son)), [12, 0, 0], "pinned: for everybody");
  p.fijar(son, false); p.mover(cosa, { x: 32 }); assert.deepEqual(sitio(W.ver(son)), [13, 0, 0]);
  assert.deepEqual([p.no, a.no], [[], []]);
});

test("the permission is the one of now: a sound carried while free and pinned since is not moved by undoing or redoing the thing's move", () => {
  const W = mundo(), p = W.persona(), q = W.persona(), cosa = p.pon("modelo", 5), son = p.pon("sonido", 1);
  p.colgar(son, cosa, 1); p.mover(cosa, { x: 15 }); assert.deepEqual(sitio(W.ver(son)), [16, 0, 0]);
  q.fijar(son);
  p.pide("deshacer"); assert.deepEqual([sitio(W.ver(cosa)), sitio(W.ver(son))], [[5, 0, 0], [16, 0, 0]]);
  p.pide("rehacer"); assert.deepEqual([sitio(W.ver(cosa)), sitio(W.ver(son))], [[15, 0, 0], [16, 0, 0]]);
  q.fijar(son, false); p.pide("deshacer"); assert.deepEqual(sitio(W.ver(son)), [6, 0, 0], "free again, it goes");
  assert.deepEqual([p.no, q.no], [[], []]);
});

test("undoing a change of the sound itself never drags a pinned one to where its thing went meanwhile", () => {
  const W = mundo(), p = W.persona(), q = W.persona(), cosa = q.pon("modelo", 5), son = p.pon("sonido", 1);
  p.colgar(son, cosa, 1);
  p.pide("nombrar", { id: son, nombre: "bell", decorado: false }); q.fijar(son); q.mover(cosa, { x: 15 });
  p.pide("deshacer"); assert.equal(W.ver(son).nombre, "sonido"); assert.deepEqual(sitio(W.ver(son)), [6, 0, 0]);
  p.pide("rehacer"); assert.equal(W.ver(son).nombre, "bell"); assert.deepEqual(sitio(W.ver(son)), [6, 0, 0]);
  // the pin itself, on and off, with the thing moving in between
  q.pide("deshacer"); q.pide("deshacer"); assert.equal(W.ver(son).fijado, false); assert.deepEqual([sitio(W.ver(cosa)), sitio(W.ver(son))], [[5, 0, 0], [6, 0, 0]]);
  q.pide("rehacer"); assert.deepEqual(sitio(W.ver(son)), [6, 0, 0]);
  assert.deepEqual([p.no, q.no], [[], []]);
});

test("a pinned sound stays pinned in place through a group undo that holds both; its own move is still refused whole", () => {
  const W = mundo(), p = W.persona(), cosa = p.pon("modelo", 5), son = p.pon("sonido", 1);
  p.colgar(son, cosa, 1); p.fijar(son);
  for (const id of [cosa, son]) p.mover(id, id === cosa ? { x: 15 } : { sx: 4, sy: 4, sz: 4 }, "g1"); // a pinned thing may be scaled
  assert.deepEqual([n2(W.ver(cosa).x), n2(W.ver(son).x), n2(W.ver(son).sx)], [15, 6, 4]);
  p.pide("deshacer"); assert.deepEqual([n2(W.ver(cosa).x), n2(W.ver(son).x), n2(W.ver(son).sx)], [5, 6, 3]);
  p.pide("rehacer"); assert.deepEqual([n2(W.ver(cosa).x), n2(W.ver(son).x), n2(W.ver(son).sx)], [15, 6, 4]);
  assert.deepEqual(p.no, []);
  const antes = JSON.stringify([W.ver(cosa), W.ver(son)]);
  p.pide("moverCon", { ...p.cambio(cosa, { x: 1 }), con: son, syCon: 1 }); p.mover(son, { x: 1 });
  assert.equal(p.no.length, 2); assert.equal(JSON.stringify([W.ver(cosa), W.ver(son)]), antes, "refused: neither of the two changed");
});

test("no lock: an AI gets back its own deleted sound, loose, when a person had hung it from a thing of theirs; undoing a link there is refused whole", () => {
  const W = mundo(), p = W.persona(), a = W.ia("alfa"), cosa = p.pon("modelo", 5), son = a.pon("sonido", 1);
  p.colgar(son, cosa, 1); p.mover(cosa, { x: 15 }); assert.deepEqual(sitio(W.ver(son)), [16, 0, 0]);
  a.pide("borrar", { id: son }); a.pide("deshacer");
  assert.deepEqual(a.no, []); assert.equal(W.ver(son).emisorObjeto, ""); assert.deepEqual(sitio(W.ver(son)), [16, 0, 0]);
  p.pide("emisor", { id: son, emisor: "objeto", objeto: cosa }); a.pide("emisor", { id: son, emisor: "esfera" });
  const antes = JSON.stringify(W.ver(son)); a.pide("deshacer");
  assert.equal(a.no.length, 1); assert.equal(JSON.stringify(W.ver(son)), antes);
});

test("a big thing: a still sound does not drift by the coarseness of its point, not even after a restart", async () => {
  const dir = carpeta("media-emisor-permisos-"), { W, a, cosa, son } = escena("fijado", mundo(dir));
  for (let i = 1; i <= 5; i++) { a.mover(cosa, { x: 5 + i * 0.37, ry: i * 13, sx: 50, sy: 50, sz: 50 }); assert.deepEqual(sitio(W.ver(son)), [6, 0, 0]); }
  await W.disco.flush();
  const R = mundo(dir); assert.deepEqual(sitio(R.ver(son)), [6, 0, 0]); assert.equal(R.ver(son).emisorObjeto, cosa);
});

test("too far for a point on a tiny thing: the still sound is let go where it is, and the thing still changes", () => {
  const { W, a, cosa, son } = escena("ajeno");
  a.mover(cosa, { x: 500, sx: 0.05, sy: 0.05, sz: 0.05 });
  assert.equal(n2(W.ver(cosa).x), 500); assert.deepEqual(sitio(W.ver(son)), [6, 0, 0]); assert.equal(W.ver(son).emisorObjeto, ""); assert.deepEqual(a.no, []);
});

test("a frame filled by a builder or by a scene changes size: a free sound goes with it, a pinned one stays", () => {
  for (const fijado of [false, true]) for (const como of ["rellenar", "escena"]) {
    const W = mundo(), p = W.persona(), marco = p.pon("imagen", 5), son = p.pon("sonido", 1);
    p.pide("hueco", { id: marco, ancho: 1, alto: 1 }); p.colgar(son, marco, 1); if (fijado) p.fijar(son);
    if (como === "rellenar") p.pide("rellenar", { id: marco, modelo: PLANO, ext: "png", nombre: "plan" });
    else { p.orden(`/dueño ${ADMIN}`); p.pide("escena", { id: "1-plano" }, "director"); }
    assert.equal(n2(W.ver(marco).sx), 0.25, `${como}: ${p.no.join()}`); assert.equal(n2(W.ver(son).x), fijado ? 6 : 5.25, como);
  }
});

test("ground: an AI's change that would lift its own thing with somebody else's sound on it is refused; with its own sound it is not", () => {
  for (const caso of ["ajeno", "propio"] as const) {
    const W = mundo(), p = W.persona(), a = W.ia("alfa");
    p.pide("encender", { activa: true }, "espacio-base");
    const cosa = a.pon("modelo", 70, 60), son = (caso === "ajeno" ? p : a).pon("sonido", 1);
    (caso === "ajeno" ? p : a).colgar(son, cosa, 1); W.pump();
    const antes = JSON.stringify([W.ver(cosa), W.ver(son)]);
    a.pide("semilla", { semilla: 987654 }, "espacio-base"); W.pump();
    if (caso === "ajeno") { assert.equal(a.no.length, 1); assert.equal(JSON.stringify([W.ver(cosa), W.ver(son)]), antes); }
    else { assert.deepEqual(a.no, []); const y = n2(W.ver(cosa).y); assert.notEqual(y, n2(JSON.parse(antes)[0].y)); assert.equal(n2(W.ver(son).y), y); }
  }
});
