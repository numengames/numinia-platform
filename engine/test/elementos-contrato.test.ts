// elementos: direct server-contract tests for what test/elementos.test.ts does not pin: the `permiso` event on arrival and
// when a role changes, the default names and rounding of what is saved, `cambiar` keeping the name, the zone limit and the
// exact refusal, `vaciar` (builders only, saved state gone after a restart), ids that are never reused after a restart, and
// every refusal for a person who may not build. Headless: in-memory world, pages pumped by 20 Hz ticks.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { ClientPart, Msg } from "../packages/feature/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { FileStorage } from "../packages/server/src/datos.ts";
import { elementos, ELEMENTOS_MAX, NOMBRES, TIPOS } from "../features/elementos/feature.ts";
import { crearElementos } from "../features/elementos/server.ts";
import { crearCliente } from "../features/elementos/client.ts";
import { carpeta } from "./util/tmp.ts";

/** Page 0 may build; page 1 never does. `constructores` can be changed while running. */
function mundo(o: { storage?: FileStorage; mundo?: unknown; abierto?: boolean } = {}) {
  const constructores = new Set<number>();
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: [crearElementos(o.mundo)], storage: o.storage, puede: (_w, accion, entity) => accion === "construir" && (o.abierto === true || constructores.has(entity)) });
  const pages: { s: ClientSession; t: ReturnType<Instance["join"]>; c: ReturnType<typeof crearCliente>["elementos"]; dibujo: Map<string, Msg> }[] = [];
  const entrar = () => {
    const t = inst.join(pages.length), cli = crearCliente(), dibujo = new Map<string, Msg>();
    const s = new ClientSession(t, { features: [cli.part as ClientPart], view: { label() {}, bounce() {}, here: () => ({ x: 0, y: 0, z: 0 }), elemento: (k, v) => { if (v) dibujo.set(k, v); else dibujo.delete(k); } } });
    pages.push({ s, t, c: cli.elementos, dibujo });
    return pages[pages.length - 1];
  };
  const pump = (ticks = 3) => { for (let k = 0; k < ticks; k++) { for (const p of pages) p.t.flush(); inst.tick(); for (const p of pages) p.t.flush(); } };
  entrar(); entrar(); pump();
  constructores.add(pages[0].s.entity);
  return { inst, pages, pump, constructores, entrar };
}
const r2 = (n: unknown) => Math.round(Number(n) * 100) / 100;

test("elementos contract: the declaration lists five intents, three events, four kinds and a limit of 300", () => {
  assert.deepEqual(elementos.issues, []);
  assert.deepEqual(Object.keys(elementos.intents!).sort(), ["aguaHeredada", "cambiar", "poner", "quitar", "vaciar"]);
  assert.deepEqual(Object.keys(elementos.events!).sort(), ["hecho", "permiso", "rechazado"]);
  assert.deepEqual([...TIPOS], ["agua", "fuego", "humo", "polvo"]);
  assert.equal(ELEMENTOS_MAX, 300);
});

test("elementos contract: `permiso` tells each person on arrival whether they may build; the server re-checks on every intent", () => {
  const W = mundo();
  const tarde = W.entrar(); W.pump(); // arrives after the builder was named
  assert.equal(tarde.c.estado.puede, false);
  W.constructores.add(tarde.s.entity);
  const otra = W.entrar(); W.pump();
  assert.equal(otra.c.estado.puede, false, "not named: false");
  const [a, b] = W.pages;
  assert.equal(b.c.poner("agua").ok, true, "the page may ask; the server decides");
  W.pump();
  assert.equal(b.dibujo.size, 0);
  assert.match(b.c.estado.ultimoRechazo, /No puedes poner elementos/);
  assert.equal(a.c.poner("agua").ok, true); W.pump();
  assert.equal(a.dibujo.size, 1, "a builder named after arrival can place at once");
});

test("elementos contract: a person who may not build is refused by every intent, and nothing changes", () => {
  const W = mundo();
  const [a, b] = W.pages;
  a.c.poner("fuego", { x: 1, z: 1 }); W.pump();
  const id = a.c.estado.seleccionado;
  assert.ok(id && a.dibujo.has(id));
  const antes = JSON.stringify([...a.dibujo]);
  b.c.estado.seleccionado = id;
  for (const pide of [() => b.c.poner("agua"), () => b.c.cambiar({ x: 50 }), () => b.c.quitar(id), () => b.c.vaciar(), () => b.c.aguaHeredada()]) {
    b.c.estado.ultimoRechazo = "";
    pide(); W.pump();
    assert.match(b.c.estado.ultimoRechazo, /No puedes poner elementos/);
  }
  assert.equal(JSON.stringify([...a.dibujo]), antes, "the world is as it was");
});

