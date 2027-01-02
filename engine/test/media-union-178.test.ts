// Joins between portable sets, shared clocks, playlists, world cameras and reconnection. Synthetic, in memory.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { ClientPart, Msg, PlacedObject } from "../packages/feature/src/index.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import { crearCliente } from "../features/objetos/client.ts";
import { copiarConjunto } from "../features/objetos/conjuntos.ts";
import { leerCamaras } from "../features/objetos/camaras.ts";

const file = (c: string) => `${c.repeat(64)}.mp4`;
const video = (id: string, extra: Msg = {}): Msg & { id: string } =>
  ({ id, tipo: "video", modelo: "a".repeat(64), ext: "mp4", x: 0, y: 1, z: 0, ry: 0, ...extra });

function world(sets: unknown, playlists?: unknown, cameras: readonly string[] = []) {
  const inst = new Instance({ seed: 1, capacity: 8, k: 8, snapshotEvery: 2, activo: () => true,
    puede: (_, action) => action === "construir",
    features: [crearObjetos([], [], [], "en", [], cameras, sets, undefined, playlists)] });
  const flushes: (() => void)[] = [];
  const pump = () => { for (let i = 0; i < 5; i++) { for (const f of flushes) f(); inst.tick(); } for (const f of flushes) f(); };
  function page() {
    const owner = flushes.length, drawn = new Map<string, PlacedObject>(), views: string[] = [], cli = crearCliente();
    let t = inst.join(owner), receive: (bytes: Uint8Array) => void = () => assert.fail();
    const s = new ClientSession({ sentBytes: 0, send: (b, r) => t.send(b, r), onMessage(fn) { receive = fn; t.onMessage(fn); } }, {
      features: [cli.part as ClientPart],
      view: { label() {}, bounce() {}, here: () => ({ x: 0, y: 0, z: 0 }), camaraMundo: d => views.push(d),
        place(k, o) { if (o) drawn.set(k, o); else drawn.delete(k); } },
    });
    flushes.push(() => t.flush());
    pump();
    const send = (verb: string, msg: Msg = {}) => { assert.ok(s.features.send("objetos", verb, msg).ok); pump(); };
    const reconnect = (offline: () => void) => {
      inst.disconnect(s.entity); s.desconectar(); offline();
      t = inst.join(owner); t.onMessage(receive); pump();
    };
    return { s, drawn, views, send, reconnect, api: cli.constructor };
  }
  return { page };
}

// A pair installed twice from the same portable set, as the operator would duplicate it.
function twoSets() {
  const set = copiarConjunto("room", [video("src"), video("out", { fuenteVideo: "src", x: 2 })])!;
  return [set, { ...set, id: "room2", desplazar: [0, 0, 8] }];
}
function pairs({ api, drawn }: ReturnType<ReturnType<typeof world>["page"]>) {
  const ids = [...drawn.keys()];
  const all = ids.map(id => api.objeto(id)!);
  return all.filter(o => o.fuenteVideo).map(o => ({ out: String(o.id), src: String(o.fuenteVideo) }));
}

test("installed copies keep separate clocks for a late page and after the same page reconnects", () => {
  const w = world(twoSets()), editor = w.page(), viewer = w.page();
  const [first, second] = pairs(editor);
  assert.equal(new Set([first.src, first.out, second.src, second.out]).size, 4);
  editor.send("mandarVideo", { id: first.src, accion: "posicion", ms: 3000 });
  editor.send("mandarVideo", { id: first.src, accion: "pausa", ms: 0 });
  assert.equal(viewer.api.relojVideo(second.src), undefined, "the other copy was never commanded");
  const paused = viewer.api.relojVideo(first.src)!;
  assert.equal(paused.sonando, false);
  assert.deepEqual(w.page().api.relojVideo(first.src), paused);

  viewer.reconnect(() => editor.send("mandarVideo", { id: second.src, accion: "posicion", ms: 7000 }));
  assert.deepEqual(viewer.api.relojVideo(first.src), paused);
  assert.equal(viewer.api.relojVideo(second.src)?.ms, 7000);
  assert.deepEqual(viewer.drawn.get(second.out)?.fuenteVideo?.reloj, viewer.api.relojVideo(second.src));
  assert.equal(viewer.drawn.size, 4, "reconnecting installs nothing again");
});

test("unlinking the last output drops the shared clock: neither undo nor a late page revives it", () => {
  const w = world(twoSets()), editor = w.page(), viewer = w.page();
  const [{ src, out }] = pairs(editor);
  editor.send("mandarVideo", { id: src, accion: "posicion", ms: 4000 });
  assert.equal(viewer.api.relojVideo(src)?.ms, 4000);
  viewer.reconnect(() => editor.send("vincularVideo", { id: out, fuente: "" }));
  assert.equal(viewer.api.relojVideo(src), undefined);
  assert.equal(viewer.drawn.get(out)?.fuenteVideo, undefined);
  editor.send("deshacer");
  for (const p of [editor, viewer, w.page()]) {
    assert.equal(p.drawn.get(out)?.fuenteVideo?.id, src);
    assert.equal(p.api.relojVideo(src), undefined);
    assert.equal(p.drawn.get(out)?.fuenteVideo?.reloj, undefined);
  }
});

test("a playlist over an installed source reaches a late page and survives reconnection", () => {
  // Ids are deterministic for a fresh world, so the operator can name the installed source.
  const [{ src }] = pairs(world(twoSets()).page());
  const w = world(twoSets(), [{ id: src, bucle: true, pistas: [{ archivo: file("b"), duracion: 5000 }, { archivo: file("c"), duracion: 5000 }] }]);
  const editor = w.page(), viewer = w.page();
  editor.send("mandarVideo", { id: src, accion: "pausa", ms: 0 });
  editor.send("mandarVideo", { id: src, accion: "posicion", ms: 6000 });
  const clock = viewer.api.relojVideo(src)!;
  assert.equal(clock.archivo, file("c"));
  assert.equal(clock.sonando, false);
  viewer.reconnect(() => {});
  for (const p of [viewer, w.page()]) {
    assert.deepEqual(p.api.relojVideo(src), clock);
    const output = pairs(p)[0].out;
    assert.equal(p.drawn.get(output)?.model, "c".repeat(64));
  }
});

test("a reconnecting page replaces its world cameras instead of accumulating them", () => {
  const cameras = leerCamaras([{ nombre: "Stage", desde: [0, 1, 0], hacia: [0, 0, 0], pantallas: [{ en: [1, 1, 1], ancho: 2 }] }], m => assert.fail(m));
  const page = world(undefined, undefined, cameras).page();
  assert.deepEqual(page.views, ["", ...cameras]);
  page.reconnect(() => {});
  assert.deepEqual(page.views, ["", ...cameras, "", ...cameras]);
});
