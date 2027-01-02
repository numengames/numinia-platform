// Who has no identity has only a seat number, reused at once: nothing about them is saved, nothing saved under `e<n>` is
// read back (nor erased), and the next one in the seat starts clean. Who has an identity keeps theirs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import type { FeatureStorage, Saved, StorageOp } from "../packages/feature/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { porPersona } from "../packages/feature/src/sin-identidad.ts";
import { crearCerradura } from "../features/cerradura/server.ts";
import { crearCliente as clienteCerradura } from "../features/cerradura/client.ts";
import { INTENTOS_MAX } from "../features/cerradura/feature.ts";
import { crearLectura, leerLecturas } from "../features/lectura/server.ts";
import { crearCliente as clienteLectura } from "../features/lectura/client.ts";
import { keeper } from "./util/base.ts";

const sign = signer("una-clave-de-prueba-larga");
const SEATS = [0, 1, 2, 3, 4, 5, 6, 7];

/** A disk that already holds `old` under each feature and records what is written. */
class Disk implements FeatureStorage {
  readonly ops: [string, StorageOp][] = [];
  private readonly old: Record<string, [string, unknown][]>;
  constructor(old: Record<string, [string, unknown][]> = {}) { this.old = old; }
  load(f: string): Saved | null { return this.old[f] ? { version: 1, state: [], store: this.old[f] } : null; }
  record(f: string, _v: number, op: StorageOp): void { this.ops.push([f, op]); }
  keys(): string[] { return this.ops.flatMap(([, o]) => (o.op === "k" || o.op === "kd" ? [o.key] : [])); }
}

const book = { id: "book-1", x: 0, z: 0, radio: 3, titulo: "Book", paginas: [{ texto: "one" }, { texto: "two" }, { texto: "three" }] };
function world(disk: Disk) {
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: [crearCerradura(), crearLectura(leerLecturas({ lecturas: [book] })!.valor)], identitySign: sign, storage: disk, puede: () => true });
  const pages: { t: ReturnType<typeof inst.join> }[] = [];
  const pump = () => { for (let i = 0; i < 3; i++) { for (const p of pages) p.t.flush(); inst.tick(); for (const p of pages) p.t.flush(); } };
  const enter = (identity?: GuestKeeper) => {
    const t = inst.join(0), lock = clienteCerradura(), read = clienteLectura(), shown: number[] = [];
    const s = new ClientSession(t, { ...(identity ? { identity } : {}), features: [lock.part, read.part] });
    s.features.tap((f, e, m) => { if (f === "lectura" && e === "pagina") shown.push(Number(m.n)); });
    const page = { t, s, lock: lock.cerradura, read: read.lectura, shown };
    pages.push(page); pump(); pump();
    inst.sim.tf.cols.x[s.entity] = 0; inst.sim.tf.cols.z[s.entity] = 0; pump(); // beside the book
    return page;
  };
  const leave = (p: ReturnType<typeof enter>) => { inst.disconnect(p.s.entity); pages.splice(pages.indexOf(p), 1); pump(); };
  return { inst, pump, enter, leave };
}

test("without identity: nothing is written under the seat number, and the next in the seat starts clean", () => {
  const disk = new Disk(), W = world(disk), owner = W.enter(keeper());
  owner.lock.poner({ id: "key", metodo: "llave", llave: "gold", nombre: "a", x: 0, z: 0 });
  W.pump();
  owner.lock.poner({ id: "code", metodo: "codigo", codigo: "1234", nombre: "b", x: 0, z: 0 });
  W.pump();
  const a = W.enter(), seat = a.s.entity;
  a.lock.dar("gold");
  W.pump();
  for (let i = 0; i < INTENTOS_MAX; i++) { a.lock.abrir("code", "0000"); W.pump(); }
  a.lock.abrir("code", "1234");
  W.pump();
  assert.equal(a.lock.cerradura("code")!.abierta, false, "the wait holds while they are here");
  a.read.leer("book-1");
  W.pump();
  a.read.pagina(2);
  W.pump();
  a.read.leer("book-1");
  W.pump();
  assert.equal(a.shown.at(-1), 2, "where they got to holds while they are here");
  W.leave(a);

  const b = W.enter();
  assert.equal(b.s.entity, seat, "the seat number is reused");
  b.lock.abrir("key");
  W.pump();
  assert.equal(b.lock.cerradura("key")!.abierta, false, "no inherited key");
  b.read.leer("book-1");
  W.pump();
  assert.deepEqual(b.shown, [1], "no inherited page");
  b.lock.abrir("code", "1234");
  W.pump();
  assert.equal(b.lock.cerradura("code")!.abierta, true, "no inherited wait");
  assert.deepEqual(disk.keys().filter((k) => /:e\d+(:|$)/.test(k)), []);
});

test("without identity: what a world already saved under a seat number is not read, and not erased", () => {
  const disk = new Disk({
    cerradura: SEATS.map((n): [string, unknown] => [`k:e${n}:gold`, true]),
    lectura: SEATS.map((n): [string, unknown] => [`m:book-1:e${n}`, 3]),
  });
  const W = world(disk), owner = W.enter(keeper());
  owner.lock.poner({ id: "key", metodo: "llave", llave: "gold", nombre: "a", x: 0, z: 0 });
  W.pump();
  const a = W.enter();
  a.lock.abrir("key");
  a.read.leer("book-1");
  W.pump();
  assert.equal(a.lock.cerradura("key")!.abierta, false);
  assert.deepEqual(a.shown, [1]);
  W.leave(a);
  assert.deepEqual(disk.keys().filter((k) => /:e\d+(:|$)/.test(k)), [], "neither written nor deleted");
});

test("with identity: the key and the page reached are saved and still there on the next visit", () => {
  const disk = new Disk(), W = world(disk), owner = W.enter(keeper()), mine = keeper();
  owner.lock.poner({ id: "key", metodo: "llave", llave: "gold", nombre: "a", x: 0, z: 0 });
  W.pump();
  const a = W.enter(mine);
  a.lock.dar("gold");
  a.read.leer("book-1");
  W.pump();
  a.read.pagina(2);
  W.pump();
  W.leave(a);
  const back = W.enter(mine);
  back.lock.abrir("key");
  back.read.leer("book-1");
  W.pump();
  assert.equal(back.lock.cerradura("key")!.abierta, true);
  assert.deepEqual(back.shown, [2]);
  assert.ok(disk.keys().some((k) => /^k:[^:]+:gold$/.test(k)));
  assert.ok(disk.keys().some((k) => /^m:book-1:[^:]+$/.test(k)));
});

test("porPersona: ids go to the box given; a seat keeps its own until it leaves", () => {
  let gone: (e: number) => void = () => {};
  const box = new Map<string, number>(), key = (who: string) => `x:${who}`;
  const kept = porPersona<number>({ who: (e) => (e === 1 ? { id: "ana", nombre: "Ana" } : null), onLeave: (fn) => { gone = fn; } }, box);
  kept.set(1, key, 5);
  kept.set(2, key, 7);
  assert.deepEqual([...box], [["x:ana", 5]]);
  assert.equal(kept.get(2, key), 7);
  gone(2);
  assert.equal(kept.get(2, key), undefined);
  gone(1);
  assert.equal(kept.get(1, key), 5);
  kept.delete(1, key);
  assert.equal(box.size, 0);
});
