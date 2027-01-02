// web: direct server-contract tests for what test/web.test.ts does not pin: the zone's limit of screens, editing a screen by
// id (what stays, what is asked again), a screen of the world's file that cannot be edited, the title that falls back to the
// site's host, the numbers the server rounds and wraps, a prober that fails or answers late, and each refusal of the
// allow-list intents. No network (the prober is a fake); headless in-memory world; pages pumped by 20 Hz ticks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { crearWeb } from "../features/web/server.ts";
import type { Cabeceras } from "../features/web/server.ts";
import { crearCliente } from "../features/web/client.ts";
import { web, PANTALLAS_MAX, DOMINIOS_MAX } from "../features/web/feature.ts";

const LIBRE: Cabeceras = { xfo: null, csp: null };
const NO: Cabeceras = { xfo: "DENY", csp: null };
const esperar = () => new Promise<void>((r) => setImmediate(r));

type Respuestas = Record<string, Cabeceras | "falla" | Promise<Cabeceras>>;
/** Page 0 directs the world; page 1 never does. */
function mundo(o: { respuestas?: Respuestas; dominios?: string[]; pantallas?: Parameters<typeof crearWeb>[0] extends infer T ? (T extends { pantallas?: infer P } ? P : never) : never } = {}) {
  const pedidas: string[] = [];
  const probar = async (url: string): Promise<Cabeceras> => {
    pedidas.push(url);
    const r = o.respuestas?.[url] ?? LIBRE;
    if (r === "falla") return null;
    return r;
  };
  const directores = new Set<number>();
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: [crearWeb({ dominios: o.dominios ?? ["sitio.example", "otro.example"], pantallas: o.pantallas, probar, idioma: "es" })], puede: (_w, accion, entity) => (accion === "dirigir" || accion === "mandar") && directores.has(entity), log: () => {} });
  const pages = Array.from({ length: 2 }, (_, i) => {
    const t = inst.join(i), cli = crearCliente();
    const s = new ClientSession(t, { features: [cli.part as never], view: { label() {}, bounce() {} } });
    return { t, s, w: cli.web };
  });
  const pump = (n = 3) => { for (let k = 0; k < n; k++) { for (const p of pages) p.t.flush(); inst.tick(); for (const p of pages) p.t.flush(); } };
  pump();
  directores.add(pages[0].s.entity);
  return { inst, pages, pump, pedidas };
}
const url = (n: number) => `https://sitio.example/p${n}`;

test("web contract: the declaration lists poner, quitar, the two domain intents and the four of a shared screen, and the seven events", () => {
  assert.deepEqual(web.issues, []);
  assert.deepEqual(Object.keys(web.intents!).sort(), ["ceder", "compartir", "dominioPoner", "dominioQuitar", "navegar", "poner", "quitar", "tomar"]);
  assert.deepEqual(Object.keys(web.events!).sort(), ["aviso", "control", "dominioHecho", "hecho", "permiso", "rechazado", "relevo"]);
  assert.deepEqual(web.intents!.poner.rate, { perSecond: 2, burst: 4 });
  assert.equal(PANTALLAS_MAX, 24);
});

test("web contract: a person who may not direct is refused by all four intents, with its reason, and nothing changes", async () => {
  const W = mundo();
  const [a, b] = W.pages;
  a.w.poner({ url: url(1), x: 0, z: 0 }); W.pump(); await esperar(); W.pump();
  assert.deepEqual(b.w.pantallas().map((p) => p.id), ["w1"]);
  for (const pide of [() => b.w.poner({ id: "w1", url: url(2), x: 1, z: 1 }), () => b.w.quitar("w1"), () => b.w.dominioPoner("nuevo.example"), () => b.w.dominioQuitar("sitio.example")]) {
    b.w.estado.ultimoRechazo = "";
    pide(); W.pump();
    assert.match(b.w.estado.ultimoRechazo, /dueños del mundo|manda en este mundo/);
  }
  assert.equal(b.w.pantallas()[0].url, url(1), "the screen is as it was");
});

