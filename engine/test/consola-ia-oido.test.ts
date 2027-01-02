// consola-ia story 2: the buffer behind «Listen» (apps/plaza/consola-ia-oido.ts). Pure: frames go in with the time the caller says, no DOM, no audio.
// What it must do: keep the LAST spoken answer of an AI whose bubble you are in, drop the one before, stop at the memory cap, say when an answer is
// still live, ignore what is not an AI's own µ-law voice, and forget everything on leaving. The page leg (tools/e2e-piernas/consola-ia-escuchar.mjs) checks the real playback.
import { test } from "node:test";
import assert from "node:assert/strict";
import { crearOido, FIN_MS, NUEVA_MS, MAX_S, MAX_TRAMAS, TRAMA_MS, TRAMA_BYTES_MAX } from "../apps/plaza/consola-ia-oido.ts";
import { VOZ_MULAW, VOZ_OPUS } from "../packages/net/src/index.ts";

const trama = (v: number, n = 320): Uint8Array => new Uint8Array(n).fill(v);
/** `n` frames 20 ms apart starting at `t0`; returns the time of the last one. */
function habla(o: ReturnType<typeof crearOido>, ia: number, n: number, t0: number, v = 1): number {
  let t = t0;
  for (let i = 0; i < n; i++) { o.trama(ia, VOZ_MULAW, trama(v), t); t += TRAMA_MS; }
  return t - TRAMA_MS;
}

test("it keeps the last answer of an AI you are inside, and only repeats it once it has finished", () => {
  const o = crearOido();
  o.abre(7);
  assert.equal(o.guardada(7, 0), null, "nothing yet");
  const ultima = habla(o, 7, 40, 1000); // 800 ms of speech
  assert.equal(o.hablando(7, ultima + 5), true, "frames are still arriving: it is talking live");
  assert.equal(o.guardada(7, ultima + 5), null, "a live answer is not yet something to repeat");
  assert.equal(o.terminaEn(7, ultima + 5), ultima + FIN_MS);
  const despues = ultima + FIN_MS;
  assert.equal(o.hablando(7, despues), false);
  assert.deepEqual(o.guardada(7, despues), { tramas: 40, ms: 800, truncada: false });
  assert.equal(o.tramas(7, despues).length, 40);
  assert.equal(o.terminaEn(7, despues), null, "not live: no timer to wait for");
});

test("a new answer throws the old one away; the frames of one answer stay in order", () => {
  const o = crearOido();
  o.abre(7);
  const fin1 = habla(o, 7, 10, 0, 1);
  habla(o, 7, 5, fin1 + NUEVA_MS, 2); // a hole of NUEVA_MS: a new answer
  const t = fin1 + NUEVA_MS + 5 * TRAMA_MS + FIN_MS;
  const g = o.tramas(7, t);
  assert.equal(g.length, 5, "only the last answer is kept");
  assert.ok(g.every((f) => f[0] === 2), "none of the first answer's frames");
  // frames closer than NUEVA_MS belong to the same answer, even across a page stall longer than FIN_MS (the light and the button follow FIN_MS)
  const p = crearOido(); p.abre(1);
  p.trama(1, VOZ_MULAW, trama(1), 0); p.trama(1, VOZ_MULAW, trama(2), NUEVA_MS - 1); p.trama(1, VOZ_MULAW, trama(3), 2 * NUEVA_MS - 2);
  assert.deepEqual(p.tramas(1, 20_000).map((f) => f[0]), [1, 2, 3]);
  const q = crearOido(); q.abre(1);
  q.trama(1, VOZ_MULAW, trama(1), 0);
  assert.equal(q.hablando(1, FIN_MS + 1), false, "quiet after FIN_MS, although the same answer may still grow");
  assert.ok(q.guardada(1, FIN_MS + 1), "…and what came so far can already be repeated");
  q.trama(1, VOZ_MULAW, trama(2), FIN_MS + 1500);
  assert.deepEqual(q.tramas(1, 20_000).map((f) => f[0]), [1, 2], "a stall longer than FIN_MS inside one answer does not lose its start");
});

