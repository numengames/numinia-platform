// Who may do what at the instance's door, frozen: every message type a connection can send, in every standing it can have,
// and every way of saying who it is. A refactor of the entry must leave these tables exactly as they are.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Instance } from "../packages/instance/src/index.ts";
import { emitir, emitirAgente } from "../packages/instance/src/identidad.ts";
import type { InstanceOptions } from "../packages/instance/src/index.ts";
import { MSG, encodeInput, encodePing, encodeLatido, encodeReport, encodePase, encodeAceptar, encodeIdentityRequest, codificarVozSubida } from "../packages/net/src/index.ts";
import type { Transport } from "../packages/net/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";

const sign = signer("una-clave-de-prueba-larga-para-la-puerta");
const AHORA = Date.parse("2026-12-12T12:00:00Z"), DIA = Math.floor(AHORA / 86_400_000);

const NOMBRE = new Map<number, string>(Object.entries(MSG).map(([k, v]) => [v, k]));
const TRAMAS: [string, Uint8Array][] = [
  ["INPUT", encodeInput(1, 10, 0)], ["LATIDO", encodeLatido(false, true)], ["PING", encodePing(7)],
  ["FEATURE", new Uint8Array([MSG.FEATURE, 0])], ["IDENTITY", encodeIdentityRequest("")], ["PASE", encodePase("un.pase.x")!],
  ["VOICE", codificarVozSubida(1, 1, new Uint8Array([1, 2, 3]))!], ["VOZ_IA", new Uint8Array([MSG.VOZ_IA])],
  ["CORTAR_IA", new Uint8Array([MSG.CORTAR_IA])], ["PANTALLA", new Uint8Array([MSG.PANTALLA, 0])],
  ["CONDICIONES", new Uint8Array([MSG.CONDICIONES])], ["ACEPTAR", encodeAceptar({ versiones: { casa: "1" }, datos: [] })!],
  ["REPORT", encodeReport({ a: 1 })!], ["otro", new Uint8Array([200])],
];

type Caso = { puerta?: boolean; normas?: boolean; enlace?: string[]; billete?: string; funcion?: string; opts?: Partial<InstanceOptions> };

function mundo(c: Caso) {
  const hechos: string[] = [], enviados: string[] = [];
  const inst = new Instance({
    seed: 1, capacity: 8, k: 8, snapshotEvery: 2, identitySign: sign, now: () => AHORA, reloj: () => 1000, random: () => 0.5,
    exigirIdentidad: c.puerta, agentes: { sign, nombre: (id) => (id === "vigia" ? "Vigía" : null) },
    credencial: (_e, pase, invitado) => (pase === "pase.es.bueno" ? { id: "persona", nombre: "Persona" } : (hechos.push(`pase-rechazado:${invitado.id === "persona"}`), null)),
    renovarPase: () => { hechos.push("renovarPase"); return null; },
    onReport: () => hechos.push("onReport"), alEntrar: () => hechos.push("alEntrar"), billeteRechazado: () => hechos.push("billeteRechazado"),
    condiciones: { activa: !!c.normas, abierta: () => false, estado: () => ({ puerta: true, abierta: false, faltan: [] }) as never, aceptar: () => (hechos.push("aceptar"), { puerta: true, abierta: false, faltan: [] } as never) },
    ...c.opts,
  });
  Object.defineProperty(inst.features, "active", { value: true });
  inst.features.receive = () => (hechos.push("funcion"), true);
  inst.features.funcionDe = () => c.funcion ?? "dardos";
  inst.pantallasVivas.recibir = () => (hechos.push("pantalla"), true);
  let entrar: (b: Uint8Array) => void = () => {};
  const t: Transport = { onMessage: (f) => { entrar = f; }, send: (b) => { enviados.push(NOMBRE.get(b[0]) ?? String(b[0])); }, sentBytes: 0 };
  const entity = inst.connect(t, 0, undefined, c.enlace);
  return { inst, entity, hechos, enviados, decir: (b: Uint8Array) => entrar(b) };
}

