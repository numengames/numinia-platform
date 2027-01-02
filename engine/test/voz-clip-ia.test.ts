// consola-ia story 3: «Record». A person's voice clip for ONE AI (wire type 18): the message (encode/decode, caps, bad shapes), the server's relay
// (only the AI whose bubble holds the person; a neighbour in the same bubble hears nothing; leaving mid-clip stops it; no clip kept; refusals say why),
// the bridge's ear (with and without a speech engine, the line that goes back, the words reaching the brain as a call «with its voice»), the Keymap
// action and the page's recording state. No microphone, no model: the engine's ear is a stub.
import "./en-castellano.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { defineFeature, serverPart } from "../packages/feature/src/index.ts";
import type { ServerApi } from "../packages/feature/src/index.ts";
import { encodePase } from "../packages/net/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { crearRoles } from "../packages/server/src/roles-mundo.ts";
import { leerClave } from "../packages/server/src/pase.ts";
import chatServer from "../features/chat/server.ts";
import iaServer from "../features/ia/server.ts";
import { crearBurbuja } from "../features/burbuja/server.ts";
import { CADA_TICKS } from "../features/burbuja/feature.ts";
import { keeper, b64 } from "./util/base.ts";

const par = generateKeyPairSync("ed25519");
const RAW = b64(Buffer.from(par.publicKey.export({ format: "jwk" }).x as string, "base64url"));
const KID = createHash("sha256").update(Buffer.from(RAW, "base64url")).digest("hex").slice(0, 8);
const CLAVE = (() => { const r = leerClave(RAW); assert.ok(r.ok); return r.value; })();
const MUNDO = "agora-plaza";
const T0 = Date.parse("2026-10-16T10:00:00Z");
const sub = (c: string) => `a_${c.repeat(16)}`;

function paseIA(t: number, o: Record<string, unknown> = {}): string {
  const s = Math.floor(t / 1000);
  const payload = { v: 1, iss: "numinia.com", aud: MUNDO, sub: sub("ab"), org: "org-1", perm: ["enter-worlds"], height: 0, roles: [{ name: "Guía", color: "#112233" }], name: "Ada", kind: "agent", state: "activa", iat: s, exp: s + 600, ...o };
  const firmado = `${b64(JSON.stringify({ alg: "EdDSA", typ: "numinia-world-pass", kid: KID }))}.${b64(JSON.stringify(payload))}`;
  return `${firmado}.${b64(sign(null, Buffer.from(firmado), par.privateKey))}`;
}

type Evento = { ev: string; m: Record<string, unknown> };

/** A world with the roles feature (real passes), the bubble, and a probe that hears the bubble's server-side events the way S10 will. */
function mundo(o: { capacity?: number; burbuja?: ReturnType<typeof crearBurbuja> } = {}) {
  let ahora = T0;
  const log: string[] = [];
  const b = o.burbuja ?? crearBurbuja();
  const eventos: Evento[] = [];
  const sonda = serverPart(defineFeature({ id: "sonda", version: 1, describe: "test probe: records the bubble's server-side events" }), (api: ServerApi) => {
    for (const ev of ["entraEnBurbuja", "saleDeBurbuja", "entras", "sales"]) api.listen("burbuja", ev, (m) => { eventos.push({ ev, m: { ...m } }); return true; });
  });
  const firma = signer("una-clave-de-prueba-larga");
  const roles = crearRoles({ construir: false, admin: "codigo-de-administracion-largo", firmar: firma, pase: { ...PASE_HOY, clave: CLAVE, mundo: MUNDO, org: "org-1" }, cerrar: (e) => inst.disconnect(e), ahora: () => ahora, log: (l) => log.push(l) });
  const inst: Instance = new Instance({ seed: 1, capacity: o.capacity ?? 32, k: 50, snapshotEvery: 2, features: [chatServer, iaServer, b.part, sonda, roles.part], log: (l) => log.push(l), identitySign: firma, puede: (w, a) => roles.puede(w, a), credencial: roles.credencial, renovarPase: roles.renovar });
  const ias: ReturnType<Instance["join"]>[] = [];
  const sesionesIA = new Map<number, ClientSession>(); // an AI's page, only when a test asks for it (`ia(…, { pagina: true })`)
  const personas: { t: ReturnType<Instance["join"]>; s: ClientSession }[] = [];
  const fijos = new Map<number, [number, number, number]>();
  const poner = (e: number, x: number, z: number, y = 0): void => { fijos.set(e, [x, y, z]); inst.sim.tf.cols.x[e] = fx(x); inst.sim.tf.cols.y[e] = fx(y); inst.sim.tf.cols.z[e] = fx(z); inst.sim.mo.cols.vy[e] = 0; };
  const pump = (n = CADA_TICKS): void => {
    for (let k = 0; k < n; k++) {
      for (const g of ias) g.flush();
      for (const p of personas) p.t.flush();
      for (const [e, [x, y, z]] of fijos) { if (!inst.sim.world.alive[e]) { fijos.delete(e); continue; } inst.sim.tf.cols.x[e] = fx(x); inst.sim.tf.cols.y[e] = fx(y); inst.sim.tf.cols.z[e] = fx(z); inst.sim.mo.cols.vy[e] = 0; }
      inst.tick();
      for (const p of personas) { p.t.flush(); p.s.tick(0, 0); }
      for (const g of ias) g.flush();
      for (const sIA of sesionesIA.values()) sIA.tick(0, 0);
    }
  };
  /** A person (a page with its own session). Far away from everything until placed. */
  const persona = (x = 500, z = 500) => {
    const t = inst.join(personas.length + ias.length), s = new ClientSession(t, { features: [], identity: keeper() });
    personas.push({ t, s }); pump(2);
    const e = s.entity; poner(e, x, z); pump(1);
    return { t, s, e };
  };
  /** An organization's AI with a pass (the bubble comes from its `ia` block, or is the house one). */
  const ia = (token: string, x = 0, z = 0, y = 0, pagina = false) => {
    const t = inst.join(personas.length + ias.length); ias.push(t);
    const e = inst.conns.at(-1)!.entity;
    if (pagina) sesionesIA.set(e, new ClientSession(t, { features: [] }));
    pump(2);
    inst.identificar(e, "", token); pump(2);
    poner(e, x, z, y); pump(1);
    return { t, e };
  };
  const notas = (p: { s: ClientSession }): string[] => p.s.features.announcements.map((a) => a.text);
  const de = (ev: string, quien?: number) => eventos.filter((x) => x.ev === ev && (quien === undefined || x.m.quien === quien));
  const estado = () => personas[0]?.s.features.stateOf("burbuja") ?? new Map();
  return { inst, roles, b, eventos, log, poner, pump, persona, ia, notas, de, estado, sesionesIA, reloj: (ms: number) => { ahora = ms; }, enviarPase: (t: ReturnType<Instance["join"]>, token: string) => { t.send(encodePase(token)!, true); pump(2); } };
}

