// A07-M11B — an inhabitant AI building on someone's request can take back its own cables and switches: only its own, only while the
// request is open and the person may still do it; the person can take them back too, on their one pile. Headless, 20 Hz ticks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { emitirAgente, today } from "../packages/instance/src/identidad.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { Cuerpo } from "../packages/agent/src/index.ts";
import { Obra } from "../packages/agent/src/obra.ts";
import { defineFeature, serverPart } from "../packages/feature/src/index.ts";
import type { ServerApi } from "../packages/feature/src/index.ts";
import { crearDisparadores } from "../features/disparadores/server.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import { ENCARGO_TICKS } from "../features/objetos/feature.ts";
import { crearTrepar } from "../features/trepar/server.ts";

const guests = signer("una-clave-de-invitados-larga"), agents = signer("otra-clave-de-agentes-larga");
const NOW = Date.parse("2026-12-08T12:00:00Z");
const rolesFalso = serverPart(defineFeature({ id: "roles", version: 1, describe: "test stand-in for the roles feature's event «ia»",
  events: { ia: { describe: "an AI is here", fields: { quien: { kind: "int", min: 0, max: 65535 }, escalon: { kind: "int", min: 0, max: 4, default: 0 } }, announce: "silent" } } }),
(api: ServerApi) => { api.onIdentify((e, w) => { if (w.id.startsWith("ia-")) api.emit("ia", { quien: e, escalon: 4 }, "server"); }); });
const cable = { disparador: "tres", nombre: "tres", tipo: "boton", x: 2, y: 0, z: 0, radio: 2, frase: "E: pulsar", senal: "", cooldown: 0, unSoloUso: false, invisible: false, receptores: JSON.stringify([{ accion: "suena", sonido: "din" }]) };

function mundo() {
  const no = new Set<string>(); // «<person id> <permission>» taken away
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: [crearObjetos(), crearDisparadores({ disparadores: [] }), crearTrepar(), rolesFalso], log: () => {}, identitySign: guests, now: () => NOW,
    agentes: { sign: agents, nombre: (id) => id }, puede: (w, accion) => !no.has(`${w?.id} ${accion}`) });
  const pumps: (() => void)[] = [], rechazos = new Map<object, string[]>();
  const oir = (s: ClientSession) => { const l: string[] = []; rechazos.set(s, l); s.features.tap((_f, e, m) => { if (e === "rechazado") l.push(String(m.motivo)); }); };
  const t = inst.join(0);
  let k: string | null = null;
  const ana = new ClientSession(t, { identity: { load: () => k, save: (x) => { k = x; } } });
  oir(ana); pumps.push(() => { t.flush(); ana.tick(0, 0); });
  const ia = (id: string) => { const lt = inst.join(0), c = new Cuerpo(lt, emitirAgente(agents, id, today(NOW))); oir(c.s); pumps.push(() => { lt.flush(); c.paso(); }); return c; };
  const lia = ia("lia"), otra = ia("otra");
  const pump = (n = 8) => { for (let i = 0; i < n; i++) { for (const p of pumps) p(); inst.tick(); } };
  pump();
  for (const e of [ana.entity, lia.entidad, otra.entidad]) { inst.sim.tf.cols.x[e] = fx(0); inst.sim.tf.cols.z[e] = fx(0); }
  pump();
  const pide = (s: ClientSession, pieza: string, verbo: string, m: Record<string, unknown> = {}) => { const r = s.features.send(pieza, verbo, m as never); assert.equal(r.ok, true, `${pieza}.${verbo}: ${JSON.stringify(r)}`); pump(); };
  const encargar = (c: Cuerpo) => { const antes = rechazos.get(c.s)!.length; pide(c.s, "objetos", "encargo", { por: ana.entity, tope: 5 }); assert.deepEqual(rechazos.get(c.s)!.slice(antes), [], "the request opened"); };
  const hay = () => ana.features.stateOf("disparadores").has("tres");
  const trepa = () => (ana.features.stateOf("trepar").get("mundo") as { activa?: boolean } | undefined)?.activa ?? false;
  const deshacer = (s: ClientSession) => pide(s, "objetos", "deshacer"), rehacer = (s: ClientSession) => pide(s, "objetos", "rehacer");
  const ultimo = (s: ClientSession) => rechazos.get(s)!.at(-1) ?? "";
  return { ana, lia, otra, no, pump, pide, encargar, hay, trepa, deshacer, rehacer, ultimo };
}

