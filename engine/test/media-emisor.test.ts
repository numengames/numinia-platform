// What a sound comes out of: its sphere, an invisible point, a house speaker or a thing of the world. The server decides, with permission over
// BOTH things, and carries the sound when the thing moves; the inspector only asks. No audio device: nothing here says how it sounds.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Instance } from "../packages/instance/src/index.ts";
import { emitirAgente, today } from "../packages/instance/src/identidad.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { Cuerpo } from "../packages/agent/src/index.ts";
import type { ClientPart, Msg } from "../packages/feature/src/index.ts";
import { FileStorage } from "../packages/server/src/datos.ts";
import { signer } from "../packages/server/src/secret.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import { aDibujo, crearCliente } from "../features/objetos/client.ts";
import { ALTAVOZ, EMISORES, objetos } from "../features/objetos/feature.ts";
import biblioteca from "../features/objetos/biblioteca.json" with { type: "json" };
import { cosasPara, crearControlesEmisor, emisorDe } from "../apps/plaza/constructor-emisor.ts";
import type { Obj } from "../apps/plaza/constructor-tipos.ts";
import { carpeta } from "./util/tmp.ts";

const AUDIO = "a".repeat(64), MODELO = "b".repeat(64), O = { x: 0, y: 0, z: 0 };
/** A row as a world saved it before this change: no emitter field at all. */
const fila = (key: string, tipo: "sonido" | "modelo", x: number, y: number, z: number, mas: Msg = {}) => JSON.stringify({ t: "2026-12-05T00:00:00.000Z", v: objetos.version, op: "s", key, value: {
  modelo: tipo === "sonido" ? AUDIO : MODELO, x, y, z, rx: 0, ry: 0, rz: 0, sx: 2, sy: 2, sz: 2, nombre: key, decorado: false, fijado: false, animar: true, tipo, ext: tipo === "sonido" ? "mp3" : "glb", oculto: false, volumen: 1,
  solido: false, colision: "ninguna", bx0: 0, by0: 0, bz0: 0, bx1: 0, by1: 0, bz1: 0, alcance: "burbuja", radio: 8, grupo: "auto", huecoAncho: 0, huecoAlto: 0, huecoLleno: false, enlace: "", ...mas } });
const viejo = (...mas: string[]) => { const dir = carpeta("media-emisor-"); writeFileSync(join(dir, "objetos.jsonl"), [fila("s1", "sonido", 1, 1, 2), fila("s2", "sonido", 9, 0, 9), fila("m1", "modelo", 5, 0, 5), ...mas].join("\n") + "\n"); return dir; };

