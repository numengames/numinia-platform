// sucesos (Y48c + Y48d): the reward reaches the bag, once, and an event goes on where it was after a restart.
// One test per rule; the restarts go through a real data folder (FileStorage).
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { FileStorage } from "../packages/server/src/datos.ts";
import { signer } from "../packages/server/src/secret.ts";
import { PASO_TICKS } from "../features/sucesos/feature.ts";
import type { SucesoFichero } from "../features/sucesos/esquema.ts";
import { crearSucesos } from "../features/sucesos/server.ts";
import { crearCliente as sucesosCliente } from "../features/sucesos/client.ts";
import { crearInventario } from "../features/inventario/server.ts";
import { crearCliente as inventarioCliente } from "../features/inventario/client.ts";
import { keeper } from "./util/base.ts";
import { carpeta as carpetaTemporal } from "./util/tmp.ts";

const sign = signer("una-clave-de-prueba-larga");
const base = { y: undefined, radio: 12, aviso: 1, ayuda: 0, ayudaMax: 4, final: "", siguiente: [], empieza: true, x: 0, z: 0, anuncio: "Llega" };
const ev = (id: string, cosa: string, cuanto: number, otros: Partial<SucesoFichero> = {}): SucesoFichero => ({ ...base, id, nombre: id, duracion: 6, recompensa: { texto: "Premio", cosa, cuanto }, ...otros });
const LIRA = { fichero: "lira.json", texto: JSON.stringify({ formato: "objeto@1", id: "lira", tipo: "reliquia", clase: "lira", nombre: "Lira", competencia: "Tecnomancia", factorRiesgo: { nombre: "Desfase", consecuencia: "Se rompe" } }) };

const carpeta = () => carpetaTemporal("sucesos-premio-");
function mundo(dir: string, lista: SucesoFichero[]) {
  const log: string[] = [], disco = new FileStorage(dir);
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: [crearSucesos({ sucesos: lista, semilla: 3 }), crearInventario({ objetos: () => [LIRA] })], log: (l) => log.push(l), storage: disco, identitySign: sign });
  const pages: ReturnType<typeof entra>[] = [];
  function entra(k: GuestKeeper) {
    const t = inst.join(pages.length), su = sucesosCliente(), inv = inventarioCliente();
    const s = new ClientSession(t, { identity: k, features: [...su.parts, ...inv.parts], view: { label() {}, bounce() {}, tag() {} } });
    return { t, s, c: su.sucesos, i: inv.inventario };
  }
  const pump = (ticks = 2) => { for (let n = 0; n < ticks; n++) { for (const p of pages) p.t.flush(); inst.tick(); for (const p of pages) p.t.flush(); } };
  const add = (k = keeper(), x = 1) => { const p = entra(k); pages.push(p); pump(3); inst.sim.tf.cols.x[p.s.entity] = fx(x); inst.sim.tf.cols.z[p.s.entity] = fx(0); pump(2); return p; };
  const hasta = (listo: () => boolean) => { for (let n = 0; n < 2000 && !listo(); n++) pump(1); assert.ok(listo(), "never happened"); };
  return { inst, disco, log, pump, add, hasta };
}
const bolsa = (p: { i: { lista(): { nombre: string; n: number }[] } }) => p.i.lista().map((o) => `${o.nombre}×${o.n}`).sort();

test("1: at the end each participant still there gets the thing and the amount, once (two tabs are one participant)", () => {
  const W = mundo(carpeta(), [ev("lluvia", "semilla-verde", 3), ev("canto", "lira", 2)]);
  const k = keeper(), a = W.add(k), a2 = W.add(k, 2), b = W.add(keeper(), 3), lejos = W.add(keeper(), 40);
  W.hasta(() => a.c.uno("lluvia")?.fase === "dormido" && a.c.uno("canto")?.fase === "dormido");
  W.pump(PASO_TICKS * 3);
  for (const p of [a, a2, b]) assert.deepEqual(bolsa(p), ["Lira×1", "Lira×1", "Semilla verde×3"], W.log.join("\n"));
  assert.deepEqual(bolsa(lejos), []);
});

test("2: a thing that does not exist or does not fit is refused out loud and logged; nothing is half given", () => {
  const W = mundo(carpeta(), [ev("polvo", "polvo", 3)]);
  const a = W.add();
  W.hasta(() => a.c.uno("polvo")?.fase === "dormido"); W.pump(3);
  assert.match(a.i.estado.ultimoRechazo, /no existe/);
  assert.ok(W.log.some((l) => /no pude dar el premio «polvo» ×3/.test(l)), W.log.join("\n"));
  for (const [cosa, cuanto] of [["lira", 43], ["semilla-roja", 1000]] as const) {
    const L = mundo(carpeta(), [ev("lleno", cosa, cuanto)]), p = L.add();
    L.hasta(() => p.c.uno("lleno")?.fase === "dormido"); L.pump(3);
    assert.match(p.i.estado.ultimoRechazo, /No recibes el premio/);
    assert.deepEqual(bolsa(p), []);
  }
});

