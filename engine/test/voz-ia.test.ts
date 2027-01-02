// voz-ia (VOZ1): the AIs' spoken voice. Pure decisions, the world's switch on a real Instance (who may flip it, the file, the restart, off = no
// entry), and the page's side with a fake mouth (an AI's near line is spoken with the distance volume times the notices volume; people, zone
// lines, hidden tab, your own line, the engine's own «Spoken notices», an AI that speaks with its own voice frames: nothing).
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { crearRoles } from "../packages/server/src/roles-mundo.ts";
import { conMundo } from "../features/mundo.ts";
import { vozIa as decl, ALCANCE_M, PLENO_M, SUELO_VOLUMEN, TEXTO_VOZ_MAX } from "../features/voz-ia/feature.ts";
import { leerVozIa } from "../features/voz-ia/server.ts";
import { crearCliente } from "../features/voz-ia/client.ts";
import { decidir, textoParaVoz, volumenPorDistancia } from "../features/voz-ia/oyente.ts";
import funciones from "../features/servidor.ts";
import paginas from "../features/cliente.ts";
import { keeper } from "./util/base.ts";

const g = globalThis as unknown as Record<string, unknown>;
const intervalos: Array<{ f: () => void; vivo: boolean }> = [];
const setIntervalReal = g.setInterval, clearIntervalReal = g.clearInterval;
g.setInterval = ((f: () => void) => { const i = { f, vivo: true }; intervalos.push(i); return intervalos.length - 1; }) as unknown;
g.clearInterval = ((n: number) => { if (intervalos[n]) intervalos[n].vivo = false; }) as unknown;
g.document = { addEventListener: () => {}, hidden: false };
after(() => { g.setInterval = setIntervalReal; g.clearInterval = clearIntervalReal; delete g.document; });
const { montarVozIA, ESPERA_VOZ_MS } = await import("../apps/plaza/voz-ia.ts");

const sign = signer("una-clave-de-prueba-larga");
const ADMIN = "codigo-de-administracion-largo";

test("voz-ia: the declaration meets the plug's rules and is in both lists", () => {
  assert.deepEqual(decl.issues, []);
  assert.ok(funciones.some((f) => f.feature.id === "voz-ia"));
  assert.ok(paginas.some((f) => f.feature.id === "voz-ia"));
});

test("voz-ia: textoParaVoz strips markup and links, one line, cut at the limit; volume follows the distance", () => {
  assert.equal(textoParaVoz("**Hola** [aquí](https://x.test/a) mira <b>esto</b>\nhttps://x.test/b `ok`"), "Hola aquí mira esto ok");
  assert.equal(textoParaVoz("  \u202eabc\u202c  "), "abc");
  assert.ok(textoParaVoz("palabra ".repeat(100)).length <= TEXTO_VOZ_MAX);
  assert.equal(textoParaVoz("https://solo.enlace/x"), "");
  assert.equal(volumenPorDistancia(0), 1);
  assert.equal(volumenPorDistancia(PLENO_M), 1);
  assert.ok(Math.abs(volumenPorDistancia(ALCANCE_M) - SUELO_VOLUMEN) < 1e-9);
  assert.ok(volumenPorDistancia(12) < 1 && volumenPorDistancia(12) > SUELO_VOLUMEN);
  assert.equal(volumenPorDistancia(ALCANCE_M + 0.1), 0);
  assert.equal(volumenPorDistancia(NaN), 0);
});