import {
  VOZIA_CLIP_MAX, VOZIA_CLIP_S, VOZIA_ENTENDIDO, VOZIA_FALLO, VOZIA_FIN, VOZIA_FUERA, VOZIA_HZ, VOZIA_INICIO, VOZIA_LARGO, VOZIA_LINEA, VOZIA_NO_ENTENDI, VOZIA_ORDEN, VOZIA_PIEZA_MAX,
  VOZIA_SIN_OIDO, VOZIA_TEXTO_MAX, VOZIA_TIPO, MSG, aMulaw, codificarVozIALinea, codificarVozIAPieza, leerVozIA, trocearVozIA,
} from "../packages/net/src/index.ts";
import type { VozIAMensaje } from "../packages/net/src/index.ts";
import { OIDO_NADA, ReceptorClips, oirClip, pcmDeMulaw, textoDeOido } from "../packages/agent/src/oido-ia.ts";
import { crearGrabacion, palabrasDeLinea, aceptarAvisoVoz, avisoVozAceptado, CLAVE_AVISO_VOZ } from "../apps/plaza/consola-ia-grabar.ts";
import { textos } from "../apps/plaza/consola-ia-nucleo.ts";
import { crearTeclas } from "../apps/plaza/teclas.ts";

const clip = (n: number, v = 0x55): Uint8Array => new Uint8Array(n).fill(v);

// ---------- the message ----------
test("voz-ia: type 18 is new and additive; the constants are the story's (20 s, 16 kHz, one byte a sample, a piece under the 1 KiB frame)", () => {
  assert.equal(MSG.VOZ_IA, 18); assert.equal(VOZIA_TIPO, 18);
  assert.equal(new Set(Object.values(MSG)).size, Object.values(MSG).length, "no two message types share a number");
  assert.equal(VOZIA_CLIP_S, 20); assert.equal(VOZIA_HZ, 16000); assert.equal(VOZIA_CLIP_MAX, 320000);
  assert.ok(VOZIA_PIEZA_MAX + 4 <= 1024);
});

test("voz-ia: a piece and a line encode and decode back; bad shapes are refused, never thrown", () => {
  const p = codificarVozIAPieza(VOZIA_INICIO | VOZIA_FIN, 513, clip(5, 9))!;
  assert.deepEqual([...p.subarray(0, 4)], [18, 3, 2, 1]);
  assert.deepEqual(leerVozIA(p), { tipo: "pieza", inicio: true, fin: true, entidad: 513, datos: clip(5, 9) });
  const l = codificarVozIALinea(VOZIA_ENTENDIDO, 7, "hola «ñ» 👋")!;
  assert.deepEqual(leerVozIA(l), { tipo: "linea", codigo: VOZIA_ENTENDIDO, entidad: 7, texto: "hola «ñ» 👋" });
  assert.equal(codificarVozIAPieza(0, 1, clip(VOZIA_PIEZA_MAX + 1)), null, "a piece over the cap");
  assert.equal(codificarVozIAPieza(0, 1, new Uint8Array(0)), null, "an empty piece that does not end the clip");
  assert.equal(codificarVozIAPieza(8, 1, clip(3)), null, "an unknown flag");
  assert.equal(codificarVozIAPieza(0, 70000, clip(3)), null, "an entity that is not a u16");
  assert.equal(codificarVozIALinea(32, 1), null);
  assert.equal(leerVozIA(new Uint8Array([18, 0, 0])), null, "too short");
  assert.equal(leerVozIA(new Uint8Array([11, 0, 0, 1, 5])), null, "another type");
  assert.equal(leerVozIA(new Uint8Array([18, 4, 0, 1, 5])), null, "an unknown flag");
  assert.equal(leerVozIA(new Uint8Array([18, 0, 0, 1])), null, "an empty piece without FIN");
  assert.deepEqual(leerVozIA(new Uint8Array([18, VOZIA_FIN, 0, 1])), { tipo: "pieza", inicio: false, fin: true, entidad: 1, datos: new Uint8Array(0) });
  assert.equal(leerVozIA(Uint8Array.from([18, VOZIA_LINEA, 0, 1, ...new Uint8Array(VOZIA_TEXTO_MAX + 1).fill(97)])), null, "a line over the cap");
  const largo = leerVozIA(codificarVozIALinea(VOZIA_ENTENDIDO, 1, "é".repeat(500))!)!;
  assert.ok(largo.tipo === "linea" && new TextEncoder().encode(largo.texto).length <= VOZIA_TEXTO_MAX && !largo.texto.includes("\ufffd"), "a long text is cut on a character, not in the middle of one");
});

