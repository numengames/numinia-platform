import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import {
  ATERRIZAJE_DURO_MS, ATERRIZAJE_DURO_S, CAIDA_RETARDO_S, CAIDA_VY_MS, CLIP_ATERRIZAR, CLIP_CAER, CLIP_DERRIBADO, CLIP_FLOTAR, CLIPS_CAIDA,
  MOV_DERRIBADO, RITMO_ATERRIZAR_MAX, decidirAuto, ritmoAterrizar,
} from "../packages/render/src/avatares-auto.ts";
import type { Cuerpo } from "../packages/render/src/avatares-auto.ts";
import { ATERRIZAJE_SIN_CARRERA_MS, estadoPor, nuevoVuelo, ritmoVoltereta, seguirVuelo } from "../packages/render/src/avatares-politica.ts";
import { codigo } from "./util/fuente.ts";

// ANI1: the clips an avatar puts on by itself — the fall loop, the hard landing, the floating, the lying pose — chosen by a pure policy.
// A body is thrown through the sim's gravity (60 steps a second), drawn at `fps` frames a second, and seen through the SAME height tracker
// the page uses (seguirVuelo), flip bookkeeping included, so the numbers below are the ones a real jump, a second jump and a drop give.
const G = 20, DT = 1 / 60, LARGO_ATERRIZAR = 1.267, LARGO_RODAR = 1.833, SALTO_V = Math.sqrt(2 * G * 1.5); // sim GRAVITY, house «aterrizar» and «rodar» lengths (s), an ordinary jump (1.5 m)
const largoDe = (c: string) => (c === CLIP_ATERRIZAR ? LARGO_ATERRIZAR : c === "rodar" ? LARGO_RODAR : undefined);

type Paso = { t: number; clip: string | null; pedir: readonly string[] | null };
type Corrida = { pasos: Paso[]; clips: string[]; pedidoEn: number | null; caerEn: number | null; duroEn: number | null; impactoMax: number; aterrizaHasta: number | undefined; cuerpo: Cuerpo };
type Opciones = { velocidad?: number; reducido?: boolean; volando?: (t: number) => boolean; derribado?: (t: number) => boolean; despues?: number; fps?: number };

/** A body let go at height `h0` with `v0` m/s up; `saltos` = the seconds at which it jumps again from where it is (a second jump). */
function correr(h0: number, v0: number, saltos: number[] = [], o: Opciones = {}): Corrida {
  const dt = 1 / (o.fps ?? 60);
  const cuerpo: Cuerpo & { vuelo: ReturnType<typeof nuevoVuelo> } = { estado: "quieto", vuelo: nuevoVuelo(), marcha: { velocidad: o.velocidad ?? 0 } };
  let y = h0, vy = v0, t = 0, tSim = 0, enSuelo = false, finT = Infinity;
  const pasos: Paso[] = [], clips: string[] = [];
  let pedidoEn: number | null = null, caerEn: number | null = null, duroEn: number | null = null, impactoMax = 0;
  const pendientes = [...saltos];
  for (let f = 0; f < (o.fps ?? 60) * 12 && t < finT; f++) {
    t += dt;
    while (tSim + DT <= t + 1e-9) { // the body moves at the sim's 60 steps a second, whatever the page's frame rate
      tSim += DT;
      if (pendientes.length && tSim >= pendientes[0]) { if (!enSuelo) vy = SALTO_V; pendientes.shift(); }
      if (!enSuelo) { y += vy * DT; vy -= G * DT; if (y <= 0) { y = 0; vy = 0; enSuelo = true; finT = t + (o.despues ?? 1.2); } }
    }
    cuerpo.estado = estadoPor(0, y);
    const doble = seguirVuelo(cuerpo.vuelo, y, dt, cuerpo.estado === "saltar");
    const d = decidirAuto(cuerpo, o.volando?.(t) ?? false, o.derribado?.(t) ?? false, o.reducido ?? false, t * 1000, dt, largoDe);
    if (doble) cuerpo.vuelo.volteretaDesde = t * 1000; // as avatares.ts does, right after the policy
    if (d.pedir && pedidoEn === null) pedidoEn = t;
    if (d.clip === CLIP_CAER && caerEn === null) caerEn = t;
    if (d.clip === CLIP_ATERRIZAR && duroEn === null) duroEn = t;
    impactoMax = Math.max(impactoMax, cuerpo.auto?.impacto ?? 0);
    pasos.push({ t, clip: d.clip, pedir: d.pedir });
    if (clips[clips.length - 1] !== (d.clip ?? "-")) clips.push(d.clip ?? "-");
  }
  return { pasos, clips, pedidoEn, caerEn, duroEn, impactoMax, aterrizaHasta: cuerpo.aterrizaHasta, cuerpo };
}