const sign = signer("una-clave-de-prueba-larga"), NOW = Date.parse("2026-12-23T00:00:00Z");
function mundo(dir = viejo(), puede = (_quien: string | undefined, accion: string): boolean => accion === "construir") {
  const disco = new FileStorage(dir);
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: [crearObjetos(undefined, [], [], "en")], storage: disco, now: () => NOW, identitySign: sign,
    agentes: { sign, nombre: (id) => id }, activo: () => true, log: () => {}, puede: (w, accion) => puede(w?.id, accion) });
  const t = inst.join(0), cli = crearCliente(), rech: string[] = [], pasos: (() => void)[] = [() => t.flush()];
  const s = new ClientSession(t, { features: [cli.part as ClientPart], view: { label() {}, bounce() {}, place() {}, here: () => O } });
  s.features.tap((f, e, m) => { if (f === "objetos" && e === "rechazado") rech.push(String(m.motivo)); });
  const pump = (n = 3) => { for (let i = 0; i < n; i++) { for (const p of pasos) p(); inst.tick(); for (const p of pasos) p(); } };
  pump();
  const estado = () => s.features.stateOf("objetos");
  const ver = (id: string) => estado().get(id)!;
  const pide = (verbo: string, m: Msg) => { assert.ok(s.features.send("objetos", verbo, m).ok, verbo); pump(); };
  const mover = (id: string, cambio: Msg, lote = "") => { const o = ver(id); pide("mover", { id, x: o.x, y: o.y, z: o.z, rx: o.rx, ry: o.ry, rz: o.rz, sx: o.sx, sy: o.sy, sz: o.sz, lote, ...cambio }); };
  const ia = () => {
    const ti = inst.join(1), c = new Cuerpo(ti, emitirAgente(sign, "alfa", today(NOW))), no: string[] = [], hechos: string[] = [];
    c.s.features.tap((f, e, m) => { if (f === "objetos" && e === "rechazado") no.push(String(m.motivo)); if (f === "objetos" && e === "hecho") hechos.push(String(m.id)); });
    pasos.push(() => { ti.flush(); c.paso(); }); pump(6);
    return { no, hechos, pide: (verbo: string, m: Msg) => { assert.ok(c.s.features.send("objetos", verbo, m).ok, verbo); pump(6); } };
  };
  const emisor = (cual: (typeof EMISORES)[number], cosa = "", id = "s1") => { const r = cli.constructor.emisor(cual, cosa, id); pump(); return r; };
  return { cli, rech, disco, ia, ver, pide, mover, emisor, claves: () => [...estado().keys()] };
}
const sitio = (o: Msg) => [o.x, o.y, o.z].map((v) => Math.round(Number(v) * 100) / 100 + 0);
const de = (o: Msg) => String(o.emisorObjeto);

test("the house speaker is one model: feature.ts, biblioteca.json and the file say the same sha256", () => {
  const m = biblioteca.modelos.find((x) => x.id === "altavoz")!;
  assert.equal(m.modelo, ALTAVOZ);
  assert.equal(createHash("sha256").update(readFileSync(m.fichero)).digest("hex"), ALTAVOZ);
});

test("a sound saved before this has no emitter; the invisible point keeps place, volume and area, and is one undo step", () => {
  const W = mundo(), antes = W.ver("s1");
  assert.equal(de(antes), "");
  assert.deepEqual(W.emisor("invisible"), { ok: true });
  assert.equal(W.ver("s1").oculto, true); assert.equal(aDibujo(W.ver("s1")).hidden, true);
  assert.deepEqual({ ...W.ver("s1"), oculto: false }, antes, "only its being seen changed");
  W.emisor("esfera"); assert.deepEqual(W.ver("s1"), antes);
  W.pide("deshacer", {}); assert.equal(W.ver("s1").oculto, true);
  assert.deepEqual(W.rech, []);
});

test("speaker: placed where the sound is, asked twice is one, the sound goes with it, and one undo takes both back", () => {
  const W = mundo(), n = W.claves().length;
  W.emisor("altavoz"); W.emisor("altavoz");
  assert.equal(W.claves().length, n + 1);
  const id = de(W.ver("s1")), a = W.ver(id);
  assert.equal(a.modelo, ALTAVOZ); assert.equal(a.nombre, "Speaker"); assert.deepEqual(sitio(a), [1, 1, 2]);
  W.pide("deshacer", {});
  assert.equal(W.claves().length, n); assert.equal(de(W.ver("s1")), ""); assert.equal(W.ver("s1").oculto, false);
  W.pide("rehacer", {});
  assert.equal(de(W.ver("s1")), id); W.mover(id, { x: 7 }); assert.deepEqual(sitio(W.ver("s1")), [7, 1, 2]);
  assert.deepEqual(W.rech, []);
});