test("3 and 4: after a restart same phase, same left, same progress, same participants and same draw; a finished one is not paid again", async () => {
  const lista = [ev("lluvia", "semilla-azul", 1, { aviso: 3, duracion: 20, siguiente: [{ id: "a", peso: 1 }, { id: "b", peso: 1 }] }), ...["a", "b"].map((id) => ev(id, "", 0, { empieza: false, aviso: 0, duracion: 2, siguiente: [{ id: "lluvia", peso: 1 }] }))];
  const dir = carpeta(), k = keeper();
  const W = mundo(dir, lista), a = W.add(k);
  W.hasta(() => (a.c.uno("lluvia")?.progreso ?? 0) >= 500);
  const antes = a.c.uno("lluvia")!;
  await W.disco.flush();

  const W2 = mundo(dir, lista), extrano = W2.add(keeper(), 40), otra = W2.add(k, 40); // other seats; the participant now stands outside the zone
  W2.pump(2);
  const luego = otra.c.uno("lluvia")!;
  assert.equal(luego.fase, antes.fase);
  assert.equal(luego.quedan, antes.quedan);
  assert.ok(luego.progreso >= antes.progreso && luego.progreso <= antes.progreso + 50, `${antes.progreso} → ${luego.progreso}`);
  W2.hasta(() => otra.c.uno("lluvia")!.fase === "dormido"); W2.pump(3);
  assert.deepEqual(bolsa(otra), ["Semilla azul×1"], "a participant by identity, not by seat");
  assert.deepEqual(bolsa(extrano), []);
  await W2.disco.flush();

  const W3 = mundo(dir, lista), tercera = W3.add(k, 40);
  W3.pump(PASO_TICKS * 8);
  assert.deepEqual(bolsa(tercera), ["Semilla azul×1"], "once, also across the restart");

  // caught during the countdown, what was left is kept too
  const d2 = carpeta(), cuenta = [ev("tarde", "", 0, { aviso: 30 })], A = mundo(d2, cuenta), p = A.add();
  A.hasta(() => p.c.uno("tarde")!.quedan <= 20);
  const quedaban = p.c.uno("tarde")!.quedan;
  await A.disco.flush();
  const B = mundo(d2, cuenta), q = B.add();
  assert.equal(q.c.uno("tarde")!.fase, "anunciado");
  assert.ok(q.c.uno("tarde")!.quedan <= quedaban && q.c.uno("tarde")!.quedan >= quedaban - 1);

  // the draw after a restart is the one an uninterrupted server makes
  const sorteos = async (reinicios: boolean) => {
    const d = carpeta(), out: string[] = [];
    let M = mundo(d, lista);
    for (let n = 0; n < 6; n++) {
      M.hasta(() => M.log.filter((l) => l.includes("lluvia termina")).length > (reinicios ? 0 : n));
      out.push(M.log.filter((l) => l.includes("lluvia termina")).at(-1)!.split("siguiente")[1]);
      if (reinicios) { await M.disco.flush(); M = mundo(d, lista); }
    }
    return out;
  };
  const seguido = await sorteos(false);
  assert.equal(new Set(seguido).size, 2, "both branches are drawn");
  assert.deepEqual(await sorteos(true), seguido);
});

test("5: a sucesos.json that lost or renamed an event starts; what was kept of it is forgotten", async () => {
  const dir = carpeta(), W = mundo(dir, [ev("lluvia", "", 0, { duracion: 60 }), ev("viejo", "", 0, { duracion: 60 })]), a = W.add();
  W.hasta(() => (a.c.uno("viejo")?.progreso ?? 0) > 0);
  await W.disco.flush();
  const W2 = mundo(dir, [ev("nuevo", "", 0, { duracion: 60, empieza: false })]), b = W2.add();
  W2.pump(PASO_TICKS * 2);
  assert.equal(b.c.uno("nuevo")?.fase, "dormido");
  assert.equal(b.c.uno("viejo"), null);
  await W2.disco.flush();
  assert.deepEqual(new FileStorage(dir).load("sucesos")?.store.map(([key]) => key).filter((key) => /viejo|lluvia/.test(key)), []);
});