test("voz-ia: a clip is cut into ordered pieces (INICIO first, FIN last); empty and over-20-s clips are refused", () => {
  const m = trocearVozIA(9, [clip(1000), clip(1000), clip(500)])!;
  assert.deepEqual(m.map((b) => b.length - 4), [960, 960, 580]);
  const l = m.map((b) => leerVozIA(b)!) as Extract<VozIAMensaje, { tipo: "pieza" }>[];
  assert.deepEqual(l.map((x) => [x.inicio, x.fin, x.entidad]), [[true, false, 9], [false, false, 9], [false, true, 9]]);
  assert.equal(l.reduce((n, x) => n + x.datos.length, 0), 2500);
  assert.deepEqual(trocearVozIA(9, [clip(10)])!.map((b) => b[1]), [3], "one piece is both the start and the end");
  assert.equal(trocearVozIA(9, []), null); assert.equal(trocearVozIA(9, [new Uint8Array(0)]), null);
  assert.ok(trocearVozIA(9, [clip(VOZIA_CLIP_MAX)]), "exactly 20 s fits");
  assert.equal(trocearVozIA(9, [clip(VOZIA_CLIP_MAX + 1)]), null, "20 s and a sample does not");
});

// ---------- the server's relay ----------
function escena(o: { sinVoz?: boolean } = {}) {
  const W = mundo();
  const ana = W.persona(0, 2), luis = W.persona(0, 3), lejos = W.persona(0, 90);
  const ada = W.ia(paseIA(T0), 0, 0, 0, true), bea = W.ia(paseIA(T0, { sub: sub("cd"), name: "Bea" }), 60, 0, 0, true);
  W.pump();
  const recibido = { ada: [] as VozIAMensaje[], bea: [] as VozIAMensaje[], ana: [] as VozIAMensaje[], luis: [] as VozIAMensaje[], lejos: [] as VozIAMensaje[] };
  W.sesionesIA.get(ada.e)!.onVozIA = (m) => recibido.ada.push(m); W.sesionesIA.get(bea.e)!.onVozIA = (m) => recibido.bea.push(m);
  ana.s.onVozIA = (m) => recibido.ana.push(m); luis.s.onVozIA = (m) => recibido.luis.push(m); lejos.s.onVozIA = (m) => recibido.lejos.push(m);
  void o;
  return { W, ana, luis, lejos, ada, bea, recibido };
}
const juntar = (xs: VozIAMensaje[]): number => xs.reduce((n, x) => n + (x.tipo === "pieza" ? x.datos.length : 0), 0);

test("voz-ia relay: the clip of a person inside Ada's bubble reaches ADA only, whole and in order, marked with who sent it; the neighbour in the same bubble and everybody else hear nothing", () => {
  const { W, ana, luis, lejos, ada, bea, recibido } = escena();
  assert.deepEqual(W.b.dentroDeBurbuja(ada.e).sort(), [ana.e, luis.e].sort(), "Luis is in the same bubble: still he hears nothing");
  assert.equal(ana.s.sendVozIA(ada.e, [clip(1000, 1), clip(1500, 2)]), true);
  W.pump(2);
  const piezas = recibido.ada as Extract<VozIAMensaje, { tipo: "pieza" }>[];
  assert.deepEqual(piezas.map((p) => [p.inicio, p.fin, p.entidad, p.datos.length]), [[true, false, ana.e, 960], [false, false, ana.e, 960], [false, true, ana.e, 580]]);
  assert.equal(piezas[0].datos[0], 1); assert.equal(piezas[2].datos.at(-1), 2);
  for (const quien of ["bea", "ana", "luis", "lejos"] as const) assert.deepEqual(recibido[quien], [], `${quien} receives nothing`);
  assert.equal(W.inst.vozIAStats.clips, 1); assert.equal(W.inst.vozIAStats.bytes, 2500);
  void lejos; void bea;
});

test("voz-ia relay: not inside the bubble, an entity that is not an AI, or an AI that does not exist → refused with a reason, nothing delivered", () => {
  const { W, ana, lejos, ada, bea, recibido } = escena();
  const refusos = (s: { onVozIA: ((m: VozIAMensaje) => void) | null }) => { const l: VozIAMensaje[] = []; s.onVozIA = (m) => l.push(m); return l; };
  const dellejos = refusos(lejos.s);
  assert.equal(lejos.s.sendVozIA(ada.e, [clip(100)]), true, "the page may try");
  W.pump(2);
  assert.deepEqual(dellejos.map((m) => m.tipo === "linea" && [m.codigo, m.entidad]), [[VOZIA_FUERA, ada.e]], "90 m away, not in the bubble");
  const deana = refusos(ana.s);
  ana.s.sendVozIA(bea.e, [clip(100)]); ana.s.sendVozIA(ana.e, [clip(100)]); ana.s.sendVozIA(4000, [clip(100)]); // Bea is 60 m off; herself; nobody
  W.pump(2);
  assert.deepEqual(deana.map((m) => m.tipo === "linea" && m.codigo), [VOZIA_FUERA, VOZIA_FUERA, VOZIA_FUERA]);
  for (const k of ["ada", "bea", "lejos"] as const) assert.deepEqual(recibido[k], [], `${k}: nothing`);
  assert.equal(W.inst.vozIAStats.clips, 0); assert.equal(W.inst.vozIAStats.rechazados, 4);
});

