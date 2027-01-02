import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:http";
import { once } from "node:events";
import { configPortero, caraDormida, faltaEnMotor } from "../packages/server/src/portero-config.ts";

const mundo = { id: "uno", puerto: 45678, carpeta: "/worlds/one" };
const config = { medidas: 45677, archivo: "/worlds/times.json", maximo: 3, mundos: [mundo] };
test("require an explicit cap and unique worlds, folders and listeners", () => {
  const c = configPortero(config, "2");
  assert.ok(c.ok); assert.equal(c.value.maximo, 2);
  for (const v of ["", "-1", "1.5", "0", "NaN"]) assert.equal(configPortero(config, v).ok, false);
  for (const v of [null, {}, { ...config, maximo: undefined }, { ...config, mundos: [] }, { ...config, medidas: mundo.puerto }]) assert.equal(configPortero(v).ok, false);
  for (const patch of [{id: "uno"}, {puerto: 45678}, {carpeta: mundo.carpeta+"/"}, {carpeta: "./local"}, {id: ".."}, {entorno: [34]}]) {
    assert.equal(configPortero({ ...config, mundos: [mundo, { id: "dos", puerto: 45679, carpeta: "/worlds/two", ...patch }] }).ok, false);
  }
});
test("a world may name its own engine by absolute path; the others keep none", () => {
  const c = configPortero({ ...config, mundos: [{ ...mundo, motor: "/engines/next" }, { id: "dos", puerto: 45679, carpeta: "/worlds/two" }] });
  assert.ok(c.ok);
  assert.equal(c.value.mundos[0].motor, "/engines/next");
  assert.equal(c.value.mundos[1].motor, undefined);
  for (const motor of ["", "engines/next", "./next", 7, null, "/engines/\0next"]) {
    const r = configPortero({ ...config, mundos: [{ ...mundo, motor }] });
    assert.ok(!r.ok); assert.equal(r.issues[0].path, "mundos[0].motor"); assert.match(r.issues[0].message, /absolute path/);
  }
});
test("an engine folder that cannot run a world is refused by the name of what it lacks", t => {
  const base = mkdtempSync(join(tmpdir(), "engine-folder-"));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  assert.match(faltaEnMotor(join(base, "absent"))!, /not found/);
  const pon = (d: string, f: string) => { mkdirSync(join(base, d), { recursive: true }); if (f) writeFileSync(join(base, d, f), ""); };
  assert.match(faltaEnMotor(base)!, /main\.ts/);
  pon("packages/server/src", "main.ts"); assert.match(faltaEnMotor(base)!, /dormir\.ts/);
  pon("packages/server/src", "dormir.ts"); assert.match(faltaEnMotor(base)!, /npm ci/);
  pon("node_modules", ""); assert.match(faltaEnMotor(base)!, /npm run build/);
  pon("dist/plaza", "index.html"); assert.equal(faltaEnMotor(base), null);
});
test("a cold card and its local image are available without starting the simulation", async t => {
  const base = mkdtempSync(join(tmpdir(), "cold-card-"));
  const portada = "0".repeat(64) + ".png";
  mkdirSync(join(base, "aventura")); mkdirSync(join(base, "datos/activos"), { recursive: true });
  writeFileSync(join(base, "aventura/ficha.json"), JSON.stringify({ formato: "ficha@1", nombre: "A & B", portada }));
  writeFileSync(join(base, "datos/activos", portada), "cover");
  const servir = caraDormida(base);
  const s = createServer((req, res) => { if (!servir(req, res)) res.writeHead(404).end(); });
  t.after(() => { s.close(); rmSync(base, { recursive: true, force: true }); });
  s.listen(0, "127.0.0.1"); await once(s, "listening");
  const origin = `http://127.0.0.1:${(s.address() as {port: number}).port}`;
  const page = await (await fetch(origin, { headers: { "user-agent": "numinia-worlds-room" } })).text();
  assert.ok(page.includes(`content="${origin}/a/${portada}"`));
  assert.match(page, /A &amp; B/);
  assert.equal(await (await fetch(`${origin}/a/${portada}`)).text(), "cover");
  assert.equal((await fetch(`${origin}/status`)).status, 404);
});