test("ANI1 constants: the thresholds the page and the docs quote", () => {
  assert.equal(CAIDA_RETARDO_S, 0.35);
  assert.equal(CAIDA_VY_MS, 1);
  assert.equal(ATERRIZAJE_DURO_MS, 10.5);
  assert.equal(ATERRIZAJE_DURO_S, 0.8);
  assert.deepEqual([...CLIPS_CAIDA], [CLIP_CAER, CLIP_ATERRIZAR]);
});

test("ANI1 landing rate: the whole crouch fits the window, never faster than the cap, 1 while the clip's length is unknown", () => {
  assert.equal(ritmoAterrizar(0), 1);
  assert.equal(ritmoAterrizar(Number.NaN), 1);
  assert.equal(ritmoAterrizar(0.5), 1); // a clip shorter than the window is not slowed down
  assert.ok(Math.abs(ritmoAterrizar(LARGO_ATERRIZAR) - LARGO_ATERRIZAR / ATERRIZAJE_DURO_S) < 1e-9);
  assert.equal(ritmoAterrizar(60), RITMO_ATERRIZAR_MAX);
});

test("ANI1 an ordinary jump never plays the fall loop, never asks for its files and lands soft (the small squat of the page stays), at any frame rate", () => {
  for (const fps of [60, 30, 20]) {
    const j = correr(0, SALTO_V, [], { fps });
    assert.equal(j.caerEn, null, `${fps} fps: fall loop in an ordinary jump: ${j.clips.join(">")}`);
    assert.equal(j.pedidoEn, null, `${fps} fps: an ordinary jump must not fetch the fall files`);
    assert.equal(j.duroEn, null);
    assert.equal(j.aterrizaHasta, undefined, "a soft landing leaves the page's own window alone");
    assert.ok(j.impactoMax > 5 && j.impactoMax < ATERRIZAJE_DURO_MS - 1.5, `${fps} fps: smoothed impact of an ordinary jump: ${j.impactoMax}`);
  }
});

test("ANI1 a second jump is a flip, not a fall: no loop, no files, no hard landing, at any frame rate; the flip's own clip keeps the air", () => {
  for (const fps of [60, 30, 20]) for (const cuando of [0.387, 0.45]) {
    const j = correr(0, SALTO_V, [cuando], { fps });
    assert.equal(j.caerEn, null, `${fps} fps: fall loop in a second jump: ${j.clips.join(">")}`);
    assert.equal(j.pedidoEn, null, `${fps} fps: a second jump must not fetch the fall files`);
    assert.equal(j.duroEn, null, `${fps} fps: hard landing after a second jump: ${j.clips.join(">")}`);
    assert.equal(j.aterrizaHasta, undefined);
  }
});

test("ANI1 a jump from a roof that flips on the way down falls on from where the flip ends, and lands hard", () => {
  const j = correr(6, SALTO_V, [0.4]);
  assert.ok(j.duroEn !== null, `no hard landing after a flip high up: ${j.clips.join(">")}`);
  assert.ok(j.impactoMax > ATERRIZAJE_DURO_MS, `smoothed impact: ${j.impactoMax}`);
  const alto = correr(40, SALTO_V, [0.4]); // a long fall that starts with a second jump: the loop comes only after the flip has played out, plus the delay
  const largoFlip = LARGO_RODAR / ritmoVoltereta(LARGO_RODAR); // how long the page draws the flip (s)
  assert.ok(alto.caerEn !== null && alto.caerEn > 0.4 + largoFlip + CAIDA_RETARDO_S - 0.02, `fall loop at ${alto.caerEn} s, the flip lasts ${largoFlip} s from its start`);
});

