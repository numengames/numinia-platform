// A person's previous tab (the headset's old tab, a PC tab behind another) stays in the world as a still avatar until its heartbeat is called silent
// (2.5 minutes). The other player sees «a person standing still». The server now lets go of an older tab of the same guest that says it is HIDDEN
// when a newer tab of that guest is in front, in either order; a visible older tab, another guest and AIs are never touched.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { encodeLatido, loopbackPair } from "../packages/net/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";

const secreto = signer("una-clave-de-prueba-larga-para-pestanas");
const llavero = (): GuestKeeper & { token: string | null } => { const k = { token: null as string | null, load: () => k.token, save: (t: string) => { k.token = t; } }; return k; };

function mundo() {
  const reemplazadas: number[] = [];
  const inst: Instance = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, identitySign: secreto, now: () => Date.parse("2026-12-12T12:00:00Z"),
    reemplazar: (e) => { reemplazadas.push(e); inst.disconnect(e); } });
  const ps: { s: { flush(): void }; c: { flush(): void; send(b: Uint8Array, fiable?: boolean): void } }[] = [];
  const pump = () => { for (let i = 0; i < 4; i++) { for (const p of ps) p.s.flush(); inst.tick(); for (const p of ps) p.c.flush(); } };
  const pestana = (llave: GuestKeeper) => {
    const [s, c] = loopbackPair(); inst.connect(s); const ses = new ClientSession(c, { identity: llave }); ps.push({ s, c }); pump();
    return { ses, latido: (oculta: boolean) => { c.send(encodeLatido(oculta), true); pump(); } };
  };
  return { inst, reemplazadas, pestana, pump };
}

test("the new tab of a guest lets go of the older tab of the same guest that is hidden; the person is then in the world once", () => {
  const W = mundo(); const k = llavero();
  const vieja = W.pestana(k); vieja.latido(true);
  const nueva = W.pestana(k);
  assert.deepEqual(W.reemplazadas, [vieja.ses.entity], "the hidden older tab is let go when the newer one identifies");
  assert.equal(W.inst.conns.length, 1);
  assert.equal(nueva.ses.who?.id, vieja.ses.who?.id);
});

test("the older tab says «hidden» only after the new tab joined (the page was still in front while the new one loaded): it is let go then", () => {
  const W = mundo(); const k = llavero();
  const vieja = W.pestana(k); vieja.latido(false);
  const nueva = W.pestana(k); nueva.latido(false);
  assert.deepEqual(W.reemplazadas, [], "both visible: two windows coexist, as ever");
  vieja.latido(true);
  assert.deepEqual(W.reemplazadas, [vieja.ses.entity]);
  assert.equal(W.inst.conns.length, 1);
});

test("never touched: a visible older tab, another guest's hidden tab, and a hidden tab with a newer one that is hidden too", () => {
  const W = mundo(); const k = llavero();
  const a = W.pestana(k); a.latido(false);
  const b = W.pestana(k); b.latido(false);
  const otro = W.pestana(llavero()); otro.latido(true);
  const c = W.pestana(llavero()); c.latido(true);
  assert.deepEqual(W.reemplazadas, [], "visible older tab, a hidden tab of another guest");
  b.latido(true); // a is visible and older: nothing is let go for b, a stays in front
  assert.deepEqual(W.reemplazadas, [], "b went to the background and a (older) is in front: a newer tab is needed to replace it");
  assert.equal(W.inst.conns.length, 4);
});
