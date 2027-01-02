// V13 slice 2: the notice to the speaker. The SERVER decides who hears whom (the voice relay) and counts the people with captions
// on that were sent each voice; only the speaker is told. These tests send real voice frames through a real Instance.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { setBody } from "../packages/sim/src/index.ts";
import { fx } from "../packages/core/src/index.ts";
import { VOZ_MULAW } from "../packages/net/src/index.ts";
import { conMundo } from "../features/mundo.ts";
import funciones from "../features/servidor.ts";
import paginas from "../features/cliente.ts";
import { subtitulos as decl, OLVIDO_TICKS } from "../features/subtitulos/feature.ts";
import { decidirAviso } from "../features/subtitulos/server.ts";
import { crearCliente } from "../features/subtitulos/client.ts";
import { AVISOS_EN } from "../packages/feature/src/avisos-en.ts";
import { readFileSync } from "node:fs";
import { keeper } from "./util/base.ts";

const sign = signer("una-clave-de-prueba-larga");

function mundo(n: number) {
  const log: string[] = [];
  const lista = conMundo([...funciones], () => undefined, (l) => log.push(l), () => {});
  const inst: Instance = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: lista, log: (l) => log.push(l), identitySign: sign });
  const gente = Array.from({ length: n }, (_, i) => {
    const t = inst.join(i), c = crearCliente(), s = new ClientSession(t, { features: [c.parte], identity: keeper(), avisosEn: AVISOS_EN }); // as the page does
    const avisos: string[] = [];
    s.features.tap((f, e, m) => { if (f === "subtitulos") avisos.push(e === "leen" ? `leen:${m.n}` : e); });
    return { t, s, avisos, c: c.subtitulos };
  });
  const pump = (k = 3) => { for (let i = 0; i < k; i++) { for (const p of gente) p.t.flush(); inst.tick(); for (const p of gente) p.t.flush(); } };
  const poner = (p: { s: ClientSession }, x: number, z: number) => setBody(inst.sim, p.s.entity, { x: fx(x), y: 0, z: fx(z), vy: 0, air: 0, buf: 0 });
  const habla = (p: (typeof gente)[number], veces = 1) => { for (let i = 0; i < veces; i++) { assert.ok(p.s.sendVoice(VOZ_MULAW, new Uint8Array(160).fill(0x55))); pump(1); } };
  pump(2);
  return { inst, gente, pump, poner, habla, log };
}
const sinAviso = (a: string[]) => a.filter((x) => x !== "listo");

test("subtitulos: the declaration meets the plug's rules and is in both lists", () => {
  assert.deepEqual(decl.issues, []);
  assert.ok(funciones.some((f) => f.feature.id === "subtitulos"));
  assert.ok(paginas.some((f) => f.feature.id === "subtitulos"));
});

test("subtitulos: decidirAviso — told once, no repeat while readers come and go, «dejanDeLeer» after the forgetting time", () => {
  let r = decidirAviso(undefined, 0, 100);
  assert.deepEqual(r, { estado: null, aviso: null }, "nobody reads: nothing, and nothing is kept");
  r = decidirAviso(r.estado ?? undefined, 2, 110);
  assert.deepEqual(r.aviso, { evento: "leen", n: 2 });
  assert.deepEqual(r.estado, { leen: true, ultimoLector: 110 });
  r = decidirAviso(r.estado ?? undefined, 1, 120);
  assert.equal(r.aviso, null, "already told");
  r = decidirAviso(r.estado ?? undefined, 0, 120 + OLVIDO_TICKS - 10);
  assert.equal(r.aviso, null, "a pause shorter than the forgetting time is not announced");
  assert.equal(r.estado?.leen, true);
  r = decidirAviso(r.estado ?? undefined, 1, 120 + OLVIDO_TICKS - 5);
  assert.equal(r.aviso, null, "readers are back before the time ran out: no second notice");
  const t = 120 + OLVIDO_TICKS - 5;
  r = decidirAviso(r.estado ?? undefined, 0, t + OLVIDO_TICKS);
  assert.deepEqual(r.aviso, { evento: "dejanDeLeer" });
  assert.equal(r.estado, null);
  assert.equal(decidirAviso(undefined, 999, 1).aviso?.evento === "leen" && (decidirAviso(undefined, 999, 1).aviso as { n: number }).n, 255, "n is capped to its field");
});

test("subtitulos: the speaker is told once that a listener reads captions; the listener and a bystander without captions are not", () => {
  const W = mundo(3);
  const [a, b, c] = W.gente;
  W.poner(a, 0, 0); W.poner(b, 5, 0); W.poner(c, 6, 1);
  b.c.leo(true);                      // B turns captions on
  W.pump(6);
  W.habla(a, 14);                     // A speaks for a bit more than half a second
  assert.deepEqual(sinAviso(a.avisos), ["leen:1"], "A hears one notice, with the count");
  assert.equal(a.c.lectores, 1);
  assert.deepEqual(sinAviso(b.avisos), [], "the reader is told nothing");
  assert.deepEqual(sinAviso(c.avisos), [], "nor is someone who has captions off");
  W.habla(a, 30);
  assert.deepEqual(sinAviso(a.avisos), ["leen:1"], "speaking on does not repeat it");
});

