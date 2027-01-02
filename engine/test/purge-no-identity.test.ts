// What was saved under a seat number (somebody without identity) is backed up and then deleted; nothing else changes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { purgar, sinIdentidad } from "../packages/cli/src/purge-no-identity.ts";
import { leerFoto, repetirDiario } from "../packages/server/src/datos.ts";
import type { Plegado } from "../packages/server/src/datos.ts";
import { carpeta } from "./util/tmp.ts";

const run = (...args: string[]) => spawnSync(process.execPath, ["packages/cli/src/purge-no-identity.ts", ...args], { encoding: "utf8", timeout: 120_000 });
const bytes = (d: string) => readdirSync(d, { recursive: true, encoding: "utf8" }).sort().map((n) => { const p = join(d, n); return `${n} ${statSync(p).isFile() ? readFileSync(p, "base64") : ""}`; }).join("\n");
const leer = (d: string, id: string): Plegado => {
  const m: Plegado = { version: 0, state: new Map(), store: new Map() };
  if (existsSync(join(d, "datos", `${id}.json`))) leerFoto(readFileSync(join(d, "datos", `${id}.json`), "utf8"), m);
  if (existsSync(join(d, "datos", `${id}.jsonl`))) repetirDiario(readFileSync(join(d, "datos", `${id}.jsonl`), "utf8"), m);
  return m;
};
const foto = (feature: string, version: number, store: [string, unknown][]) => JSON.stringify({ schema: "numinia-engine/datos@1", feature, version, savedAt: "2026-12-01T00:00:00.000Z", state: [], store });
const linea = (v: number, op: object) => `${JSON.stringify({ t: "2026-12-01T00:00:01.000Z", v, ...op })}\n`;
const GUEST = "abcdefgh2345", RARE = "e23456723456"; // RARE: a guest id that looks like a seat number, but longer than any seat

/** A made-up world with saves of people with and without identity, in snapshots and in journals. */
function mundo(): string {
  const d = join(carpeta("purge-"), "world"), datos = join(d, "datos");
  mkdirSync(datos, { recursive: true });
  writeFileSync(join(d, "mundo.json"), JSON.stringify({ esquema: "numinia-engine/mundo@2", motor: "1.0.0" }));
  writeFileSync(join(datos, "cerradura.json"), foto("cerradura", 1, [
    ["h:e5", "seal of a lock called e5"], ["k:e12:gold", true], [`k:${GUEST}:e5`, true], [`k:${RARE}:gold`, true], ["i:e5:e12", 2], [`i:e5:${GUEST}`, 1]]));
  writeFileSync(join(datos, "cerradura.jsonl"), linea(1, { op: "k", key: "k:e0:silver", value: true }) + linea(1, { op: "k", key: "k:ia-e5:silver", value: true }));
  writeFileSync(join(datos, "lectura.jsonl"), linea(1, { op: "k", key: "m:e5:e7", value: 3 }) + linea(1, { op: "k", key: "l:e5:e7", value: 1 }) + linea(1, { op: "k", key: `m:e5:${GUEST}`, value: 2 }));
  // here «e5» is the name of a thing, never a person
  writeFileSync(join(datos, "elementos.json"), foto("elementos", 1, [["siguiente", 6], ["a:e5", { autor: null, nombre: null, cuando: "x" }]]));
  writeFileSync(join(datos, "objetos.json"), foto("objetos", 1, [["e:e3", { dia: "2026-12-01", n: 4 }], ["a:e3", { autor: GUEST, nombre: "x", cuando: "x" }]]));
  return d;
}

test("only a seat number in the person's place counts as nobody's", () => {
  const p = ["k:<id>:*", "i:*:<id>", "m:<id>", "a:*"];
  for (const k of ["k:e12:gold", "i:lock:e0", "m:e7", "m:e7~2"]) assert.equal(sinIdentidad(p, k), true, k);
  for (const k of ["k:abc:e12", "i:e12:abc", "a:e7", `m:${RARE}`, "m:e007", "m:ia-e7", "m:p_e7", "z:e7", "siguiente"]) assert.equal(sinIdentidad(p, k), false, k);
  assert.equal(sinIdentidad(false, "m:e7"), false);
});

test("without --backup it says what it would delete and writes nothing", () => {
  const d = mundo(), antes = bytes(d), r = run(d);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /would delete 3 .*datos\/cerradura/);
  assert.match(r.stdout, /would delete 2 .*datos\/lectura/);
  assert.match(r.stdout, /would delete 1 .*datos\/objetos/);
  assert.match(r.stdout, /nothing written/);
  assert.equal(bytes(d), antes);
});

