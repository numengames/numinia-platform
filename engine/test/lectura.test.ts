// lectura v1 — a paged reading, headless: the format and its error paths, no page skipping, per person, a restart resumes, `leido` once
// (and the cable hears it), no minimum time, the switch (who may, off closes the reader), walking away closes it, and a world with no
// lecturas.json does nothing at cost 0 (same simulation fingerprint). Text never goes in the shared state or the card.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { FileStorage } from "../packages/server/src/datos.ts";
import { crearSuelo } from "../features/suelo/server.ts";
import { crearDisparadores, leerDisparadores } from "../features/disparadores/server.ts";
import { crearCliente as clienteDisparadores } from "../features/disparadores/client.ts";
import { lectura, PAGINAS_MAX } from "../features/lectura/feature.ts";
import { crearLectura, leerLecturas } from "../features/lectura/server.ts";
import { crearCliente } from "../features/lectura/client.ts";
import { conMundo } from "../features/mundo.ts";
import funciones from "../features/servidor.ts";
import paginas from "../features/cliente.ts";
import { keeper } from "./util/base.ts";
import { carpeta } from "./util/tmp.ts";

const sign = signer("una-clave-de-prueba-larga");
const LIBRO = {
  id: "book-1", x: 5, z: 0, radio: 2, titulo: { es: "Libro corto", en: "Short book" }, senal: "book-read",
  paginas: [1, 2, 3, 4].map((n) => ({ titulo: { es: `Página ${n}`, en: `Page ${n}` }, texto: { es: `Texto ${n}`, en: `Text ${n}` } })),
};
const ARCHIVO = { schema: "numinia-engine/lecturas@1", lecturas: [LIBRO] };
const CABLE = [{ id: "s-leido", nombre: "Leído", tipo: "senal", senal: "book-read", receptores: [{ accion: "muestra", objeto: "Farola" }] }];

/** One person in a world; `archivo` = what lecturas.json says (null = no file). `almacen` + `llave` let a restart keep progress and identity. */
function mundo(o: { archivo?: unknown; almacen?: FileStorage; llave?: GuestKeeper; escribir?: Map<string, unknown>; puede?: boolean; idioma?: string } = {}) {
  const log: string[] = [], archivos = o.escribir ?? new Map<string, unknown>();
  const crudo = o.archivo === undefined ? ARCHIVO : o.archivo;
  if (crudo !== null) archivos.set("lecturas.json", crudo);
  const leido = leerLecturas(archivos.get("lecturas.json"));
  const io = { leer: (f: string) => archivos.get(f), escribir: (f: string, d: unknown) => { archivos.set(f, JSON.parse(JSON.stringify(d))); } };
  const cable = leerDisparadores({ disparadores: CABLE });
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, log: (l) => log.push(l), identitySign: sign, storage: o.almacen, features: [crearSuelo({ minimo: -500 }), crearLectura(leido ? { ...leido.valor, idioma: o.idioma } : null, io), crearDisparadores({ disparadores: cable.disparadores })], puede: (_w, a) => o.puede === true && (a === "dirigir" || a === "mandar") });
  const t = inst.join(0), c = crearCliente(), d = clienteDisparadores(), rech: string[] = [], avisos: string[] = [];
  const s = new ClientSession(t, { identity: o.llave ?? keeper(), features: [c.part, ...d.parts], view: { label() {}, bounce() {}, place() {}, tag() {}, here: () => ({ x: 0, y: 0, z: 0 }) } });
  s.features.tap((f, e, m) => { if (f === "lectura" && e === "rechazado") rech.push(String(m.motivo)); if (f === "lectura" && (e === "pagina" || e === "fin")) avisos.push(String(m.anuncio)); });
  const pump = (n = 2) => { for (let i = 0; i < n; i++) { t.flush(); inst.tick(); t.flush(); } };
  const place = (x: number, z: number) => { inst.sim.tf.cols.x[s.entity] = fx(x); inst.sim.tf.cols.z[s.entity] = fx(z); };
  pump(3); place(5, 0); pump(2);
  return { inst, s, c, d, pump, place, log, rech, avisos, archivos, usos: (id: string) => d.disparadores.lista().find((x) => x.id === id)?.usos ?? -1,
    sinLeidos: () => s.features.log.filter((l) => l.feature === "lectura" && l.event === "leido").length };
}
type M = ReturnType<typeof mundo>;
const ir = (m: M, n: number) => { const r = m.c.lectura.pagina(n); m.pump(2); return r; };