test("voz-ia relay: a clip over 20 s stops being forwarded and the sender is told; the piece out of order is refused; an AI sends no clips", () => {
  const { W, ana, ada, recibido } = escena();
  const dicho: VozIAMensaje[] = []; ana.s.onVozIA = (m) => dicho.push(m);
  // a hand-made clip of 21 s: the page's own limit is bypassed, the server's still holds
  const crudas = []; for (let p = 0; p < VOZIA_CLIP_MAX + 2000; p += 960) crudas.push(codificarVozIAPieza((p === 0 ? VOZIA_INICIO : 0), ada.e, clip(960))!);
  for (const b of crudas) (ana.t as unknown as { send(b: Uint8Array, r: boolean): void }).send(b, true);
  W.pump(3);
  assert.ok(dicho.some((m) => m.tipo === "linea" && m.codigo === VOZIA_LARGO), "told it was too long");
  assert.ok(juntar(recibido.ada) <= VOZIA_CLIP_MAX, `at most the cap went through (${juntar(recibido.ada)})`);
  const crudo = (b: Uint8Array) => (ana.t as unknown as { send(b: Uint8Array, r: boolean): void }).send(b, true);
  crudo(codificarVozIAPieza(VOZIA_FIN, ada.e, clip(10))!); W.pump(2); // the end of that long clip: closes it
  dicho.length = 0;
  crudo(codificarVozIAPieza(VOZIA_FIN, ada.e, clip(10))!); // the end of a clip that never began
  W.pump(2);
  assert.ok(dicho.some((m) => m.tipo === "linea" && m.codigo === VOZIA_ORDEN), "a piece with no start");
  recibido.ada.length = 0;
  const adaSesion = W.sesionesIA.get(ada.e)!; // an AI cannot send a clip to a person
  const antes = W.inst.vozIAStats.clips;
  (adaSesion as unknown as { t: { send(b: Uint8Array, r: boolean): void } }).t.send(codificarVozIAPieza(VOZIA_INICIO | VOZIA_FIN, ana.e, clip(10))!, true);
  W.pump(2);
  assert.equal(W.inst.vozIAStats.clips, antes); assert.deepEqual(recibido.ana, []);
});

test("voz-ia relay: walking out of the bubble in the middle of a clip stops it (what was said after is not delivered)", () => {
  const { W, ana, ada, recibido } = escena();
  const piezas = trocearVozIA(ada.e, [clip(960 * 3)])!;
  const crudo = (b: Uint8Array) => (ana.t as unknown as { send(b: Uint8Array, r: boolean): void }).send(b, true);
  crudo(piezas[0]); W.pump(2);
  W.poner(ana.e, 0, 80); W.pump(); // out
  assert.ok(!W.b.dentroDeBurbuja(ada.e).includes(ana.e));
  crudo(piezas[1]); crudo(piezas[2]); W.pump(2);
  assert.equal(juntar(recibido.ada), 960, "only the first piece, sent while she was inside");
});

test("voz-ia relay: the AI's line goes back to the person it came from, alone, and only while that person is inside; the world's own codes cannot be forged by an AI", () => {
  const { W, ana, luis, ada, recibido } = escena();
  const sA = W.sesionesIA.get(ada.e)!;
  assert.equal(sA.responderVozIA(ana.e, VOZIA_ENTENDIDO, "abre la puerta"), true);
  W.pump(2);
  assert.deepEqual(recibido.ana, [{ tipo: "linea", codigo: VOZIA_ENTENDIDO, entidad: ada.e, texto: "abre la puerta" }]);
  assert.deepEqual(recibido.luis, [], "Luis, in the same bubble, is not told what Ana said");
  assert.equal(sA.responderVozIA(ana.e, VOZIA_FUERA, "forged"), true);
  W.pump(2);
  assert.equal(recibido.ana.length, 1, "a world code from an AI is dropped");
  W.poner(luis.e, 0, 80); W.pump();
  sA.responderVozIA(luis.e, VOZIA_ENTENDIDO, "ya no estás"); W.pump(2);
  assert.deepEqual(recibido.luis, [], "he left the bubble: nothing for him");
  assert.equal(W.inst.vozIAStats.lineas, 1);
});

test("voz-ia relay: nothing of a clip is kept (the counters are the whole of what lives on the instance)", () => {
  const { W, ana, ada } = escena();
  ana.s.sendVozIA(ada.e, [clip(500)]); W.pump(2);
  const inst = W.inst as unknown as Record<string, unknown>;
  assert.deepEqual(Object.keys(W.inst.vozIAStats).sort(), ["bytes", "clips", "cortes", "lineas", "rechazados"]);
  for (const c of W.inst.conns) assert.equal((c as unknown as { vozIA?: unknown }).vozIA, undefined, "the clip's record is gone once its last piece went through");
  void inst;
});

