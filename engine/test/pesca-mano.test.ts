// features/pesca/mano.ts: the rod reader VR and AR both use (cast, strike, reel). Pure.
import { test } from "node:test";
import assert from "node:assert/strict";
import { crearLectorCana, type EntradaLector } from "../features/pesca/mano.ts";

const mirada = { x: 0, z: -1 };
const en = (t: number, z: number, o: Partial<EntradaLector> = {}): EntradaLector => ({ t, punta: { x: 0, y: 1.2, z }, mirada, fase: "nada", cierre: 0, ...o });

test("a flick of the rod forward, nothing cast: lanzar once (and not again inside the cooldown)", () => {
  const l = crearLectorCana(); let n = 0;
  for (let i = 0; i < 12; i++) { const r = l.muestra(en(i * 16, -0.1 - i * 0.12)); if (r.lanzar) n++; } // 7.5 m/s forward
  assert.equal(n, 1);
});
test("the same flick while a fish is on = no cast; a lift at the bite = tiron; the flick while nothing is cast never strikes", () => {
  const l = crearLectorCana(); let lanza = 0, tira = 0;
  for (let i = 0; i < 12; i++) { const r = l.muestra({ ...en(i * 16, -0.1), punta: { x: 0, y: 1 + i * 0.1, z: -0.1 }, fase: "picada" }); if (r.lanzar) lanza++; if (r.tiron) tira++; }
  assert.deepEqual([lanza, tira], [0, 1]);
  const k = crearLectorCana(); let t2 = 0;
  for (let i = 0; i < 12; i++) if (k.muestra({ ...en(i * 16, -0.1), punta: { x: 0, y: 1 + i * 0.1, z: -0.1 } }).tiron) t2++;
  assert.equal(t2, 0, "nothing on the line: a lift is nothing");
});
test("reel: a closed hand / trigger at the bite or in the fight holds the reel, half-open keeps it (hysteresis), open lets go; nothing cast = never reels", () => {
  const l = crearLectorCana();
  assert.equal(l.muestra(en(0, -1, { cierre: 1 })).recoger, false, "nothing cast");
  assert.equal(l.muestra(en(16, -1, { cierre: 1, fase: "picada" })).recoger, true);
  assert.equal(l.muestra(en(32, -1, { cierre: 0.45, fase: "pelea" })).recoger, true, "hysteresis");
  assert.equal(l.muestra(en(48, -1, { cierre: 0.2, fase: "pelea" })).recoger, false);
  assert.equal(l.muestra(en(64, -1, { cierre: 1, fase: "nada" })).recoger, false);
});
test("a tracked hand closing jerks its joints: gestures sleep 250 ms around it; a controller's trigger does not", () => {
  const mano = crearLectorCana(), mando = crearLectorCana(); let a = 0, b = 0;
  mano.muestra(en(0, -0.1, { mano: true })); mando.muestra(en(0, -0.1));
  for (let i = 1; i <= 12; i++) {
    const e = en(i * 16, -0.1 - i * 0.12, { cierre: 1 });
    if (mano.muestra({ ...e, mano: true }).lanzar) a++;
    if (mando.muestra(e).lanzar) b++;
  }
  assert.deepEqual([a, b], [0, 1]);
});
test("traspasar: a rod handed over with a closed hand must open once before it reels, and casts nothing for a moment", () => {
  const l = crearLectorCana();
  l.traspasar({ cerrada: true, esperar: true, ahora: 0, ms: 300 });
  assert.equal(l.muestra(en(16, -1, { cierre: 1, fase: "picada" })).recoger, false);
  l.muestra(en(32, -1, { cierre: 0, fase: "picada" }));
  assert.equal(l.muestra(en(48, -1, { cierre: 1, fase: "picada" })).recoger, true);
});