test("ANI1 a step down (1 m) is not a fall: no loop, no files", () => {
  const j = correr(1, 0);
  assert.equal(j.caerEn, null);
  assert.equal(j.pedidoEn, null);
  assert.equal(j.duroEn, null);
});

test("ANI1 a 2 m drop is soft: the page's squat, not the hard landing, and no fall files", () => {
  for (const fps of [60, 30]) {
    const j = correr(2, 0, [], { fps });
    assert.equal(j.duroEn, null);
    assert.equal(j.pedidoEn, null, `${fps} fps: a 2 m drop is not yet a fall`);
    assert.ok(j.impactoMax < ATERRIZAJE_DURO_MS - 1.5, `${fps} fps: smoothed impact of a 2 m drop: ${j.impactoMax}`);
  }
});

test("ANI1 a 3 m drop (the tallest step of the QA range) shows the fall loop for the last moments and lands soft", () => {
  const j = correr(3, 0);
  assert.ok(j.caerEn !== null && j.caerEn > CAIDA_RETARDO_S, `fall loop at ${j.caerEn} s`);
  assert.equal(j.duroEn, null, `hard landing from 3 m: ${j.clips.join(">")}`);
  assert.ok(j.impactoMax < ATERRIZAJE_DURO_MS - 0.5, `smoothed impact of a 3 m drop: ${j.impactoMax}`);
});

test("ANI1 a drop from a roof (6 m): the fall loop after 0.35 s of falling, the files asked for at that moment, then ONE hard landing sped up to its window", () => {
  for (const fps of [60, 30]) {
    const j = correr(6, 0, [], { fps });
    assert.ok(j.caerEn !== null && j.pedidoEn !== null, `no fall: ${j.clips.join(">")}`);
    assert.equal(j.pedidoEn, j.caerEn, "the files are asked for the frame the loop is first wanted");
    assert.ok(j.caerEn! > CAIDA_RETARDO_S && j.caerEn! < 0.55, `${fps} fps: fall loop at ${j.caerEn} s`);
    assert.deepEqual(j.clips.filter((c) => c !== "-"), [CLIP_CAER, CLIP_ATERRIZAR], j.clips.join(">"));
    assert.deepEqual(j.pasos.find((p) => p.pedir)?.pedir, CLIPS_CAIDA);
    assert.ok(j.impactoMax > ATERRIZAJE_DURO_MS, `${fps} fps: smoothed impact of a 6 m drop: ${j.impactoMax}`);
    // the window: from the touch-down for ATERRIZAJE_DURO_S, and the landing clip plays only inside it
    const toca = j.duroEn!, fin = toca + ATERRIZAJE_DURO_S;
    const dentro = j.pasos.filter((p) => p.clip === CLIP_ATERRIZAR);
    assert.ok(dentro.length >= Math.floor(ATERRIZAJE_DURO_S * fps) - 2 && dentro.length <= Math.ceil(ATERRIZAJE_DURO_S * fps) + 1, `${fps} fps: ${dentro.length} frames of landing`);
    assert.ok(Math.abs(j.cuerpo.aterrizaHasta! / 1000 - fin) < 0.05, `window ends at ${j.cuerpo.aterrizaHasta! / 1000}, expected ${fin}`);
    assert.equal(j.pasos[j.pasos.length - 1].clip, null, "after the window the speed-driven clip is back");
  }
});

test("ANI1 the landing is played once, sped up, and ends the frame the person walks off", () => {
  const cuerpo: Cuerpo = { estado: "saltar", vuelo: { vy: -14 }, marcha: { velocidad: 0 } };
  const durDe = (c: string) => (c === CLIP_ATERRIZAR ? LARGO_ATERRIZAR : undefined);
  decidirAuto(cuerpo, false, false, false, 1000, DT, durDe); // in the air at 14 m/s
  cuerpo.estado = "quieto"; cuerpo.vuelo.vy = 0;
  const d = decidirAuto(cuerpo, false, false, false, 1016, DT, durDe);
  assert.equal(d.clip, CLIP_ATERRIZAR);
  assert.equal(d.unaVez, true);
  assert.ok(Math.abs(d.ritmo - LARGO_ATERRIZAR / ATERRIZAJE_DURO_S) < 1e-9);
  assert.equal(cuerpo.aterrizaHasta, 1016 + ATERRIZAJE_DURO_S * 1000);
  cuerpo.estado = "andar"; // walks off
  assert.equal(decidirAuto(cuerpo, false, false, false, 1100, DT, durDe).clip, null);
  cuerpo.estado = "quieto"; // and stopping again does not bring it back: it is over
  assert.equal(decidirAuto(cuerpo, false, false, false, 1200, DT, durDe).clip, null);
});

