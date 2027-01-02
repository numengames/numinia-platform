// floating screens, layer 2 (story B2): the world's piece plugged into the composition roots. Not the piece itself (test/interfaz-mundo-pieza.test.ts)
// but the wiring: both lists carry it, `conMundo` hands it the world's folder, a world without the file looks as before (nothing written, empty
// state, same fingerprint), and an owner's change reaches the page's door (apps/plaza/capa-mundo.ts) through the same client main.ts connects.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { ESQUEMA_INTERFAZ, interfazVacia } from "../packages/feature/src/sitios.ts";
import type { InterfazMundo } from "../packages/feature/src/sitios.ts";
import { escribirMundo, leerMundo } from "../packages/server/src/mundo.ts";
import { conMundo } from "../features/mundo.ts";
import funciones from "../features/servidor.ts";
import clientes from "../features/cliente.ts";
import { crearCliente } from "../features/interfaz-mundo/client.ts";
import { alCambiarCapaMundo, capaMundo, conectarCapaMundo, fijarMundo, puedeFijarMundo } from "../apps/plaza/capa-mundo.ts";
import { carpeta as carpetaTemporal } from "./util/tmp.ts";

const CAPA: InterfazMundo = { marcos: { "hud.misiones": [40, -20] }, ocultos: ["hud.reloj"], paneles: { gente: { fx: 0.9, fy: 0.1 } }, vr: { menu: { dist: 1.2, alto: 1.4, giro: -0.3 } } };
const carpeta = () => carpetaTemporal("interfaz-raices-");

/** One instance with just the world's piece as `conMundo` builds it, and `n` pages; `puede(e)` = may this entity «mandar». */
function mundo(dir: string, n: number, puede: (e: number) => boolean = () => true) {
  const log: string[] = [];
  const parte = conMundo(funciones, leerMundo(dir, (l) => log.push(l)), (l) => log.push(l), escribirMundo(dir, (l) => log.push(l))).find((p) => p.feature.id === "interfaz-mundo")!;
  const inst = new Instance({ seed: 3, capacity: 8, k: 50, snapshotEvery: 2, features: [parte], log: (l) => log.push(l), aparicion: { x: 0, z: 0, radio: 1 }, puede: (_w, accion, e) => accion === "mandar" && puede(e) });
  const pages = Array.from({ length: n }, (_, i) => {
    const t = inst.join(i), c = crearCliente();
    const s = new ClientSession(t, { features: [c.part], view: { label() {}, bounce() {} } });
    return { t, s, f: c.fuente };
  });
  const pump = (ticks = 4) => { for (let i = 0; i < ticks; i++) { for (const p of pages) p.t.flush(); inst.tick(); for (const p of pages) p.t.flush(); } };
  pump();
  return { inst, pages, pump, log };
}

test("both composition lists carry the piece once, and `conMundo` swaps the house's for one wired to the world's folder", () => {
  assert.equal(funciones.filter((p) => p.feature.id === "interfaz-mundo").length, 1);
  assert.equal(clientes.filter((p) => p.feature.id === "interfaz-mundo").length, 1);
  const casa = funciones.find((p) => p.feature.id === "interfaz-mundo")!;
  const conCarpeta = conMundo(funciones, leerMundo(carpeta(), () => {}), () => {}, escribirMundo(carpeta(), () => {})).filter((p) => p.feature.id === "interfaz-mundo");
  assert.equal(conCarpeta.length, 1);
  assert.notEqual(conCarpeta[0], casa, "the world's piece is not the in-memory default");
  assert.equal(conMundo(funciones, () => undefined, () => {}).length, funciones.length, "no part added or lost");
});

test("a world without the file looks as before: nothing written, nothing said, the same fingerprint as an instance without the piece", () => {
  const dir = carpeta();
  const m = mundo(dir, 2);
  assert.deepEqual(readdirSync(dir), [], "starting writes nothing");
  assert.equal(m.pages[0].f.actual() !== undefined, true);
  assert.deepEqual(m.pages[0].f.actual(), {}, "the layer says nothing");
  assert.equal(m.pages[0].f.puede(), true); // this test's `puede` lets everybody: the permission event arrives as it does for an owner
  const sin = new Instance({ seed: 3, capacity: 8, k: 50, snapshotEvery: 2, features: [], aparicion: { x: 0, z: 0, radio: 1 } });
  const ts = [sin.join(0), sin.join(1)]; for (const t of ts) t.flush(); for (let i = 0; i < 4; i++) { sin.tick(); for (const t of ts) t.flush(); }
  assert.equal(m.inst.hash(), sin.hash(), "the piece never touches the simulation");
  // (this lone instance has no «roles» piece, so that one warning is expected here; the real server has it)
  assert.deepEqual(m.log.filter((l) => /interfaz/.test(l) && !/listen\('roles'/.test(l)), [], "nothing logged for a world that fixes nothing");
});

test("an owner's change goes through the page's door: capaMundo() and its listeners follow, the file lands in the world's folder, and a guest is refused", () => {
  const dir = carpeta();
  const m = mundo(dir, 2, (e) => e === 0);
  const [dueno, otro] = m.pages;
  // the page's door is connected to ONE client, as apps/plaza/main.ts does with the real one
  conectarCapaMundo(otro.f);
  const vistas: InterfazMundo[] = []; const parar = alCambiarCapaMundo((c) => vistas.push(c));
  assert.equal(puedeFijarMundo(), false, "a guest's page does not offer to fix");
  assert.equal(fijarMundo(CAPA).ok, true, "the page asks; the server decides");
  m.pump(); assert.deepEqual(capaMundo(), interfazVacia(), "a guest changed nothing");
  assert.equal(existsSync(join(dir, "interfaz.json")), false);
  conectarCapaMundo(dueno.f);
  m.pump(); assert.equal(puedeFijarMundo(), true);
  assert.equal(fijarMundo(CAPA).ok, true); m.pump();
  assert.deepEqual(capaMundo(), CAPA, "the owner's own page follows what the server published");
  assert.deepEqual(JSON.parse(readFileSync(join(dir, "interfaz.json"), "utf8")), { schema: ESQUEMA_INTERFAZ, ...CAPA });
  assert.ok(vistas.length >= 1 && JSON.stringify(vistas.at(-1)) === JSON.stringify(CAPA), "listeners were told");
  parar();
  // the same world, restarted: the page that arrives gets the saved layer
  const otra = mundo(dir, 1);
  conectarCapaMundo(otra.pages[0].f); otra.pump();
  assert.deepEqual(capaMundo(), CAPA);
  writeFileSync(join(dir, "interfaz.json"), JSON.stringify({ schema: ESQUEMA_INTERFAZ }));
  const vacia = mundo(dir, 1); conectarCapaMundo(vacia.pages[0].f); vacia.pump();
  assert.deepEqual(capaMundo(), interfazVacia(), "a file that says nothing = the engine's spots");
});

test("the page's root connects the world's client to the door (and the piece stays out of the lazy list's way)", () => {
  const main = readFileSync("apps/plaza/main.ts", "utf8");
  assert.match(main, /import \{ fuente as fuenteCapaMundo \} from "\.\.\/\.\.\/features\/interfaz-mundo\/client\.ts"/);
  assert.match(main, /import \{ conectarCapaMundo \} from "\.\/capa-mundo\.ts"/);
  assert.match(main, /^conectarCapaMundo\(fuenteCapaMundo\);/m);
});