test("thing: the sound jumps to it and follows its moves, turns and scale from the point it was put on; its area goes with it", async () => {
  const dir = viejo(), W = mundo(dir);
  W.pide("area", { id: "s1", areaForma: "cupula", areaEscucha: "uniforme", areaBorde: 1, radio: 4 });
  W.emisor("objeto", "m1");
  assert.deepEqual(sitio(W.ver("s1")), [5, 0, 5]);
  W.mover("s1", { x: 7, y: 2 }); // 2 m to its side, 2 m up: on a thing at scale 2, the point (1, 1, 0)
  assert.deepEqual([W.ver("s1").emisorX, W.ver("s1").emisorY, W.ver("s1").emisorZ].map(Number), [1, 1, 0]);
  W.mover("m1", { x: -3, z: 1 }); assert.deepEqual(sitio(W.ver("s1")), [-1, 2, 1]);
  W.pide("girar", { id: "m1", grados: 90 }); assert.deepEqual(sitio(W.ver("s1")), [-3, 2, -1]);
  W.mover("m1", { sx: 1, sy: 1, sz: 1 }); assert.deepEqual(sitio(W.ver("s1")), [-3, 1, 0]);
  const d = aDibujo(W.ver("s1")) as { x: number; sx: number; area?: { forma: string } };
  assert.equal(d.area?.forma, "cupula"); assert.equal(d.sx, 4, "its radius is its own: the thing's scale does not touch it");
  await W.disco.flush();
  const R = mundo(dir);
  assert.equal(de(R.ver("s1")), "m1"); R.mover("m1", { x: 0 }); assert.deepEqual(sitio(R.ver("s1")), [0, 1, 0], "still linked after a restart");
  assert.deepEqual(W.rech, []);
});

test("moved together in one group action, the sound moves once; undo puts both back", () => {
  for (const orden of [["m1", "s1"], ["s1", "m1"]]) {
    const W = mundo(); W.emisor("objeto", "m1"); W.mover("s1", { x: 6 });
    for (const id of orden) W.mover(id, { x: id === "m1" ? 15 : 16 }, "g1");
    assert.deepEqual([sitio(W.ver("m1")), sitio(W.ver("s1"))], [[15, 0, 5], [16, 0, 5]], orden.join());
    W.pide("deshacer", {});
    assert.deepEqual([sitio(W.ver("m1")), sitio(W.ver("s1"))], [[5, 0, 5], [6, 0, 5]], orden.join());
  }
});

// A pin means nobody moves the thing until it is released, and hanging it from another thing is no way round that.
// This used to expect a pinned sound to follow its thing, which let anybody who moved the thing move a pinned sound.
test("a pinned sound stays put while its thing moves, is undone and redone; released, it goes with it again", () => {
  const W = mundo(); W.emisor("objeto", "m1"); W.pide("fijar", { id: "s1", fijado: true });
  const esta = (cosaX: number, sonido: number[], fijado: boolean) => {
    assert.equal(W.ver("m1").x, cosaX); assert.deepEqual(sitio(W.ver("s1")), sonido);
    assert.equal(de(W.ver("s1")), "m1"); assert.equal(W.ver("s1").fijado, fijado);
  };
  // allowed: the thing changes; forbidden: the pinned sound moving with it
  W.mover("m1", { x: 1 }); esta(1, [5, 0, 5], true);
  W.pide("deshacer", {}); esta(5, [5, 0, 5], true);
  W.pide("rehacer", {}); esta(1, [5, 0, 5], true);
  assert.deepEqual(W.rech, []);
  // forbidden: moving the pinned sound by hand
  W.mover("s1", { x: 0 }); esta(1, [5, 0, 5], true);
  assert.equal(W.rech.length, 1); assert.match(W.rech[0]!, /pinned/);
  // allowed once released: it goes with the thing from where it is, and undo takes both back
  W.pide("fijar", { id: "s1", fijado: false });
  W.mover("m1", { x: 3 }); esta(3, [7, 0, 5], false);
  W.pide("deshacer", {}); esta(1, [5, 0, 5], false);
  assert.equal(W.rech.length, 1);
});