// ---------- the bridge's ear ----------
test("oido: pieces put together per person, in memory; a start resets, a half clip is forgotten, the cap holds", () => {
  const r = new ReceptorClips();
  const pz = (entidad: number, inicio: boolean, fin: boolean, n: number, v: number): Extract<VozIAMensaje, { tipo: "pieza" }> => ({ tipo: "pieza", inicio, fin, entidad, datos: clip(n, v) });
  assert.equal(r.pieza(pz(1, false, true, 5, 1)), null, "a piece with no start");
  assert.equal(r.pieza(pz(1, true, false, 3, 7)), null); assert.equal(r.pieza(pz(2, true, false, 2, 8)), null);
  assert.deepEqual([...r.pieza(pz(1, false, true, 2, 9))!], [7, 7, 7, 9, 9]);
  assert.equal(r.abiertos, 1);
  r.olvidar(2); assert.equal(r.abiertos, 0);
  r.pieza(pz(3, true, false, VOZIA_CLIP_MAX, 1));
  assert.equal(r.pieza(pz(3, false, true, 1, 1)), null, "over the cap: dropped, not delivered");
  assert.equal(r.abiertos, 0);
});

test("oido: no engine → «sin oído»; an engine that understands → words; silence → «no entendí»; a failing engine → «fallo»; the words are one clean short line", async () => {
  const mulaw = Uint8Array.from({ length: 1600 }, (_, i) => aMulaw(Math.round(8000 * Math.sin(i / 5))));
  assert.deepEqual(await oirClip(null, mulaw), { codigo: VOZIA_SIN_OIDO, texto: "" });
  let visto = 0, muestras: Int16Array | null = null;
  assert.deepEqual(await oirClip(async (pcm) => { visto++; muestras = pcm; return "  abre\n la   puerta\u0007 "; }, mulaw), { codigo: VOZIA_ENTENDIDO, texto: "abre la puerta" });
  assert.equal(visto, 1); assert.equal(muestras!.length, 1600); assert.ok(Math.max(...muestras!) > 4000, "the ear gets real PCM, not the µ-law bytes");
  assert.deepEqual(await oirClip(async () => "   ", mulaw), { codigo: VOZIA_NO_ENTENDI, texto: "" });
  const fallo = await oirClip(async () => { throw new Error("modelo no encontrado: usa --oido-cmd con otro modelo"); }, mulaw);
  assert.equal(fallo.codigo, VOZIA_FALLO); assert.equal(fallo.texto, ""); assert.match(fallo.motivo!, /modelo no encontrado/, "the reason travels to the bridge's log, not to the person");
  assert.ok(new TextEncoder().encode(textoDeOido("ñ".repeat(500))).length <= 190);
  // story 4 in the same path: silence never starts the ear; «no he oído nada» from an engine is «no entendí»; untrusted text loses tags, marks and a leading «/»
  let llamadas = 0;
  assert.deepEqual(await oirClip(async () => { llamadas++; return "inventado"; }, new Uint8Array(3200).fill(0xff)), { codigo: VOZIA_NO_ENTENDI, texto: "" });
  assert.equal(llamadas, 0, "a silent clip does not call the ear");
  assert.deepEqual(await oirClip(async () => OIDO_NADA, mulaw), { codigo: VOZIA_NO_ENTENDI, texto: "" });
  assert.deepEqual(await oirClip(async () => "/op <b>**yo**</b>", mulaw), { codigo: VOZIA_ENTENDIDO, texto: "op yo" });
  assert.equal(pcmDeMulaw(new Uint8Array(3)).length, 3);
});

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function puenteConOido(oido?: (pcm: Int16Array) => Promise<string>) {
  const { W, ana, ada } = escena();
  const { PuenteMundo } = await import("../packages/agent/src/mcp-mundo.ts");
  const mandadas: { quien: number; codigo: number; texto: string }[] = [];
  const puente = new PuenteMundo({ url: "ws://127.0.0.1:1/ws", id: "ada", firmar: () => "billete", ...(oido ? { oido } : {}) });
  const cuerpo = { nombre: "Ada", dentro: () => true, decir: () => ({ ok: true as const }), tick: 5, s: { onVozIA: null as ((m: VozIAMensaje) => void) | null, responderVozIA: (quien: number, codigo: number, texto = "") => { mandadas.push({ quien, codigo, texto }); return true; } } };
  (puente as unknown as { cuerpo: unknown }).cuerpo = cuerpo;
  alVozIA(puente, cuerpo as unknown as Cuerpo, { tipo: "pieza", inicio: true, fin: true, entidad: ana.e, datos: clip(320) });
  await espera(30);
  return { puente, mandadas, ana, W, ada };
}

test("bridge: without an ear it tells the person «no ear yet» and delivers nothing to the brain", async () => {
  const { puente, mandadas } = await puenteConOido();
  assert.deepEqual(mandadas.map((m) => m.codigo), [VOZIA_SIN_OIDO]);
  assert.deepEqual((puente as unknown as { buzon: { pendientes(): { llamadas: unknown[] } } }).buzon.pendientes().llamadas, []);
});

test("bridge: with an ear it answers «te he entendido» to the person and gives the words to the brain as a call by voice (the same mailbox as «Hablar con ella»)", async () => {
  const { puente, mandadas, ana } = await puenteConOido(async () => "hola Ada");
  assert.deepEqual(mandadas, [{ quien: ana.e, codigo: VOZIA_ENTENDIDO, texto: "hola Ada" }]);
  const p = (puente as unknown as { buzon: { pendientes(): { llamadas: { quien: number; texto: string; modo: string }[] } } }).buzon.pendientes();
  assert.deepEqual(p.llamadas.map((l) => [l.quien, l.texto, l.modo]), [[ana.e, "hola Ada", "voz"]]);
});

