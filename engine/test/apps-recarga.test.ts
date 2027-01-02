// Hot reload of app.json alone (docs/extender/apps.md): synthetic app in a temporary folder, runner only (no server, no network).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { leerApps } from "../packages/server/src/apps.ts";
import { crearEjecutorApps } from "../packages/server/src/apps-ejecutar.ts";
import { sleep } from "./util/base.ts";
import { carpeta } from "./util/tmp.ts";

const wait = async (f: () => boolean, ms = 8000) => { const t0 = performance.now(); while (!f() && performance.now() - t0 < ms) await sleep(25); return f(); };

test("an edit of app.json alone on disk is applied; invalid or equivalent text keeps the running script", async () => {
  const dir = carpeta("apps-reload-"), app = join(dir, "lamp"), json = join(app, "app.json");
  const manifest = { schema: "numinia-engine/app@1", id: "lamp", nombre: "lamp", version: "1.0.0", licencia: "AGPL-3.0-only", activos: [], main: "main.ts", ficha: { hablado: "lamp", describe: "synthetic lamp" } };
  mkdirSync(app);
  writeFileSync(json, JSON.stringify(manifest));
  writeFileSync(join(app, "main.ts"), `declare const app: any;\napp.on("ping", () => "pong");`);
  const log: string[] = [];
  const runner = crearEjecutorApps({ apps: leerApps(dir).apps, log: (l) => log.push(l) });
  const version = () => runner.estadoDe("lamp")!.version;
  try {
    await runner.arrancar();
    assert.equal(version(), 1);
    assert.equal(runner.actua("lamp"), false);

    writeFileSync(json, JSON.stringify({ ...manifest, cable: { oye: [], hace: ["muestra"] } }));
    assert.ok(await wait(() => runner.actua("lamp") && version() === 2), log.join("\n"));

    writeFileSync(json, JSON.stringify({ ...manifest, cable: { oye: [], hace: ["muestra"] } }, null, 2));
    await sleep(800);
    assert.equal(version(), 2, "same manifest, different layout: no restart");

    writeFileSync(json, JSON.stringify({ ...manifest, unknownKey: true }));
    assert.ok(await wait(() => log.some((l) => l.includes("unknownKey"))), log.join("\n"));
    assert.equal(version(), 2);
    assert.equal(runner.actua("lamp"), true, "the last valid manifest stays");
    const r = await runner.lanzar("lamp", "ping");
    assert.ok(r.ok && r.valor === "pong", JSON.stringify(r));
  } finally { runner.parar(); }
});
