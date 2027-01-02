// AR8: opening the private pond from the table, headless (the drawing is a stub; what a headset does is the QA mission).
import { test } from "node:test";
import assert from "node:assert/strict";
import { crearPescaMesaCon } from "../apps/plaza/pesca-ar.ts";

const pose = (x: number, y: number, z: number, ny = 1) => ({ elements: [1, 0, 0, 0, 0, ny, 0, 0, 0, 0, 1, 0, x, y, z, 1] }) as never;
const cam = { getWorldPosition: (v: any) => v.set(0, 1.6, 0), getWorldDirection: (v: any) => v.set(0, 0, -1) } as never;

function montar(opts: { rechaza?: boolean } = {}) {
  const log: string[] = [];
  const est = { activo: false, disponible: true, sitio: "" };
  const pesca: any = {
    estado: () => ({ fase: "nada" }), capturas: () => [], ar: () => ({ ...est, radio: 1.6 }),
    estanqueAR: (a: boolean) => { log.push(`estanque:${a}`); return opts.rechaza && a ? { ok: false, why: "no" } : { ok: true }; },
    recoger: (a: boolean) => { log.push(`recoger:${a}`); return { ok: true }; }, soltar: () => ({ ok: true }), lanzar: () => ({ ok: true }), pulsar: () => ({ ok: true }),
  };
  let puesto: any = null, ops: any = null, fines = 0, ups = 0;
  const fabrica = (o: any) => {
    ops = o; let hit: any = null, col = false;
    return { root: {} as never, superficie: (h: any) => { hit = h; }, pulsar() { log.push("pulsar"); }, soltar() {}, update() { ups++; }, fin() { fines++; o.alFin?.(); },
      estado: () => ({}) as never, reponer() {},
      colocarAhora() { const r = o.posa(hit?.elements ?? null, { x: 0, y: 1.6, z: 0 }, { x: 0, z: -1 }, false); if (!r.ok) return { ok: false, why: r.why }; puesto = r.posa; col = true; o.alColocar?.(r.posa); return { ok: col, why: "" }; } };
  };
  const fallos: string[] = [];
  return { pesca, est, log, fallos, fabrica, fines: () => fines, puesto: () => puesto, ups: () => ups, ops: () => ops };
}

test("compact AR ponds pass the local radius to the drawing only", () => {
  const m = montar();
  const j = crearPescaMesaCon(m.fabrica as never, m.pesca, () => 1, pose(1, 0, -2), cam, () => {}, undefined, 0.4);
  assert.equal(m.ops().radio, 0.4);
  assert.deepEqual(m.log, ["estanque:true"]);
  j!.fin();
});

test("ar-mesa-pesca: a valid hit opens exactly one private pond at the exact point, no second tap", () => {
  const m = montar();
  const j = crearPescaMesaCon(m.fabrica as never, m.pesca, () => 1, pose(1, 0, -3), cam, (s) => m.fallos.push(s));
  assert.ok(j);
  assert.deepEqual(m.puesto(), { x: 1, y: 0, z: -3 });
  assert.deepEqual(m.log, ["estanque:true"]);
  j!.update(0.1, cam); j!.update(0.1, cam);
  assert.deepEqual(m.log, ["estanque:true"], "never asks twice");
  j!.pulsar(null, cam); assert.ok(!m.log.includes("pulsar"), "no input while waiting");
  m.est.activo = true; m.est.sitio = "ar-1";
  j!.update(0.1, cam); j!.pulsar(null, cam);
  assert.ok(m.log.includes("pulsar"));
  assert.deepEqual(m.fallos, []);
});

test("ar-mesa-pesca: no floor (wall, no hit) → null, nothing asked of the server", () => {
  for (const h of [pose(1, 0, -2, 0.1), null]) {
    const m = montar(); const f: string[] = [];
    assert.equal(crearPescaMesaCon(m.fabrica as never, m.pesca, () => 1, h as never, cam, (s) => f.push(s)), null);
    assert.ok(!m.log.includes("estanque:true"));
  }
});

test("ar-mesa-pesca: refused, timeout and server-closed each call fallo once and clean the pond", () => {
  const a = montar({ rechaza: true }); const fa: string[] = [];
  crearPescaMesaCon(a.fabrica as never, a.pesca, () => 1, pose(0, 0, -2), cam, (s) => fa.push(s));
  assert.deepEqual(fa, ["no"]);
  const b = montar(); const fb: string[] = [];
  const j = crearPescaMesaCon(b.fabrica as never, b.pesca, () => 1, pose(0, 0, -2), cam, (s) => fb.push(s), 1000)!;
  j.update(0.6, cam); assert.deepEqual(fb, []);
  j.update(0.6, cam); j.update(5, cam);
  assert.deepEqual(fb, ["sin-respuesta"]);
  assert.equal(b.log.at(-1), "estanque:false");
  const c = montar(); const fc: string[] = [];
  const k = crearPescaMesaCon(c.fabrica as never, c.pesca, () => 1, pose(0, 0, -2), cam, (s) => fc.push(s))!;
  c.est.activo = true; c.est.sitio = "ar-1"; k.update(0.1, cam);
  c.est.activo = false; k.update(0.1, cam); k.update(0.1, cam);
  assert.deepEqual(fc, ["cerrado"]);
});