test("voz-ia: decidir — only an AI's near line, never yours, never a person's, never with the switch off, hidden or far", () => {
  const base = { tipo: "cerca", esIA: true, tuyo: false, activa: true, oculta: false, distancia: 3 } as const;
  assert.deepEqual(decidir(base), { hablar: true, volumen: 1 });
  assert.deepEqual(decidir({ ...base, activa: false }), { hablar: false, motivo: "apagada" });
  assert.deepEqual(decidir({ ...base, tipo: "zona" }), { hablar: false, motivo: "no-es-cerca" });
  assert.deepEqual(decidir({ ...base, esIA: false }), { hablar: false, motivo: "no-es-ia" });
  assert.deepEqual(decidir({ ...base, tuyo: true }), { hablar: false, motivo: "tuyo" });
  assert.deepEqual(decidir({ ...base, oculta: true }), { hablar: false, motivo: "oculta" });
  assert.deepEqual(decidir({ ...base, distancia: 25 }), { hablar: false, motivo: "lejos" });
  assert.deepEqual(decidir({ ...base, distancia: null }), { hablar: false, motivo: "lejos" });
});

test("voz-ia: leerVozIa — no file = off; a file without `activa` is on; a wrong one is said and off", () => {
  assert.equal(leerVozIa(undefined), null);
  assert.deepEqual(leerVozIa({})!.valor, { activa: true });
  assert.deepEqual(leerVozIa({ activa: false })!.valor, { activa: false });
  const mal = leerVozIa([1])!;
  assert.equal(mal.valor.activa, false);
  assert.ok(mal.problemas.length > 0);
  assert.ok(leerVozIa({ activa: "si" })!.problemas.some((p) => /true o false/.test(p)));
});

function mundo(n: number, archivos = new Map<string, unknown>()) {
  const log: string[] = [];
  const roles = crearRoles({ construir: false, admin: ADMIN, firmar: sign, cerrar: (e) => inst.disconnect(e), ahora: () => Date.parse("2026-12-09T20:00:00Z"), log: (l) => log.push(l) });
  const lista = conMundo([...funciones, roles.part], (f) => archivos.get(f), (l) => log.push(l), (f, d) => { archivos.set(f, d); });
  const inst: Instance = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: lista, log: (l) => log.push(l), identitySign: sign, puede: (w, a) => roles.puede(w, a) });
  const gente = Array.from({ length: n }, (_, i) => {
    const t = inst.join(i), c = crearCliente(), s = new ClientSession(t, { features: [c.parts[0]], identity: keeper() });
    return { t, s, v: c.interruptor };
  });
  const pump = (k = 3) => { for (let i = 0; i < k; i++) { for (const p of gente) p.t.flush(); inst.tick(); for (const p of gente) p.t.flush(); } };
  pump(2);
  return { inst, gente, pump, archivos, log };
}

test("voz-ia (switch): off by default and free; only who directs or rules flips it; the file is written; a restart keeps it", () => {
  const W = mundo(2);
  const [a, b] = W.gente;
  assert.equal(a.v.activa(), false, "no file: off");
  b.v.poner(true); W.pump(3);
  assert.equal(W.archivos.size, 0, "refused, nothing written");
  assert.match(b.v.estado.ultimoRechazo, /Encender o apagar una pieza/);
  assert.equal(b.v.estado.puede, false);
  a.s.features.send("chat", "decir", { texto: `/dueño ${ADMIN}` }); W.pump(30);
  assert.equal(a.v.estado.puede, true);
  assert.deepEqual(a.v.poner(true), { ok: true }); W.pump(4);
  assert.deepEqual(W.archivos.get("voz-ia.json"), { schema: "numinia-engine/voz-ia@1", activa: true });
  assert.equal(b.v.activa(), true, "every page follows the server");
  a.v.poner(true); W.pump(3);
  assert.match(a.v.estado.ultimoRechazo, /ya está encendida/);
  assert.deepEqual(a.v.poner(false), { ok: true }); W.pump(4);
  assert.equal(b.v.activa(), false);
  assert.equal((W.archivos.get("voz-ia.json") as { activa: boolean }).activa, false);
  a.v.poner(true); W.pump(4);
  const R = mundo(1, W.archivos); // a restart reads the file
  assert.equal(R.gente[0].v.activa(), true);
  assert.match(W.log.join("\n"), /enciende la voz de las IA/);
});

