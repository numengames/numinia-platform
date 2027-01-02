// The prose of the features' declarations is not in the first load (tools/describe-diferido.mjs, apps/plaza/describe-funciones.ts), and
// nothing is lost: the server's catalog (what the Book of know-how and the agents read) still carries every word, and the lazy chunk
// holds the same words for whoever asks the page itself. The last test builds the page and looks at the files.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseAst } from "vite";
// @ts-ignore plain .mjs tools
import { construir, medirArranque } from "../tools/tamano.mjs";
// @ts-ignore plain .mjs tool
import { leerTextos, MARCA, quitarDescribe, textosDe } from "../tools/describe-diferido.mjs";
import funcionesDelServidor from "../features/servidor.ts";
import { buildCatalog, decodeCatalog, encodeCatalog } from "../packages/feature/src/index.ts";
import { fijarIdioma } from "../packages/feature/src/idioma.ts";
import { ACCIONES, crearTeclas, nombreTecla } from "../apps/plaza/teclas.ts";
import { construirSaber } from "../apps/plaza/libro-saber-datos.ts";
import { lectorDeDescribe } from "../apps/plaza/describe-funciones.ts";
import type { TextosDeFuncion } from "../apps/plaza/describe-funciones.ts";

const quitar = (codigo: string) => quitarDescribe(codigo, (c: string) => parseAst(c) as never) as { codigo: string; cuantos: number };

test("only the words the page never reads are cut: the piece's, its state, its store, each verb and event — not the settings'", () => {
  const fuente = `
    export const a = defineFeature({ id: "a", version: 1, describe: "La pieza a, larga.", state: { describe: "estado de a", fields: {} }, store: { describe: "lo que guarda a" },
      intents: { decir: { describe: "decir algo", fields: {}, spoken: "decir" }, ir: { describe: "ir", fields: {}, spoken: "ir" } },
      events: { dicho: { describe: "alguien dijo algo", fields: {}, announce: "silent" } } });
    export const b = defineFeature({ id: "b", version: 1, describe: "La pieza b, con ajustes.", ajustes: [{ id: "x", nombre: "X", describe: "lo que cambia x" }], intents: { hacer: { describe: "hacer b", fields: {}, spoken: "hacer" } } });
    export const OTRO = { describe: "no es una declaración" };`;
  const r = quitar(fuente);
  assert.equal(r.cuantos, 7, "a: its line, state, store, two verbs and an event = 6; b: its verb = 1 (b's own line stays: it has settings)");
  assert.ok(!r.codigo.includes("La pieza a, larga") && !r.codigo.includes("estado de a") && !r.codigo.includes("lo que guarda a") && !r.codigo.includes("decir algo") && !r.codigo.includes("alguien dijo algo") && !r.codigo.includes("hacer b"));
  assert.ok(r.codigo.includes("La pieza b, con ajustes."), "a piece with settings keeps its line: the settings menu shows it as the group's description");
  assert.ok(r.codigo.includes("lo que cambia x"), "a setting's own words stay: the menu shows them");
  assert.ok(r.codigo.includes("no es una declaración"), "a `describe` outside a declaration stays");
  assert.equal(r.codigo.split(`"${MARCA}"`).length - 1, 7);
  assert.ok(r.codigo.includes('spoken: "decir"'), "what is not a describe is untouched");
});

test("a text that is not a plain string is left alone (nothing is cut that the build cannot see), and an empty one too", () => {
  const r = quitar(`const FRASE = "x"; export const c = defineFeature({ id: "c", version: 1, describe: FRASE, intents: { a: { describe: "a" + "b", fields: {}, spoken: "a" }, z: { describe: "", fields: {}, spoken: "z" } } });`);
  assert.equal(r.cuantos, 0);
  assert.equal(r.codigo, `const FRASE = "x"; export const c = defineFeature({ id: "c", version: 1, describe: FRASE, intents: { a: { describe: "a" + "b", fields: {}, spoken: "a" }, z: { describe: "", fields: {}, spoken: "z" } } });`);
});

test("every declaration of the repo: the cut takes the words out of the code (the lazy list has them), and keeps the settings' ones", async () => {
  const todos = (await leerTextos(process.cwd())) as Record<string, TextosDeFuncion>;
  assert.ok(Object.keys(todos).length >= 59, `${Object.keys(todos).length} declarations`);
  let cortados = 0;
  for (const carpeta of readdirSync("features")) {
    let ts: string;
    try { ts = readFileSync(join("features", carpeta, "feature.ts"), "utf8"); } catch { continue; }
    const r = quitar(stripTypeScriptTypes(ts));
    cortados += r.cuantos;
    for (const [id, t] of Object.entries(todos)) {
      if (!ts.includes(`id: "${id}"`)) continue;
      if (t.describe.length > 40 && ts.includes(JSON.stringify(t.describe).slice(1, -1)) && !/ajustes:/.test(ts)) assert.ok(!r.codigo.includes(JSON.stringify(t.describe).slice(1, -1)), `${id}: its line is cut`);
    }
  }
  assert.ok(cortados > 550, `${cortados} words cut from the declarations (585 before the settings and the few that are not plain strings)`);
});