test("elementos contract: each kind gets its default name (dust none) and an own name is kept, trimmed", () => {
  const W = mundo();
  const [a] = W.pages;
  const nombres: Record<string, string> = {};
  for (const t of TIPOS) { a.c.poner(t, { x: 0, z: 0 }); W.pump(); nombres[t] = String(a.dibujo.get(a.c.estado.seleccionado)?.nombre); }
  assert.deepEqual(nombres, NOMBRES);
  a.c.poner("fuego", { x: 0, z: 0 }, { nombre: "  Fuego del campo  " }); W.pump();
  assert.equal(a.dibujo.get(a.c.estado.seleccionado)?.nombre, "Fuego del campo");
});

test("elementos contract: what is saved is what the wire rounds (0.01 m position, 0.1 size, 0.05 scale)", () => {
  const W = mundo();
  const [a] = W.pages;
  a.c.poner("agua", { x: 1.234, y: 0.066, z: -2.567 }, { ancho: 6.04, largo: 3.96, tamano: 1.12 }); W.pump();
  const v = a.dibujo.get(a.c.estado.seleccionado)!;
  assert.deepEqual([v.x, v.y, v.z].map(r2), [1.23, 0.07, -2.57]);
  assert.deepEqual([v.ancho, v.largo].map(r2), [6, 4]);
  assert.equal(r2(v.tamano), 1.1);
});

test("elementos contract: `cambiar` keeps the name when none is sent, replaces it when one is, and refuses an unknown id by name", () => {
  const W = mundo();
  const [a] = W.pages;
  a.c.poner("fuego", { x: 0, z: 0 }, { nombre: "Hoguera norte" }); W.pump();
  const id = a.c.estado.seleccionado;
  a.c.cambiar({ x: 5 }); W.pump(); // the page's controller sends every field, name included
  assert.equal(a.dibujo.get(id)?.nombre, "Hoguera norte", "the controller resends the name: it stays");
  assert.equal(r2(a.dibujo.get(id)?.x), 5);
  a.c.cambiar({ nombre: "Otra" }); W.pump();
  assert.equal(a.dibujo.get(id)?.nombre, "Otra");
  assert.equal(a.dibujo.get(id)?.tipo, "fuego", "the kind never changes");
  a.s.features.send("elementos", "cambiar", { id: "zz", x: 0, y: 0, z: 0, ancho: 1, largo: 1, alto: 1, tamano: 1, giro: 0, color: 0, intensidad: 1 } as never); W.pump();
  assert.match(a.c.estado.ultimoRechazo, /«zz»/);
});

// Left out, `nombre` travels as CONSERVA ("-"): the server keeps the name; an explicit "" still asks for the kind's default.
test("elementos contract: a `cambiar` without `nombre` keeps the element's own name, and an empty one resets it", () => {
  const W = mundo();
  const [a] = W.pages;
  a.c.poner("fuego", { x: 0, z: 0 }, { nombre: "Hoguera norte" }); W.pump();
  const id = a.c.estado.seleccionado;
  a.s.features.send("elementos", "cambiar", { id, x: 5, y: 0, z: 0, ancho: 1.2, largo: 1.2, alto: 2, tamano: 1, giro: 0, color: 0xff8a3a, intensidad: 1 } as never); W.pump();
  assert.equal(a.dibujo.get(id)?.nombre, "Hoguera norte");
  a.s.features.send("elementos", "cambiar", { id, x: 5, y: 0, z: 0, ancho: 1.2, largo: 1.2, alto: 2, tamano: 1, giro: 0, color: 0xff8a3a, intensidad: 1, nombre: "" } as never); W.pump();
  assert.equal(a.dibujo.get(id)?.nombre, "Hoguera", "an empty name asks for the kind's default");
});

