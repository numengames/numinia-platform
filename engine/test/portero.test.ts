import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, realpathSync, rmSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { get } from "node:http";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { WebSocket } from "ws";
import { iniciarPortero } from "../packages/server/src/portero.ts";
import { lanzamiento } from "../packages/server/src/portero-proceso.ts";
import { presentado } from "./presentarse.ts";

const raiz = fileURLToPath(new URL("../", import.meta.url));

/** A stand-in engine: speaks the child messages and answers with where it runs from and the page folder it was given. */
const MOTOR_FALSO = `import { createServer } from "node:http";
const s = createServer((q, r) => { r.setHeader("content-type", "application/json"); r.end(JSON.stringify({ ok: true, propio: true, cwd: process.cwd(), www: process.env.WWW_DIR })); });
s.listen(0, "127.0.0.1", () => process.send({ tipo: "ocupacion", ocupados: 0, puerto: s.address().port }));
process.on("message", (m) => { if (m.tipo === "dormir") process.exit(0); });
process.on("disconnect", () => process.exit(0));
`;

test("a world with its own engine runs that code, folder and page; its neighbour keeps the gate's engine", { timeout: 30000 }, async t => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "world-engines-")));
  const motor = join(dir, "engine"), www = join(dir, "www");
  for (const d of ["a", "b", "www", "engine/packages/server/src"]) mkdirSync(join(dir, d), { recursive: true });
  writeFileSync(join(www, "index.html"), "<html><title>x</title><body>gate page</body></html>");
  writeFileSync(join(motor, "package.json"), '{"type":"module"}');
  writeFileSync(join(motor, "packages/server/src/main.ts"), MOTOR_FALSO);
  const mundos = [{ id: "a", carpeta: join(dir, "a"), puerto: 0, motor }, { id: "b", carpeta: join(dir, "b"), puerto: 0 }];
  assert.deepEqual(lanzamiento(mundos[0], www), { programa: join(motor, "packages/server/src/main.ts"), cwd: motor, www: join(motor, "dist/plaza") });
  assert.deepEqual(lanzamiento(mundos[1], www), { programa: join(raiz, "packages/server/src/main.ts"), cwd: raiz, www });
  const gate = await iniciarPortero({ mundos, medidas: 0, maximo: 2, archivo: join(dir, "counts.json") }, www);
  t.after(async () => { await gate.cerrar(); rmSync(dir, { recursive: true, force: true }); });
  const despierto = async (p: number) => {
    const until = performance.now() + 20000;
    // a plain GET is a navigation; fetch() adds sec-fetch-mode: cors, which never wakes a world
    await new Promise<void>((ok, no) => get({ port: p, path: "/", headers: { accept: "text/html" } }, r => { r.resume(); r.on("end", ok); }).on("error", no));
    while (performance.now() < until) {
      const s = await fetch(`http://127.0.0.1:${p}/status`).then(r => r.json()).catch(() => null);
      if (s && !s.dormido) return s;
      await new Promise(r => setTimeout(r, 100));
    }
    throw new Error("the world did not wake");
  };
  const a = await despierto(gate.puertos[0]);
  assert.deepEqual([a.propio, a.cwd, a.www], [true, motor, join(motor, "dist/plaza")]);
  const b = await despierto(gate.puertos[1]);
  assert.equal(b.propio, undefined);
  assert.match(await fetch(`http://127.0.0.1:${gate.puertos[1]}/`).then(r => r.text()), /gate page/);
});

// Port zero is only used by this in-process harness. The operator's registry requires distinct stable ports.
test("one live world occupies the last slot; after sleep the other can wake on the same door", { timeout: 30000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), "world-doors-"));
  const mundos = ["a", "b"].map(id => ({ id, carpeta: join(dir, id), puerto: 0 }));
  for (const m of mundos) mkdirSync(m.carpeta);
  writeFileSync(join(dir, "index.html"), "<html><title>demo</title></html>");
  const prev = process.env.MOTOR_VACIO_MIN;
  process.env.MOTOR_VACIO_MIN = "0.03";
  t.after(() => { if (prev === undefined) delete process.env.MOTOR_VACIO_MIN; else process.env.MOTOR_VACIO_MIN = prev; });
  const gate = await iniciarPortero({ mundos, medidas: 0, maximo: 1, archivo: join(dir, "counts.json") }, dir);
  t.after(async () => { await gate.cerrar(); rmSync(dir, { recursive: true, force: true }); });
  const [a, b] = gate.puertos;
  const status = async (p: number) => (await fetch(`http://127.0.0.1:${p}/status`)).json();
  assert.equal((await status(a)).dormido, true);
  const socket = presentado(new WebSocket(`ws://127.0.0.1:${a}/`));
  await once(socket, "open"); await new Promise((r) => setTimeout(r, 200));
  assert.equal((await status(a)).conectados, 1);
  const other = new WebSocket(`ws://127.0.0.1:${b}/`);
  const code = await new Promise<number>((resolve, reject) => {
    other.on("unexpected-response", (_, res) => { res.resume(); resolve(res.statusCode!); });
    other.on("open", () => { other.close(); reject(new Error("over capacity")); });
    other.on("error", reject);
  });
  assert.equal(code, 503);
  assert.equal((await status(a)).conectados, 1);
  const closed = once(socket, "close"); socket.close(); await closed;
  const until = performance.now() + 10000;
  while (performance.now() < until) {
    await new Promise(r => setTimeout(r, 100));
    const state = await status(a).catch(() => null);
    if (state?.dormido) break;
  }
  assert.equal((await status(a)).dormido, true);
  const next = presentado(new WebSocket(`ws://127.0.0.1:${b}/`));
  await once(next, "open"); await new Promise((r) => setTimeout(r, 200));
  assert.equal((await status(b)).conectados, 1);
  next.close();
  const measures = await fetch(`http://127.0.0.1:${gate.medidas}/resumen`);
  assert.equal(measures.status, 200); assert.ok(await measures.json());
});
