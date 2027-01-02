// Short orders («sígueme», «quieta», «baila») through EVERY door a person talks to a character with a Guion. The measure is the body, not the
// text: the mode and the position of the character after the same phrase said through each door. One decision, `ordenDe` (ordenes.ts),
// before the brain: a door that skipped it left the character answering «te sigo» without moving.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { emitirAgente, today } from "../packages/instance/src/identidad.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { Cuerpo } from "../packages/agent/src/index.ts";
import type { Oido } from "../packages/agent/src/index.ts";
import { Guion, HZ } from "../packages/agent/src/guion.ts";
import type { Habitante } from "../packages/agent/src/formato.ts";
import chatServer from "../features/chat/server.ts";
import gestosServer from "../features/gestos/server.ts";
import { crearBurbuja } from "../features/burbuja/server.ts";
import { crearLlamar } from "../features/llamar/server.ts";
import { keeper } from "./util/base.ts";

const guests = signer("una-clave-de-invitados-larga"), agents = signer("otra-clave-de-agentes-larga");
const NOW = Date.parse("2026-10-15T12:00:00Z"), DAY = today(NOW);
const LIA = JSON.parse(readFileSync("aventuras/ejemplo/habitantes/lia.json", "utf8")) as Habitante;

type Puerta = "chat cerca" | "chat zona" | "barra" | "boton" | "voz";
const PUERTAS: Puerta[] = ["chat cerca", "chat zona", "barra", "boton", "voz"];

function mundo(conCerebro: boolean) {
  const inst = new Instance({ seed: 7, capacity: 32, k: 50, snapshotEvery: 2, features: [chatServer, gestosServer, crearBurbuja().part, crearLlamar().part], log: () => {}, identitySign: guests, now: () => NOW, agentes: { sign: agents, nombre: (id) => (id === "lia" ? "Lía" : null) } });
  const pumps: (() => void)[] = [];
  const t = inst.join(0), c = new Cuerpo(t, emitirAgente(agents, LIA.id, DAY)), g = new Guion(c, { ...LIA, ruta: [{ x: 0, z: 0 }] });
  const cerebro: string[] = [];
  if (conCerebro) g.pensar = (o: Oido) => { cerebro.push(o.texto); return true; }; // a brain that only talks: it takes the text and moves nothing
  pumps.push(() => g.paso());
  const tp = inst.join(0), s = new ClientSession(tp, { identity: keeper() });
  pumps.push(() => { tp.flush(); s.tick(0, 0); });
  const pump = (n = 1) => { for (let k = 0; k < n; k++) { for (const p of pumps) p(); inst.tick(); } };
  const place = (e: number, x: number, z: number) => { inst.sim.tf.cols.x[e] = fx(x); inst.sim.tf.cols.z[e] = fx(z); };
  const x = (e: number) => inst.sim.tf.cols.x[e] / 65536;
  pump(25); place(c.entidad, 0, 0); place(s.entity, 2.5, 0); pump(HZ * 3);
  const decir = (puerta: Puerta, texto: string) => {
    if (puerta === "chat cerca") s.features.send("chat", "decir", { texto: `Lía, ${texto}` });
    else if (puerta === "chat zona") s.features.send("chat", "decirZona", { texto: `Lía, ${texto}` });
    else if (puerta === "barra") s.features.send("chat", "decir", { texto: `/Lía ${texto}` });
    else if (puerta === "boton") s.features.send("llamar", "llamar", { ia: c.entidad, texto });
    else g.llamada({ quien: s.entity, nombre: "Ana", texto, tick: c.tick, canal: "cerca", via: "llamada" }); // the host's ear hands the words over (a recorded clip)
  };
  return { c, g, s, pump, place, x, decir, cerebro };
}

for (const conCerebro of [true, false]) {
  for (const puerta of PUERTAS) {
    test(`«sígueme» and «quieta» through ${puerta} move the body (${conCerebro ? "with a brain that only talks" : "script only"})`, () => {
      const W = mundo(conCerebro);
      W.decir(puerta, "sígueme"); W.pump(HZ * 2);
      assert.equal(W.g.modo, "seguir", `${puerta}: mode after «sígueme»`);
      W.place(W.s.entity, 15, 0); W.pump(HZ * 11);
      const x = W.x(W.c.entidad);
      assert.ok(x > 8, `${puerta}: it followed (x=${x.toFixed(2)})`);
      W.pump(HZ * 11); // the person's pause between calls is 10 s
      W.decir(puerta, "quieta"); W.pump(HZ);
      assert.equal(W.g.modo, "quieta", `${puerta}: mode after «quieta»`);
      const quieta = W.c.posicion().x;
      W.place(W.s.entity, -10, 0); W.pump(HZ * 2);
      assert.equal(W.c.posicion().x, quieta, `${puerta}: it stays`);
      assert.deepEqual(W.cerebro, [], `${puerta}: an order never reaches the brain`);
    });
  }
}

test("a request is not an order through any door: it reaches the brain and the body keeps its mode", () => {
  for (const puerta of PUERTAS) {
    const W = mundo(true);
    W.decir(puerta, "vuelve a poner la mesa del centro"); W.pump(HZ);
    assert.equal(W.g.modo, "pasear", puerta);
    assert.equal(W.cerebro.length, 1, `${puerta}: the brain got the request`);
  }
});
