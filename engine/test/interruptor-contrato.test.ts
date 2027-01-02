// interruptor: the generic switch every piece shares (features/interruptor.ts). Pure parts pinned without a world:
// who may flip (direct or rule, nobody else), the file change (only the named keys, a broken file never overwritten, no folder = lasts this run),
// the `permiso` event (only to that person). Plus the shape every switchable piece must declare: intent `encender { activa: bool }`, event `permiso`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { conCambios, guardarEnMundo, puedeInterruptor, decirPermiso, vigilarPermiso, NO_PUEDE } from "../features/interruptor.ts";
import type { ServerApi } from "../packages/feature/src/index.ts";
import { asiento } from "../features/asiento/feature.ts";
import { burbujas } from "../features/burbujas/feature.ts";

const apiCon = (permisos: Record<number, string[]>) => {
  const emitidos: { ev: string; msg: Record<string, unknown>; scope: unknown }[] = [];
  const ganchos: Record<string, ((...a: never[]) => unknown)[]> = { join: [], identify: [] };
  const escuchas: { f: string; k: string; fn: (m: Record<string, unknown>) => boolean }[] = [];
  const api = {
    puede: (e: number, a: string) => (permisos[e] ?? []).includes(a),
    emit: (ev: string, msg: Record<string, unknown>, scope: unknown) => { emitidos.push({ ev, msg, scope }); return 1; },
    onJoin: (fn: never) => { ganchos.join.push(fn); },
    onIdentify: (fn: never) => { ganchos.identify.push(fn); },
    listen: (f: string, k: string, fn: (m: Record<string, unknown>) => boolean) => { escuchas.push({ f, k, fn }); },
  } as unknown as ServerApi;
  return { api, emitidos, ganchos, escuchas };
};

test("interruptor: only who directs or rules may flip a piece; a plain person and an unknown one may not", () => {
  const { api } = apiCon({ 1: ["dirigir"], 2: ["mandar"], 3: ["echar", "construir"], 4: ["dirigir", "mandar"] });
  assert.equal(puedeInterruptor(api, 1), true, "directs");
  assert.equal(puedeInterruptor(api, 2), true, "rules");
  assert.equal(puedeInterruptor(api, 3), false, "other permissions do not count");
  assert.equal(puedeInterruptor(api, 4), true);
  assert.equal(puedeInterruptor(api, 99), false, "nobody");
  assert.ok(NO_PUEDE.length > 20);
});

test("interruptor: conCambios changes only the named keys, creates the file with its schema, and refuses a file that is not an object", () => {
  assert.deepEqual(conCambios(undefined, "esq@1", { activa: true }), { schema: "esq@1", activa: true });
  const antes = { schema: "esq@1", activa: false, sitios: [1, 2], otra: "tal cual" };
  assert.deepEqual(conCambios(antes, "esq@1", { activa: true }), { schema: "esq@1", activa: true, sitios: [1, 2], otra: "tal cual" });
  assert.equal(antes.activa, false, "the original is not mutated");
  for (const roto of [null, 7, "texto", [1, 2]]) assert.equal(conCambios(roto, "esq@1", { activa: true }), null, JSON.stringify(roto));
});

test("interruptor: guardarEnMundo — no folder = «sin carpeta»; written = \"\"; a broken file is left alone; a write error is reported and logged", () => {
  const log: string[] = [];
  assert.equal(guardarEnMundo(undefined, "p.json", "esq@1", { activa: true }, (l) => log.push(l)), "sin carpeta");
  assert.equal(guardarEnMundo({ leer: () => undefined }, "p.json", "esq@1", { activa: true }, (l) => log.push(l)), "sin carpeta", "no writer");

  const escritos: { f: string; d: unknown; nuevo?: boolean }[] = [];
  const nuevo = guardarEnMundo({ leer: () => undefined, escribir: (f, d, o) => { escritos.push({ f, d, nuevo: o?.nuevo }); } }, "p.json", "esq@1", { activa: true }, (l) => log.push(l));
  assert.equal(nuevo, "");
  assert.deepEqual(escritos[0], { f: "p.json", d: { schema: "esq@1", activa: true }, nuevo: true }, "first time: `nuevo` so a late file is never overwritten");

  const viejo = guardarEnMundo({ leer: () => ({ schema: "esq@1", activa: false, x: 1 }), escribir: (f, d, o) => { escritos.push({ f, d, nuevo: o?.nuevo }); } }, "p.json", "esq@1", { activa: true }, (l) => log.push(l));
  assert.equal(viejo, "");
  assert.deepEqual(escritos[1], { f: "p.json", d: { schema: "esq@1", activa: true, x: 1 }, nuevo: false });

  const n = escritos.length;
  const roto = guardarEnMundo({ leer: () => [1], escribir: () => { escritos.push({ f: "?", d: null }); } }, "p.json", "esq@1", { activa: true }, (l) => log.push(l));
  assert.match(roto, /p\.json no es un objeto JSON/);
  assert.equal(escritos.length, n, "nothing written over a broken file");

  const err = Object.assign(new Error("disco lleno"), { code: "ENOSPC" });
  const fallo = guardarEnMundo({ leer: () => undefined, escribir: () => { throw err; } }, "p.json", "esq@1", { activa: true }, (l) => log.push(l));
  assert.match(fallo, /No he podido guardar p\.json \(ENOSPC/);
  assert.match(log.join("\n"), /disco lleno/, "the cause goes to the server log");
});

test("interruptor: `permiso` goes only to that person and says whether they may flip; it is told on join, identify and a role change", () => {
  const { api, emitidos, ganchos, escuchas } = apiCon({ 1: ["dirigir"], 2: [] });
  decirPermiso(api, 1); decirPermiso(api, 2);
  assert.deepEqual(emitidos.map((x) => [x.ev, x.msg.encender, x.scope]), [["permiso", true, { to: 1 }], ["permiso", false, { to: 2 }]]);

  emitidos.length = 0;
  vigilarPermiso(api);
  assert.equal(ganchos.join.length, 1); assert.equal(ganchos.identify.length, 1);
  (ganchos.join[0] as (e: number) => void)(2);
  (ganchos.identify[0] as (e: number) => void)(1);
  const roles = escuchas.find((l) => l.f === "roles" && l.k === "cambio")!;
  assert.equal(roles.fn({ quien: 1 }), true);
  assert.deepEqual(emitidos.map((x) => [x.msg.encender, x.scope]), [[false, { to: 2 }], [true, { to: 1 }], [true, { to: 1 }]]);
});

test("interruptor: every switchable piece declares `encender { activa: bool }` and a silent `permiso { encender: bool }` event", () => {
  for (const f of [asiento, burbujas]) {
    const enc = f.intents?.encender, per = f.events?.permiso;
    assert.ok(enc, `${f.id}: intent encender`);
    assert.deepEqual(Object.keys(enc.fields), ["activa"], `${f.id}: one field`);
    assert.equal(enc.fields.activa.kind, "bool", `${f.id}: activa is a boolean`);
    assert.ok(enc.rate, `${f.id}: encender is rate limited`);
    assert.ok(per, `${f.id}: event permiso`);
    assert.deepEqual(Object.keys(per.fields), ["encender"], `${f.id}: permiso field`);
    assert.equal(per.announce, "silent", `${f.id}: permiso is not announced`);
  }
});
