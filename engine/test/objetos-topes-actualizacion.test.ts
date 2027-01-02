// A newer engine with a lower limit never deletes what a world already holds (feature `objetos`).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { serverPart } from "../packages/feature/src/index.ts";
import type { ServerApi, ServerPart } from "../packages/feature/src/index.ts";
import { FileStorage } from "../packages/server/src/datos.ts";
import { startServer } from "../packages/server/src/server.ts";
import { objetos } from "../features/objetos/feature.ts";
import { carpeta } from "./util/tmp.ts";

const thing = (extra: Record<string, unknown> = {}) => ({ modelo: "a".repeat(64), x: 1, y: 0, z: 2, nombre: "Torre", ...extra });
const files = (dir: string) => readdirSync(dir).filter((n) => n.startsWith("objetos.")).sort().map((n) => [n, readFileSync(join(dir, n), "utf8")]);

async function seed(entries: [string, Record<string, unknown>][]) {
  const dir = carpeta("topes-"), db = new FileStorage(dir);
  db.load("objetos");
  for (const [key, value] of entries) db.record("objetos", 8, { op: "s", key, value });
  await db.flush();
  return dir;
}
async function run(dir: string, use: (api: ServerApi, log: string[], db: FileStorage) => void | Promise<void> = () => {}) {
  let api!: ServerApi;
  const log: string[] = [], part: ServerPart = serverPart(objetos, (a) => { api = a; });
  const srv = await startServer({ port: 0, host: "127.0.0.1", datos: dir, features: [part], log: (l) => { log.push(l); } });
  try { await use(api, log, new FileStorage(dir)); } finally { await srv.close(); }
}
/** Fold the journal into a snapshot, as a long-running world does. */
async function compact(dir: string) { const db = new FileStorage(dir); db.load("objetos"); db.purgar("objetos"); await db.flush(); }
const saved = (dir: string) => new Map(new FileStorage(dir).load("objetos")!.state.map(([k, e]) => [k, e.value]));

test("1+2: over-limit numbers load clipped, same count, warning with object, field and both values", async () => {
  const dir = await seed([["o1", thing({ y: 900 })], ["o2", thing({ sx: 80, x: -3000 })], ["o3", thing()]]);
  const before = files(dir);
  await run(dir, (api, log) => {
    assert.equal(api.state.keys().length, 3);
    assert.equal(api.state.get("o1")?.y, 500);
    assert.equal(api.state.get("o2")?.sx, 50);
    assert.equal(api.state.get("o2")?.x, -2000);
    for (const re of [/'o1' «Torre»: y = 900 .* 500/, /'o2' «Torre»: sx = 80 .* 50/, /'o2' «Torre»: x = -3000 .* -2000/]) assert.ok(log.some((l) => re.test(l)), String(re));
  });
  assert.deepEqual(files(dir), before, "loading alone rewrites nothing");
});

test("3: what cannot be understood is hidden and survives save, compaction and restarts", async () => {
  const bad = thing({ tipo: "holograma" }), broken = thing({ modelo: 7 });
  const dir = await seed([["o1", bad], ["o2", broken], ["o3", thing()]]);
  await run(dir, (api, log) => {
    assert.deepEqual(api.state.keys(), ["o3"]);
    assert.ok(log.some((l) => /'o1' «Torre» no se entiende .*tipo/.test(l)));
    api.state.set("o3", { ...api.state.get("o3")!, x: 5 });
  });
  await compact(dir);
  await run(dir, (api) => { assert.deepEqual(api.state.keys(), ["o3"]); });
  const s = saved(dir);
  assert.deepEqual(s.get("o1"), bad);
  assert.deepEqual(s.get("o2"), broken);
  assert.equal(s.get("o3")?.x, 5);
});

test("4: live writes still refuse what is over the limit", async () => {
  const dir = await seed([["o1", thing()]]);
  await run(dir, (api) => {
    assert.equal(api.state.set("o1", { ...api.state.get("o1")!, y: 900 }), false);
    assert.equal(api.state.get("o1")?.y, 0);
  });
});

test("5: a normal world warns about nothing and keeps every byte", async () => {
  const dir = await seed([["o1", thing()], ["o2", thing({ y: 500, sx: 50 })]]);
  const before = files(dir);
  await run(dir, (_api, log) => { assert.ok(!log.some((l) => /pasa el tope|no se entiende|no cumplen/.test(l)), log.join("\n")); });
  assert.deepEqual(files(dir), before);
});
