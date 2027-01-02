// consola-ia story 5: the pure machine of the hands-free conversation (turns, silence, the AI talking = no recording, cut, leaving, rest). No DOM, no microphone, no clock:
// frames of 20 ms are fed one by one and the time is counted by the test.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { VOZIA_CLIP_MAX, aMulaw } from "../packages/net/src/index.ts";
import {
  ARRANQUE_TRAMAS, COLA_TURNO_MS, ENVIO_MAX_MS, ESPERA_VOZ_MS, HABLA_MIN_MS, PRECARGA_TRAMAS, REPOSO_MS, SILENCIO_FIN_MS, TRAMA_MS, VOZ_RMS, crearConversacion, rmsDeMulaw,
} from "../apps/plaza/consola-ia-conversar.ts";

const N = 320; // 20 ms at 16 kHz
const voz = (): Uint8Array => Uint8Array.from({ length: N }, (_, i) => aMulaw(Math.round(8000 * Math.sin(i / 5))));
const callado = (): Uint8Array => Uint8Array.from({ length: N }, () => aMulaw(0));
type C = ReturnType<typeof crearConversacion>;
/** Feeds `ms` of voice or silence; returns the clip if a turn closed on the way. */
function dar(c: C, t: { ms: number }, ms: number, hay: boolean): Uint8Array[] | null {
  let salida: Uint8Array[] | null = null;
  for (let i = 0; i < ms / TRAMA_MS; i++) { t.ms += TRAMA_MS; const r = c.trama(hay ? voz() : callado(), t.ms); if (r) salida = r; }
  return salida;
}
const total = (x: Uint8Array[]): number => x.reduce((n, y) => n + y.length, 0);

test("the voice level is the proximity microphone's own «silence» (one number in two places), and a µ-law frame reads back", () => {
  const fuente = readFileSync(new URL("../apps/plaza/voz.ts", import.meta.url), "utf8");
  const m = /const SILENCIO = ([0-9.]+)/.exec(fuente);
  assert.ok(m, "voz.ts still names SILENCIO");
  assert.equal(VOZ_RMS, Number(m[1]));
  assert.ok(rmsDeMulaw(voz()) > VOZ_RMS * 10); assert.ok(rmsDeMulaw(callado()) < VOZ_RMS); assert.equal(rmsDeMulaw(new Uint8Array(0)), 0);
});

test("two full turns: listening → recording → sending → thinking → talking → listening, the clip keeps the head and a little of the tail", () => {
  const c = crearConversacion(), t = { ms: 0 };
  const fases: string[] = []; c.alCambiar(() => fases.push(c.fase()));
  assert.equal(c.fase(), "apagada"); assert.equal(c.empezar(7, t.ms), true); assert.equal(c.empezar(8, t.ms), false, "one conversation at a time");
  assert.equal(c.ia(), 7);
  dar(c, t, 400, false); assert.equal(c.fase(), "escuchando", "silence opens nothing");
  assert.equal(dar(c, t, 1000, true), null); assert.equal(c.fase(), "grabando");
  assert.ok(c.segundos() > 1, "the turn counts its seconds");
  const clip = dar(c, t, SILENCIO_FIN_MS, false)!;
  assert.ok(clip, "your silence closes the turn"); assert.equal(c.fase(), "enviando");
  const ms = (total(clip) / 16) | 0; // 16 bytes per ms
  assert.ok(ms >= 1000 + PRECARGA_TRAMAS * TRAMA_MS - 100 && ms <= 1000 + (PRECARGA_TRAMAS + 1) * TRAMA_MS + COLA_TURNO_MS + 200, `the clip is about its voice + head + a short tail (${ms} ms)`);
  c.linea(true, t.ms); assert.equal(c.fase(), "pensando");
  c.texto(t.ms); c.iaHabla(true, t.ms); assert.equal(c.fase(), "hablando");
  c.iaHabla(false, t.ms + 800); assert.equal(c.fase(), "escuchando", "its voice ended: it listens again");
  t.ms += 800;
  assert.equal(dar(c, t, 600, true), null); assert.equal(c.fase(), "grabando");
  assert.ok(dar(c, t, SILENCIO_FIN_MS, false)); c.linea(true, t.ms); c.iaHabla(true, t.ms); c.iaHabla(false, t.ms + 1);
  assert.deepEqual([...new Set(fases)], ["escuchando", "grabando", "enviando", "pensando", "hablando"]);
});

test("a click, a cough and a long breath: three voiced frames open a turn, less than HABLA_MIN_MS of voice is thrown away, a pause shorter than the silence does not close it", () => {
  const c = crearConversacion(), t = { ms: 0 }; c.empezar(1, 0);
  dar(c, t, (ARRANQUE_TRAMAS - 1) * TRAMA_MS, true); dar(c, t, 200, false); assert.equal(c.fase(), "escuchando", "a click is not a turn");
  dar(c, t, HABLA_MIN_MS - 100, true); assert.equal(c.fase(), "grabando");
  assert.equal(dar(c, t, SILENCIO_FIN_MS, false), null, "a cough is not a message"); assert.equal(c.fase(), "escuchando");
  dar(c, t, 1000, true); dar(c, t, SILENCIO_FIN_MS - TRAMA_MS * 2, false); assert.equal(c.fase(), "grabando", "a breath between two sentences");
  dar(c, t, 500, true); assert.equal(c.fase(), "grabando");
  assert.ok(dar(c, t, SILENCIO_FIN_MS, false), "the silence counts again from the last voice");
});

