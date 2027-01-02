// A07-M4: an old world is brought to today's formats in a copy. One test per acceptance criterion.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { coincide } from "../features/cerradura/sello.ts";
import { HDR_NUEVO } from "../features/entorno/client.ts";
import { actuales, faltan, migrar, PASOS } from "../packages/cli/src/migrate.ts";
import { leerFoto, repetirDiario } from "../packages/server/src/datos.ts";
import type { Plegado } from "../packages/server/src/datos.ts";
import { carpeta } from "./util/tmp.ts";

const nueva = () => carpeta("migrate-");
const run = (...args: string[]) => spawnSync(process.execPath, ["packages/cli/src/migrate.ts", ...args], { encoding: "utf8", timeout: 120_000 });
const check = (d: string) => spawnSync(process.execPath, ["packages/cli/src/check.ts", d, "--json"], { encoding: "utf8", timeout: 120_000 });
const foto = (d: string) => readdirSync(d, { recursive: true, encoding: "utf8" }).sort().map((n) => { const p = join(d, n); return `${n} ${statSync(p).isFile() ? readFileSync(p, "base64") : ""}`; }).join("\n");
const fotoFechas = (d: string) => readdirSync(d, { recursive: true, encoding: "utf8" }).sort().map((n) => `${n} ${statSync(join(d, n)).mtimeMs}`).join("\n") + foto(d);
const guardado = (d: string, id: string): Plegado => {
  const m: Plegado = { version: 0, state: new Map(), store: new Map() };
  if (existsSync(join(d, "datos", `${id}.json`))) leerFoto(readFileSync(join(d, "datos", `${id}.json`), "utf8"), m);
  if (existsSync(join(d, "datos", `${id}.jsonl`))) repetirDiario(readFileSync(join(d, "datos", `${id}.jsonl`), "utf8"), m);
  return m;
};
const [HDR_VIEJO, HDR_HOY] = Object.entries(HDR_NUEVO)[0];
const primera = (f: string, sirve: (o: any) => boolean) => readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).find(sirve);

/** The blank template with every old form the engine still accepts. */
function viejo(): string {
  const d = join(nueva(), "old");
  cpSync("plantillas/blank-world", d, { recursive: true });
  mkdirSync(join(d, "datos"), { recursive: true });
  writeFileSync(join(d, "mundo.json"), JSON.stringify({ esquema: "numinia-engine/mundo@1", motor: "0.1.0" }));
  const cosa = primera("plantillas/qa-range/datos/objetos.jsonl", (o) => o.op === "s" && o.value.solido === true);
  delete cosa.value.colision;
  writeFileSync(join(d, "datos", "objetos.jsonl"), `${JSON.stringify({ ...cosa, v: 5 })}\n`);
  const zona = primera("plantillas/art-gallery/datos/entorno.jsonl", (o) => o.op === "s");
  writeFileSync(join(d, "datos", "entorno.jsonl"), `${JSON.stringify({ ...zona, value: { ...zona.value, hdr: HDR_VIEJO } })}\n`);
  const cerradura = JSON.parse(readFileSync("plantillas/qa-range/datos/cerradura.json", "utf8"));
  cerradura.store = [["c:word-lock", "4815"]];
  writeFileSync(join(d, "datos", "cerradura.json"), JSON.stringify(cerradura));
  return d;
}

test("A07-M4 1: the original is only read, and a run that fails leaves no half world", async () => {
  const d = viejo(), antes = fotoFechas(d), base = nueva();
  await migrar(d, join(base, "new"));
  assert.equal(fotoFechas(d), antes);
  assert.deepEqual(readdirSync(base), ["new"]);
  await assert.rejects(migrar(d, join(base, "new")), /already exists/);
  await assert.rejects(migrar(d, join(d, "inside")), /inside the world/);
  mkdirSync(join(d, "entorno"), { recursive: true });
  mkdirSync(join(d, "mundo.json.tmp")); // the write of mundo.json fails half way through the run
  await assert.rejects(migrar(d, join(base, "other")));
  assert.deepEqual(readdirSync(base), ["new"]);
});