test("ANI1 a landing that runs on, or with «reduce motion», is never the hard landing", () => {
  const corre = correr(6, 0, [], { velocidad: ATERRIZAJE_SIN_CARRERA_MS + 1 });
  assert.equal(corre.duroEn, null, "running on");
  assert.equal(corre.aterrizaHasta, undefined);
  const quieto = correr(6, 0, [], { reducido: true });
  assert.equal(quieto.duroEn, null, "reduce motion");
  assert.equal(quieto.aterrizaHasta, undefined);
  assert.ok(quieto.caerEn !== null, "the fall loop is a pose, not a shake: it stays under «reduce motion»");
});

test("ANI1 priorities: climbing > downed > flying > falling > landing", () => {
  const durDe = () => undefined;
  const alto = (): Cuerpo => ({ estado: "saltar", vuelo: { vy: -12 }, marcha: { velocidad: 0 } });
  const frames = (a: Cuerpo, volando: boolean, derribado: boolean) => { let d = decidirAuto(a, volando, derribado, false, 0, 0.2, durDe); for (let i = 1; i < 5; i++) d = decidirAuto(a, volando, derribado, false, i * 200, 0.2, durDe); return d; };
  const cae = frames(alto(), false, false);
  assert.equal(cae.clip, CLIP_CAER);
  const vuela = frames(alto(), true, false);
  assert.equal(vuela.clip, CLIP_FLOTAR, "flying beats falling");
  assert.equal(vuela.pedir, null, "a flying body asks for no fall files");
  const caido = frames(alto(), true, true);
  assert.equal(caido.clip, null, "downed beats flying and falling");
  assert.equal(caido.movimiento, MOV_DERRIBADO);
  assert.equal(caido.pedir, null);
  for (const trepa of [{ activa: true, peso: 1 }, { activa: false, peso: 0.4 }]) { // on a face, or the pose still fading out after it
    const a = alto(); a.trepa = trepa;
    const t = frames(a, true, true);
    assert.deepEqual([t.clip, t.movimiento, t.pedir, t.quitar], [null, null, null, false], `the climb is not ours: nothing is chosen (${JSON.stringify(trepa)})`);
  }
  const suelta = alto(); suelta.trepa = { activa: false, peso: 0 }; // the climb story's tracker is there but the body is not on a face: the fall is ours again
  assert.equal(frames(suelta, false, false).clip, CLIP_CAER);
});

test("ANI1 flying: the floating loop while a flight flag is on (not with «reduce motion»), and a flight that ends in the air starts its fall from zero", () => {
  const durDe = () => undefined;
  const a: Cuerpo = { estado: "quieto", vuelo: { vy: 0 }, marcha: { velocidad: 3 } };
  assert.equal(decidirAuto(a, true, false, false, 0, DT, durDe).clip, CLIP_FLOTAR);
  assert.equal(decidirAuto(a, true, false, true, 16, DT, durDe).clip, null, "reduce motion: the page's own pose, no bob");
  // the flag drops while the body is high: the fall counter starts from nothing (a flight is not falling time)
  a.estado = "saltar"; a.vuelo.vy = -3;
  for (let i = 0; i < 30; i++) decidirAuto(a, true, false, false, 100 + i * 16, DT, durDe);
  assert.equal(decidirAuto(a, false, false, false, 600, DT, durDe).clip, null, "the first frame after the flight is not a fall yet");
  let d = decidirAuto(a, false, false, false, 616, DT, durDe);
  for (let i = 0; i < Math.round(CAIDA_RETARDO_S / DT) + 2; i++) d = decidirAuto(a, false, false, false, 632 + i * 16, DT, durDe);
  assert.equal(d.clip, CLIP_CAER);
});

