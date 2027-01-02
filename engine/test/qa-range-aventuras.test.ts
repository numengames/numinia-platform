// The adventures the engine is tried with can be finished: the scripted player completes every one of the QA Range, and the climb
// it skips by teleporting (the auditorium's terraces) is walked with the real simulation.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { construirMalla } from "../packages/server/src/colision-mundo.ts";
import { createSim, spawnAvatar, step, setMesh, setSolids, setBody, getBody, solidsFrom, INPUT_STRIDE } from "../packages/sim/src/index.ts";
import { fx } from "../packages/core/src/index.ts";
import { probarMundo } from "../tools/probar-aventura.ts";

const PLANTILLA = join(resolve(import.meta.dirname, ".."), "plantillas/qa-range");

test("QA Range: every adventure can be taken and completed", { timeout: 180_000 }, async () => {
  const i = await probarMundo("qa-range", { topeMs: 150_000 });
  assert.ok(i.misiones.length >= 14);
  assert.deepEqual(i.misiones.filter((m) => m.veredicto !== "completada").map((m) => `${m.mision}: ${m.porque}`), []);
});

test("QA Range: a person walks from the theatre floor up to the west top walkway of «el-lucero-azul»", async () => {
  const vivos = new Map<string, Record<string, unknown>>();
  for (const l of readFileSync(join(PLANTILLA, "datos/objetos.jsonl"), "utf8").split("\n").filter(Boolean)) {
    const e = JSON.parse(l) as { op: string; key: string; value?: Record<string, unknown> };
    if (e.op === "s" && e.value) vivos.set(e.key, e.value); else if (e.op === "d") vivos.delete(e.key);
  }
  const malla = await construirMalla((h, ext) => { try { return new Uint8Array(readFileSync(join(PLANTILLA, "datos/activos", `${h}.${ext}`))); } catch { return null; } })([...vivos]);
  assert.ok(malla);
  const s = createSim(2, 1), e = spawnAvatar(s, 0);
  setMesh(s, malla); setSolids(s, solidsFrom([...vivos]));
  setBody(s, e, { x: fx(124), y: 0, z: fx(3), vy: 0, air: 0, buf: 0 }); // z 3: the aisle between the terrace benches
  for (let t = 0; t < 400 && getBody(s, e).x > fx(108); t++) {
    const inp = new Int32Array(INPUT_STRIDE); inp[0] = e; inp[1] = -127;
    step(s, inp);
  }
  const b = getBody(s, e), x = b.x / 65536, y = b.y / 65536, z = b.z / 65536;
  assert.ok(Math.abs(y - 5.32) < 0.02 && Math.hypot(x - 107.2, z) < 3.5, `stopped at x ${x.toFixed(2)}, y ${y.toFixed(2)}, z ${z.toFixed(2)}`);
});