test("A07-M4 2: an old world migrates, passes check, and a second run changes nothing", () => {
  const d = viejo(), base = nueva(), uno = join(base, "one"), dos = join(base, "two");
  const r = run(d, uno);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  for (const f of ["mundo.json", "datos/objetos", "datos/entorno", "datos/cerradura"]) assert.match(r.stdout, new RegExp(`changed ${f}:`));
  assert.equal(JSON.parse(readFileSync(join(uno, "mundo.json"), "utf8")).esquema, "numinia-engine/mundo@2");
  assert.deepEqual([...guardado(uno, "objetos").state.values()].map((e) => e.value.colision), ["caja"]);
  assert.deepEqual([...guardado(uno, "entorno").state.values()].map((e) => e.value.hdr), [HDR_HOY]);
  const store = guardado(uno, "cerradura").store;
  assert.equal(store.has("c:word-lock"), false);
  assert.equal(coincide("4815", store.get("h:word-lock")), true);
  for (const n of readdirSync(join(uno, "datos"))) if (n.startsWith("cerradura")) assert.ok(!readFileSync(join(uno, "datos", n), "utf8").includes("4815"));
  const c = check(uno);
  assert.equal(c.status, 0, c.stdout + c.stderr);
  const segunda = run(uno, dos);
  assert.match(segunda.stdout, /^0 file\(s\) changed/);
  assert.equal(foto(dos), foto(uno));
});

test("A07-M4 3: a format version without its step is named", () => {
  assert.deepEqual(faltan(actuales()), []);
  const subida = { ...actuales(), "datos/objetos": actuales()["datos/objetos"] + 1, "entorno/pesca.json": 2 };
  const dice = faltan(subida, PASOS).join("\n");
  assert.match(dice, /datos\/objetos is at version 12: write the step 11→12/);
  assert.match(dice, /entorno\/pesca\.json is at version 2: write the step 1→2/);
  // the versions written inside the readers of aventura/ and datos/ are the ones the table knows
  for (const f of ["packages/cli/src/aventura.ts", ...readdirSync("packages/server/src").map((n) => `packages/server/src/${n}`)]) {
    for (const [, nombre, v] of readFileSync(f, "utf8").matchAll(/\b(agente|condiciones|confianza|cosa|escena|evento|ficha|habitante|mision|objeto|particulas|pnj|secuencia|trazo|datos)@(\d+)/g)) {
      assert.ok(Number(v) <= (nombre === "datos" ? 1 : actuales()[`aventura/${nombre}`]), `${f}: ${nombre}@${v} has no step in packages/cli/src/migrate.ts`);
    }
  }
});

test("A07-M4 4: --ensayo writes nothing; what it does not know is named and left alone", () => {
  const d = viejo(), base = nueva();
  mkdirSync(join(d, "entorno"), { recursive: true });
  const futuro = JSON.stringify({ schema: "numinia-engine/pesca@9", sitios: [] });
  writeFileSync(join(d, "entorno", "pesca.json"), futuro);
  writeFileSync(join(d, "datos", "objetos.jsonl"), `${readFileSync(join(d, "datos", "objetos.jsonl"), "utf8")}{torn`);
  const antes = fotoFechas(d);
  const e = run(d, "--ensayo");
  assert.equal(e.status, 1, e.stdout + e.stderr);
  assert.match(e.stdout, /would change mundo\.json/);
  assert.match(e.stdout, /not migrated entorno\/pesca\.json: .*pesca@9.*left as it was/);
  assert.match(e.stdout, /not migrated datos\/objetos: 1 broken line/);
  assert.equal(fotoFechas(d), antes);
  run(d, join(base, "new"));
  for (const f of ["entorno/pesca.json", "datos/objetos.jsonl"]) assert.equal(readFileSync(join(base, "new", f), "utf8"), readFileSync(join(d, f), "utf8"));
});

test("A07-M4 5: the house templates do not change", async () => {
  const mundos = readdirSync("plantillas").map((n) => join("plantillas", n)).filter((d) => statSync(d).isDirectory() && ["entorno", "aventura", "datos"].some((p) => existsSync(join(d, p))));
  assert.ok(mundos.length >= 4);
  for (const d of mundos) {
    const copia = join(nueva(), "copy");
    assert.deepEqual(await migrar(d, copia), { cambios: [], desconocido: [] }, d);
    assert.equal(foto(copia), foto(d), d);
  }
});