test("the server's catalog (what the Book of know-how and the agents read) still has every word, the same as the lazy list", async () => {
  const todos = (await leerTextos(process.cwd())) as Record<string, TextosDeFuncion>;
  const { catalog } = buildCatalog(funcionesDelServidor.map((p) => p.feature));
  assert.ok(catalog.features.length >= 55);
  let palabras = 0;
  for (const f of catalog.features) {
    const t = todos[f.id];
    assert.ok(t, `${f.id} is in the lazy list`);
    assert.equal(f.describe, t.describe);
    assert.ok(f.describe.length > 5 && f.describe !== MARCA, `${f.id} says what it does`);
    if (f.state) assert.equal(f.state.describe, t.state);
    for (const e of [...f.intents, ...f.events]) { assert.equal(e.describe, (e.kind === "intent" ? t.intents : t.events)[e.name], `${f.id}.${e.name}`); assert.notEqual(e.describe, MARCA); palabras++; }
  }
  assert.ok(palabras > 400, `${palabras} verbs and events`);
  // and on the wire: what a page receives on joining
  const llega = decodeCatalog(encodeCatalog(catalog));
  assert.ok(llega && llega.features.every((f) => f.describe !== MARCA && f.intents.every((i) => i.describe !== MARCA)));
});

test("the Book of know-how, from that catalog, writes each piece's own sentence (never the mark)", async () => {
  fijarIdioma("es");
  const { catalog } = buildCatalog(funcionesDelServidor.map((p) => p.feature));
  const t = crearTeclas(null);
  const piezas = construirSaber({ acciones: ACCIONES, etiqueta: (id: string) => t.etiqueta(id), catalogo: catalog, botones: [], apagada: () => false, nombreTecla }).filter((x) => x.origen === "pieza");
  assert.ok(piezas.length >= 10, `${piezas.length} pieces in the Book`);
  for (const p of piezas) assert.ok(p.que.length > 10 && p.que !== MARCA, `${p.id}: «${p.que}»`);
});

test("textosDe reads the words of one declaration, and only the ones it has", () => {
  assert.deepEqual(textosDe({ describe: "d", intents: { a: { describe: "A" } } }), { describe: "d", intents: { a: "A" }, events: {} });
  assert.deepEqual(textosDe({ describe: "d", state: { describe: "S" }, store: { describe: "T" }, events: { e: { describe: "E" } } }), { describe: "d", state: "S", store: "T", intents: {}, events: { e: "E" } });
});

test("the reader brings the chunk once, answers null for a piece it does not know, and tries again after a failed fetch", async () => {
  let pedidos = 0, falla = true;
  const lector = lectorDeDescribe(async () => {
    pedidos++;
    if (falla) throw new Error("offline");
    return { gestos: { describe: "Gestos", intents: { saludar: "saludar" }, events: {} } };
  });
  await assert.rejects(lector.de("gestos"), /offline/);
  falla = false;
  const [a, b] = await Promise.all([lector.de("gestos"), lector.ids()]);
  assert.equal(a?.describe, "Gestos");
  assert.deepEqual(b, ["gestos"]);
  assert.equal(await lector.de("no-existe"), null);
  assert.equal(pedidos, 2, "one failed fetch, one that stayed");
});

test("the built page: the words are in their own chunk, outside the start bundle, and the start bundle no longer carries them", { timeout: 600_000 }, async () => {
  const out = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "describe-diferido-"));
  try {
    construir(out);
    const m = medirArranque(out) as { ficheros: { nombre: string }[] };
    const assets = readdirSync(join(out, "assets"));
    const trozo = assets.find((a) => a.includes("describe-funciones"));
    assert.ok(trozo, "the lazy chunk exists");
    assert.ok(!m.ficheros.some((f) => f.nombre === trozo), "and the page does not fetch it before the first frame");
    const inicio = m.ficheros.filter((f) => f.nombre.endsWith(".js")).map((f) => readFileSync(join(out, "assets", f.nombre), "utf8")).join("\n");
    const lista = readFileSync(join(out, "assets", trozo!), "utf8");
    const gestos = ((await leerTextos(process.cwd())) as Record<string, TextosDeFuncion>).gestos;
    const frase = JSON.stringify(Object.values(gestos.intents).sort((a, b) => b.length - a.length)[0]).slice(1, -1);
    assert.ok(frase.length > 10 && lista.includes(frase), "the words of the gestures are in the chunk");
    assert.ok(!inicio.includes(frase), "and not in the start bundle");
  } finally { rmSync(out, { recursive: true, force: true }); }
});
