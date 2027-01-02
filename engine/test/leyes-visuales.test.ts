// Light, solar clock and ground texture scale by zone (features/entorno/visual-zones.ts): each law on its own, overlaps in file
// order, restoring by leaving and by switch, one clock per zone, and nothing of it in the shared state, the save or the simulation.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx, hex } from "../packages/core/src/index.ts";
import type { Msg } from "../packages/feature/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { createSim } from "../packages/sim/src/index.ts";
import { gravedad, ritmo } from "../packages/sim/src/leyes.ts";
import { stateHash } from "../packages/sim/src/huella.ts";
import { fisicaActiva, leerLeyes } from "../features/entorno/leyes.ts";
import { CICLO_TICKS, crearEntorno } from "../features/entorno/server.ts";
import { crearCliente } from "../features/entorno/client.ts";
import { solDeHora } from "../features/entorno/esquema.ts";
import { crearDisparadores, leerDisparadores } from "../features/disparadores/server.ts";
import { crearCliente as buttons } from "../features/disparadores/client.ts";

const box = { x: 0, z: 0, ancho: 4, fondo: 4 };
const MUNDO = { exposicion: 1.5, ambiente: 0.8, hora: 12, sueloEscala: 2 };

function mundo(rules: object, puede: () => boolean = () => true) {
  const defs = leerDisparadores({ disparadores: ["on", "off"].map(id =>
    ({ id, tipo: "boton", nombre: id, x: 0, z: 0, receptores: [{ accion: "mueve", objeto: "marker" }] })) });
  const inst = new Instance({ seed: 1, capacity: 8, k: 4, snapshotEvery: 1, puede,
    features: [crearEntorno(undefined, "en", rules), crearDisparadores({ disparadores: defs.disparadores })] });
  const gente: { flush(): void }[] = [];
  const pump = (n = 6) => { for (let i = 0; i < n; i++) { for (const t of gente) t.flush(); inst.tick(); for (const t of gente) t.flush(); } };
  const entra = () => {
    const env = crearCliente(), d = buttons(), vistas: Msg[] = [];
    const t = inst.join(0), session = new ClientSession(t, { features: [env.part, ...d.parts], view: { entorno: (v: Msg) => { vistas.push(v); } } as any });
    gente.push(t); pump();
    const va = (x: number) => { inst.sim.tf.cols.x[session.entity] = fx(x); inst.sim.tf.cols.z[session.entity] = 0; pump(); };
    return { va, env: env.ambiente, vistas, ve: () => vistas.at(-1)!, pulsa: (id: string) => { assert.ok(d.disparadores.pulsar(id).ok); pump(); },
      avisos: () => session.features.announcements.filter(a => a.event === "anomalia").map(a => a.text) };
  };
  return { inst, pump, entra };
}
const casi = (a: unknown, b: number) => assert.ok(Math.abs(Number(a) - b) < 0.011, `${a} ≈ ${b}`);

test("each visual law follows its own first zone through an overlap and comes back on leaving, for that person only", () => {
  const { entra } = mundo({ ...MUNDO, zonas: [{ ...box, exposicion: 0.5 }, { ...box, x: 2, exposicion: 3, ambiente: 0.1, hora: 22, sueloEscala: 4 }] });
  const a = entra(), b = entra();
  b.va(50); a.va(50);
  const lejos = a.ve(), metros = Number(lejos.sueloMetros);
  casi(lejos.exposicion, 1.5);
  a.va(-1); casi(a.ve().exposicion, 0.5); casi(a.ve().ambiente, 0.8); casi(a.ve().hora, 12);
  a.va(1); // both: exposure from the first, the rest from the second
  casi(a.ve().exposicion, 0.5); casi(a.ve().ambiente, 0.1); casi(a.ve().hora, 22); casi(a.ve().solAltura, solDeHora(22).altura);
  assert.ok(Math.abs(Number(a.ve().sueloMetros) - metros * 2) < 0.05);
  a.va(3); casi(a.ve().exposicion, 3);
  casi(a.env.valores()!.exposicion, 1.5); // what a builder would send back is the world's
  casi(b.ve().exposicion, 1.5); casi(b.ve().hora, 12);
  a.va(50); assert.deepEqual(a.ve(), lejos);
});