test("deleting the thing leaves the sound loose where it was; no later thing inherits it; undo links it again", () => {
  const W = mundo(); W.emisor("objeto", "m1"); W.mover("s1", { y: 2 });
  W.pide("borrar", { id: "m1" });
  assert.equal(de(W.ver("s1")), ""); assert.deepEqual(sitio(W.ver("s1")), [5, 2, 5]);
  assert.deepEqual([W.ver("s1").emisorX, W.ver("s1").emisorY, W.ver("s1").emisorZ].map(Number), [0, 0, 0]);
  const antes = new Set(W.claves());
  W.pide("colocar", { modelo: MODELO, x: 5, y: 0, z: 5, ry: 0, nombre: "new", decorado: false, tipo: "modelo", ext: "glb" });
  const nuevo = W.claves().find((k) => !antes.has(k))!;
  assert.ok(nuevo && nuevo !== "m1"); W.mover(nuevo, { x: 0 }); assert.deepEqual(sitio(W.ver("s1")), [5, 2, 5]);
  for (let i = 0; i < 3; i++) W.pide("deshacer", {}); // the move, the new thing, the delete
  assert.equal(de(W.ver("s1")), "m1"); W.mover("m1", { x: 0 }); assert.deepEqual(sitio(W.ver("s1")), [0, 2, 5]);
});

test("a saved link to a thing that is not there is dropped when the world opens", () => {
  const W = mundo(viejo(fila("s3", "sonido", 3, 0, 3, { emisorObjeto: "gone", emisorX: 1, emisorY: 0, emisorZ: 0 })));
  assert.equal(de(W.ver("s3")), ""); assert.deepEqual(sitio(W.ver("s3")), [3, 0, 3]);
});

test("a copy of a linked sound is loose; only a sound may be linked, to a thing that is there and is no sound", () => {
  const W = mundo(); W.emisor("objeto", "m1");
  const antes = new Set(W.claves()); W.pide("duplicar", { id: "s1" });
  assert.equal(de(W.ver(W.claves().find((k) => !antes.has(k))!)), "");
  const no = (cual: "objeto" | "altavoz", cosa: string, id: string, por: RegExp) => { const n = W.rech.length, a = JSON.stringify(W.ver(id)); W.emisor(cual, cosa, id); assert.match(W.rech[n] ?? "", por); assert.equal(JSON.stringify(W.ver(id)), a); };
  no("altavoz", "", "m1", /not a sound/); no("objeto", "s2", "s1", /another sound/); no("objeto", "nope", "s1", /nope/); no("objeto", "", "s1", /./);
});

test("permission: without building nothing changes; an AI needs both the sound and the thing to be its own", () => {
  const sin = mundo(viejo(), () => false), n = sin.claves().length;
  sin.emisor("altavoz"); sin.emisor("objeto", "m1");
  assert.equal(sin.claves().length, n); assert.equal(de(sin.ver("s1")), ""); assert.equal(sin.rech.length, 2);

  const W = mundo(), ia = W.ia();
  const pon = (tipo: "sonido" | "modelo") => { ia.pide("colocar", { modelo: tipo === "sonido" ? AUDIO : MODELO, x: 2, y: 0, z: 2, ry: 0, nombre: "mine", decorado: false, tipo, ext: tipo === "sonido" ? "mp3" : "glb" }); return ia.hechos.at(-1)!; };
  const son = pon("sonido"), cosa = pon("modelo");
  assert.deepEqual(ia.no, []);
  ia.pide("emisor", { id: son, emisor: "objeto", objeto: "m1" }); assert.equal(ia.no.length, 1, "its sound, somebody else's thing"); assert.equal(de(W.ver(son)), "");
  ia.pide("emisor", { id: "s1", emisor: "objeto", objeto: cosa }); assert.equal(ia.no.length, 2, "somebody else's sound, its thing"); assert.equal(de(W.ver("s1")), "");
  ia.pide("emisor", { id: "s1", emisor: "altavoz", objeto: "" }); assert.equal(ia.no.length, 3); assert.equal(W.claves().length, 5, "a refused speaker leaves nothing behind");
  ia.pide("emisor", { id: son, emisor: "objeto", objeto: cosa }); assert.equal(ia.no.length, 3); assert.equal(de(W.ver(son)), cosa);
});

// ---------- the inspector ----------