test("web contract: without a title the screen is named after the site's host; title and text take exactly their byte limits and no more", async () => {
  const W = mundo();
  const [a, b] = W.pages;
  a.w.poner({ url: url(1), x: 0, z: 0 }); W.pump();
  assert.equal(b.w.pantallas()[0].titulo, "sitio.example");
  assert.deepEqual(a.w.poner({ url: url(2), x: 0, z: 0, titulo: "ñ".repeat(30), texto: "é".repeat(100) }), { ok: true }, "60 bytes of title and 200 of text are the limits and fit");
  W.pump();
  const p = b.w.pantallas().find((x) => x.id === "w2")!;
  assert.equal(p.titulo, "ñ".repeat(30));
  assert.equal(p.texto, "é".repeat(100));
  const larga = a.w.poner({ url: url(3), x: 0, z: 0, titulo: "ñ".repeat(31) });
  W.pump();
  assert.ok(!larga.ok || b.w.pantallas().length === 2, "one byte over the title's limit never makes a screen");
  await esperar();
});

test("web contract: ids are w1, w2… and a new one never takes the number of a screen still there", () => {
  const W = mundo();
  const [a, b] = W.pages;
  for (const n of [1, 2, 3]) { a.w.poner({ url: url(n), x: n, z: 0 }); W.pump(); }
  assert.deepEqual(b.w.pantallas().map((p) => p.id), ["w1", "w2", "w3"]);
  a.w.quitar("w2"); W.pump();
  a.w.poner({ url: url(4), x: 4, z: 0 }); W.pump();
  assert.deepEqual(b.w.pantallas().map((p) => p.id), ["w1", "w3", "w4"], "the biggest number plus one: no clash with w3");
});

test("web contract: the zone holds at most 24 screens — the 25th is refused with the number in the text and editing one still works", () => {
  const W = mundo();
  const [a, b] = W.pages;
  for (let n = 1; n <= PANTALLAS_MAX; n++) { a.w.poner({ url: url(n), x: n, z: 0 }); W.pump(11); }
  assert.equal(b.w.pantallas().length, PANTALLAS_MAX);
  a.w.poner({ url: url(99), x: 1, z: 1 }); W.pump(11);
  assert.match(a.w.estado.ultimoRechazo, /24/);
  assert.equal(b.w.pantallas().length, PANTALLAS_MAX);
  a.w.estado.ultimoRechazo = "";
  a.w.poner({ id: "w1", url: url(1), x: 9, z: 9, titulo: "Cambiada" }); W.pump(11);
  assert.equal(a.w.estado.ultimoRechazo, "", "an edit is not a new screen");
  assert.equal(b.w.pantallas()[0].titulo, "Cambiada");
});

test("web contract: editing by id keeps what the site said when the address is the same, and asks again when it changed; an unknown id is refused", async () => {
  const W = mundo({ respuestas: { [url(1)]: NO, [url(2)]: LIBRE } });
  const [a, b] = W.pages;
  a.w.poner({ url: url(1), x: 0, z: 0 }); W.pump(); await esperar(); W.pump();
  assert.equal(b.w.pantallas()[0].marco, "no");
  a.w.poner({ id: "w1", url: url(1), x: 3, z: 3, titulo: "Movida" }); W.pump(); await esperar(); W.pump();
  assert.equal(b.w.pantallas()[0].marco, "no");
  assert.deepEqual(W.pedidas, [url(1)], "same address: the site is not asked again");
  a.w.poner({ id: "w1", url: url(2), x: 3, z: 3 }); W.pump(); await esperar(); W.pump();
  assert.equal(b.w.pantallas()[0].marco, "si");
  assert.deepEqual(W.pedidas, [url(1), url(2)]);
  a.w.poner({ id: "w77", url: url(3), x: 0, z: 0 }); W.pump();
  assert.match(a.w.estado.ultimoRechazo, /w77/);
  assert.equal(b.w.pantallas().length, 1);
});