test("elementos contract: the zone holds at most 300 — a world's list is cut there, the next `poner` is refused with the limit in the text and nothing is added", () => {
  const lista = Array.from({ length: ELEMENTOS_MAX + 5 }, (_, i) => ({ tipo: "polvo", x: (i % 50) * 3 - 70, z: Math.floor(i / 50) * 3 }));
  const W = mundo({ mundo: { elementos: lista } });
  const [a] = W.pages;
  const total = () => W.inst.sim ? a.c.lista().length : 0;
  a.dibujo.clear();
  a.c.poner("humo", { x: 0, z: 0 }); W.pump();
  assert.match(a.c.estado.ultimoRechazo, /300 elementos/);
  assert.ok(!a.c.lista().some((e) => e.tipo === "humo"));
  assert.ok(total() <= ELEMENTOS_MAX);
});

test("elementos contract: `vaciar` removes every element and answers with an empty id; after a restart the zone is empty", async () => {
  const dir = carpeta("elementos-contrato-");
  const s1 = new FileStorage(dir);
  const W = mundo({ storage: s1 });
  const [a, b] = W.pages;
  a.c.poner("agua"); W.pump(); a.c.poner("fuego", { x: 2, z: 2 }); W.pump();
  assert.equal(b.dibujo.size, 2);
  a.c.vaciar(); W.pump();
  assert.equal(b.dibujo.size, 0);
  assert.equal(a.c.estado.seleccionado, "", "«vaciar» hands back an empty id: nothing stays selected");
  await s1.flush();
  const W2 = mundo({ storage: new FileStorage(dir), mundo: { elementos: [{ tipo: "humo", x: 1, z: 1 }] } });
  assert.equal(W2.pages[1].dibujo.size, 0, "the zone was numbered before, so the world's own list is not placed again");
});

test("elementos contract: ids are never reused — after a restart the next element gets a new id, and removing one keeps the others", async () => {
  const dir = carpeta("elementos-contrato-");
  const s1 = new FileStorage(dir);
  const W = mundo({ storage: s1 });
  const [a] = W.pages;
  a.c.poner("agua"); W.pump(); const id1 = a.c.estado.seleccionado;
  a.c.poner("fuego", { x: 2, z: 2 }); W.pump(); const id2 = a.c.estado.seleccionado;
  a.c.quitar(id1); W.pump();
  assert.deepEqual(a.c.lista().map((e) => e.id), [id2]);
  await s1.flush();
  const W2 = mundo({ storage: new FileStorage(dir) });
  const [a2] = W2.pages;
  assert.deepEqual(a2.c.lista().map((e) => e.id), [id2]);
  a2.c.poner("humo", { x: 4, z: 4 }); W2.pump();
  const id3 = a2.c.estado.seleccionado;
  assert.ok(![id1, id2].includes(id3), `${id3} is new (had ${id1}, ${id2})`);
});

// Left out, a number travels as «keep»: `cambiar` with only the position used to give the element the factory size and colour.
test("elementos contract: a `cambiar` that sends only the position keeps height, size, colour, turn, strength and footprint", () => {
  const W = mundo();
  const [a] = W.pages;
  a.c.poner("fuego", { x: 0, z: 0, y: 1.5 }, { ancho: 3, largo: 2.5, alto: 4, tamano: 2, giro: 45, color: 0x112233, intensidad: 3 }); W.pump();
  const id = a.c.estado.seleccionado;
  const antes = { ...a.dibujo.get(id)! };
  assert.equal(antes.color, 0x112233);
  a.s.features.send("elementos", "cambiar", { id, x: 5, z: 0 } as never); W.pump();
  const v = a.dibujo.get(id)!;
  assert.equal(r2(v.x), 5);
  for (const k of ["y", "ancho", "largo", "alto", "tamano", "giro", "color", "intensidad"]) assert.equal(r2(v[k]), r2(antes[k]), k);
  a.s.features.send("elementos", "cambiar", { id, x: 5, z: 0, color: 0, giro: 0, alto: 0 } as never); W.pump();
  assert.deepEqual(["color", "giro", "alto", "tamano"].map((k) => r2(a.dibujo.get(id)?.[k])), [0, 0, 0, 2], "a sent zero is a value, not «keep»");
  a.s.features.send("elementos", "cambiar", { id, x: 9, z: 0, ancho: 0 } as never); W.pump();
  assert.match(a.c.estado.ultimoRechazo, /no cabe/);
  assert.equal(r2(a.dibujo.get(id)?.x), 5, "a value under the real minimum is still refused and nothing changes");
});
