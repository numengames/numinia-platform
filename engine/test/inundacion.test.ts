// A03-M8: a connection that floods the server is cut, a person at full use never is, and AI voice respects the buffer cap.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Instance, TRAMAS_CONEXION_RAFAGA, TRAMAS_CONEXION_S, SNAPSHOT_BUFFER_MAX } from "../packages/instance/src/index.ts";
import { CIERRE_INUNDACION, PANTALLA_BYTES_S, PANTALLA_FRAGMENTO, VOZ_TRAMAS_S, VOZIA_CLIP_MAX, VOZIA_PIEZA_MAX, VOZIA_INICIO, VOZIA_FIN, codificarVozIALinea, codificarVozIAPieza, encodeIdentityRequest, leerVozIA, type Transport } from "../packages/net/src/index.ts";
import { startServer } from "../packages/server/src/server.ts";

type Falso = Transport & { dice(b: Uint8Array): void; recibido: Uint8Array[]; atasco: number };
const falso = (): Falso => { let f: (b: Uint8Array) => void = () => {}; const t = { recibido: [] as Uint8Array[], atasco: 0, send: (b: Uint8Array) => { t.recibido.push(b); }, onMessage: (g: (b: Uint8Array) => void) => { f = g; }, dice: (b: Uint8Array) => f(b), buffered: (): number => t.atasco }; return t as unknown as Falso; };
const mundo = () => { const reloj = { ms: 0 }, cortadas: number[] = []; const inst = new Instance({ seed: 1, capacity: 8, k: 4, snapshotEvery: 2, reloj: () => reloj.ms, inunda: (e) => cortadas.push(e) }); return { inst, reloj, cortadas }; };
const PING = new Uint8Array([3, 0, 0, 0, 1]);

test("10,000 frames a second: cut in under 5 s, and the others are not touched", () => {
  const { inst, reloj, cortadas } = mundo(), mala = falso(), buena = falso();
  const e = inst.connect(mala); inst.connect(buena);
  while (!cortadas.length && reloj.ms < 10_000) { reloj.ms += 10; for (let i = 0; i < 100; i++) mala.dice(PING); buena.dice(PING); }
  assert.deepEqual(cortadas, [e]);
  assert.ok(reloj.ms < 5000, `cut at ${reloj.ms} ms`);
  const antes = mala.recibido.length;
  mala.dice(PING); assert.equal(mala.recibido.length, antes, "nothing more is read from it");
});

test("a person at full use, with twice the margin and after a stall, is never cut", () => {
  // the most a page sends a second: inputs, voice, screen pieces (the server takes 400), ping + heartbeat, features
  const maximo = 20 + VOZ_TRAMAS_S + Math.max(400, PANTALLA_BYTES_S / PANTALLA_FRAGMENTO) + 4 + 30;
  const clip = Math.ceil(VOZIA_CLIP_MAX / VOZIA_PIEZA_MAX);
  assert.ok(TRAMAS_CONEXION_S >= 2 * maximo, `refill ${TRAMAS_CONEXION_S} vs ${maximo}`);
  assert.ok(TRAMAS_CONEXION_RAFAGA >= 2 * (15 * maximo + clip), "15 s of backlog (the silence limit) and a clip, twice");
  const { inst, reloj, cortadas } = mundo(), t = falso();
  inst.connect(t);
  const segundo = (n: number) => { for (let i = 0; i < 100; i++) { reloj.ms += 10; for (let k = 0; k < n / 100; k++) t.dice(PING); } };
  for (let s = 0; s < 60; s++) segundo(2 * maximo);
  reloj.ms += 15_000; for (let i = 0; i < 2 * (15 * maximo + clip); i++) t.dice(PING);
  for (let s = 0; s < 30; s++) segundo(maximo);
  assert.deepEqual(cortadas, []);
});

test("over a real socket the flood is closed with its own code and reason; text frames count too", async () => {
  const srv = await startServer({ idioma: "es", port: 0, host: "127.0.0.1", log: () => {} });
  try {
    for (const trama of [PING, "x"] as const) {
      const ws = new WebSocket(`ws://127.0.0.1:${srv.port}`);
      await new Promise((r) => { ws.onopen = r; });
      const cierre = new Promise<{ code: number; reason: string; ms: number }>((r) => { const t0 = Date.now(); ws.onclose = (ev) => r({ code: ev.code, reason: ev.reason, ms: Date.now() - t0 }); });
      const grifo = setInterval(() => { if (ws.readyState === 1) for (let i = 0; i < 100; i++) ws.send(trama); }, 10);
      const c = await Promise.race([cierre, new Promise<null>((r) => setTimeout(() => r(null), 8000).unref())]);
      clearInterval(grifo); ws.close();
      assert.ok(c, "never closed");
      assert.equal(c.code, CIERRE_INUNDACION);
      assert.match(c.reason, /demasiadas tramas/);
      assert.ok(c.ms < 5000, `closed at ${c.ms} ms`);
    }
  } finally { await srv.close(); }
});

test("voice to and from an AI is not queued over the buffer cap", () => {
  const inst = new Instance({ seed: 1, capacity: 8, k: 4, snapshotEvery: 2, identitySign: () => "x".repeat(32) });
  const p = falso(), ia = falso();
  const persona = inst.connect(p), bot = inst.connect(ia);
  p.dice(encodeIdentityRequest("")); ia.dice(encodeIdentityRequest(""));
  inst.who(bot)!.ia = true;
  (inst as unknown as { voz: { dentroDeIA: () => boolean } }).voz.dentroDeIA = () => true;
  const voz = (t: Falso) => t.recibido.filter((b) => leerVozIA(b));
  const trozo = (f: number) => codificarVozIAPieza(f, bot, new Uint8Array(VOZIA_PIEZA_MAX))!;
  ia.atasco = SNAPSHOT_BUFFER_MAX + 1;
  p.dice(trozo(VOZIA_INICIO)); p.dice(trozo(VOZIA_FIN));
  assert.equal(voz(ia).length, 0, "a stuck AI gets nothing of the clip");
  assert.equal(voz(p).length, 1, "the person is told it failed");
  ia.atasco = 0; p.dice(trozo(VOZIA_INICIO));
  ia.atasco = SNAPSHOT_BUFFER_MAX + 1; p.dice(trozo(0));
  assert.equal(voz(ia).length, 2, "a clip that started keeps going while less than a whole clip waits");
  ia.atasco = SNAPSHOT_BUFFER_MAX + VOZIA_CLIP_MAX + 1; p.dice(trozo(VOZIA_FIN));
  assert.equal(voz(ia).length, 2);
  p.atasco = SNAPSHOT_BUFFER_MAX + 1; const n = voz(p).length;
  ia.dice(codificarVozIALinea(0, persona, "hola")!);
  assert.equal(voz(p).length, n, "nor does the AI's line reach a stuck person");
});

test("the budget is published in limits.json and in the ficha, checked by this test", () => {
  const lim = JSON.parse(readFileSync("limits.json", "utf8")).limits;
  for (const [key, v] of [["connection_frames_per_s", TRAMAS_CONEXION_S], ["connection_frames_burst", TRAMAS_CONEXION_RAFAGA]] as const) {
    const e = lim.find((x: { key: string }) => x.key === key);
    assert.equal(e?.value, v); assert.equal(e.state, "config"); assert.equal(e.test, "test/inundacion.test.ts");
    assert.ok(readFileSync("docs/FICHA-TECNICA.md", "utf8").includes(key), key);
  }
});