test("a switch turns a zone on and off once, needs permission, and returns to what the world has NOW", () => {
  let puede = true;
  const { entra, inst } = mundo({ zonas: [{ ...box, ambiente: 0.1, exposicion: 3, iniciar: "on", restaurar: "off" }] }, () => puede);
  const a = entra(); a.va(0);
  const antes = Number(a.ve().exposicion);
  assert.notEqual(antes, 3);
  puede = false; a.pulsa("on"); casi(a.ve().exposicion, antes);
  puede = true; a.pulsa("on"); casi(a.ve().exposicion, 3); casi(a.ve().ambiente, 0.1);
  // only light: gravity and pace read the same as in a world without laws
  assert.deepEqual([gravedad(inst.sim, 0, 0), ritmo(inst.sim, 0, 0, fx(1))], [gravedad(createSim(1, 0), 0, 0), fx(1)]);
  assert.ok(a.env.ajustar({ exposicion: 2 }).ok); a.va(0);
  casi(a.ve().exposicion, 3); casi(a.env.valores()!.exposicion, 2);
  a.pulsa("off"); casi(a.ve().exposicion, 2);
  a.pulsa("on"); assert.ok(a.env.restaurar().ok); a.va(0);
  casi(a.ve().exposicion, antes);
});

test("every zone has its own solar clock: it moves, the world's stays, and switching it off and on starts it again", () => {
  const { entra, pump } = mundo({ hora: 9, zonas: [{ ...box, hora: 20, ciclo: 1, iniciar: "on", restaurar: "off" }, { ...box, x: 20, hora: 6 }] });
  const a = entra(), b = entra(); a.va(0); b.va(0);
  a.pulsa("on"); casi(a.ve().hora, 20);
  pump(CICLO_TICKS * 3); // 15 s of a one-minute day = 6 h: across midnight
  const h = Number(a.ve().hora);
  assert.ok(h > 0.5 && h < 2.6, `hora ${h}`);
  casi(b.ve().hora, h);
  casi(a.env.valores()!.hora, 9);
  b.va(20); casi(b.ve().hora, 6);
  a.pulsa("off"); casi(a.ve().hora, 9);
  a.pulsa("on"); casi(a.ve().hora, 20);
});

test("a marked visual zone is announced law by law, and an unmarked zone on top hides the world's mark", () => {
  const { entra } = mundo({ exposicion: 2, anomalia: true, zonas: [{ ...box, exposicion: 1 }, { ...box, x: 10, hora: 3, sueloEscala: 3, anomalia: true }] });
  const a = entra(); a.va(50);
  assert.equal(a.avisos().at(-1), "Intentional anomaly: light.");
  a.va(0); assert.equal(a.avisos().at(-1), "Intentional anomaly ended.");
  a.va(10); assert.equal(a.avisos().at(-1), "Intentional anomaly: light, solar clock, ground scale.");
});

test("visual laws leave the physics text and the simulation's fingerprint alone, and bad values say where", () => {
  const fisica = { gravedad: 12, zonas: [{ ...box, gravedad: 5 }] };
  const con = { gravedad: 12, zonas: [{ ...box, ambiente: 0.2, hora: 1, ciclo: 5, sueloEscala: 9 }, { ...box, gravedad: 5, exposicion: 2 }] };
  assert.equal(fisicaActiva(leerLeyes(con, assert.fail), true, []), fisicaActiva(leerLeyes(fisica, assert.fail), true, []));
  const huella = (rules: object) => { const m = mundo(rules), a = m.entra(); a.va(0); m.pump(120); return hex(stateHash(m.inst.sim)); };
  assert.equal(huella(con), huella(fisica));
  for (const [k, v] of [["hora", 25], ["ciclo", -1], ["exposicion", 0], ["ambiente", "1"], ["sueloEscala", 21]] as const) {
    const errors: string[] = [];
    assert.equal(leerLeyes({ zonas: [{ ...box, [k]: v }] }, m => errors.push(m)).zonas.length, 0);
    assert.match(errors[0], new RegExp(`zonas\\[0\\]\\.${k}`));
  }
});
