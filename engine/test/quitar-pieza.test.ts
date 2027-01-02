// A01-M11: tools/nueva-funcion.ts creates a piece and takes pieces out, in a throwaway copy of the repo (never in the repo).
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const RAIZ = resolve(import.meta.dirname, "..");
const copia = mkdtempSync(join(tmpdir(), "quitar-pieza-"));
after(() => rmSync(copia, { recursive: true, force: true }));
for (const d of ["apps", "features", "packages", "tools", "docs", "package.json", "tsconfig.json", "limits.json"]) {
  cpSync(join(RAIZ, d), join(copia, d), { recursive: true, filter: (f) => !/\/(node_modules|dist|public)$/.test(f) });
}
// activos: its data files are real (the layers check reads where an import lands), the heavy rest is not needed
cpSync(join(RAIZ, "activos"), join(copia, "activos"), { recursive: true, filter: (f) => statSync(f).isDirectory() || f.endsWith(".json") });
for (const d of ["node_modules", "aventuras", "plantillas"]) symlinkSync(join(RAIZ, d), join(copia, d)); // only read
mkdirSync(join(copia, "test"));

const node = (...args: string[]) => {
  const r = spawnSync(process.execPath, args, { cwd: copia, encoding: "utf8", timeout: 60_000, env: { ...process.env, NODE_TEST_CONTEXT: "" } });
  return { ok: r.status === 0, salida: `${r.stdout}${r.stderr}` };
};
const va = (...args: string[]) => { const r = node(...args); assert.ok(r.ok, `node ${args.join(" ")}\n${r.salida}`); return r.salida; };
const contenido = () => new Map(["features", "packages", "apps", "tools", "docs"].flatMap((d) =>
  readdirSync(join(copia, d), { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => {
    const f = join(e.parentPath, e.name);
    return [f.slice(copia.length + 1), readFileSync(f, "base64")] as const;
  })));

// Starts the copy's server with every piece of its list over a data folder, asks it, stops it.
writeFileSync(join(copia, "arrancar.ts"), `import { startServer } from "./packages/server/src/server.ts";
import funciones from "./features/servidor.ts";
import pagina from "./features/cliente.ts";
const dir = process.argv[2];
const srv = await startServer({ port: 0, host: "127.0.0.1", statsMs: 60_000, secret: "s".repeat(32), admin: "a".repeat(16), datos: dir, subidas: dir + "/activos", features: funciones, log: () => {} });
const respuesta = await fetch("http://127.0.0.1:" + srv.port + "/status");
const estado = await respuesta.json();
await srv.close();
console.log(JSON.stringify({ ok: respuesta.ok && estado.ok !== false, estado, servidor: funciones.map((p) => p.feature.id), pagina: pagina.length }));
`);
const arrancar = (datos: string) => JSON.parse(va("arrancar.ts", datos).trim().split("\n").at(-1)!) as { ok: boolean; estado: unknown; servidor: string[] };

test("a generated piece edits three existing files, passes its test, the layers and the types; taking it out leaves no trace", () => {
  const antes = contenido();
  va("tools/nueva-funcion.ts", "mi-pieza");
  const despues = contenido();
  assert.deepEqual([...antes].filter(([f, t]) => despues.get(f) !== t).map(([f]) => f).sort(), ["docs/FUNCIONES.md", "features/cliente.ts", "features/servidor.ts"]);
  assert.ok(existsSync(join(copia, "docs/extender/mi-pieza.md")));
  va("--test", "test/mi-pieza.test.ts");
  va("tools/layers.mjs");
  // the types of the new files and of what they import (the whole-repo ratchet, `npm run tipos`, takes too long for a test)
  writeFileSync(join(copia, "tsconfig.pieza.json"), JSON.stringify({ extends: "./tsconfig.json", include: [], files: ["features/mi-pieza/server.ts", "features/mi-pieza/client.ts", "test/mi-pieza.test.ts"] }));
  const tsc = node("node_modules/typescript/bin/tsc", "-p", "tsconfig.pieza.json", "--noEmit");
  assert.deepEqual(tsc.salida.split("\n").filter((l) => /mi-pieza|TS(5|6|18)\d{3}:/.test(l)), [], tsc.salida);
  assert.ok(!node("tools/nueva-funcion.ts", "mi-pieza").ok, "an id already taken is refused");

  va("tools/nueva-funcion.ts", "mi-pieza", "--quitar");
  assert.deepEqual([...contenido()], [...antes]);
});

test("three pieces taken out: the server starts, also over a world that kept their data, and the data is left alone", () => {
  const fuera = ["despertar", "director", "franjas"], datos = join(copia, "mundo");
  const guardado: Record<string, string> = {
    "despertar.json": JSON.stringify({ version: 1, state: [], store: [["fuente", { ultima: "2026-01-01T00:00:00.000Z", veces: 3 }]] }),
    "director.json": JSON.stringify({ version: 1, state: [["actual", { value: { id: "a", nombre: "A", quien: "B", ambiente: "c", ganancia: 1 } }]], store: [] }),
    "franjas.jsonl": `${JSON.stringify({ v: 1, op: "s", key: "zona", value: { franja: "dia" } })}\n`,
  };
  mkdirSync(datos);
  for (const [f, t] of Object.entries(guardado)) writeFileSync(join(datos, f), t);
  for (const id of fuera) va("tools/nueva-funcion.ts", id, "--quitar");
  const r = arrancar(datos);
  assert.ok(r.ok, JSON.stringify(r));
  for (const id of fuera) assert.ok(!r.servidor.includes(id) && !existsSync(join(copia, "features", id)), id);
  for (const [f, t] of Object.entries(guardado)) assert.equal(readFileSync(join(datos, f), "utf8"), t, f);
  va("tools/layers.mjs");
  assert.doesNotMatch(va("tools/aventura.ts", "aventuras/ejemplo"), /escenas para quien dirige/); // the checker runs without the director too
});

test("a piece the engine imports is not removed, and nothing changes", () => {
  const antes = contenido();
  const r = node("tools/nueva-funcion.ts", "objetos", "--quitar");
  assert.ok(!r.ok && r.salida.includes("features/lucha/client.ts"), r.salida);
  assert.deepEqual([...contenido()], [...antes]);
});