/** What one frame did: the calls it reached, the answers it got, and every counter it moved. */
function efecto(c: Caso, trama: Uint8Array): string {
  const W = mundo(c);
  if (c.billete !== undefined) W.decir(encodeIdentityRequest(c.billete));
  const conn = () => W.inst.conns.find((x) => x.entity === W.entity);
  const foto = () => {
    const x = conn();
    return {
      bad: x?.bad ?? -1, cola: x?.queue.length ?? -1, latido: x?.latido ? 1 : 0, pase: x?.pase === undefined ? 0 : 1, quien: x?.who ? 1 : 0, dentro: W.inst.conns.length,
      ...W.inst.puertaStats, ...Object.fromEntries(Object.entries(W.inst.vozStats).map(([k, v]) => [`voz.${k}`, v])), ...Object.fromEntries(Object.entries(W.inst.vozIAStats).map(([k, v]) => [`vozIA.${k}`, v])),
    } as Record<string, number>;
  };
  // at the door the connection is not in `conns`: its counters read -1 until it comes in
  const antes = foto(), h = W.hechos.length, e = W.enviados.length;
  W.decir(trama);
  const despues = foto(), out: string[] = [];
  for (const k of Object.keys(despues)) if (despues[k] !== antes[k]) out.push(`${k}${despues[k] - antes[k] > 0 ? "+" : ""}${despues[k] - antes[k]}`);
  out.push(...W.hechos.slice(h), ...W.enviados.slice(e).map((n) => `>${n}`));
  return out.join(" ");
}

const tabla = (c: Caso) => Object.fromEntries(TRAMAS.map(([n, b]) => [n, efecto(c, b)]));

const ESTADOS: [string, Caso][] = [
  ["en la puerta", { puerta: true }],
  ["en la puerta, normas activas", { puerta: true, normas: true }],
  ["invitado sin aceptar", { normas: true, billete: "" }],
  ["invitado dentro", { billete: "" }],
  ["sin identificar", {}],
  ["IA con billete", { normas: true, billete: emitirAgente(sign, "vigia", DIA) }],
  ["visita de enlace, su función", { enlace: ["dardos"] }],
  ["visita de enlace, otra función", { enlace: ["dardos"], funcion: "chat" }],
  ["visita de enlace sin aceptar", { normas: true, enlace: ["dardos"] }],
];