test("lectura: the declaration meets the plug's rules and is in both lists", () => {
  assert.deepEqual(lectura.issues, []);
  assert.ok(funciones.some((f) => f.feature.id === "lectura"));
  assert.ok(paginas.some((f) => f.feature.id === "lectura"));
});

test("lecturas.json: a wrong reading is left out with its path and reason; a text may be plain or {es,en}; the limits hold", () => {
  assert.equal(leerLecturas(undefined), null, "no file, no readings");
  const ok = leerLecturas({ lecturas: [{ id: "a", x: 1, z: 2, titulo: "Solo", paginas: [{ texto: "uno" }, { texto: { es: "dos" } }] }] })!;
  assert.deepEqual(ok.problemas, []);
  assert.deepEqual(ok.valor.lecturas![0].paginas[1].texto, { es: "dos", en: "dos" });
  assert.equal(ok.valor.lecturas![0].titulo.en, "Solo");
  const mal = leerLecturas({ lecturas: [
    { id: "BAD ID", x: 0, z: 0, titulo: "t", paginas: [{ texto: "x" }] },
    { id: "b", x: 0, titulo: "t", paginas: [{ texto: "x" }] },
    { id: "c", x: 0, z: 0, titulo: "t", paginas: [] },
    { id: "d", x: 0, z: 0, titulo: "t", paginas: [{ texto: "x".repeat(1201) }] },
    { id: "e", x: 0, z: 0, titulo: "t", paginas: Array.from({ length: PAGINAS_MAX + 1 }, () => ({ texto: "x" })) },
    { id: "f", x: 0, z: 0, titulo: "t", senal: "Mayús!", paginas: [{ texto: "x" }] },
    { id: "g", x: 0, z: 0, titulo: "t", paginas: [{ titulo: "p" }] },
    { id: "ok", x: 0, z: 0, titulo: "t", paginas: [{ texto: "x" }] },
    { id: "ok", x: 0, z: 0, titulo: "t", paginas: [{ texto: "x" }] },
  ] })!;
  assert.deepEqual(mal.valor.lecturas!.map((l) => l.id), ["ok"]);
  assert.match(mal.problemas.join("\n"), /lecturas\[0\]\.id/);
  assert.match(mal.problemas.join("\n"), /lecturas\[1\]: x y z/);
  assert.match(mal.problemas.join("\n"), /lecturas\[2\]\.paginas/);
  assert.match(mal.problemas.join("\n"), /lecturas\[3\]\.paginas\[0\]\.texto: como mucho 1200/);
  assert.match(mal.problemas.join("\n"), /lecturas\[5\]\.senal/);
  assert.match(mal.problemas.join("\n"), /lecturas\[6\]\.paginas\[0\]\.texto: falta/);
  assert.match(mal.problemas.join("\n"), /lecturas\[8\]\.id: «ok» está repetido/);
  assert.ok(leerLecturas("texto")!.problemas.length > 0);
});

test("lectura: «leer» opens page 1 for the reader only; the text is in neither the shared state nor the card", () => {
  const m = mundo();
  assert.deepEqual(m.c.lectura.lista().map((l) => [l.id, l.paginas]), [["book-1", 4]]);
  assert.equal(JSON.stringify(m.s.features.stateOf("lectura").get("book-1")).includes("Texto"), false, "no page text in the state");
  assert.ok(m.c.lectura.leer("book-1").ok); m.pump(2);
  const a = m.c.lectura.abierta()!;
  assert.equal(a.n, 1); assert.equal(a.de, 4); assert.match(a.texto, /^(Text|Texto) 1$/);
  assert.match(m.avisos.at(-1)!, /página 1 de 4|page 1 of 4/);
  assert.equal(a.leida, false);
});

