// A send the transport delivers twice must leave one thing: the drop (`soltar`), the brush (`pintar`) and the builder's copy.
// The messages are taken from the page's own code and put through the real world twice.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { loopbackPair } from "../packages/net/src/index.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import { crearCliente } from "../features/objetos/client.ts";
import biblioteca from "../features/objetos/biblioteca.json" with { type: "json" };
import { montarPintar } from "../apps/plaza/pintar.ts";
import { montarSoltar } from "../apps/plaza/soltar.ts";

const BLOQUE = biblioteca.modelos[0]!.modelo;

function mundo() {
  const inst = new Instance({ seed: 1, capacity: 8, k: 4, snapshotEvery: 2, features: [crearObjetos()], puede: () => true, log: () => {} });
  const [srv, cli] = loopbackPair();
  inst.connect(srv, 1);
  const s = new ClientSession(cli, { identity: { load: () => null, save: () => {} } });
  const pump = (n = 4) => { for (let i = 0; i < n; i++) { cli.flush(); s.tick(0, 0); inst.tick(); } };
  pump();
  const cosas = () => [...s.features.stateOf("objetos").values()];
  return { s, pump, cosas };
}

test("duplicar: the same send delivered twice leaves one copy; a second press leaves two", () => {
  const w = mundo(), mios: Record<string, unknown>[] = [], cliente = crearCliente();
  w.s.features.send("objetos", "colocar", { modelo: BLOQUE, x: 2, y: 0, z: 3, ry: 0, nombre: "banco", decorado: false }); w.pump();
  const [id] = [...w.s.features.stateOf("objetos").keys()];
  cliente.constructor.estado.seleccionado = id!;
  // the page's own verb, over the real session
  (cliente.part.setup as (a: unknown) => void)({
    send: (i: string, m: Record<string, unknown>) => { mios.push(m); return w.s.features.send("objetos", i, m); },
    state: { get: (k: string) => w.s.features.stateOf("objetos").get(k), keys: () => [...w.s.features.stateOf("objetos").keys()], onChange: () => {} },
    estadoDe: () => ({ get: () => undefined, keys: () => [], onChange: () => {} }), action: () => {}, self: () => 1, lugar: () => {},
    view: {}, on: () => {}, onChange: () => {}, log: () => {},
  });
  assert.ok(cliente.constructor.duplicar().ok);
  w.s.features.send("objetos", "duplicar", mios[0]!); // the transport delivers it again
  w.pump();
  assert.equal(w.cosas().length, 2, "the original and one copy");
  cliente.constructor.estado.seleccionado = id!;
  assert.ok(cliente.constructor.duplicar().ok); w.pump();
  assert.equal(w.cosas().length, 3, "a deliberate second copy still works");
});

test("duplicar: a caller that gives no number (op 0) keeps working, one copy per send", () => {
  const w = mundo();
  w.s.features.send("objetos", "colocar", { modelo: BLOQUE, x: 2, y: 0, z: 3, ry: 0, nombre: "banco", decorado: false }); w.pump();
  const [id] = [...w.s.features.stateOf("objetos").keys()];
  assert.ok(w.s.features.send("objetos", "duplicar", { id: id! }).ok); w.pump();
  assert.ok(w.s.features.send("objetos", "duplicar", { id: id! }).ok); w.pump();
  assert.equal(w.cosas().length, 3);
});

const sesionFalsa = (w: ReturnType<typeof mundo>) => {
  const enviados: Record<string, unknown>[] = [], log: { feature: string; event: string; msg: Record<string, unknown> }[] = [], stats = { events: 0 };
  const session = { entity: 1, selfPosition: () => ({ x: 0, y: 0, z: 0 }), features: { log, stats, send(_f: string, intent: string, msg: Record<string, unknown>) {
    if (intent === "colocar") {
      enviados.push(msg);
      // the real world gets it twice (its model stands in for the uploaded file, which this test does not serve)
      const real = { ...msg, modelo: BLOQUE, tipo: "modelo", ext: "glb" };
      w.s.features.send("objetos", "colocar", real); w.s.features.send("objetos", "colocar", real); w.pump();
    }
    setTimeout(() => { stats.events++; log.push(intent === "cupo" ? { feature: "objetos", event: "cabe", msg: {} } : { feature: "objetos", event: "hecho", msg: { accion: "colocar", id: "o1" } }); }, 1);
    return { ok: true as const };
  } } };
  return { session, enviados };
};

test("pintar: a stroke delivered twice leaves one thing", async () => {
  const w = mundo(), { session, enviados } = sesionFalsa(w);
  const falso = (async (_u: string, i?: RequestInit) => new Response(null, { status: i?.method === "HEAD" ? 200 : 201 })) as unknown as typeof fetch;
  const pintar = montarPintar({ session, puede: () => true, origen: "http://m", billete: () => "B", fetch: falso });
  pintar.empezar({ color: 0, grosor: 0.01 });
  for (let i = 0; i < 40; i++) pintar.punto({ x: 2 + i * 0.01, y: 1, z: -3 });
  assert.deepEqual(await pintar.soltar(), { ok: true });
  assert.equal(enviados.length, 1);
  assert.equal(w.cosas().length, 1);
});

test("soltar: a dropped file delivered twice leaves one thing", async (t) => {
  const w = mundo(), { session, enviados } = sesionFalsa(w);
  const g = globalThis as unknown as Record<string, unknown>, antes = { document: g.document, window: g.window, fetch: g.fetch, addEventListener: g.addEventListener };
  t.after(() => Object.assign(g, antes));
  const nodo: unknown = new Proxy(function () {}, { get: (_o, k) => (k === Symbol.toPrimitive ? () => "" : nodo), set: () => true, apply: () => nodo, construct: () => nodo as object });
  g.document = nodo; g.window = nodo; g.addEventListener = () => {};
  g.fetch = async () => new Response(null, { status: 200 }); // HEAD: the file is already on the server
  const soltar = montarSoltar({ session, view: { here: () => ({ x: 0, y: 0, z: 0 }) } as never, puede: () => true, origen: "http://m", billete: () => "B" });
  await soltar.subir([new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...new Uint8Array(64)])], "banco.png")], null);
  assert.equal(enviados.length, 1);
  assert.equal(w.cosas().length, 1);
});