test("a turn never passes the 20 s a clip may last: it closes there and is sent", () => {
  const c = crearConversacion(), t = { ms: 0 }; c.empezar(1, 0);
  const clip = dar(c, t, 25_000, true)!;
  assert.ok(clip); assert.equal(c.fase(), "enviando"); assert.equal(total(clip), VOZIA_CLIP_MAX);
});

test("while the AI thinks or talks nothing is recorded; frames and voice during that time make no turn, and when it talks over a turn the microphone is put down", () => {
  const c = crearConversacion(), t = { ms: 0 }; c.empezar(1, 0);
  dar(c, t, 600, true); dar(c, t, SILENCIO_FIN_MS, false); c.linea(true, t.ms);
  assert.equal(dar(c, t, 3000, true), null); assert.equal(c.fase(), "pensando", "your voice while it thinks is not a turn");
  c.iaHabla(true, t.ms); assert.equal(dar(c, t, 3000, true), null); assert.equal(c.fase(), "hablando"); assert.equal(c.segundos(), 0, "nothing is being recorded");
  c.iaHabla(false, t.ms); assert.equal(c.fase(), "escuchando");
  dar(c, t, 300, true); assert.equal(c.fase(), "grabando");
  c.iaHabla(true, t.ms); assert.equal(c.fase(), "hablando", "it spoke over a turn: that turn is gone"); assert.equal(c.segundos(), 0);
  c.iaHabla(false, t.ms); assert.equal(dar(c, t, SILENCIO_FIN_MS, false), null, "no leftover turn is sent");
});

test("what the ear did not understand, a clip that got no word back, an answer in writing only and a brain that never answers all return to listening", () => {
  const c = crearConversacion(), t = { ms: 0 };
  const turno = () => { c.empezar(1, t.ms); dar(c, t, 600, true); dar(c, t, SILENCIO_FIN_MS, false); };
  turno(); c.linea(false, t.ms); assert.equal(c.fase(), "escuchando", "not understood");
  dar(c, t, 600, true); dar(c, t, SILENCIO_FIN_MS, false); assert.equal(c.fase(), "enviando");
  t.ms += ENVIO_MAX_MS; c.tic(t.ms); assert.equal(c.fase(), "escuchando", "no word came back");
  dar(c, t, 600, true); dar(c, t, SILENCIO_FIN_MS, false); c.linea(true, t.ms); c.texto(t.ms); assert.equal(c.fase(), "pensando");
  t.ms += ESPERA_VOZ_MS - 1; c.tic(t.ms); assert.equal(c.fase(), "pensando"); t.ms += 2; c.tic(t.ms); assert.equal(c.fase(), "escuchando", "written only: no voice follows");
  dar(c, t, 600, true); dar(c, t, SILENCIO_FIN_MS, false); c.linea(true, t.ms); t.ms += 91_000; c.tic(t.ms); assert.equal(c.fase(), "escuchando", "nothing at all");
  c.linea(true, t.ms); c.texto(t.ms); assert.equal(c.fase(), "escuchando", "a late line is ignored");
});

test("Esc: first it cancels the turn being recorded, then the AI's answer (the caller cuts it), and only then the conversation ends", () => {
  const c = crearConversacion(), t = { ms: 0 }; c.empezar(1, 0);
  assert.equal(c.cancelar(t.ms), "nada", "nothing in the air: the caller ends it");
  dar(c, t, 600, true); assert.equal(c.fase(), "grabando");
  assert.equal(c.cancelar(t.ms), "turno"); assert.equal(c.fase(), "escuchando"); assert.equal(c.activa(), true);
  dar(c, t, 600, true); dar(c, t, SILENCIO_FIN_MS, false); c.linea(true, t.ms); c.iaHabla(true, t.ms);
  assert.equal(c.cancelar(t.ms), "espera"); assert.equal(c.fase(), "escuchando", "cut: it listens again");
  assert.equal(c.cancelar(t.ms), "nada");
  assert.equal(c.terminar("usuario"), "usuario"); assert.equal(c.activa(), false); assert.equal(c.fase(), "apagada");
  assert.equal(c.terminar("usuario"), null, "ending twice is nothing"); assert.equal(c.trama(voz(), 1), null, "an ended conversation takes no frames");
  assert.equal(c.cancelar(1), "nada");
});

test("it rests by itself after REPOSO_MS of nobody talking; talking by either side keeps it alive; while the AI works the clock does not run", () => {
  const c = crearConversacion(); c.empezar(1, 0);
  assert.equal(c.tic(REPOSO_MS - 1), null); assert.equal(c.activa(), true);
  assert.equal(c.tic(REPOSO_MS), "reposo"); assert.equal(c.activa(), false);
  const d = crearConversacion(), t = { ms: 0 }; d.empezar(1, 0);
  t.ms = REPOSO_MS - 1000; dar(d, t, 100, true); // you spoke (not enough for a turn... three frames are)
  assert.equal(d.tic(t.ms + 2000), null, "the clock started again with your voice");
  assert.equal(REPOSO_MS, 5 * 60_000, "N = 5 minutes");
  const e = crearConversacion(); e.empezar(1, 0); e.iaHabla(true, REPOSO_MS - 10); e.iaHabla(false, REPOSO_MS + 800);
  assert.equal(e.tic(REPOSO_MS + 900), null, "the AI talked a moment ago");
});

test("the state changes are announced to the listener once each and a failing listener does not break the machine", () => {
  const c = crearConversacion(); let n = 0; c.alCambiar(() => { throw new Error("x"); }); c.alCambiar(() => { n++; });
  c.empezar(1, 0); assert.equal(n, 1);
  c.terminar("salir"); assert.equal(n, 2);
});
