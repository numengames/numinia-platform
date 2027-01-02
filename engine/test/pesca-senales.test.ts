// pesca without vibration: the nibble, the bite and the hook must each be told apart by what you SEE and what you HEAR alone.
// Pure checks (no browser, no headset): the HUD line, the rod's gauge line and the sound recipe differ per phase, every sound has
// a text twin (SABER §3.6: «cada canal tiene su doble»), the signals do not go through navigator.vibrate, and the bite's blink
// stops under prefers-reduced-motion. What a person actually perceives on a headset is NOT proved here: that is the QA test.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { consejo } from "../features/pesca/client.ts";
import { instruccion } from "../features/pesca/instrucciones.ts";
import { sonidoDeFase, ID } from "../apps/plaza/pesca-sonido.ts";
import { RECETAS, generar } from "../packages/render/src/audio/sintesis.ts";
import type { Fase } from "../apps/plaza/pesca-sonido.ts";

const base = { tension: 10, arrancada: "no" as const, pez: "Carpa" };
const FASES_PESCANDO: Fase[] = ["espera", "mordisqueo", "picada", "pelea"];
const cruces = (dato: Float32Array, hasta: number): number => { let n = 0; for (let i = 1; i < hasta && i < dato.length; i++) if ((dato[i - 1] < 0) !== (dato[i] < 0)) n++; return n; };

test("the HUD line and the rod's gauge line differ in every fishing phase (nothing to feel is needed to tell them apart)", () => {
  const hud = FASES_PESCANDO.map((fase) => consejo({ ...base, fase }));
  const vara = FASES_PESCANDO.map((fase) => instruccion({ ...base, fase }));
  assert.equal(new Set(hud).size, hud.length, JSON.stringify(hud));
  assert.equal(new Set(vara).size, vara.length, JSON.stringify(vara));
  assert.ok(hud.every((t) => t.length > 0));
});

test("the premature pull is told «wait» and only the bite says «now»", () => {
  assert.match(instruccion({ ...base, fase: "mordisqueo" }), /No tires todavía/);
  assert.match(instruccion({ ...base, fase: "mordisqueo" }, "en"), /Do not pull yet/);
  assert.match(instruccion({ ...base, fase: "picada" }), /ya!/);
  assert.match(instruccion({ ...base, fase: "picada" }, "en"), /now!/);
  assert.doesNotMatch(consejo({ ...base, fase: "mordisqueo" }), /Reel in now|Recoge ahora/);
  assert.match(consejo({ ...base, fase: "picada" }), /Reel in now|Recoge ahora/);
});

test("the three signal sounds are three different recipes: duration orders tick < clack < double knock, and the tick sounds the highest", () => {
  const m = generar(ID.mordisqueo)!, p = generar(ID.picada)!, e = generar(ID.enganche)!;
  assert.ok(RECETAS[ID.mordisqueo].dur < RECETAS[ID.enganche].dur && RECETAS[ID.enganche].dur < RECETAS[ID.picada].dur, "duration orders tick < clack < double knock");
  const ventana = Math.round(m.datos.length * 0.2);
  assert.ok(cruces(m.datos, ventana) > cruces(e.datos, ventana), "the tick sounds higher than the hook clack");
  const energia = (d: Float32Array) => d.reduce((a, x) => a + x * x, 0);
  for (const s of [m, p, e]) assert.ok(energia(s.datos) > 0, "not silent");
  assert.notEqual(energia(e.datos), energia(p.datos));
});

test("only the first change into the fight (after the bite) sounds as a hook; a fight that appears from elsewhere does not", () => {
  assert.equal(sonidoDeFase("picada", "pelea"), "enganche");
  for (const a of ["nada", "espera", "mordisqueo"] as Fase[]) assert.equal(sonidoDeFase(a, "pelea"), null, a);
  assert.equal(sonidoDeFase("pelea", "pelea"), null);
});

test("every phase sound has a text twin in the catalogue, and the page announces the phase in a live region", () => {
  const cat = JSON.parse(readFileSync(new URL("../features/sonido/catalogo.json", import.meta.url), "utf8")) as { sonidos: { id: string; texto: string }[] };
  for (const id of Object.values(ID)) assert.ok(cat.sonidos.find((s) => s.id === id)?.texto, id);
  const src = readFileSync(new URL("../apps/plaza/pesca.ts", import.meta.url), "utf8");
  assert.match(src, /<div class="que" role="status">/);
});

test("sound and text do not wait for vibration and the bite is underlined without blinking", () => {
  const src = readFileSync(new URL("../apps/plaza/pesca.ts", import.meta.url), "utf8");
  const sonar = src.indexOf("sonarFase(fase, e.fase)"), vib = src.indexOf("vibrar(80)");
  assert.ok(sonar > 0 && vib > sonar, "the sound is fired before, and apart from, the vibration");
  assert.match(src, /if \(suena\) anotar\(suena\);/);
  assert.match(src, /que\.classList\.toggle\("picada", e\.fase === "picada"\)/);
  assert.match(src, /#pesca-hud \.que\.picada \{ text-decoration: underline;/);
  assert.doesNotMatch(src, /animation\s*:|@keyframes/);
});
