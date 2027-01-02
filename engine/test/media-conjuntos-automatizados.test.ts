// Rules and playlists that travel inside a portable set (MIS-039): remapped on copy, export and installation, never active by surprise.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { bibliotecaPortable, conjuntos, grupoVideo } from "../apps/plaza/constructor-biblioteca.ts";
import { crearCliente } from "../features/objetos/client.ts";
import { copiarConjunto, instalarConjuntos, prepararConjunto, type Automatizaciones } from "../features/objetos/conjuntos.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import { crearDisparadores, leerDisparadores } from "../features/disparadores/server.ts";
import { crearCliente as clienteDisparadores } from "../features/disparadores/client.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { FileStorage } from "../packages/server/src/datos.ts";
import type { ClientPart, Msg, ServerApi } from "../packages/feature/src/index.ts";
import { fijarIdioma } from "../packages/feature/src/idioma.ts";
import { fx } from "../packages/core/src/index.ts";
import { carpeta } from "./util/tmp.ts";

const A = "a".repeat(64), B = "b".repeat(64);
const source = { id: "src", tipo: "video", ext: "mp4", modelo: A, x: 1, y: 2, z: 3, nombre: "omit", enlace: "https://example.invalid/omit" };
const mirror = { ...source, id: "mir", fuenteVideo: "src", x: 4 };
const auto = (): Automatizaciones => ({
  reglas: [{ tipo: "cable", evento: "go", id: "src", accion: "pausa" }, { tipo: "mision", evento: "end", id: "elsewhere", accion: "play" }],
  listas: [{ id: "src", bucle: true, pistas: [{ archivo: `${B}.webm`, duracion: 5000 }] }, { id: "elsewhere", bucle: false, pistas: [{ archivo: `${A}.mp4`, duracion: 1000 }] }],
});
const set = () => copiarConjunto("one", [source, mirror], auto())!;

/** The installer with a store that survives calls, like a world that restarts. */
function destino(activo: (sha: string) => boolean = () => true) {
  const saved = new Map<string, Msg>(), store = new Map<string, unknown>(), logs: string[] = [];
  let n = 0;
  const api = { log: (m: string) => logs.push(m), store: { get: (k: string) => store.get(k), set: (k: string, v: unknown) => { store.set(k, v); return true; } },
    state: { keys: () => [...saved.keys()] }, activo } as unknown as ServerApi;
  return { saved, store, logs, install: (raw: unknown, usadas?: { reglas: number; listas: number }) => instalarConjuntos(raw, api, new Map(), () => `o${++n}`, (id, v) => saved.set(id, v), usadas) };
}

test("a set takes only its own rules and playlists, keyed by piece, and each copy drives its own objects", () => {
  const original = auto(), one = copiarConjunto("one", [source, mirror], original)!;
  assert.deepEqual(one.reglas, [{ tipo: "cable", evento: "go", id: "p0", accion: "pausa" }]);
  assert.deepEqual(one.listas?.map(l => l.id), ["p0"]);
  assert.deepEqual(original, auto(), "the source world rows are untouched");
  assert.doesNotMatch(JSON.stringify(one), /omit|elsewhere|src/);
  const d = destino(), lib = bibliotecaPortable(JSON.parse(JSON.stringify([one, { ...one, id: "two", desplazar: [9, 0, 0] }])))!;
  const on = d.install(lib);
  assert.deepEqual(on.reglas.map(r => r.id), ["o1", "o3"]); assert.deepEqual(on.listas.map(l => l.id), ["o1", "o3"]);
  assert.equal(d.saved.get("o4")?.fuenteVideo, "o3"); assert.equal(lib[1].reglas![0].id, "p0");
  assert.deepEqual(d.install(lib), on, "a restart finds the same objects");
  assert.equal(d.saved.size, 4);
  d.saved.delete("o3");
  assert.deepEqual(d.install(lib).reglas.map(r => r.id), ["o1"], "a deleted source is no longer driven");
  assert.deepEqual(d.logs, []);
});

test("manifests without the new fields keep their exact shape and plain mark, and never gain automations later", () => {
  const plain = copiarConjunto("one", [source, mirror])!;
  assert.deepEqual(Object.keys(plain), ["id", "desplazar", "piezas"]);
  assert.deepEqual(copiarConjunto("one", [source, mirror], { reglas: [], listas: [] }), plain);
  const d = destino();
  assert.deepEqual(d.install([plain]), { reglas: [], listas: [] }); assert.equal(d.store.get("set:one"), true);
  assert.deepEqual(d.install([set()]), { reglas: [], listas: [] });
  assert.equal(d.saved.size, 2); assert.match(d.logs[0], /already installed without these rules/);
});

