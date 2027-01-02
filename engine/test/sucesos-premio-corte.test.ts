// A cut between the two journals (the bag's and the events') never pays a celebration twice. The cut is made for real:
// the data folder is copied before and after the end, and the files of both moments are mixed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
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



const nueva = () => carpetaTemporal("corte-");
const LISTA = [ev("lluvia", "semilla-verde", 3, { duracion: 6 })];
const otraVez = [ev("lluvia", "semilla-verde", 3, { duracion: 6, siguiente: [{ id: "lluvia", peso: 1 }] })];
const fin = (W: ReturnType<typeof mundo>, n = 1) => W.hasta(() => W.log.filter((l) => l.includes("lluvia termina")).length >= n);
/** The folder just before the end and just after it. */
async function corte(lista = LISTA) {
  const dir = carpeta(), k = keeper(), antes = nueva(), despues = nueva();
  const W = mundo(dir, lista), a = W.add(k);
  W.hasta(() => (a.c.uno("lluvia")?.progreso ?? 0) >= 500);
  await W.disco.flush(); cpSync(dir, antes, { recursive: true });
  fin(W); W.pump(3); await W.disco.flush(); cpSync(dir, despues, { recursive: true });
  assert.deepEqual(bolsa(a), ["Semilla verde×3"]);
  /** A folder where one piece's files are from after the end and the rest from before. */
  const mezcla = (escrito: "inventario" | "sucesos") => {
    const d = nueva(); cpSync(antes, d, { recursive: true });
    for (const f of readdirSync(despues)) if (f.startsWith(`${escrito}.`)) cpSync(join(despues, f), join(d, f));
    return d;
  };
  return { k, mezcla, despues };
}

test("1 and 2: the bag written and the event not: it ends again and pays nobody twice; the next celebration does pay", async () => {
  const { k, mezcla } = await corte(otraVez);
  const W = mundo(mezcla("inventario"), otraVez), a = W.add(k);
  assert.deepEqual(bolsa(a), ["Semilla verde×3"]);
  fin(W); W.pump(3);
  assert.deepEqual(bolsa(a), ["Semilla verde×3"], W.log.join("\n"));
  fin(W, 2); W.pump(3);
  assert.deepEqual(bolsa(a), ["Semilla verde×6"], W.log.join("\n"));
});

test("3: the event written and the bag not: what is missing is handed over when the person comes back, once, across restarts", async () => {
  const { k, mezcla } = await corte();
  const dir = mezcla("sucesos"), W = mundo(dir, LISTA), a = W.add(k);
  W.pump(3);
  assert.deepEqual(bolsa(a), ["Semilla verde×3"], W.log.join("\n"));
  await W.disco.flush();
  const W2 = mundo(dir, LISTA), b = W2.add(k);
  W2.pump(PASO_TICKS * 3);
  assert.deepEqual(bolsa(b), ["Semilla verde×3"]);
});

test("4: a world saved without numbers or marks starts with its bags and events, and pays the running one", async () => {
  const dir = carpeta(), k = keeper(), W = mundo(dir, otraVez), a = W.add(k);
  fin(W); W.hasta(() => (a.c.uno("lluvia")?.progreso ?? 0) >= 500);
  await W.disco.flush();
  // strip what the previous release did not write
  for (const f of readdirSync(dir).filter((x) => /\.jsonl?$/.test(x))) {
    const t = readFileSync(join(dir, f), "utf8").split("\n").filter((l) => !/"key":"(vez|d:[^"]*)"/.test(l)).join("\n");
    writeFileSync(join(dir, f), t.replace(/,"vez":\d+/g, "").replace(/,"premios":\{[^}]*\}/g, ""));
    assert.doesNotMatch(readFileSync(join(dir, f), "utf8"), /"vez"|"premios"/);
  }
  assert.ok(existsSync(join(dir, "inventario.jsonl")));
  const W2 = mundo(dir, otraVez), b = W2.add(k);
  assert.deepEqual(bolsa(b), ["Semilla verde×3"]);
  assert.equal(b.c.uno("lluvia")?.fase, "curso");
  fin(W2); W2.pump(3);
  assert.deepEqual(bolsa(b), ["Semilla verde×6"], W2.log.join("\n"));
});

test("5: a full bag is not written down as paid: after a restart with room, the reward arrives", async () => {
  const dos = [ev("antes", "lira", 42, { duracion: 1 }), ev("lluvia", "lira", 1, { aviso: 4 })];
  const dir = carpeta(), k = keeper(), W = mundo(dir, dos), a = W.add(k);
  W.hasta(() => a.c.uno("lluvia")?.fase === "dormido"); W.pump(3);
  assert.equal(a.i.lista().length, 42);
  assert.match(a.i.estado.ultimoRechazo, /No recibes el premio/);
  a.i.soltar(a.i.lista()[0].id); W.pump(3);
  assert.equal(a.i.lista().length, 41);
  await W.disco.flush();
  const W2 = mundo(dir, dos), b = W2.add(k);
  W2.pump(3);
  assert.equal(b.i.lista().length, 42, W2.log.join("\n"));
});