test("it copies datos/ first, deletes those entries from snapshot and journal, and keeps the rest", async () => {
  const d = mundo(), antes = bytes(join(d, "datos")), copia = join(carpeta("purge-copy-"), "copy");
  const elementos = readFileSync(join(d, "datos", "elementos.json"), "utf8");
  const r = await purgar(d, copia);
  assert.deepEqual(r.borrado.map((b) => [b.pieza, b.entradas]), [["cerradura", 3], ["lectura", 2], ["objetos", 1]]);
  assert.equal(bytes(join(copia, "datos")), antes, "the backup is byte for byte what there was");
  assert.equal(statSync(copia).mode & 0o077, 0, "only its owner reads the backup");
  assert.deepEqual([...leer(d, "cerradura").store], [["h:e5", "seal of a lock called e5"], [`k:${GUEST}:e5`, true], [`k:${RARE}:gold`, true], [`i:e5:${GUEST}`, 1], ["k:ia-e5:silver", true]]);
  assert.deepEqual([...leer(d, "lectura").store], [[`m:e5:${GUEST}`, 2]]);
  assert.deepEqual([...leer(d, "objetos").store.keys()], ["a:e3"]);
  assert.equal(leer(d, "cerradura").version, 1);
  for (const n of readdirSync(join(d, "datos"))) assert.doesNotMatch(readFileSync(join(d, "datos", n), "utf8"), /k:e12|k:e0|e5:e12|e5:e7|"e:e3"/, n);
  assert.equal(readFileSync(join(d, "datos", "elementos.json"), "utf8"), elementos, "a piece with nothing to delete keeps its bytes");
  const otra = join(carpeta("purge-copy-"), "copy");
  assert.deepEqual((await purgar(d, otra)).borrado, []);
  assert.equal(existsSync(otra), false, "nothing to delete: no backup folder");
});

test("it refuses before touching the world when the backup cannot be made", async () => {
  const d = mundo(), antes = bytes(d), ya = carpeta("purge-there-");
  await assert.rejects(purgar(d, ya), /already exists/);
  await assert.rejects(purgar(d, join(d, "copy")), /inside the world/);
  await assert.rejects(purgar(d, join(d, "mundo.json", "copy")));
  await assert.rejects(purgar(ya, null), /not a world folder/);
  writeFileSync(join(d, ".mundo-cambio.json"), "{}");
  await assert.rejects(purgar(d, null), /half-done change/);
  assert.equal(bytes(d).replace(/^\.mundo-cambio\.json .*\n/, ""), antes);
});

test("a save written while it works (a running server) stops it with nothing deleted", async () => {
  const d = mundo(), copia = join(carpeta("purge-copy-"), "copy");
  const nuevo = linea(1, { op: "k", key: `k:${GUEST}:new`, value: true });
  await assert.rejects(purgar(d, copia, () => writeFileSync(join(d, "datos", "cerradura.jsonl"), nuevo)), /server is running/);
  assert.equal(leer(d, "cerradura").store.has("k:e12:gold"), true);
  assert.equal(leer(d, "lectura").store.has("m:e5:e7"), true);
});

test("what it cannot read or does not own is left alone and named (exit 1)", () => {
  const d = mundo(), datos = join(d, "datos"), copia = join(carpeta("purge-copy-"), "copy");
  writeFileSync(join(datos, "lectura.json"), "{ broken");
  writeFileSync(join(datos, "otra.json"), foto("otra", 1, [["m:e5", 1]]));
  writeFileSync(join(datos, "canasta.json"), foto("canasta", 999, [["c:e5", 1]]));
  writeFileSync(join(datos, "pesca.json.roto-1"), "x");
  mkdirSync(join(d, "datos.antes-20261201T000000Z"));
  symlinkSync(join(datos, "otra.json"), join(datos, "dardos.json"));
  const r = run(d, "--backup", copia);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  for (const n of ["datos/lectura", "datos/otra", "datos/canasta", "datos/pesca.json.roto-1", "datos/dardos", "datos.antes-20261201T000000Z"]) assert.match(r.stdout, new RegExp(`left as it was ${n.replaceAll(".", "\\.")}:`));
  assert.equal(readFileSync(join(datos, "lectura.json"), "utf8"), "{ broken");
  assert.equal(leer(d, "canasta").store.has("c:e5"), true);
  assert.equal(leer(d, "cerradura").store.has("k:e12:gold"), false);
});

test("wrong arguments: usage and exit 2", () => {
  for (const args of [[], ["a", "b"], ["a", "--backup"], ["a", "--force"]]) assert.equal(run(...args).status, 2, args.join(" "));
});