test("subtitulos: nobody reads → no notice and the server keeps nothing (the piece costs a flag)", () => {
  const W = mundo(2);
  const [a, b] = W.gente;
  W.poner(a, 0, 0); W.poner(b, 3, 0); W.pump(6);
  W.habla(a, 30);
  assert.deepEqual(sinAviso(a.avisos), []);
  assert.equal(W.inst.vozLectores(a.s.entity), 0);
  assert.equal(a.c.lectores, 0);
});

test("subtitulos: a reader out of the voice's reach (50 m) is not counted: the notice follows who really hears", () => {
  const W = mundo(2);
  const [a, b] = W.gente;
  W.poner(a, 0, 0); W.poner(b, 50, 0); b.c.leo(true); W.pump(6);
  W.habla(a, 30);
  assert.deepEqual(sinAviso(a.avisos), []);
  W.poner(b, 10, 0); W.pump(6);       // walks into reach
  W.habla(a, 30);
  assert.deepEqual(sinAviso(a.avisos), ["leen:1"]);
});

test("subtitulos: switching captions off stops the count; after the forgetting time the speaker is told they stopped", () => {
  const W = mundo(2);
  const [a, b] = W.gente;
  W.poner(a, 0, 0); W.poner(b, 4, 0); b.c.leo(true); W.pump(6);
  W.habla(a, 14);
  assert.deepEqual(sinAviso(a.avisos), ["leen:1"]);
  b.c.leo(false); W.pump(6);
  W.habla(a, 10);
  assert.equal(W.inst.vozLectores(a.s.entity), 0, "no flag, no count");
  W.pump(OLVIDO_TICKS + 20);
  assert.deepEqual(sinAviso(a.avisos), ["leen:1", "dejanDeLeer"]);
  assert.equal(a.c.lectores, 0);
});

test("subtitulos: a page that connects later repeats its setting when the server says «listo»", () => {
  const W = mundo(2);
  const [a, b] = W.gente;
  W.poner(a, 0, 0); W.poner(b, 4, 0);
  const t = W.inst.join(5), c = crearCliente(), s = new ClientSession(t, { features: [c.parte], identity: keeper() });
  c.subtitulos.leo(true);             // the setting was on before the catalog arrived: the first send was refused
  for (let i = 0; i < 4; i++) { t.flush(); W.inst.tick(); t.flush(); for (const p of W.gente) p.t.flush(); }
  W.poner({ s }, 6, 0);
  for (let i = 0; i < 30; i++) { assert.ok(a.s.sendVoice(VOZ_MULAW, new Uint8Array(160).fill(0x55))); t.flush(); for (const p of W.gente) p.t.flush(); W.inst.tick(); t.flush(); for (const p of W.gente) p.t.flush(); }
  assert.deepEqual(sinAviso(a.avisos), ["leen:1"], "the late page's setting reached the server");
});

test("subtitulos: the speaker's notice reads in Spanish and in English, with the same wire (a count only)", () => {
  const W = mundo(2);
  const [a, b] = W.gente;
  W.poner(a, 0, 0); W.poner(b, 4, 0); b.c.leo(true); W.pump(6);
  W.habla(a, 14);
  const an = a.s.features.announcements.filter((x) => x.feature === "subtitulos" && x.event === "leen");
  assert.equal(an.length, 1);
  assert.equal(an[0].text, "Alguien cerca lee subtítulos de tu voz.", "es page");
  assert.equal(an[0].en, "Someone nearby is reading captions of your voice.", "en page");
  assert.equal(AVISOS_EN["subtitulos.leen"], an[0].en);
  assert.deepEqual(Object.keys(decl.events!.leen.fields), ["n"], "the event carries only a count, no text");
});

test("subtitulos: every visible string of the page side (badge, log label) is written in es and en", () => {
  const src = readFileSync(new URL("../apps/plaza/subtitulos.ts", import.meta.url), "utf8");
  const pares = [...src.matchAll(/(?:\btx|ligar\([^,]+,\s*"[^"]+")\(?\s*(?:,\s*)?"((?:[^"\\]|\\.)+)",\s*"((?:[^"\\]|\\.)+)"/g)];
  assert.ok(pares.length >= 4, `found ${pares.length} bilingual strings`);
  for (const [, en, es] of pares) { assert.ok(en.trim() && es.trim() && en !== es, `${en} / ${es}`); }
  assert.match(src, /Someone nearby is reading captions of your voice", "Alguien cerca lee subtítulos de tu voz"/, "the CC badge text");
  assert.match(src, /"Voice captions", "Subtítulos de voz"/, "the log label");
});