test("ANI1 downed: the lying move is asked for every frame they are down and goes the frame they get up, once", () => {
  const durDe = () => undefined;
  const a: Cuerpo = { estado: "quieto", vuelo: { vy: 0 }, marcha: { velocidad: 0 } };
  for (let i = 0; i < 3; i++) { const d = decidirAuto(a, false, true, false, i * 16, DT, durDe); assert.equal(d.movimiento, MOV_DERRIBADO); assert.equal(d.quitar, false); assert.equal(d.clip, null); }
  const sube = decidirAuto(a, false, false, false, 100, DT, durDe);
  assert.equal(sube.quitar, true);
  assert.equal(sube.movimiento, null);
  assert.equal(decidirAuto(a, false, false, false, 116, DT, durDe).quitar, false, "only the frame they get up");
  // lying down: once, held, on the floor, kept whatever pushes them (avatares-politica.ts pasoDeMovimiento / metaSuelo)
  assert.deepEqual([MOV_DERRIBADO.modo, MOV_DERRIBADO.suelo, MOV_DERRIBADO.sujeto, MOV_DERRIBADO.viva], ["quedarse", true, true, false]);
  assert.deepEqual([...MOV_DERRIBADO.clips], [CLIP_DERRIBADO]);
});

test("ANI1 one body, one object: the decision is reused (no allocation per frame) and two bodies in lockstep decide alike (you and everybody else)", () => {
  const durDe = () => undefined;
  const fresco = (): Cuerpo => ({ estado: "saltar", vuelo: { vy: -5 }, marcha: { velocidad: 0 } });
  const a = fresco(), b = fresco();
  const d1 = decidirAuto(a, false, false, false, 0, DT, durDe), d2 = decidirAuto(a, false, false, false, 16, DT, durDe);
  assert.equal(d1, d2);
  assert.notEqual(decidirAuto(b, false, false, false, 0, DT, durDe), d1, "each body has its own memory");
  const c = fresco(), e = fresco();
  for (let i = 0; i < 40; i++) { const x = decidirAuto(c, false, false, false, i * 16, DT, durDe), y = decidirAuto(e, false, false, false, i * 16, DT, durDe); assert.deepEqual({ ...x }, { ...y }); }
});

test("ANI1 the policy is pure and late: no three, no DOM, no clock; the first-load file only imports its types", () => {
  const fuente = codigo("packages/render/src/avatares-auto.ts");
  assert.doesNotMatch(fuente, /from "three|document\.|window\.|performance\.now|Date\.now|Math\.random/);
  const avatares = readFileSync("packages/render/src/avatares.ts", "utf8");
  for (const l of avatares.split("\n").filter((x) => /from "\.\/avatares-auto\.ts"/.test(x))) assert.match(l, /^import type /, `avatares.ts must reach the policy through the late module only: ${l}`);
  const vrm = readFileSync("packages/render/src/avatares-vrm.ts", "utf8");
  assert.match(vrm, /from "\.\/avatares-auto\.ts"/, "the late module hands the policy to the page");
});

test("ANI1 every clip the policy asks for is a house clip with its file, CC0 and in the licence list", () => {
  const cat = JSON.parse(readFileSync("activos/avatares/catalogo.json", "utf8")) as { animaciones: Record<string, { fichero: string; sha256: string; duracion: number }> };
  const licencias = readFileSync("activos/animaciones/LICENCIAS.md", "utf8");
  for (const c of [CLIP_CAER, CLIP_ATERRIZAR, CLIP_FLOTAR, CLIP_DERRIBADO, "coger"]) {
    const a = cat.animaciones[c];
    assert.ok(a, `${c} is not in activos/avatares/catalogo.json`);
    assert.ok(existsSync(a.fichero), `${a.fichero} missing`);
    assert.ok(a.duracion > 0);
    assert.match(licencias, new RegExp("`" + c + "\\.vrma`"), `${c} has no line in activos/animaciones/LICENCIAS.md`);
  }
  assert.ok(Math.abs(cat.animaciones[CLIP_ATERRIZAR].duracion - LARGO_ATERRIZAR) < 0.01, "the length the tests use is the clip's");
  assert.ok(Math.abs(cat.animaciones.rodar.duracion - LARGO_RODAR) < 0.01, "the flip length the tests use is the clip's");
});