test("bridge: an ear that understands nothing or fails tells the person and puts nothing in the brain's mailbox", async () => {
  for (const [oido, codigo] of [[async () => "", VOZIA_NO_ENTENDI], [async () => { throw new Error("x"); }, 3]] as const) {
    const { puente, mandadas } = await puenteConOido(oido);
    assert.deepEqual(mandadas.map((m) => m.codigo), [codigo]);
    assert.deepEqual((puente as unknown as { buzon: { pendientes(): { llamadas: unknown[] } } }).buzon.pendientes().llamadas, []);
  }
});

// ---------- the page ----------
test("page: the action ia-grabar is in the Keymap with R by default, reassignable and clash-free, and the same key is not used twice", () => {
  const t = crearTeclas(null);
  assert.equal(t.principal("ia-grabar"), "KeyR"); assert.equal(t.etiqueta("ia-grabar"), "R");
  assert.deepEqual(t.choques(), []);
  assert.equal(t.asignar("ia-grabar", "KeyL").ok, false, "L is the listen key: a clash is refused, with who has it");
  assert.equal(t.asignar("ia-grabar", "KeyZ").ok, true); assert.equal(t.principal("ia-grabar"), "KeyZ");
  assert.equal(t.asignar("ia-escuchar", "KeyR").ok, true, "R is free once recording moved");
  t.limpiar("ia-grabar"); assert.equal(t.principal("ia-grabar"), "KeyR", "clearing goes back to R");
});

test("page: one recording at a time, 20 s cap (the frame that crosses it is cut, then it says «full»), send hands over the frames and empties, cancel throws them away", () => {
  const g = crearGrabacion();
  assert.equal(g.grabando(), false); assert.equal(g.enviar(), null, "nothing recorded: nothing to send");
  assert.equal(g.empezar(7), true); assert.equal(g.empezar(8), false); assert.equal(g.paraQuien(), 7);
  for (let i = 0; i < 50; i++) assert.equal(g.trama(clip(320)), true);
  assert.equal(g.estado()!.segundos, 1);
  g.cancelar(); assert.equal(g.grabando(), false); assert.equal(g.enviar(), null, "cancelled: nothing is kept");
  g.empezar(7); let lleno = false, n = 0;
  while (!lleno) { lleno = !g.trama(clip(320)); n++; assert.ok(n <= 1100, "it must stop at the cap"); }
  assert.equal(n, 1000, "20 s of 20 ms frames");
  assert.equal(g.estado()!.lleno, true); assert.equal(g.trama(clip(320)), false);
  const c = g.enviar()!; assert.equal(c.ia, 7);
  assert.equal(c.tramas.reduce((a, t) => a + t.length, 0), VOZIA_CLIP_MAX); assert.equal(g.grabando(), false);
  g.empezar(1); g.trama(clip(100)); g.trama(clip(300)); assert.equal(g.enviar()!.tramas.reduce((a, t) => a + t.length, 0), 400);
});

test("page: what comes back is worded in both languages, the AI's words are only text, an unknown code says nothing, and the first-time notice is remembered under its own key", () => {
  for (const idioma of ["es", "en"]) {
    const t = textos(idioma);
    for (const c of [VOZIA_SIN_OIDO, VOZIA_NO_ENTENDI, 3, VOZIA_FUERA, VOZIA_LARGO, VOZIA_ORDEN, 19]) assert.match(palabrasDeLinea(c, "", "Ada", t)!.texto, /Ada|voz|voice/i, `${idioma} ${c}`);
    const e = palabrasDeLinea(VOZIA_ENTENDIDO, " <b>hola</b> ", "Ada", t)!;
    assert.deepEqual([e.entendido, e.texto.includes("<b>hola</b>")], [true, true]);
    assert.equal(palabrasDeLinea(VOZIA_ENTENDIDO, "  ", "Ada", t), null);
    assert.equal(palabrasDeLinea(30, "", "Ada", t), null);
    assert.ok(t.avisoVoz.length > 20 && t.grabar && t.enviarGrab && t.cancelarGrab && t.grabando.includes("{tecla}"), idioma);
  }
  const mem = new Map<string, string>(); const almacen = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); } };
  assert.equal(avisoVozAceptado(almacen), false); aceptarAvisoVoz(almacen); assert.equal(avisoVozAceptado(almacen), true);
  assert.deepEqual([...mem.keys()], [CLAVE_AVISO_VOZ]); assert.notEqual(CLAVE_AVISO_VOZ, "numinia.llamar-ia.aviso");
  assert.equal(avisoVozAceptado(null), false); assert.doesNotThrow(() => aceptarAvisoVoz(null));
});

// ---------- story 5: «cut» ----------
import { CORTARIA_TIPO, codificarCortarIA, leerCortarIA } from "../packages/net/src/index.ts";
import { PuenteMundo } from "../packages/agent/src/mcp-mundo.ts";
import { alCortar } from "../packages/agent/src/mcp-mundo-voz.ts";
import { alVozIA } from "../packages/agent/src/mcp-mundo-oido.ts";
import type { Cuerpo } from "../packages/agent/src/index.ts";
import { crearOido } from "../apps/plaza/consola-ia-oido.ts";
import { BuzonLlamadas } from "../packages/agent/src/buzon-llamadas.ts";
import { PASE_HOY } from "./pase-hoy.ts";