type Falso = { tag: string; hijos: Falso[]; value: string; hidden: boolean; oyentes: Record<string, () => void>; [k: string]: unknown };
function ponerDom() {
  const todos: Falso[] = [], g = globalThis as { document?: unknown }, antes = g.document;
  g.document = { activeElement: null, createElement: (tag: string) => {
    const e: Falso = { tag, hijos: [], value: "", hidden: false, textContent: "", oyentes: {}, dataset: {},
      append(...h: Falso[]) { e.hijos.push(...h); }, replaceChildren(...h: Falso[]) { e.hijos = h; }, setAttribute() {}, addEventListener(n: string, f: () => void) { e.oyentes[n] = f; } };
    todos.push(e); return e;
  } };
  return { todos, quitar: () => { g.document = antes; } };
}

test("inspector: says what the state says, offers the things nearby, and sends one order only when the choice is whole", () => {
  const dom = ponerDom();
  try {
    const cosas = new Map<string, Obj>([
      ["s1", { id: "s1", tipo: "sonido", x: 0, y: 0, z: 0, oculto: false, emisorObjeto: "" }], ["s2", { id: "s2", tipo: "sonido", x: 0, y: 0, z: 0 }],
      ["lejos", { id: "lejos", tipo: "modelo", x: 500, y: 0, z: 0 }], ["b", { id: "b", tipo: "modelo", nombre: "Tree", x: 9, y: 0, z: 0 }], ["a", { id: "a", tipo: "modelo", x: 2, y: 0, z: 0 }], ["v", { id: "v", tipo: "modelo", modelo: ALTAVOZ, x: 3, y: 0, z: 0 }]] as [string, Obj][]);
    const c = { objeto: (id: string) => cosas.get(id) ?? null, lista: () => [...cosas.values()], biblioteca: biblioteca.modelos }, s = cosas.get("s1")!;
    assert.deepEqual(cosasPara(s, c.lista()).map((o) => o.id), ["a", "v", "b"]);
    assert.deepEqual(cosasPara({ ...s, emisorObjeto: "lejos" }, c.lista()).map((o) => o.id), ["lejos", "a", "v", "b"], "the one it uses is always there");
    assert.deepEqual([s, { ...s, oculto: true }, { ...s, oculto: true, emisorObjeto: "v" }, { ...s, emisorObjeto: "a" }, { ...s, emisorObjeto: "gone" }].map((o) => emisorDe(o, c)), ["esfera", "invisible", "altavoz", "objeto", "esfera"]);
    const enviado: string[][] = [], ui = crearControlesEmisor(c, (cual, cosa) => enviado.push([cual, cosa]));
    const [emisor, objeto] = dom.todos.filter((e) => e.tag === "select"), [, lObjeto] = dom.todos.filter((e) => e.tag === "label"), caja = ui.el as unknown as Falso;
    assert.deepEqual(emisor!.hijos.map((o) => o.value).sort(), [...EMISORES].sort());
    ui.pintar(cosas.get("a")!); assert.equal(caja.hidden, true);
    ui.pintar(s); assert.equal(caja.hidden, false); assert.equal(emisor!.value, "esfera"); assert.equal(lObjeto!.hidden, true);
    emisor!.value = "objeto"; emisor!.oyentes.change!();
    assert.deepEqual(enviado, [], "nothing is sent until the object is chosen"); assert.equal(lObjeto!.hidden, false);
    ui.pintar(s); assert.equal(emisor!.value, "objeto", "a repaint does not lose the choice in progress");
    objeto!.value = "b"; objeto!.oyentes.change!();
    ui.pintar({ ...s, oculto: true, emisorObjeto: "b" }); assert.equal(objeto!.value, "b");
    emisor!.value = "invisible"; emisor!.oyentes.change!();
    emisor!.value = "altavoz"; emisor!.oyentes.change!();
    assert.deepEqual(enviado, [["objeto", "b"], ["invisible", ""], ["altavoz", ""]]);
  } finally { dom.quitar(); }
});
