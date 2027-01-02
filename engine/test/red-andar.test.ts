// What is SEEN of someone else when the link stalls: the real avatar and the real baked crowd, animated from the network bench (tools/red-andar.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { CASOS, medirAndar } from "../tools/red-andar.ts";

for (const caso of ["parones60", "parones61"]) {
  test(`${caso}: with the link stalled 300 ms every 3 s, nobody walks on the spot (under 1 % of the frames), near or far`, async () => {
    const r = await medirAndar(CASOS[caso]);
    for (const [quien, m] of Object.entries(r)) {
      assert.ok(m.congeladosPct > 3, `${quien}: the stalls are there (${m.congeladosPct} %)`);
      assert.ok(m.andaEnSitioPct < 1, `${quien}: walking on the spot ${m.andaEnSitioPct} % of the frames`);
    }
  });
}

test("jitter: a snapshot a frame or two late never drops the walker into the standing pose", async () => {
  const r = await medirAndar(CASOS.jitter);
  for (const [quien, m] of Object.entries(r)) {
    assert.equal(m.aReposo, 0, `${quien}: changed to the standing pose ${m.aReposo} times`);
    assert.ok(m.paradaMaxMs <= 50, `${quien}: the legs held for ${m.paradaMaxMs} ms`);
  }
});

test("steady link: the picture is the same, frame by frame, with and without the client's mark", async () => {
  const con = await medirAndar(CASOS.estable), sin = await medirAndar(CASOS.estable, { sinMarca: true });
  assert.equal(con.avatares.cuadros, sin.avatares.cuadros);
  assert.equal(con.multitud.cuadros, sin.multitud.cuadros);
});

// Data still arriving, only slower or later: the body advances in jumps and its legs must keep going. Both measures, against the
// same picture without the mark (what was seen before it existed): neither may be worse.
for (const caso of ["hz18", "hz15", "hz10", "sube340", "sube540"]) {
  test(`${caso}: the mark never leaves a body gliding with its legs still`, async () => {
    const con = await medirAndar(CASOS[caso]), sin = await medirAndar(CASOS[caso], { sinMarca: true });
    for (const quien of ["avatares", "multitud"] as const) {
      const c = con[quien], s = sin[quien];
      assert.ok(c.congeladosPct > 0, `${quien}: the fault is there`);
      assert.ok(c.deslizaM <= s.deslizaM + 0.05, `${quien}: glided ${c.deslizaM} m with still legs (${s.deslizaM} m without the mark)`);
      assert.ok(c.andaEnSitioPct <= s.andaEnSitioPct, `${quien}: walking on the spot ${c.andaEnSitioPct} % (${s.andaEnSitioPct} % without the mark)`);
    }
  });
}