test("bad targets, extra fields, missing tracks and full worlds leave nothing half installed", () => {
  const rule = set().reglas![0], list = set().listas![0];
  const bad: [object, string][] = [
    [{ reglas: [{ ...rule, id: "p1" }] }, ".reglas[0].id"], [{ reglas: [{ ...rule, id: "o7" }] }, ".reglas[0].id"],
    [{ reglas: [{ ...rule, permiso: "construir" }] }, ".reglas[0]"], [{ reglas: [rule, { ...rule, evento: "https://x" }] }, ".reglas[1].evento"],
    [{ listas: [{ ...list, id: "p1" }] }, ".listas[0].id"], [{ listas: [{ ...list, pistas: [{ archivo: "https://x/y.mp4", duracion: 5000 }] }] }, ".listas[0].pistas[0].archivo"],
    [{ reglas: "no" }, ".reglas"], [{ listas: {} }, ".listas"],
  ];
  for (const [change, path] of bad) {
    const d = destino(), raw = { ...set(), ...change };
    let seen = "";
    assert.equal(prepararConjunto(raw, false, p => { seen = p; }), undefined); assert.equal(seen, path);
    assert.deepEqual(d.install([raw]), { reglas: [], listas: [] });
    assert.ok(d.logs[0].startsWith(`conjuntos.json[0]${path}:`), d.logs[0]); assert.equal(d.saved.size + d.store.size, 0);
  }
  const clean = prepararConjunto({ ...set(), token: "omit", listas: [{ ...list, token: "omit" }] })!;
  assert.doesNotMatch(JSON.stringify(clean), /omit/);
  const lost = destino(sha => sha !== B); lost.install([set()]);
  assert.match(lost.logs[0], /\[0\]\.listas/); assert.equal(lost.saved.size + lost.store.size, 0);
  for (const usadas of [{ reglas: 64, listas: 0 }, { reglas: 0, listas: 16 }]) {
    const full = destino(); full.install([set()], usadas);
    assert.match(full.logs[0], /over 64 rules or 16 playlists/); assert.equal(full.saved.size + full.store.size, 0);
  }
  assert.equal(destino().install([set()], { reglas: 63, listas: 15 }).reglas.length, 1);
});

test("the console exporter remaps both world files, says what stays behind and prints nothing on a bad file", () => {
  const dir = carpeta("conjuntos-"), at = (name: string, data: unknown) => { const f = join(dir, name); writeFileSync(f, JSON.stringify(data)); return f; };
  const objects = at("objetos.json", { feature: "objetos", state: [source, mirror].map(value => [value.id, { value }]) });
  const rules = at("mandos-video.json", auto().reglas), lists = at("listas-video.json", auto().listas);
  const run = (...extra: string[]) => spawnSync(process.execPath, ["tools/exportar-conjunto.ts", objects, "one", "src", "mir", ...extra], { encoding: "utf8" });
  const full = run("--reglas", rules, "--listas", lists);
  assert.equal(full.status, 0, full.stderr); assert.deepEqual(JSON.parse(full.stdout), [set()]);
  assert.match(full.stderr, /Left out: 2/); assert.match(full.stderr, /cable:go/);
  const plain = run(); assert.deepEqual(JSON.parse(plain.stdout), [copiarConjunto("one", [source, mirror])]); assert.equal(plain.stderr, "");
  for (const args of [["--reglas", at("bad.json", [{}])], ["--listas", at("bad2.json", {})], ["--reglas", join(dir, "none")], ["--other", "x"]]) {
    const r = run(...args); assert.equal(r.status, 1); assert.equal(r.stdout, ""); assert.notEqual(r.stderr, "");
  }
});

