// Each public format given something of another version: what the engine does (docs/COMPATIBILIDAD.md).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { defineFeature, serverPart } from "../packages/feature/src/index.ts";
import { ESQUEMA_DATOS, FileStorage } from "../packages/server/src/datos.ts";
import { carpetaMundo, escribirManifiesto, ESQUEMA_MUNDO, manifiestoFuturo } from "../packages/server/src/mundo-carpeta.ts";
import { startServer } from "../packages/server/src/server.ts";
import { HUELLA_REFERENCIA, REFERENCE, referenceRecording, replayFingerprint } from "../packages/sim/src/index.ts";
import { replayFile, toFile } from "../packages/cli/src/replay.ts";
import { hex } from "../packages/core/src/index.ts";
// @ts-expect-error untyped tool
import { ESQUEMA_LIMITES, LIMITS_JSON, topeBr } from "../tools/tamano.mjs";
import { carpeta } from "./util/tmp.ts";

const tmp = () => carpeta("versiones-");
const all = (dir: string) => readdirSync(dir, { recursive: true, encoding: "utf8" }).sort()
  .map((n) => { try { return [n, readFileSync(join(dir, n), "utf8")]; } catch { return [n, null]; } });
const piece = serverPart(defineFeature({
  id: "semillas", version: 2, describe: "Version test.",
  store: { describe: "Progress.", personas: false },
}), () => {});

const futureData: [string, string, string][] = [
  ["a later schema", "semillas.json", JSON.stringify({ schema: "numinia-engine/datos@2", version: 2, state: [], store: [["pasos", 3]] })],
  ["a later piece version in the snapshot", "semillas.json", JSON.stringify({ schema: ESQUEMA_DATOS, version: 3, state: [], store: [["pasos", 3]] })],
  ["a later piece version in the journal", "semillas.jsonl", JSON.stringify({ v: 3, op: "k", key: "pasos", value: 3 }) + "\n"],
];
for (const [what, file, text] of futureData) test(`data of a later version (${what}) is refused and left as it was`, async () => {
  const dir = tmp();
  writeFileSync(join(dir, file), text);
  const before = all(dir);
  await assert.rejects(async () => {
    const srv = await startServer({ port: 0, host: "127.0.0.1", datos: dir, features: [piece], log: () => {} });
    await srv.close();
  }, /datos\/semillas: datos de otra versión .*actualiza el motor/);
  assert.deepEqual(all(dir), before);
});

test("today's data, with or without a schema, is still read", () => {
  for (const schema of [ESQUEMA_DATOS, undefined]) {
    const dir = tmp();
    writeFileSync(join(dir, "semillas.json"), JSON.stringify({ schema, version: 2, state: [], store: [["pasos", 3]] }));
    const db = new FileStorage(dir);
    assert.equal(db.preparar([piece]).ok, true);
    assert.deepEqual(db.load("semillas")?.store, [["pasos", 3]]);
  }
});

test("a mundo.json of a later version is refused before anything is seeded or written", () => {
  for (const key of ["esquema", "schema"]) {
    const dir = tmp(), c = carpetaMundo(dir);
    mkdirSync(c.datos, { recursive: true });
    writeFileSync(c.manifiesto, JSON.stringify({ [key]: "numinia-engine/mundo@3", extra: 1 }));
    const before = all(dir);
    assert.match(manifiestoFuturo(c)!, /mundo@3 .*actualiza el motor/);
    assert.throws(() => escribirManifiesto(c, { version: "0.0.0" } as never), /mundo@3/);
    const run = spawnSync(process.execPath, ["packages/server/src/main.ts"], {
      encoding: "utf8", timeout: 15_000, env: { PATH: process.env.PATH, MOTOR_MUNDO: dir, PORT: "0", HOST: "127.0.0.1" },
    });
    assert.equal(run.status, 1, run.stdout + run.stderr);
    assert.match(run.stderr, /\[mundo\] no arranco: .*mundo@3/);
    assert.deepEqual(all(dir), before);
  }
});

test("a manifest of today, of yesterday, unreadable or unknown does not stop a world", () => {
  const c = carpetaMundo(tmp());
  assert.equal(manifiestoFuturo(c), null);
  for (const text of [JSON.stringify({ esquema: ESQUEMA_MUNDO }), JSON.stringify({ schema: "numinia-engine/mundo@1" }), "{", "null", "{}", JSON.stringify({ esquema: "other@9" })]) {
    writeFileSync(c.manifiesto, text);
    assert.equal(manifiestoFuturo(c), null, text);
  }
});

test("a recording of another simulation does not pass the replay", () => {
  assert.equal(hex(replayFingerprint(referenceRecording(REFERENCE.seed, REFERENCE.ticks, REFERENCE.n))), HUELLA_REFERENCIA,
    "the simulation changed: update HUELLA_REFERENCIA, test/engine.test.ts and the documents");
  const file = toFile(referenceRecording(REFERENCE.seed, 20, REFERENCE.n), false);
  assert.equal(replayFile(file).ok, true);
  assert.equal(replayFile({ ...file, fingerprint: "00000000" }).ok, false);
});

test("a limits.json of another version is refused, saying what to do", () => {
  assert.equal(JSON.parse(readFileSync(LIMITS_JSON, "utf8")).schema, ESQUEMA_LIMITES);
  const other = join(tmp(), "limits.json");
  writeFileSync(other, readFileSync(LIMITS_JSON, "utf8").replace(ESQUEMA_LIMITES, "numinia-engine/limits@2"));
  assert.throws(() => topeBr(other), /limits@2.*update the tool/);
});