const ESPERADO: Record<string, Record<string, string>> = {
  "en la puerta": {"INPUT":"","LATIDO":"","PING":">PONG","FEATURE":"","IDENTITY":"bad+1 cola+1 quien+1 dentro+1 alEntrar >CATALOG >IDENTITY","PASE":"","VOICE":"","VOZ_IA":"","CORTAR_IA":"","PANTALLA":"","CONDICIONES":"","ACEPTAR":"","REPORT":"","otro":""},
  "en la puerta, normas activas": {"INPUT":"","LATIDO":"","PING":">PONG","FEATURE":"","IDENTITY":"bad+1 cola+1 quien+1 dentro+1 alEntrar >CATALOG >IDENTITY >CONDICIONES","PASE":"","VOICE":"","VOZ_IA":"","CORTAR_IA":"","PANTALLA":"","CONDICIONES":"","ACEPTAR":"","REPORT":"","otro":""},
  "invitado sin aceptar": {"INPUT":"entradas+1","LATIDO":"latido+1","PING":">PONG","FEATURE":"funciones+1","IDENTITY":"bad+1","PASE":"bad+1","VOICE":"voz+1","VOZ_IA":"voz+1","CORTAR_IA":"voz+1","PANTALLA":"voz+1","CONDICIONES":">CONDICIONES","ACEPTAR":"aceptaciones+1 aceptar >CONDICIONES","REPORT":"onReport","otro":"bad+1"},
  "invitado dentro": {"INPUT":"cola+1","LATIDO":"latido+1","PING":">PONG","FEATURE":"funcion","IDENTITY":"bad+1","PASE":"bad+1","VOICE":"voz.recibidas+1","VOZ_IA":"bad+1","CORTAR_IA":"bad+1","PANTALLA":"pantalla","CONDICIONES":">CONDICIONES","ACEPTAR":"aceptaciones+1 aceptar >CONDICIONES","REPORT":"onReport","otro":"bad+1"},
  "sin identificar": {"INPUT":"cola+1","LATIDO":"latido+1","PING":">PONG","FEATURE":"funcion","IDENTITY":"quien+1 >IDENTITY","PASE":"pase+1","VOICE":"voz.recibidas+1","VOZ_IA":"bad+1","CORTAR_IA":"bad+1","PANTALLA":"pantalla","CONDICIONES":">CONDICIONES","ACEPTAR":"bad+1 malas+1","REPORT":"onReport","otro":"bad+1"},
  "IA con billete": {"INPUT":"cola+1","LATIDO":"latido+1","PING":">PONG","FEATURE":"funcion","IDENTITY":"bad+1","PASE":"renovarPase","VOICE":"voz.recibidas+1","VOZ_IA":"bad+1","CORTAR_IA":"bad+1","PANTALLA":"pantalla","CONDICIONES":">CONDICIONES","ACEPTAR":"bad+1 malas+1","REPORT":"onReport","otro":"bad+1"},
  "visita de enlace, su función": {"INPUT":"bad+1","LATIDO":"latido+1","PING":">PONG","FEATURE":"funcion","IDENTITY":"quien+1 >IDENTITY","PASE":"pase+1","VOICE":"bad+1","VOZ_IA":"bad+1","CORTAR_IA":"bad+1","PANTALLA":"bad+1","CONDICIONES":">CONDICIONES","ACEPTAR":"bad+1 malas+1","REPORT":"onReport","otro":"bad+1"},
  "visita de enlace, otra función": {"INPUT":"bad+1","LATIDO":"latido+1","PING":">PONG","FEATURE":"bad+1","IDENTITY":"quien+1 >IDENTITY","PASE":"pase+1","VOICE":"bad+1","VOZ_IA":"bad+1","CORTAR_IA":"bad+1","PANTALLA":"bad+1","CONDICIONES":">CONDICIONES","ACEPTAR":"bad+1 malas+1","REPORT":"onReport","otro":"bad+1"},
  "visita de enlace sin aceptar": {"INPUT":"bad+1","LATIDO":"latido+1","PING":">PONG","FEATURE":"funciones+1","IDENTITY":"quien+1 >IDENTITY >CONDICIONES","PASE":"pase+1","VOICE":"bad+1","VOZ_IA":"bad+1","CORTAR_IA":"bad+1","PANTALLA":"bad+1","CONDICIONES":">CONDICIONES","ACEPTAR":"bad+1 malas+1","REPORT":"onReport","otro":"bad+1"},
};

test("every message type, in every standing: the same is let through and refused", () => {
  const real = Object.fromEntries(ESTADOS.map(([n, c]) => [n, tabla(c)]));
  assert.deepEqual(real, ESPERADO);
});

/** Says who it is with `token` (after `pase`, if any) and reports how it ended. */
function presentarse(token: string, pase?: string, c: Caso = { puerta: true }): string {
  const W = mundo(c);
  if (pase !== undefined) W.decir(encodePase(pase)!);
  W.decir(encodeIdentityRequest(token));
  const x = W.inst.conns.find((o) => o.entity === W.entity);
  return [`dentro=${W.inst.conns.length}`, `puerta=${W.inst.enPuerta}`, `quien=${x?.who ? `${x.who.id.startsWith("persona") || x.who.id === "vigia" || x.who.ia ? x.who.id : "invitado"}${x.who.ia ? "·ia" : ""}` : "-"}`, `bad=${x?.bad ?? "-"}`, ...W.hechos, ...W.enviados.map((n) => `>${n}`)].join(" ");
}