// ---- the page's side, with a fake mouth ----
type Dicha = { texto: string; lang: string; volume: number; empezar: () => void; fin: () => void; error: () => void };
function boca() {
  const dichas: Dicha[] = []; let cancelaciones = 0;
  class Utt { texto: string; lang = ""; rate = 1; volume = 1; onstart: (() => void) | null = null; onend: (() => void) | null = null; onerror: (() => void) | null = null; constructor(t: string) { this.texto = t; } }
  const sintesis = { speak(u: unknown) { const x = u as Utt; dichas.push({ texto: x.texto, lang: x.lang, volume: x.volume, empezar: () => x.onstart?.(), fin: () => x.onend?.(), error: () => x.onerror?.() }); }, cancel() { cancelaciones++; } };
  return { dichas, sintesis, Habla: Utt as never, cancelaciones: () => cancelaciones };
}
type L = { tipo: "cerca" | "zona" | "antes" | "aviso"; quien: number; nombre: string; texto: string; tuyo: boolean };
function pagina(o: { activa?: boolean; oculta?: boolean; dist?: Record<number, number>; vozHace?: (q: number) => number | null; yaLoDice?: boolean; volumen?: number; sinBoca?: boolean } = {}) {
  const b = boca(), oyentes: Array<(l: L) => void> = [], pendientes: Array<() => void> = [], avisos: string[] = [], subtitulos: Array<[number, string, number]> = [];
  let ahora = 1000;
  const est = { activa: o.activa ?? true, oculta: o.oculta ?? false, volumen: o.volumen ?? 1 };
  const m = montarVozIA({
    chat: { alLlegar: (f) => { oyentes.push(f as (l: L) => void); } },
    esIA: (q) => q === 7, activa: () => est.activa, distancia: (q) => (o.dist ?? { 7: 3, 8: 3 })[q] ?? null, volumen: () => est.volumen, oculta: () => est.oculta,
    vozOidaHace: o.vozHace ?? (() => null), yaLoDice: () => o.yaLoDice === true,
    subtitulo: (q, t, ms) => subtitulos.push([q, t, ms]), avisar: (t) => avisos.push(t),
    sintesis: o.sinBoca ? null : b.sintesis, Habla: o.sinBoca ? null : b.Habla, esperar: (f) => pendientes.push(f), ahora: () => ahora,
  });
  const llega = (l: Partial<L>) => { for (const f of oyentes) f({ tipo: "cerca", quien: 7, nombre: "IA", texto: "Hola, ¿qué tal?", tuyo: false, ...l }); };
  const suelta = () => { while (pendientes.length) pendientes.shift()!(); for (const i of intervalos) if (i.vivo) i.f(); };
  return { b, m, est, llega, suelta, avisos, subtitulos, avanza: (ms: number) => { ahora += ms; } };
}

test("voz-ia (page): an AI's near line is spoken at the distance volume times the notices volume; the caption is kept up while it speaks", () => {
  const P = pagina({ dist: { 7: 12 }, volumen: 0.5 });
  P.llega({ texto: "**Hola**, ¿qué tal?" });
  assert.equal(P.b.dichas.length, 0, "it waits a moment for the AI's own voice frames before speaking");
  P.suelta();
  assert.equal(P.b.dichas.length, 1);
  assert.equal(P.b.dichas[0].texto, "Hola, ¿qué tal?");
  const esperado = Math.round(volumenPorDistancia(12) * 0.5 * 100) / 100;
  assert.ok(Math.abs(P.b.dichas[0].volume - esperado) < 0.011, `volume ${P.b.dichas[0].volume} ≈ ${esperado}`);
  P.b.dichas[0].empezar();
  assert.deepEqual(P.subtitulos.map((s) => [s[0], s[1]]), [[7, "**Hola**, ¿qué tal?"]], "the bubble gets the raw line, as the chat shows it");
  assert.ok(P.subtitulos[0][2] >= 6000);
  const est = P.m.estado();
  assert.deepEqual([est.capaz, est.dichas, est.ultimas.length], [true, 1, 1]);
  P.b.dichas[0].fin(); P.suelta();
});