test("the inspector builds a set from the open drafts, lets a copy answer to another signal and waits for an open draft", () => {
  class Nodo {
    tag: string; children: Nodo[] = []; style = {}; textContent = ""; value = ""; disabled = false; onclick?: () => void;
    constructor(tag: string) { this.tag = tag; }
    get valueAsNumber() { return this.value ? Number(this.value) : NaN; }
    focus() {}
    append(...n: (Nodo | string)[]) { this.children.push(...n.map(x => typeof x === "string" ? Object.assign(new Nodo("#text"), { textContent: x }) : x)); }
    replaceChildren(...n: Nodo[]) { this.children = n; }
    all(): Nodo[] { return [this, ...this.children.flatMap(x => x.all())]; }
    querySelector() { return this.all().find(x => x.tag === "input"); }
    says(t: string) { return this.all().some(x => x.textContent.includes(t)); }
    click(t: string) { const b = this.all().find(x => x.textContent === t); assert.ok(b?.onclick && !b.disabled, t); b.onclick(); }
  }
  const antes = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.assign(globalThis, { document: { createElement: (tag: string) => new Nodo(tag) } });
  fijarIdioma("es");
  try {
    let drafts: Automatizaciones | undefined;
    const ui = conjuntos(() => source, () => [source, mirror], () => drafts) as unknown as Nodo;
    const inputs = () => ui.all().filter(x => x.tag === "input").slice(1);
    ui.click("Crear"); assert.ok(ui.says("Guarde o cancele la regla")); ui.click("Cancelar");
    drafts = auto();
    ui.click("Crear"); inputs()[0].value = "one"; ui.click("Guardar en borrador");
    assert.ok(ui.says("one · 2 piezas · 1 reglas · 1 listas"));
    ui.click("Copiar"); inputs()[0].value = "two"; inputs().at(-1)!.value = "https://x"; ui.click("Guardar en borrador");
    assert.ok(ui.says("conjuntos.json[1].reglas[0].evento"));
    inputs().at(-1)!.value = "go2"; ui.click("Guardar en borrador");
    assert.ok(ui.says("two · 2 piezas · 1 reglas"));
    ui.click("Editar"); assert.equal(inputs().at(-1)!.value, "go", "the original keeps its signal");
  } finally { fijarIdioma("en"); if (antes) Object.defineProperty(globalThis, "document", antes); else Reflect.deleteProperty(globalThis, "document"); }
  assert.deepEqual(grupoVideo(source, [source, mirror], auto())?.reglas, set().reglas);
});

test("in a real instance two copies play their own list, obey their own cable only for a builder, and survive a restart", async () => {
  const one = set(), two = { ...one, id: "two", desplazar: [5, 0, 0], reglas: [{ ...one.reglas![0], evento: "go2" }] };
  const dir = carpeta("conjuntos-mundo-");
  async function mundo(builder: boolean) {
    const disco = new FileStorage(dir), cables = leerDisparadores({ disparadores: ["go", "go2"].map(id => ({ id, nombre: id, tipo: "boton", x: 0, z: 0, radio: 16, frase: "E", receptores: [{ accion: "suena", sonido: "din" }] })) });
    const inst = new Instance({ seed: 1, capacity: 4, k: 4, snapshotEvery: 2, storage: disco, log: () => {}, activo: () => true, puede: () => builder,
      features: [crearObjetos(undefined, [], [], "en", [], [], [one, two]), crearDisparadores({ disparadores: cables.disparadores })] });
    const t = inst.join(0), o = crearCliente(), d = clienteDisparadores(), clocks: Msg[] = [];
    const s = new ClientSession(t, { features: [o.part as ClientPart, ...d.parts], view: { label() {}, bounce() {}, place() {}, here: () => ({ x: 0, y: 0, z: 0 }) } });
    s.features.tap((_, e, m) => { if (e === "relojVideo") clocks.push(m); });
    const pump = (n: number) => { for (let i = 0; i < n; i++) { t.flush(); inst.tick(); t.flush(); } };
    pump(3); inst.sim.tf.cols.x[s.entity] = fx(0.5); inst.sim.tf.cols.z[s.entity] = fx(0.5); pump(45);
    const last = (id: string) => clocks.filter(c => c.id === id).at(-1);
    const uses = () => Number(s.features.stateOf("disparadores").get("go")?.usos);
    return { disco, uses, last, state: () => [...s.features.stateOf("objetos")].map(([id, v]) => [id, v.fuenteVideo]).sort(), press: (disparador: string) => { s.features.send("disparadores", "pulsar", { disparador }); pump(5); } };
  }
  const w = await mundo(true), ids = w.state(), [a, b] = ids.filter(([, f]) => !f).map(([id]) => String(id));
  assert.equal(ids.length, 4); assert.ok(a && b);
  for (const id of [a, b]) { assert.equal(w.last(id)?.archivo, `${B}.webm`); assert.equal(w.last(id)?.sonando, true); }
  w.press("go"); assert.equal(w.last(a)?.sonando, false); assert.equal(w.last(b)?.sonando, true);
  w.press("go2"); assert.equal(w.last(b)?.sonando, false);
  await w.disco.flush();
  const again = await mundo(false);
  assert.deepEqual(again.state(), ids); assert.equal(again.last(a)?.sonando, true);
  again.press("go"); assert.equal(again.uses(), 1, "the signal did fire"); assert.equal(again.last(a)?.sonando, true, "a visitor who may not build moves nothing");
});