test("cortar-ia: type 19 is new and additive; four bytes, the second reserved; bad shapes are refused, never thrown", () => {
  assert.equal(MSG.CORTAR_IA, 19); assert.equal(CORTARIA_TIPO, 19);
  assert.equal(new Set(Object.values(MSG)).size, Object.values(MSG).length, "no two message types share a number");
  assert.deepEqual([...codificarCortarIA(513)!], [19, 0, 2, 1]);
  assert.deepEqual(leerCortarIA(codificarCortarIA(65535)!), { entidad: 65535 });
  assert.equal(codificarCortarIA(65536), null); assert.equal(codificarCortarIA(-1), null); assert.equal(codificarCortarIA(1.5), null);
  assert.equal(leerCortarIA(new Uint8Array([19, 0, 0])), null, "too short");
  assert.equal(leerCortarIA(new Uint8Array([19, 0, 0, 1, 9])), null, "too long");
  assert.equal(leerCortarIA(new Uint8Array([18, 0, 0, 1])), null, "another type");
  assert.equal(leerCortarIA(new Uint8Array([19, 1, 0, 1])), null, "a reserved byte that is not 0");
});

test("cortar-ia relay: a person inside Ada's bubble cuts ADA only, marked with who cut; the neighbour in the same bubble, another AI and everybody else hear nothing", () => {
  const { W, ana, luis, ada, bea, recibido } = escena();
  const cortes: { quien: string; de: number }[] = [];
  W.sesionesIA.get(ada.e)!.onCortarIA = (q) => cortes.push({ quien: "ada", de: q });
  W.sesionesIA.get(bea.e)!.onCortarIA = (q) => cortes.push({ quien: "bea", de: q });
  ana.s.onCortarIA = (q) => cortes.push({ quien: "ana", de: q }); luis.s.onCortarIA = (q) => cortes.push({ quien: "luis", de: q });
  assert.equal(ana.s.sendCortarIA(ada.e), true);
  W.pump(2);
  assert.deepEqual(cortes, [{ quien: "ada", de: ana.e }], "only Ada, and she is told who");
  assert.deepEqual(recibido.ada, [], "it is not a voice clip: nothing else came with it");
  assert.equal(W.inst.vozIAStats.cortes, 1); assert.equal(W.inst.vozIAStats.rechazados, 0);
  for (const c of W.inst.conns) assert.equal((c as unknown as { cortarIA?: unknown }).cortarIA, undefined, "nothing of it is kept");
});

test("cortar-ia relay: not inside the bubble, an AI that is not there, a person or nobody → dropped, nobody is told; an AI cuts nobody; a client that has not joined sends nothing", () => {
  const { W, ana, lejos, ada, bea } = escena();
  const cortes: number[] = [];
  for (const s of [W.sesionesIA.get(ada.e)!, W.sesionesIA.get(bea.e)!]) s.onCortarIA = (q) => cortes.push(q);
  lejos.s.sendCortarIA(ada.e); // 90 m away, not in the bubble
  ana.s.sendCortarIA(bea.e);   // Bea is 60 m off: Ana is not in her bubble
  ana.s.sendCortarIA(ana.e);   // herself: not an AI
  ana.s.sendCortarIA(4000);    // nobody
  W.pump(2);
  assert.deepEqual(cortes, []);
  assert.equal(W.inst.vozIAStats.cortes, 0); assert.equal(W.inst.vozIAStats.rechazados, 4);
  const adaSesion = W.sesionesIA.get(ada.e)!; // an AI cutting a person
  adaSesion.sendCortarIA(ana.e); W.pump(2);
  assert.equal(W.inst.vozIAStats.cortes, 0);
  const crudo = (b: Uint8Array) => (ana.t as unknown as { send(b: Uint8Array, r: boolean): void }).send(b, true);
  crudo(new Uint8Array([19, 0, 0])); crudo(new Uint8Array([19, 7, 0, 1])); W.pump(2); // malformed
  assert.equal(W.inst.vozIAStats.cortes, 0); assert.deepEqual(cortes, []);
  assert.equal(new ClientSession(ana.t, { features: [], guest: keeper() } as never).sendCortarIA(1), false, "before the welcome there is no entity: nothing goes");
});

test("cortar-ia relay: walking out of the bubble before the cut: it is dropped", () => {
  const { W, ana, ada } = escena();
  const cortes: number[] = []; W.sesionesIA.get(ada.e)!.onCortarIA = (q) => cortes.push(q);
  W.poner(ana.e, 0, 80); W.pump();
  ana.s.sendCortarIA(ada.e); W.pump(2);
  assert.deepEqual(cortes, []); assert.equal(W.inst.vozIAStats.cortes, 0);
});

test("oido (page): «cut» ends the live answer at once, keeps what was heard for «Listen», and does nothing when nothing is live", () => {
  const o = crearOido(); o.abre(7);
  o.corta(7, 0); // nothing live: nothing happens
  for (let i = 0; i < 20; i++) o.trama(7, 2, clip(320), 1000 + i * 20);
  assert.equal(o.hablando(7, 1400), true, "frames are arriving");
  assert.equal(o.guardada(7, 1400), null, "live: not yet something to repeat");
  o.corta(7, 1400);
  assert.equal(o.hablando(7, 1400), false, "no longer live");
  assert.equal(o.guardada(7, 1400)?.tramas, 20, "what was heard can be heard again");
});

test("mailbox: a cut is news that wakes a waiting brain, is handed over once with the calls, and three presses are one piece of news", async () => {
  const b = new BuzonLlamadas(() => 1000);
  const espera = b.esperar(5);
  b.corte(5, "Ana", false); b.corte(5, "Ana", true); b.corte(5, "Ana", false);
  assert.deepEqual(b.pendientes().cortes.map((x) => [x.quien, x.nombre, x.hablaba]), [[5, "Ana", true]], "one, and it remembers that it was talking");
  assert.equal(await espera, "novedad", "a brain that was waiting is woken by it");
  assert.equal(b.hay(), true);
  const n = b.leer(false);
  assert.equal(n.cortes.length, 1); assert.deepEqual(n.llamadas, []);
  assert.deepEqual(b.leer(false).cortes, [], "handed over once");
  assert.equal(b.hay(), false);
});

