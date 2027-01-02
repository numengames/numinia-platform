// Runner lifecycle and GET /apps list (M20): synthetic apps in temporary folders, runner only (no server, no network).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { leerApps, listaDeApps } from "../packages/server/src/apps.ts";
import { crearEjecutorApps } from "../packages/server/src/apps-ejecutar.ts";
import { carpeta } from "./util/tmp.ts";

const SCRIPT = `declare const app: any;\napp.on("ping", () => "pong");`;
const manifest = (id: string) => ({ schema: "numinia-engine/app@1", id, nombre: id, version: "1.0.0", licencia: "AGPL-3.0-only", activos: [], main: "main.ts", ficha: { hablado: id, describe: "synthetic app" } });
const world = (...ids: string[]) => {
  const dir = carpeta("apps-stop-");
  for (const id of ids) {
    mkdirSync(join(dir, id));
    writeFileSync(join(dir, id, "app.json"), JSON.stringify(manifest(id)));
    writeFileSync(join(dir, id, "main.ts"), SCRIPT);
  }
  return dir;
};

test("a reload or an edit still in flight when the runner stops starts nothing and writes nothing", { timeout: 30_000 }, async () => {
  const dir = world("lamp");
  const runner = crearEjecutorApps({ apps: leerApps(dir).apps, vigilar: false });
  await runner.arrancar();
  const reload = runner.recargar("lamp"), edit = runner.escribir("lamp", `${SCRIPT}\n// edited`);
  runner.parar();
  assert.equal((await reload).ok, false);
  assert.equal((await edit).ok, false);
  assert.equal(runner.estadoDe("lamp")!.estado, "cerrada");
  assert.equal(runner.estadoDe("lamp")!.version, 1);
  assert.equal(readFileSync(join(dir, "lamp", "main.ts"), "utf8"), SCRIPT);
});

test("stopping while the scripts are still starting loads no further app", { timeout: 30_000 }, async () => {
  const runner = crearEjecutorApps({ apps: leerApps(world("a-lamp", "b-lamp")).apps, vigilar: false });
  const started = runner.arrancar();
  runner.parar();
  await started;
  assert.deepEqual(runner.estado().map((e) => [e.id, e.estado]), [["a-lamp", "cerrada"]]);
});

test("the list GET /apps builds shows the manifest in force after a reload, and the last valid one after a bad edit", { timeout: 30_000 }, async () => {
  const dir = world("lamp"), json = join(dir, "lamp", "app.json");
  const read = leerApps(dir), runner = crearEjecutorApps({ apps: read.apps, vigilar: false });
  const row = () => listaDeApps(read, runner.estado()).apps[0];
  try {
    await runner.arrancar();
    writeFileSync(json, JSON.stringify({ ...manifest("lamp"), version: "1.1.0", cable: { oye: [], hace: ["muestra"] } }));
    assert.equal((await runner.recargar("lamp")).ok, true);
    assert.equal(row().version, "1.1.0");
    assert.deepEqual(row().cable?.hace, ["muestra"]);
    writeFileSync(json, JSON.stringify({ ...manifest("lamp"), version: "2.0.0", unknownKey: true }));
    assert.equal((await runner.recargar("lamp")).ok, false);
    assert.equal(row().version, "1.1.0");
  } finally { runner.parar(); }
});