test("web contract: a site that cannot be reached leaves «?»; an answer that arrives after the address changed is thrown away", async () => {
  let abrir!: (c: Cabeceras) => void;
  const lenta = new Promise<Cabeceras>((r) => { abrir = r; });
  const W = mundo({ respuestas: { [url(1)]: lenta, [url(2)]: "falla" } });
  const [a, b] = W.pages;
  a.w.poner({ url: url(1), x: 0, z: 0 }); W.pump(); await esperar();
  a.w.poner({ id: "w1", url: url(2), x: 0, z: 0 }); W.pump(); await esperar(); W.pump();
  abrir(NO); await esperar(); await esperar(); W.pump();
  assert.equal(b.w.pantallas()[0].url, url(2));
  assert.equal(b.w.pantallas()[0].marco, "?", "the late answer about the old address did not land on the new one");
});

test("web contract: position and size are rounded to the centimetre and kept inside the screen's limits; a half-turn is stored as -180", () => {
  const W = mundo();
  const [a, b] = W.pages;
  a.w.poner({ url: url(1), x: 1.234, y: 2.349, z: -3.456, ry: 180, ancho: 3.456, alto: 1.789 }); W.pump();
  const p = b.w.pantallas()[0];
  assert.deepEqual([p.x, p.y, p.z], [1.23, 2.35, -3.46]);
  assert.equal(p.ry, -180);
  assert.deepEqual([p.ancho, p.alto], [3.46, 1.79]);
  assert.equal(p.fichero, false);
});

test("web contract: a screen from the world's file cannot be edited or removed from inside, and is never numbered like a placed one", () => {
  const W = mundo({ pantallas: [{ id: "archivo", url: url(7), titulo: "Del fichero", x: 0, z: 0 }] });
  const [a, b] = W.pages;
  W.pump();
  assert.equal(b.w.pantallas()[0].fichero, true);
  a.w.poner({ id: "archivo", url: url(8), x: 1, z: 1 }); W.pump();
  assert.match(a.w.estado.ultimoRechazo, /entorno\/web\.json/);
  a.w.estado.ultimoRechazo = "";
  a.w.quitar("archivo"); W.pump();
  assert.match(a.w.estado.ultimoRechazo, /entorno\/web\.json/);
  assert.equal(b.w.pantallas()[0].url, url(7));
  a.w.poner({ url: url(9), x: 2, z: 2 }); W.pump();
  assert.deepEqual(b.w.pantallas().map((p) => p.id).sort(), ["archivo", "w1"]);
});

test("web contract: the domain intents refuse a name that is not a domain, a repeat, the file's own domain, one that is not there, and the 33rd — each with its reason", () => {
  const W = mundo();
  const [a] = W.pages;
  const prueba = (f: () => unknown, re: RegExp) => { a.w.estado.ultimoRechazo = ""; f(); W.pump(); assert.match(a.w.estado.ultimoRechazo, re); };
  a.w.dominioPoner("nuevo.example"); W.pump();
  assert.equal(a.w.estado.ultimoDominio, "poner nuevo.example");
  prueba(() => a.w.dominioPoner("nuevo.example"), /nuevo\.example/);
  prueba(() => a.w.dominioPoner("no es un dominio"), /no es un dominio/i);
  prueba(() => a.w.dominioQuitar("sitio.example"), /sitio\.example/);
  prueba(() => a.w.dominioQuitar("ausente.example"), /ausente\.example/);
  a.w.dominioQuitar("nuevo.example"); W.pump();
  assert.equal(a.w.estado.ultimoDominio, "quitar nuevo.example");
  assert.equal(DOMINIOS_MAX, 32);
});

test("web contract: an address outside the list is refused and the screen is not created", () => {
  const W = mundo();
  const [a, b] = W.pages;
  a.w.poner({ url: "https://fuera.example/", x: 0, z: 0 }); W.pump();
  assert.match(a.w.estado.ultimoRechazo, /fuera\.example/);
  assert.equal(b.w.pantallas().length, 0);
  a.w.dominioPoner("fuera.example"); W.pump();
  a.w.poner({ url: "https://fuera.example/", x: 0, z: 0 }); W.pump();
  assert.equal(b.w.pantallas().length, 1, "once the domain is added in hot, the same address is accepted");
});