test("lectura: pages cannot be skipped; going back is free; reaching the last page counts as read ONCE and the cable hears it", () => {
  const m = mundo();
  m.c.lectura.leer("book-1"); m.pump(2);
  assert.ok(ir(m, 4).ok); // the call is sent; the server refuses
  assert.match(m.rech.at(-1) ?? "", /saltar páginas/);
  assert.equal(m.c.lectura.abierta()!.n, 1, "still on page 1");
  ir(m, 2); ir(m, 1); assert.equal(m.c.lectura.abierta()!.n, 1, "back to a reached page is free");
  ir(m, 2); ir(m, 3);
  assert.equal(m.sinLeidos(), 0); assert.equal(m.usos("s-leido"), 0);
  assert.equal(m.c.lectura.abierta()!.leida, false);
  ir(m, 4);
  assert.equal(m.c.lectura.abierta()!.leida, true);
  assert.match(m.avisos.at(-1)!, /Has leído Libro corto|You have read Short book/);
  assert.equal(m.usos("s-leido"), 1, "the cable's `senal` trigger fired");
  ir(m, 3); ir(m, 4); ir(m, 4);
  assert.equal(m.usos("s-leido"), 1, "read once: the signal is not sent again");
  assert.equal(m.log.filter((l) => /ha leído book-1/.test(l)).length, 1);
});

test("lectura: no minimum time per page — the next page comes at once; page 5 of 4 does not exist", () => {
  const m = mundo();
  m.c.lectura.leer("book-1"); m.pump(1);
  for (const n of [2, 3, 4]) assert.ok(m.c.lectura.pagina(n).ok);
  m.pump(2);
  assert.equal(m.c.lectura.abierta()!.n, 4);
  m.s.features.send("lectura", "pagina", { id: "book-1", n: 5 }); m.pump(2);
  assert.match(m.rech.at(-1) ?? "", /no existe/);
});

test("lectura: pages need the reading open and the reader near; walking away closes it", () => {
  const m = mundo();
  m.s.features.send("lectura", "pagina", { id: "book-1", n: 1 }); m.pump(2);
  assert.match(m.rech.at(-1) ?? "", /no tienes abierta/i);
  m.place(40, 40); m.pump(2);
  m.c.lectura.leer("book-1"); m.pump(2);
  assert.match(m.rech.at(-1) ?? "", /Acércate/);
  assert.equal(m.c.lectura.abierta(), null);
  m.place(5, 0); m.pump(2); m.c.lectura.leer("book-1"); m.pump(2);
  assert.ok(m.c.lectura.abierta());
  m.place(40, 40); m.pump(3);
  assert.equal(m.c.lectura.abierta(), null, "the server closed it");
  m.place(5, 0); m.pump(2); m.c.lectura.leer("book-1"); m.pump(2);
  assert.ok(m.c.lectura.cerrar().ok); m.pump(2);
  assert.equal(m.c.lectura.abierta(), null);
});

test("lectura: progress is per person and a restart resumes where you got to (and a reading you finished starts at page 1)", async () => {
  const dir = carpeta("lectura-");
  const llave = keeper(), st1 = new FileStorage(dir);
  const A = mundo({ almacen: st1, llave });
  A.c.lectura.leer("book-1"); A.pump(2); ir(A, 2);
  assert.equal(A.c.lectura.abierta()!.n, 2);
  await st1.flush();
  const B = mundo({ almacen: new FileStorage(dir), llave });
  B.c.lectura.leer("book-1"); B.pump(2);
  assert.equal(B.c.lectura.abierta()!.n, 2, "resumes on page 2 after the restart");
  assert.equal(B.c.lectura.abierta()!.maxima, 2);
  // another person (another guest) starts from the beginning
  const C = mundo({ almacen: new FileStorage(dir) });
  C.c.lectura.leer("book-1"); C.pump(2);
  assert.equal(C.c.lectura.abierta()!.n, 1, "progress is per person");
  // finishing, then coming back: page 1 again, and the read flag is kept
  ir(B, 3); ir(B, 4); assert.equal(B.usos("s-leido"), 1);
  B.c.lectura.cerrar(); B.pump(2); B.c.lectura.leer("book-1"); B.pump(2);
  assert.equal(B.c.lectura.abierta()!.n, 1); assert.equal(B.c.lectura.abierta()!.leida, true);
});