test("ar-mesa-pesca: leaving while waiting cleans up and never reports a failure", () => {
  const m = montar(); const f: string[] = [];
  const j = crearPescaMesaCon(m.fabrica as never, m.pesca, () => 1, pose(0, 0, -2), cam, (s) => f.push(s))!;
  j.fin(); j.update(99, cam);
  assert.equal(m.fines(), 1); assert.equal(m.log.at(-1), "estanque:false"); assert.deepEqual(f, []);
});

test("ar-mesa-pesca: a synchronous refusal returns null, cleans once and leaves nothing mounted", () => {
  const m = montar({ rechaza: true }); const f: string[] = [];
  const j = crearPescaMesaCon(m.fabrica as never, m.pesca, () => 1, pose(0, 0, -2), cam, (s) => f.push(s));
  assert.equal(j, null);
  assert.deepEqual(f, ["no"]);
  assert.equal(m.fines(), 1, "the drawing is ended exactly once");
  assert.equal(m.log.filter((l) => l === "estanque:false").length, 1, "the pond is given back once");
});

test("ar-mesa-pesca: failing then leaving cleans once (no double clean-up)", () => {
  const m = montar(); const f: string[] = [];
  const j = crearPescaMesaCon(m.fabrica as never, m.pesca, () => 1, pose(0, 0, -2), cam, (s) => f.push(s))!;
  j.update(99, cam); // timeout → fallo
  j.fin(); j.fin();
  assert.deepEqual(f, ["sin-respuesta"]);
  assert.equal(m.fines(), 1);
  assert.equal(m.log.filter((l) => l === "estanque:false").length, 1);
});

/** A tiny stand-in for the server: it alone decides the bite, the catch and the escape. */
function servidor(m: ReturnType<typeof montar>) {
  const caps: { quien: number; pez: string; rareza: string; color?: string; desde: number }[] = []; const lanzadas: string[] = [];
  const e: any = { fase: "nada", tension: 0, progreso: 0, arrancada: "no", pez: "", ultimo: null, desde: 0 };
  m.pesca.estado = () => e; m.pesca.capturas = () => caps;
  m.pesca.lanzar = (s: string) => { lanzadas.push(s); e.fase = "espera"; return { ok: true }; };
  m.pesca.pulsar = () => { if (e.fase === "picada") e.fase = "pelea"; return { ok: true }; };
  m.pesca.soltar = () => { e.fase = "nada"; return { ok: true }; };
  m.pesca.recoger = (a: boolean) => { m.log.push(`recoger:${a}`); if (a && e.fase === "pelea" && e.progreso >= 1) { caps.push({ quien: 1, pez: "carpa", rareza: "comun", desde: caps.length + 1 }); e.fase = "nada"; } else if (!a) e.fase = "nada"; return { ok: true }; };
  return { e, caps, lanzadas };
}

test("ar-mesa-pesca: first cast, bite, reel and catch go through the server; the catch is only what the server recorded", () => {
  const m = montar(); const s = servidor(m); const f: string[] = [];
  const j = crearPescaMesaCon(m.fabrica as never, m.pesca, () => 1, pose(0, 0, -2), cam, (x) => f.push(x))!;
  m.est.activo = true; m.est.sitio = "ar-1"; j.update(0.1, cam);
  const o = m.ops();
  o.accion("lanzar");
  assert.deepEqual(s.lanzadas, ["ar-1"], "the first cast uses the private pond's spot");
  s.e.fase = "picada"; o.accion("pulsar"); assert.equal(s.e.fase, "pelea");
  s.e.progreso = 0.5; o.accion("recoger");
  assert.equal(o.leer().captura, null, "reeling early gives nothing the server did not record");
  s.e.fase = "pelea"; s.e.progreso = 1; o.accion("recoger");
  assert.equal(s.caps.length, 1);
  assert.deepEqual(o.leer().captura, { pez: "carpa", color: "", rareza: "comun" });
  assert.deepEqual(f, []);
});

test("ar-mesa-pesca: an escape leaves no catch, and the line can be cast again", () => {
  const m = montar(); const s = servidor(m);
  crearPescaMesaCon(m.fabrica as never, m.pesca, () => 1, pose(0, 0, -2), cam, () => {});
  m.est.activo = true; m.est.sitio = "ar-1";
  const o = m.ops();
  o.accion("lanzar"); s.e.fase = "pelea"; o.accion("soltar");
  assert.equal(s.e.fase, "nada"); assert.equal(s.caps.length, 0); assert.equal(o.leer().captura, null);
  o.accion("lanzar"); assert.equal(s.lanzadas.length, 2);
});

test("ar-mesa-pesca: a catch by another player is never shown as mine", () => {
  const m = montar(); const s = servidor(m);
  crearPescaMesaCon(m.fabrica as never, m.pesca, () => 1, pose(0, 0, -2), cam, () => {});
  s.caps.push({ quien: 2, pez: "lucio", rareza: "raro", desde: 1 });
  assert.equal(m.ops().leer().captura, null);
});
