// compat-mundos: a world saved by an EARLIER engine opens in this one with its data. The zips in test/compat/ were made
// by the old engines' own code (tools/compat-fixture.mjs; how to add one at each release: test/compat/README.md).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { emitir, today } from "../packages/instance/src/identidad.ts";
import { signer } from "../packages/server/src/secret.ts";
import { leerZip, extraer } from "../packages/server/src/zip.ts";
import { TOPES } from "../packages/server/src/mundo-zip.ts";
import { arrancar, carpeta, COMPAT, entrar, hasta, importar, SECRET } from "./mundo-arranque.ts";

/** The last value each key has in a world's journal (datos/<feature>.jsonl). */
const diario = (texto: string) => new Map(texto.split("\n").filter(Boolean).map((l) => JSON.parse(l) as { op: string; key: string; value: unknown }).map((l) => [l.key, l.value]));
type Cosa = { nombre?: string; x?: number; z?: number; ry?: number; sy?: number; fijado?: boolean; modelo?: string };
const valor = <T>(v: unknown): T => ((v as { value?: T }).value ?? v) as T;

const zips = readdirSync(COMPAT).filter((f) => f.endsWith(".zip"));
test("there is at least one world from an earlier engine", () => assert.ok(zips.length >= 2, zips.join(", ")));

for (const nombre of zips) test(`a world saved by an earlier engine keeps its data: ${nombre}`, { timeout: 120_000 }, async () => {
  const zip = join(COMPAT, nombre), mundo = carpeta("compat-"), viejo = carpeta("compat-old-");
  const escrito = new Map<string, string>(); // what the old engine wrote, read straight from its zip
  for (const e of await leerZip(zip, TOPES)) {
    if (!/(^|\/)(datos\/[\w-]+\.jsonl|aventura\/.*\.json)$/.test(e.nombre)) continue;
    const a = join(viejo, String(escrito.size));
    await extraer(zip, e, a);
    escrito.set(e.nombre.slice(e.nombre.search(/(datos|aventura)\//)), readFileSync(a, "utf8"));
  }
  importar(mundo, readFileSync(zip));
  for (const [ruta, texto] of escrito) if (ruta.startsWith("aventura/")) assert.equal(readFileSync(join(mundo, ruta), "utf8"), texto, ruta);

  const srv = await arrancar(mundo);
  try {
    // the owner of the old world comes back: the same person id (their token, signed again with this test's key)
    const antes = diario(escrito.get("datos/roles.jsonl")!);
    const [{ id }] = antes.get("duenos") as { id: string }[];
    assert.match(srv.log(), /1 dueño/);
    const v = await entrar(srv.url, emitir(signer(SECRET), id, today()));
    try {
      // everything that was built is there, and nothing was seeded a second time
      const guardadas = [...diario(escrito.get("datos/objetos.jsonl")!)].filter(([k]) => /^o\d+$/.test(k));
      await hasta(() => v.state("objetos").size >= guardadas.length, () => `objects: ${v.state("objetos").size} of ${guardadas.length}`);
      assert.equal(v.state("objetos").size, guardadas.length);
      const cosas = [...v.state("objetos").values()].map((c) => valor<Cosa>(c));
      for (const [, g] of guardadas as [string, Cosa][]) {
        const c = cosas.find((x) => x.nombre === g.nombre);
        assert.ok(c, `«${g.nombre}» is gone`);
        for (const campo of ["x", "z", "ry", "sy", "fijado", "modelo"] as const) typeof g[campo] === "number" ? assert.ok(Math.abs((c[campo] as number) - g[campo]) < 1e-6, `${g.nombre}.${campo}: ${c[campo]} != ${g[campo]}`) : assert.equal(c[campo], g[campo], `${g.nombre}.${campo}`);
      }
      const farola = cosas.find((c) => c.nombre === "Old lamp post")!;
      assert.deepEqual([farola.x, farola.z, farola.ry], [3, 4, 90]);
      assert.equal(cosas.find((c) => c.nombre === "Pinned block")!.fijado, true);
      // the model uploaded to the old world is served byte for byte
      const glb = new Uint8Array(await (await fetch(`${srv.url}/a/${farola.modelo}.glb`)).arrayBuffer());
      assert.equal(createHash("sha256").update(glb).digest("hex"), farola.modelo);
      await hasta(() => v.state("disparadores").has("old-button"), () => "the trigger made in the old world is gone");
      await hasta(() => v.state("entorno").size > 0, () => "no environment");
      assert.equal(valor<{ preset: string }>(v.state("entorno").get("zona")).preset, "atardecer");
      // the action bar (engines that had one)
      if (escrito.has("datos/inventario.jsonl")) {
        const barra = () => v.s.features.log.find((l) => l.feature === "inventario" && l.event === "barra")?.msg;
        await hasta(() => barra(), () => "no action bar told on entering");
        assert.equal(String(barra()!.huecos).split("|")[3], "a:saltar");
      }
    } finally { v.close(); }
  } finally { await srv.parar(); }
  assert.ok(readdirSync(join(mundo, "datos")).length, "the data stays on disk");
});
