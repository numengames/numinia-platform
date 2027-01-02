// The group report's answers carry the number of the request they answer: one that belongs to a request made before
// closing and reopening, or before a language change, is not taken for the current one, in either order of arrival.
// The number is an added optional field: an old page and an old server keep working.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { fijarIdioma } from "../packages/feature/src/idioma.ts";
import { signer } from "../packages/server/src/secret.ts";
import { decodeFeatureMessage, encodeFeatureMessage } from "../packages/feature/src/catalogo.ts";
import { misiones as declaration } from "../features/misiones/feature.ts";
import { crearMisiones } from "../features/misiones/server.ts";
import { crearCliente } from "../features/misiones/client.ts";

class Fake {
  tag: string; id = ""; textContent = ""; srcdoc = ""; hidden = false; disabled = false; open = false; download = "";
  style: Record<string, string> = {}; children: Fake[] = []; listeners: Record<string, () => void> = {};
  constructor(tag = "div") { this.tag = tag; }
  append(...c: unknown[]): void { for (const x of c) if (x instanceof Fake) this.children.push(x); }
  appendChild(c: Fake): Fake { this.append(c); return c; }
  replaceChildren(...c: Fake[]): void { this.children = []; this.append(...c); }
  setAttribute(): void {}
  addEventListener(t: string, f: () => void): void { this.listeners[t] = f; }
  showModal(): void { this.open = true; }
  close(): void { this.open = false; this.listeners.close?.(); }
  click(): void { if (this.tag === "a") saved.push(this.download); this.listeners.click?.(); }
  remove(): void {}
  all(): Fake[] { return [this, ...this.children.flatMap((c) => c.all())]; }
}
const saved: string[] = [];
const body = new Fake();
Object.assign(globalThis, { document: {
  body, documentElement: { style: { getPropertyValue: () => "" } },
  createElement: (tag: string) => new Fake(tag), createTextNode: () => new Fake(),
} });

const { crearInformeDirector } = await import("../apps/plaza/informe-director.ts");

type Answer = { generado: string; jugadores: unknown[]; pedido?: number };
const answer = (second: number, pedido?: number): Answer => ({ generado: `2026-12-30T10:11:0${second}.000Z`, jugadores: [], ...(pedido !== undefined && { pedido }) });
const file = (second: number): string => `group-report-2026-12-30T10110${second}.html`;

function panel(t: import("node:test").TestContext) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  t.mock.method(URL, "createObjectURL", () => "blob:test");
  t.mock.method(URL, "revokeObjectURL", () => {});
  body.children = []; saved.length = 0; fijarIdioma("en");
  let arrive!: (d: Answer) => void;
  const asked: number[] = [];
  const p = crearInformeDirector({ fuente: { pedir: (n?: number) => { asked.push(n!); return { ok: true }; }, alLlegar: (fn) => { arrive = fn; return () => {}; } }, mundo: () => "World" });
  const dlg = body.children[0]!;
  return {
    p, asked, arrive: (d: Answer) => arrive(d),
    frame: () => dlg.all().find((n) => n.tag === "iframe")!.srcdoc,
    status: () => dlg.all().find((n) => n.tag === "p")!.textContent,
    download: () => dlg.all().find((n) => n.tag === "button" && n.textContent.startsWith("Download report"))!.click(),
  };
}

test("closed and opened again: the first request's answer is not the second's", (t) => {
  const c = panel(t);
  c.p.abrir(); c.p.cerrar(); c.p.descargar();
  assert.equal(new Set(c.asked).size, 2, "each request has its own number");
  c.arrive(answer(1, c.asked[0]));
  assert.deepEqual([c.frame(), saved.length], ["", 0]);
  assert.match(c.status(), /Loading/);
  c.arrive(answer(2, c.asked[1]));
  assert.deepEqual(saved, [file(2)]);
});

test("reverse order: the old answer after the new one changes nothing", (t) => {
  const c = panel(t);
  c.p.abrir(); c.p.cerrar(); c.p.abrir();
  c.arrive(answer(2, c.asked[1]));
  const drawn = c.frame();
  c.arrive(answer(1, c.asked[0]));
  c.download();
  assert.equal(c.frame(), drawn);
  assert.deepEqual(saved, [file(2)]);
});

test("a language change while waiting drops the answer in the old language", (t) => {
  const c = panel(t);
  c.p.descargar();
  fijarIdioma("es");
  assert.equal(c.asked.length, 2);
  c.arrive(answer(1, c.asked[0]));
  assert.deepEqual([c.frame(), saved.length], ["", 0]);
  c.arrive(answer(2, c.asked[1]));
  assert.deepEqual(saved, [file(2)]);
  fijarIdioma("en");
});

test("an old server sends no number: its answer is still drawn", (t) => {
  const c = panel(t);
  c.p.descargar();
  c.arrive(answer(1));
  assert.notEqual(c.frame(), "");
  assert.deepEqual(saved, [file(1)]);
});

test("the server echoes the number; a page that sends none is still answered", () => {
  const inst = new Instance({ seed: 1, capacity: 4, k: 50, snapshotEvery: 2, features: crearMisiones({ aventura: { misiones: [], pnj: [], cosas: [] } }), log: () => {}, identitySign: signer("a-test-guest-key"), puede: () => true });
  const link = inst.join(0);
  const pump = (n = 4) => { for (let i = 0; i < n; i++) { link.flush(); inst.tick(); link.flush(); } };
  const page = crearCliente(), got: Answer[] = [], pieces: Record<string, unknown>[] = [];
  const s = new ClientSession(link, { features: page.parts });
  s.features.tap((_f, event, msg) => { if (event === "informeTrozo") pieces.push(msg); });
  pump(12);
  page.misiones.informeTodos.alLlegar((d) => got.push(d));
  assert.equal(page.misiones.informeTodos.pedir(7).ok, true); pump(8);
  assert.deepEqual([got.length, got[0]!.pedido, pieces[0]!.pedido], [1, 7, 7]);
  pump(60);
  assert.equal(s.features.send("misiones", "informeTodos", {}).ok, true); pump(8); // what an old page or an agent sends
  assert.deepEqual([got.length, got[1]!.pedido], [2, 0]);
});

test("wire compatibility with the previous catalogue: the number is dropped, the rest is read", () => {
  // The page encodes and reads with the catalogue the SERVER sends; a previous one simply lacks the field.
  const ask = declaration.intents!.informeTodos!.fields, piece = declaration.events!.informeTrozo!.fields;
  assert.deepEqual([ask.pedido?.default, piece.pedido?.default], [0, 0], "optional in both directions");
  assert.deepEqual(encodeFeatureMessage(1, {}, { pedido: 7 }), encodeFeatureMessage(1, {}, {}));
  const { pedido: _, ...before } = piece;
  const read = decodeFeatureMessage(encodeFeatureMessage(1, before, { n: 0, total: 1, texto: "{}", pedido: 7 }), before);
  assert.deepEqual(read, { n: 0, total: 1, texto: "{}" });
});