test("voz-ia (page): nothing for a person, a zone line, your own line, the switch off, a hidden tab, far away, or the engine's own spoken notices", () => {
  const casos: Array<[string, ReturnType<typeof pagina>, Partial<L>]> = [
    ["person", pagina(), { quien: 8 }],
    ["zone", pagina(), { tipo: "zona" }],
    ["history", pagina(), { tipo: "antes" }],
    ["own", pagina(), { tuyo: true }],
    ["off", pagina({ activa: false }), {}],
    ["hidden", pagina({ oculta: true }), {}],
    ["far", pagina({ dist: { 7: 30 } }), {}],
    ["unknown place", pagina({ dist: {} }), {}],
    ["engine notices", pagina({ yaLoDice: true }), {}],
    ["its own voice", pagina({ vozHace: () => 100 }), {}],
  ];
  for (const [nombre, P, l] of casos) { P.llega(l); P.suelta(); assert.equal(P.b.dichas.length, 0, nombre); }
  const mudo = pagina({ volumen: 0 }); mudo.llega({}); mudo.suelta();
  assert.equal(mudo.b.dichas.length, 0, "notices volume at zero: the caption stays, no speech");
});

test("voz-ia (page): the switch off or a hidden tab cuts what is being said", () => {
  const P = pagina();
  P.llega({}); P.suelta();
  assert.equal(P.b.dichas.length, 1);
  const antes = P.b.cancelaciones();
  P.est.oculta = true; P.suelta();
  assert.ok(P.b.cancelaciones() > antes, "hidden: cancelled");
  const Q = pagina();
  Q.llega({}); Q.suelta();
  const a = Q.b.cancelaciones();
  Q.est.activa = false; Q.suelta();
  assert.ok(Q.b.cancelaciones() > a, "switch off: cancelled");
});

test("voz-ia (page): the tick timer only runs while something is said (zero cost when idle)", () => {
  const P = pagina();
  const vivos = () => intervalos.filter((i) => i.vivo).length;
  const n0 = vivos();
  P.llega({}); P.suelta();
  assert.equal(vivos(), n0 + 1, "one timer while it speaks");
  P.b.dichas[0].empezar(); P.b.dichas[0].fin();
  for (let i = 0; i < 6; i++) { P.avanza(200); P.suelta(); }
  assert.equal(vivos(), n0, "idle again: the timer is gone");
});

test("voz-ia (page): a device with no voice — no speech engine, or utterances that never start — is told once and keeps the captions", () => {
  const S = pagina({ sinBoca: true });
  assert.equal(S.m.estado().capaz, false);
  assert.equal(S.m.estado().motivo, "sin-sintesis");
  S.llega({}); S.llega({ texto: "Otra frase distinta" }); S.suelta();
  assert.equal(S.avisos.length, 1, "told once");
  assert.match(S.avisos[0], /captions/);
  assert.equal(S.m.estado().omitidas["sin-sintesis"], 2);
  const F = pagina();
  F.llega({ texto: "Primera" }); F.suelta(); F.b.dichas[0].error(); F.suelta();
  F.llega({ texto: "Segunda" }); F.suelta(); F.avanza(4000); F.suelta(); F.b.dichas[1]?.fin();
  assert.equal(F.m.estado().capaz, false, "two utterances that ended without starting: no voice here");
  assert.equal(F.avisos.length, 1);
  F.llega({ texto: "Tercera" }); F.suelta();
  assert.equal(F.b.dichas.length, 2, "nothing more is attempted");
  assert.equal(ESPERA_VOZ_MS > 0, true);
});