test("A07-M11B 1: under a request the AI creates a cable and flips a switch, then undoes and redoes both, with a receipt", async () => {
  const m = mundo(), obra = new Obra(m.lia);
  m.encargar(m.lia);
  const base = m.trepa();
  m.pide(m.lia.s, "disparadores", "crearDisparador", cable);
  m.pide(m.lia.s, "trepar", "encender", { activa: !base });
  assert.ok(m.hay() && m.trepa() !== base);
  const hacer = async (accion: "deshacer" | "rehacer") => {
    if (accion === "rehacer") return m.rehacer(m.lia.s);
    const p = obra.hacer("deshacer", {}); m.pump();
    assert.equal((await p).ok, true);
  };
  await hacer("deshacer"); assert.equal(m.trepa(), base);
  await hacer("deshacer"); assert.equal(m.hay(), false);
  await hacer("rehacer"); await hacer("rehacer");
  assert.ok(m.hay() && m.trepa() !== base);
});

test("A07-M11B 2: the AI never takes back what the person did by hand, nor what another AI did", () => {
  const m = mundo();
  m.encargar(m.lia);
  m.pide(m.lia.s, "disparadores", "crearDisparador", cable);
  m.encargar(m.otra); m.deshacer(m.otra.s);
  assert.ok(m.hay(), "another AI serving the same person");
  assert.match(m.ultimo(m.otra.s), /yo te haya colocado/);
  const base = m.trepa();
  m.pide(m.ana, "trepar", "encender", { activa: !base });
  m.encargar(m.lia); m.deshacer(m.lia.s);
  assert.ok(m.trepa() !== base && m.hay(), "the person's own switch stays, and so does what lies under it");
  assert.match(m.ultimo(m.lia.s), /yo te haya colocado/);
});

test("A07-M11B 3: the person takes back and redoes what the AI did for them, in the order made", () => {
  const m = mundo();
  m.encargar(m.lia);
  m.pide(m.lia.s, "disparadores", "crearDisparador", cable);
  const base = m.trepa();
  m.pide(m.ana, "trepar", "encender", { activa: !base });
  m.encargar(m.lia);
  m.pide(m.lia.s, "disparadores", "activar", { disparador: "tres", si: false });
  const activa = () => (m.ana.features.stateOf("disparadores").get("tres") as { activa?: boolean } | undefined)?.activa;
  m.deshacer(m.ana); assert.ok(activa() === true && m.trepa() !== base);
  m.deshacer(m.ana); assert.ok(m.hay() && m.trepa() === base);
  m.deshacer(m.ana); assert.equal(m.hay(), false);
  m.rehacer(m.ana); m.rehacer(m.ana); m.rehacer(m.ana);
  assert.ok(activa() === false && m.trepa() !== base);
});

test("A07-M11B 4: an expired request, or a permission the person or the AI lost, refuses and says why; the entry is kept", () => {
  const m = mundo(), persona = m.ana.who!.id;
  m.encargar(m.lia);
  m.pide(m.lia.s, "disparadores", "crearDisparador", cable);
  m.pump(ENCARGO_TICKS + 5); m.deshacer(m.lia.s);
  assert.ok(m.hay()); assert.match(m.ultimo(m.lia.s), /encargo ya terminó/);
  m.encargar(m.lia);
  for (const [quien, motivo] of [[persona, /Tú no puedes construir/], ["ia-lia", /./]] as const) {
    m.no.add(`${quien} construir`); m.deshacer(m.lia.s);
    assert.ok(m.hay()); assert.match(m.ultimo(m.lia.s), motivo);
    m.no.clear();
  }
  m.deshacer(m.lia.s); assert.equal(m.hay(), false, "the entry was kept");
  const base = m.trepa();
  m.pide(m.lia.s, "trepar", "encender", { activa: !base });
  m.no.add(`${persona} dirigir`); m.no.add(`${persona} mandar`); m.encargar(m.lia); m.deshacer(m.lia.s);
  assert.ok(m.trepa() !== base, "the AI never gets more than the person has"); assert.match(m.ultimo(m.lia.s), /no puedes encender/);
});