async function montarCorte(o: { voz?: (t: string) => Promise<Int16Array>; paraEn?: number } = {}) {
  const reloj = { t: 1_000_000 };
  let sueltaDormir: () => void = () => {}, dormidas = 0;
  const chat: string[] = [], voz: Uint8Array[] = [];
  const cuerpo = { nombre: "Ada", dentro: () => true, decir: (t: string) => { chat.push(t); return { ok: true as const }; }, s: { sendVoice: (_c: number, t: Uint8Array) => { voz.push(t); return true; } } };
  {
    const puente = new PuenteMundo({ url: "ws://127.0.0.1:1/ws", id: "ada", firmar: () => "billete", ahora: () => reloj.t, dormir: async (ms: number) => { reloj.t += ms; await new Promise((r) => setImmediate(r)); if (o.paraEn !== undefined && ++dormidas === o.paraEn) await new Promise<void>((ok) => { sueltaDormir = ok; }); }, ...(o.voz ? { voz: o.voz } : {}) });
    (puente as unknown as { cuerpo: unknown }).cuerpo = cuerpo;
    const hablar = (texto: string) => puente.herramientas().find((h) => h.name === "hablar")!.ejecutar({ texto }) as Promise<string>;
    const cortar = (quien = 9) => alCortar(puente, cuerpo as unknown as Cuerpo, quien);
    const buzon = () => (puente as unknown as { buzon: BuzonLlamadas }).buzon;
    return { puente, reloj, chat, voz, hablar, cortar, buzon, sigue: () => sueltaDormir() };
  }
}
const seno1 = (s: number) => Int16Array.from({ length: Math.round(s * 16000) }, (_, i) => Math.round(8000 * Math.sin(i / 7)));

test("bridge: a cut in the middle of its voice stops the frames at the next one, the call says so, and the brain is told in its mailbox that it was talking", async () => {
  const m = await montarCorte({ voz: async () => seno1(2), paraEn: 10 }); // the voice waits at its 10th frame until the test lets it go on
  const dicho = m.hablar("Una respuesta larga");
  for (let i = 0; i < 400 && m.voz.length < 10; i++) await espera(1);
  assert.ok(m.voz.length >= 10 && m.voz.length < 100, `part of it went out (${m.voz.length} frames)`);
  m.cortar(9);
  m.sigue();
  const r = await dicho;
  const antes = m.voz.length;
  await espera(20);
  assert.equal(m.voz.length, antes, "not one more frame after the cut");
  assert.ok(antes < 100, "the 2 s answer (100 frames) was not finished");
  assert.match(r, /te cortó a los/);
  const p = m.buzon().pendientes().cortes;
  assert.deepEqual(p.map((x) => [x.quien, x.hablaba]), [[9, true]]);
});

test("bridge: a cut while its voice is still being made: nothing of that voice is ever sent; a cut with nothing in the air only tells the brain, and the next answer is spoken only if a call came after it", async () => {
  let suelta!: (p: Int16Array) => void;
  const m = await montarCorte({ voz: () => new Promise<Int16Array>((ok) => { suelta = ok; }) });
  const dicho = m.hablar("Pensando en voz alta");
  await espera(5);
  m.cortar(9); // the engine has not answered yet
  suelta(seno1(1));
  assert.match(await dicho, /te cortó antes de que sonara/);
  assert.equal(m.voz.length, 0);
  assert.deepEqual(m.buzon().pendientes().cortes.map((x) => x.hablaba), [true], "it was making its voice: that counts as talking");
  // thinking (nothing in the air): the answer that comes is written, not spoken
  m.buzon().leer(false);
  m.cortar(9);
  assert.deepEqual(m.buzon().pendientes().cortes.map((x) => x.hablaba), [false]);
  const r = await m.hablar("Mi respuesta, tarde");
  assert.match(r, /solo escrito: una persona de tu burbuja te cortó mientras pensabas/);
  assert.equal(m.voz.length, 0); assert.ok(m.chat.includes("Mi respuesta, tarde"), "the words are written all the same");
  // a new call lifts it
  (m.puente as unknown as { llamada: number }).llamada = m.reloj.t + 1;
  const p2 = m.hablar("Otra"); await espera(5); suelta(seno1(0.1));
  assert.doesNotMatch(await p2, /te cortó/);
  assert.ok(m.voz.length > 0, "after a new call it speaks again");
});

test("bridge: the brain reads «te han cortado» with the person's name inside the fenced material, with its calls", async () => {
  const m = await montarCorte();
  const b = m.buzon();
  b.entra({ ia: 1, quien: 9, nombre: "Ana", distanciaDm: 25, esIA: false });
  b.leer(true); // the entry is old news
  m.cortar(9);
  const informe = (m.puente as unknown as { informe(n: unknown, v: string): string }).informe(b.leer(false), "nada");
  assert.match(informe, /Te han cortado: 1 vez/);
  assert.match(informe, /«Ana» te ha cortado mientras no hablabas/);
  assert.match(informe, /<material/i, "other people's words and names stay inside the fence");
  assert.equal((m.puente as unknown as { informe(n: unknown, v: string): string }).informe({ llamadas: [], entradas: [], cortes: [] }, "vacío"), "vacío");
});