test("the memory cap: at most 30 s (1500 frames) per AI; the rest of a longer answer is not kept and it says so", () => {
  assert.equal(MAX_S, 30);
  assert.equal(MAX_TRAMAS, 1500);
  const o = crearOido(); o.abre(7);
  const ultima = habla(o, 7, MAX_TRAMAS + 200, 0);
  const g = o.guardada(7, ultima + FIN_MS)!;
  assert.equal(g.tramas, MAX_TRAMAS);
  assert.equal(g.ms, MAX_S * 1000);
  assert.equal(g.truncada, true);
  assert.equal(o.bytes(), MAX_TRAMAS * 320, "≈ 480 kB at most for one AI");
});

test("only an AI whose bubble you are in, only its own µ-law voice, never a stage voice or an odd frame", () => {
  const o = crearOido();
  assert.equal(o.trama(7, VOZ_MULAW, trama(1), 0), false, "not inside its bubble: not kept");
  o.abre(7);
  assert.equal(o.trama(7, VOZ_OPUS, trama(1, 100), 0), false, "Opus (a person's voice) is not what the bridge sends");
  assert.equal(o.trama(7, VOZ_MULAW, trama(1), 0, true), false, "a stage voice");
  assert.equal(o.trama(7, VOZ_MULAW, new Uint8Array(0), 0), false, "an empty frame");
  assert.equal(o.trama(7, VOZ_MULAW, trama(1, TRAMA_BYTES_MAX + 1), 0), false, "a frame the net would never carry");
  assert.equal(o.trama(8, VOZ_MULAW, trama(1), 0), false, "another speaker");
  assert.equal(o.guardada(7, 10_000), null);
  assert.equal(o.trama(7, VOZ_MULAW, trama(1), 0), true);
  assert.equal(o.bytes(), 320);
});

test("each AI has its own last answer; leaving one forgets only that one", () => {
  const o = crearOido(); o.abre(1); o.abre(2);
  habla(o, 1, 3, 0, 1); habla(o, 2, 4, 0, 2);
  assert.equal(o.guardada(1, 5000)!.tramas, 3);
  assert.equal(o.guardada(2, 5000)!.tramas, 4);
  o.cierra(1);
  assert.equal(o.guardada(1, 5000), null, "left the bubble: forgotten");
  assert.equal(o.trama(1, VOZ_MULAW, trama(1), 6000), false, "and no longer kept");
  assert.equal(o.guardada(2, 5000)!.tramas, 4);
  o.limpia(2);
  assert.equal(o.guardada(2, 5000), null);
  assert.equal(o.bytes(), 0, "nothing stays in memory");
  habla(o, 2, 2, 7000);
  assert.equal(o.guardada(2, 9000)!.tramas, 2, "after `limpia` it keeps listening for the next answer");
});

test("a copy is kept: the net's receive buffer is reused and must not change what was stored", () => {
  const o = crearOido(); o.abre(7);
  const buf = trama(9);
  o.trama(7, VOZ_MULAW, buf, 0);
  buf.fill(0);
  assert.equal(o.tramas(7, 5000)[0][0], 9);
});

test("listeners hear a new answer start and a forget; one that throws never breaks the others", () => {
  const o = crearOido(); o.abre(7);
  let n = 0;
  o.alCambiar(() => { throw new Error("a page's listener"); });
  const baja = o.alCambiar(() => { n++; });
  habla(o, 7, 10, 0); // one answer: one notice, not one per frame
  assert.equal(n, 1);
  o.limpia(7);
  assert.equal(n, 2);
  o.cierra(7);
  assert.equal(n, 3);
  baja(); o.abre(7); habla(o, 7, 1, 0);
  assert.equal(n, 3, "unsubscribed");
});