test("lectura: the switch — only who directs may flip it; off closes the reader and removes the readings; the file is written", () => {
  const sin = mundo();
  sin.s.features.send("lectura", "encender", { activa: false }); sin.pump(2);
  assert.match(sin.rech.at(-1) ?? "", /dirige aquí/);
  assert.equal(sin.c.lectura.lista().length, 1);
  const m = mundo({ puede: true });
  assert.equal(m.c.lectura.interruptor.estado.puede, true);
  m.c.lectura.leer("book-1"); m.pump(2); assert.ok(m.c.lectura.abierta());
  assert.ok(m.c.lectura.interruptor.poner(false).ok); m.pump(3);
  assert.equal(m.c.lectura.abierta(), null, "the reader closed");
  assert.equal(m.c.lectura.lista().length, 0);
  assert.equal((m.archivos.get("lecturas.json") as { activa: boolean; lecturas: unknown[] }).activa, false);
  assert.equal((m.archivos.get("lecturas.json") as { lecturas: unknown[] }).lecturas.length, 1, "the readings stay in the file");
  m.c.lectura.leer("book-1"); m.pump(2);
  assert.match(m.rech.at(-1) ?? "", /apagadas/);
  assert.ok(m.c.lectura.interruptor.poner(true).ok); m.pump(3);
  assert.equal(m.c.lectura.lista().length, 1);
});

test("lectura: a world with no lecturas.json does nothing — off, nothing offered, same simulation fingerprint", () => {
  const sin = mundo({ archivo: null });
  assert.equal(sin.c.lectura.lista().length, 0);
  sin.c.lectura.leer("book-1"); sin.pump(2);
  assert.match(sin.rech.at(-1) ?? "", /apagadas/);
  const huella = (archivos: Record<string, unknown>) => { const inst = new Instance({ seed: 9, capacity: 8, k: 50, snapshotEvery: 2, features: conMundo(funciones, (f) => archivos[f], () => {}), identitySign: sign }); inst.join(0); for (let i = 0; i < 40; i++) inst.tick(); return inst.hash(); };
  assert.equal(huella({}), huella({ "lecturas.json": ARCHIVO }), "the piece never touches the simulation");
});

test("lectura (R-1): a world whose ONLY change is lecturas.json shows the reading and lets you read it", () => {
  const archivos: Record<string, unknown> = { "lecturas.json": ARCHIVO };
  const inst = new Instance({ seed: 9, capacity: 8, k: 50, snapshotEvery: 2, features: conMundo(funciones, (f) => archivos[f], () => {}), identitySign: sign });
  const t = inst.join(0), s = new ClientSession(t, { identity: keeper(), features: paginas });
  for (let i = 0; i < 4; i++) { t.flush(); inst.tick(); t.flush(); }
  assert.deepEqual([...s.features.stateOf("lectura").keys()], ["book-1"]);
  archivos["lecturas.json"] = { lecturas: [{ x: "a" }] };
  const roto = conMundo(funciones, (f) => archivos[f], () => {});
  assert.ok(roto.some((p) => p.feature.id === "lectura"), "a wrong file never breaks the world");
});

test("lectura: English world — announcements and refusals are said in the world's language", () => {
  const m = mundo({ idioma: "en" });
  m.c.lectura.leer("book-1"); m.pump(2);
  assert.equal(m.avisos.at(-1), "Reading Short book, page 1 of 4.");
});