const ESPERADO_IDENTIDAD: Record<string, string> = {
  "sin billete": "dentro=1 puerta=0 quien=invitado bad=0 alEntrar >WELCOME >CATALOG >IDENTITY",
  "billete de invitado": "dentro=1 puerta=0 quien=invitado bad=0 alEntrar >WELCOME >CATALOG >IDENTITY",
  "billete falso": "dentro=1 puerta=0 quien=invitado bad=0 alEntrar >WELCOME >CATALOG >IDENTITY",
  "agente": "dentro=1 puerta=0 quien=ia-vigia·ia bad=0 alEntrar >WELCOME >CATALOG >IDENTITY",
  "agente que no es del mundo": "dentro=0 puerta=1 quien=- bad=- billeteRechazado >WELCOME",
  "agente mal firmado": "dentro=0 puerta=1 quien=- bad=- billeteRechazado >WELCOME",
  "agente sin agentes": "dentro=0 puerta=1 quien=- bad=- billeteRechazado >WELCOME",
  "de fuera, bueno": "dentro=1 puerta=0 quien=ia-externo·ia bad=0 alEntrar >WELCOME >CATALOG >IDENTITY",
  "de fuera, rechazado": "dentro=0 puerta=1 quien=- bad=- billeteRechazado >WELCOME",
  "de fuera, sin puerta para agentes": "dentro=0 puerta=1 quien=- bad=- billeteRechazado >WELCOME",
  "pase aceptado": "dentro=1 puerta=0 quien=persona bad=0 alEntrar >WELCOME >CATALOG >IDENTITY",
  "pase rechazado": "dentro=1 puerta=0 quien=invitado bad=0 pase-rechazado:false alEntrar >WELCOME >CATALOG >IDENTITY",
  "pase sin mundo que lo tome": "dentro=1 puerta=0 quien=invitado bad=0 alEntrar >WELCOME >CATALOG >IDENTITY",
  "dirección sin más identidades": "dentro=0 puerta=1 quien=- bad=- >WELCOME",
  "dirección sin más identidades, con pase": "dentro=1 puerta=0 quien=persona bad=0 alEntrar >WELCOME >CATALOG >IDENTITY",
  "servidor sin identidades": "dentro=1 puerta=0 quien=- bad=1 >WELCOME >CATALOG",
};

test("every way of saying who one is: the same is accepted and refused", () => {
  const externos = { verificar: (t: string) => (t === "a2.bueno" ? { id: "externo", nombre: "Externo" } : null) };
  const real: Record<string, string> = {
    "sin billete": presentarse(""),
    "billete de invitado": presentarse(emitir(sign, "abcdef012345", DIA)),
    "billete falso": presentarse("g1.falso"),
    "agente": presentarse(emitirAgente(sign, "vigia", DIA)),
    "agente que no es del mundo": presentarse(emitirAgente(sign, "intruso", DIA)),
    "agente mal firmado": presentarse("a1.falso"),
    "agente sin agentes": presentarse(emitirAgente(sign, "vigia", DIA), undefined, { puerta: true, opts: { agentes: undefined } }),
    "de fuera, bueno": presentarse("a2.bueno", undefined, { puerta: true, opts: { externos } }),
    "de fuera, rechazado": presentarse("a2.malo", undefined, { puerta: true, opts: { externos } }),
    "de fuera, sin puerta para agentes": presentarse("a2.bueno"),
    "pase aceptado": presentarse("", "pase.es.bueno"),
    "pase rechazado": presentarse("", "pase.es.malo"),
    "pase sin mundo que lo tome": presentarse("", "pase.es.bueno", { puerta: true, opts: { credencial: undefined } }),
    "dirección sin más identidades": presentarse("", undefined, { puerta: true, opts: { nuevaIdentidad: () => false } }),
    "dirección sin más identidades, con pase": presentarse("", "pase.es.bueno", { puerta: true, opts: { nuevaIdentidad: () => false } }),
    "servidor sin identidades": presentarse("", undefined, { opts: { identitySign: undefined } }),
  };
  assert.deepEqual(real, ESPERADO_IDENTIDAD);
});
