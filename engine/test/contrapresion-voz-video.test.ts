// BP1 for voice and shared screens: a connection over the send-buffer cap is sent neither, comes back on its own (video at a key frame) and is counted.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Instance, SNAPSHOT_BUFFER_MAX } from "../packages/instance/src/index.ts";
import { Pantallas } from "../packages/instance/src/pantallas.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { Transport } from "../packages/net/src/index.ts";
import { loopbackPair, VOZ_TIPO, VOZ_MULAW, PANTALLA_VP8, PANTALLA_FRAGMENTO, PANTALLA_TRAMA_BAJADA, codificarPantallaTrama, leerPantallaTramaBajada } from "../packages/net/src/index.ts";
import { setBody } from "../packages/sim/src/index.ts";
import { fx } from "../packages/core/src/index.ts";
import { startServer } from "../packages/server/src/server.ts";

function voz(escenario: boolean) {
  const inst = new Instance({ seed: 1, capacity: 8, k: 8, snapshotEvery: 2, log: () => {}, escenario: () => escenario });
  const gente = Array.from({ length: 3 }, () => {
    const [s, c] = loopbackPair(); const buf = { pendiente: 0, bytes: 0 };
    (s as Transport & { buffered?: () => number }).buffered = () => buf.pendiente;
    const send = s.send.bind(s); s.send = (b, fiable) => { if (b[0] === VOZ_TIPO) buf.bytes += b.length; send(b, fiable); };
    inst.connect(s); const p = new ClientSession(c); const oido = { n: 0 }; p.onVoice = () => { oido.n++; };
    return { s, c, p, buf, oido };
  });
  const pump = (k = 2) => { for (let i = 0; i < k; i++) { for (const g of gente) g.s.flush(); inst.tick(); for (const g of gente) g.c.flush(); } };
  pump();
  gente.forEach((g, i) => setBody(inst.sim, g.p.entity, { x: fx(i * 2), y: 0, z: 0, vy: 0, air: 0, buf: 0 }));
  pump(4);
  const hablar = () => { assert.ok(gente[0].p.sendVoice(VOZ_MULAW, new Uint8Array(320).fill(0x55))); pump(); };
  return { inst, gente, hablar };
}

for (const escenario of [false, true]) {
  test(`voice (${escenario ? "stage" : "nearby"}): not a byte over the cap, the others get all, it comes back on its own, skips are counted`, () => {
    const { inst, gente: [, lenta, rapida], hablar } = voz(escenario);
    hablar();
    assert.deepEqual([lenta.oido.n, rapida.oido.n], [1, 1]);
    lenta.buf.pendiente = SNAPSHOT_BUFFER_MAX + 1; const antes = lenta.buf.bytes;
    for (let i = 0; i < 5; i++) hablar();
    assert.equal(lenta.buf.bytes, antes); assert.deepEqual([lenta.oido.n, rapida.oido.n], [1, 6]);
    assert.equal(inst.vozStats.omitidas, 5);
    lenta.buf.pendiente = SNAPSHOT_BUFFER_MAX; // at the cap is fine
    hablar();
    assert.deepEqual([lenta.oido.n, rapida.oido.n], [2, 7]); assert.equal(inst.vozStats.omitidas, 5);
  });
}

test("screen: a stalled viewer gets no piece, restarts only at the start of a key frame, asks for none, and its skips are counted", () => {
  const atascados = new Set<number>(); const recibido = new Map<number, string[]>([[2, []], [3, []]]); let subidos = 0;
  const p = new Pantallas({
    pantallas: () => [{ key: "v", x: 0, z: 0 }], posicion: () => ({ x: 0, z: 0 }), entidades: () => [1, 2, 3],
    puedeEmitir: () => true, puedeParar: () => false, puedeVer: () => true, atascado: (e) => atascados.has(e),
    enviar: (e, b) => { if (b[1] !== PANTALLA_TRAMA_BAJADA) return; const t = leerPantallaTramaBajada(b)!; recibido.get(e)!.push(`${t.seq}.${t.idx}`); subidos += b.length; },
  });
  p.empezar(1, { codec: PANTALLA_VP8, ancho: 640, alto: 360, key: "v" }, 0);
  const pieza = (seq: number, idx: number, clave: boolean, tick: number) => p.recibir(1, codificarPantallaTrama({ seq, idx, n: 2, clave, ts: 0, datos: new Uint8Array(idx ? 10 : PANTALLA_FRAGMENTO) })!, tick);
  const cuadro = (seq: number, clave: boolean) => { pieza(seq, 0, clave, seq); pieza(seq, 1, clave, seq); };
  cuadro(0, true);
  const pedidas = p.stats.clavesPedidas;
  pieza(1, 0, false, 1); atascados.add(2); pieza(1, 1, false, 1); // stalls in the middle of a frame
  const bytes = subidos, suyo = recibido.get(2)!.length;
  cuadro(2, true); cuadro(3, false);
  assert.equal(recibido.get(2)!.length, suyo, "nothing while stalled, key frames included");
  assert.ok(subidos > bytes);
  pieza(4, 0, true, 4); atascados.delete(2); pieza(4, 1, true, 4); // drains in the middle of a key frame: not from here
  cuadro(5, false);
  assert.equal(recibido.get(2)!.length, suyo);
  cuadro(6, true); cuadro(7, false);
  assert.deepEqual(recibido.get(2), ["0.0", "0.1", "1.0", "6.0", "6.1", "7.0", "7.1"]);
  assert.equal(recibido.get(3)!.length, 16, "the other viewer got every piece of the 8 frames");
  assert.equal(p.stats.omitidas, 16 - 7);
  assert.equal(p.stats.clavesPedidas, pedidas);
});

test("/metrics shows voice and screen skips apart, and the server's instance hands them over", async () => {
  const srv = await startServer({ port: 0, host: "127.0.0.1", log: () => {}, statsMs: 60_000, motor: { build: "dev", commit: "0".repeat(40), imagen: "" } });
  try {
    srv.inst.vozStats.omitidas = 3; srv.inst.pantallasVivas.stats.omitidas = 4;
    const m = srv.metrics();
    assert.deepEqual([m.vozOmitidas, m.pantallaOmitidas], [3, 4]);
    const prom = await (await fetch(`http://127.0.0.1:${srv.port}/metrics.prom`)).text();
    assert.match(prom, /numinia_voice_frames_skipped_total 3\n/);
    assert.match(prom, /numinia_screen_frames_skipped_total 4\n/);
  } finally { await srv.close(); }
});
