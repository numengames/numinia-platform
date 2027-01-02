// medir-postura: how an avatar HOLDS itself, in numbers, with no browser and no GPU (the real `createAvatares` dresses a real VRM with the real
// clips frame by frame at 60 fps, like tools/medir-poses.ts). For each house avatar and each scenario (standing, walking at the world's
// walk pace, running, sitting on a seat) it reads the bones as they are DRAWN and prints:
//   cabeza   pitch of the gaze (deg, + = looking up, − = looking down: the head's forward axis against the horizontal)
//   cuello   the same for the neck;  pecho  how far the chest leans forward (deg, + = forward; a straight back is 0);
//   cadera   the same for the pelvis;  brazo  how far the upper arms hang from the vertical (deg, 0 = straight down)
// Mean and the two extremes over the cycle. The sitting rows add the hips' height over the seat and the thigh angle.
// Run: node tools/medir-postura.ts [--avatar nomad|skelly|polybot|astrodisco] [--json out.json]
// As a module: `medirPostura(avatar, escenarios)` (test/postura.test.ts).
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import * as THREE from "three/webgpu";
import { createAvatares } from "../packages/render/src/avatares.ts";
import { MOVIMIENTOS } from "../features/gestos/movimientos.ts";

const RAIZ = resolve(import.meta.dirname, "..");
const fetchReal = globalThis.fetch;
globalThis.fetch = (async (e: unknown, o?: unknown) => {
  const u = typeof e === "string" ? e : e instanceof URL ? e.href : (e as { url: string }).url;
  if (u.startsWith("file://")) return new Response(readFileSync(new URL(u)));
  return fetchReal(e as never, o as never);
}) as typeof fetch;
const g = globalThis as unknown as Record<string, unknown>;
g.self ??= globalThis;
g.ProgressEvent ??= class extends Event { constructor(t: string, o: object) { super(t); Object.assign(this, o); } };
g.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });

export const AVATARES = ["nomad", "skelly", "polybot", "astrodisco"];
export type Escenario = { id: string; /** m/s along +z (0 = on the spot) */ velocidad: number; /** a move of the wheel played while standing still */ movimiento?: string };
export const ESCENARIOS: Escenario[] = [
  { id: "quieto", velocidad: 0 }, { id: "pasear", velocidad: 1 }, { id: "andar", velocidad: 2 }, { id: "paso", velocidad: 3.3 }, { id: "correr", velocidad: 6 }, { id: "sentado", velocidad: 0, movimiento: "sentarse" },
];
export type Estadistica = { media: number; min: number; max: number };
export type FilaPostura = { avatar: string; escenario: string; clip: string | null; cabeza: Estadistica; cuello: Estadistica; pecho: Estadistica; cadera: Estadistica; brazo: Estadistica; /** the head's roll sideways (deg, + = the top leans to the body's left; a straight head is 0) */ ladeo: Estadistica; ladeoCuello: Estadistica;
  /** sitting only: the hips' height over the floor (cm) and the thigh's angle from the horizontal (deg, + = knee higher than the hip) */ caderaCm?: number; musloGrados?: number };

const deg = (r: number): number => (r * 180) / Math.PI;
const est = (v: number[]): Estadistica => ({ media: Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10, min: Math.round(Math.min(...v) * 10) / 10, max: Math.round(Math.max(...v) * 10) / 10 });

export async function medirPostura(avatar: string, escenarios: Escenario[] = ESCENARIOS): Promise<FilaPostura[]> {
  const cat = JSON.parse(readFileSync(join(RAIZ, "activos/avatares/catalogo.json"), "utf8")) as { modelos: { id: string; nombre: string; fichero: string }[]; animaciones: Record<string, { fichero: string; pasoPorCadera: number; duracion: number }> };
  const url = (f: string) => `file://${join(RAIZ, f)}`;
  const modelo = cat.modelos.find((m) => m.id.toLowerCase().includes(avatar));
  if (!modelo) throw new Error(`no avatar «${avatar}»: ${cat.modelos.map((m) => m.id).join(", ")}`);
  const catalogo = {
    modelos: [{ nombre: modelo.nombre, url: url(modelo.fichero) }],
    animaciones: Object.fromEntries(Object.entries(cat.animaciones).map(([k, a]) => [k, { url: url(a.fichero), pasoPorCadera: a.pasoPorCadera, duracion: a.duracion }])),
  };
  const world = new THREE.Group();
  const avs = createAvatares({ world, mobile: false, xr: () => false, catalogo, yo: () => 0, mando: () => true });
  const vuelta = () => new Promise<void>((r) => setImmediate(r));
  const pasoMs = 1000 / 60;
  const ancla = new THREE.Object3D(); world.add(ancla); ancla.position.set(0, 0.85, 0);
  let ahora = 1e5;
  const cuadro = async (v = 0) => { ahora += pasoMs; ancla.position.z += v / 60; avs.sync(ancla, new Map(), false, ahora); await vuelta(); await new Promise((r) => setTimeout(r, 1)); };
  avs.precargar(["quieto", "andar", "brioso", "trotar", "correr", "sentarse", "sentado"]);
  for (let f = 0; f < 4000; f++) { await cuadro(); if (avs.stats().animaciones.length >= 7 && avs.raiz("yo")) break; }
  if (!avs.raiz("yo")) throw new Error(`the avatar ${avatar} did not dress`);

  // the normalized bones the clips drive, by their VRM humanoid names
  const nb = (n: string): THREE.Object3D => { const o = avs.hueso("yo", n); if (!o) throw new Error(`${modelo.nombre}: no bone ${n}`); return o; };
  const hueso = { cabeza: nb("head"), cuello: nb("neck"), pecho: avs.hueso("yo", "upperChest") ?? nb("chest"), cadera: nb("hips"), brazoI: nb("leftUpperArm"), brazoD: nb("rightUpperArm"), musloI: nb("leftUpperLeg"), rodillaI: nb("leftLowerLeg") };

  const q = new THREE.Quaternion(), a = new THREE.Vector3(), b = new THREE.Vector3();
  const raiz = avs.raiz("yo")!;
  // The body's own frame is found from the game's own heading (whatever the file's convention): F = the forward direction on the
  // ground, L = the body's left. A bone's local axis that points «forward» at rest is the rig's frame turned by the same amount.
  world.updateMatrixWorld(true);
  const rumbo = avs.stats().lista[0]?.rumbo ?? 0; // the game's own heading: the avatar faces (sin, 0, cos) of it
  const F = new THREE.Vector3(Math.sin(rumbo), 0, Math.cos(rumbo));
  const L = new THREE.Vector3(0, 1, 0).cross(F);
  const rig = new THREE.Quaternion(); hueso.cadera.parent!.getWorldQuaternion(rig); const rigInv = rig.clone().invert();
  const locF = F.clone().applyQuaternion(rigInv), locL = L.clone().applyQuaternion(rigInv);
  const eje = (o: THREE.Object3D, v: THREE.Vector3): THREE.Vector3 => v.clone().applyQuaternion(o.getWorldQuaternion(q));
  const frente = (o: THREE.Object3D): number => { const v = eje(o, locF); return deg(Math.atan2(v.y, Math.hypot(v.x, v.z))); }; // + = looking up
  const inclinacion = (o: THREE.Object3D): number => { const v = eje(o, new THREE.Vector3(0, 1, 0)); return deg(Math.atan2(v.dot(F), v.y)); }; // + = the top leans forward
  const ladeo = (o: THREE.Object3D): number => { const v = eje(o, new THREE.Vector3(0, 1, 0)); return deg(Math.atan2(v.dot(L), v.y)); }; // + = the top leans to the body's left
  const bajaBrazo = (o: THREE.Object3D, lado: number): number => { const v = eje(o, locL.clone().multiplyScalar(lado)); return deg(Math.acos(Math.max(-1, Math.min(1, -v.y)))); };
  const muestras = (): { ladeo: number; ladeoCuello: number; cabeza: number; cuello: number; pecho: number; cadera: number; brazo: number; caderaY: number; muslo: number } => {
    world.updateMatrixWorld(true);
    const pi = hueso.musloI, ro = hueso.rodillaI;
    pi.getWorldPosition(a); ro.getWorldPosition(b);
    const d = b.clone().sub(a); // the thigh: hip joint → knee
    const muslo = deg(Math.atan2(d.y, d.dot(F)));
    const cad = hueso.cadera.getWorldPosition(new THREE.Vector3()).y - raiz.getWorldPosition(new THREE.Vector3()).y;
    return { ladeo: ladeo(hueso.cabeza), ladeoCuello: ladeo(hueso.cuello), cabeza: frente(hueso.cabeza), cuello: frente(hueso.cuello), pecho: inclinacion(hueso.pecho), cadera: inclinacion(hueso.cadera), brazo: (bajaBrazo(hueso.brazoI, 1) + bajaBrazo(hueso.brazoD, -1)) / 2, caderaY: cad, muslo };
  };

  const filas: FilaPostura[] = [];
  for (const es of escenarios) {
    avs.movimiento("yo", null);
    ancla.position.z = 0;
    for (let f = 0; f < 90; f++) await cuadro(); // back to standing
    if (es.movimiento) {
      const mov = MOVIMIENTOS.find((m) => m.id === es.movimiento);
      if (!mov || !avs.movimiento("yo", mov)) throw new Error(`cannot play ${es.movimiento}`);
      for (let f = 0; f < 240; f++) await cuadro();
    } else if (es.velocidad > 0) for (let f = 0; f < 120; f++) await cuadro(es.velocidad); // up to pace
    const s = { ladeo: [] as number[], ladeoCuello: [] as number[], cabeza: [] as number[], cuello: [] as number[], pecho: [] as number[], cadera: [] as number[], brazo: [] as number[], caderaY: [] as number[], muslo: [] as number[] };
    const n = es.velocidad > 0 ? 120 : 180;
    for (let f = 0; f < n; f++) {
      await cuadro(es.velocidad);
      const m = muestras();
      for (const k of Object.keys(s) as (keyof typeof s)[]) s[k].push(m[k]);
    }
    const fila: FilaPostura = { avatar: modelo.nombre, escenario: es.id, clip: avs.stats().lista[0]?.clip ?? null, cabeza: est(s.cabeza), cuello: est(s.cuello), pecho: est(s.pecho), cadera: est(s.cadera), brazo: est(s.brazo), ladeo: est(s.ladeo), ladeoCuello: est(s.ladeoCuello) };
    if (es.movimiento) { fila.caderaCm = Math.round(est(s.caderaY).media * 1000) / 10; fila.musloGrados = est(s.muslo).media; }
    filas.push(fila);
  }
  return filas;
}

if (import.meta.main) {
  const arg = (k: string): string | undefined => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
  const avatares = arg("--avatar") ? [arg("--avatar")!] : AVATARES;
  const todas: FilaPostura[] = [];
  for (const a of avatares) todas.push(...(await medirPostura(a)));
  const t = (x: Estadistica): string => `${String(x.media).padStart(6)} [${String(x.min).padStart(6)},${String(x.max).padStart(6)}]`;
  console.log("avatar".padEnd(24) + "scene".padEnd(9) + "clip".padEnd(8) + "gaze".padEnd(21) + "neck".padEnd(21) + "chest lean".padEnd(21) + "pelvis lean".padEnd(21) + "arm drop".padEnd(21) + "head roll".padEnd(21) + "neck roll".padEnd(21) + "sit hips cm / thigh°");
  for (const f of todas) console.log(f.avatar.padEnd(24) + f.escenario.padEnd(9) + String(f.clip).padEnd(8) + t(f.cabeza) + " " + t(f.cuello) + " " + t(f.pecho) + " " + t(f.cadera) + " " + t(f.brazo) + " " + t(f.ladeo) + " " + t(f.ladeoCuello) + (f.caderaCm !== undefined ? `  ${f.caderaCm} / ${f.musloGrados}` : ""));
  if (arg("--json")) writeFileSync(arg("--json")!, JSON.stringify(todas, null, 1) + "\n");
  process.exit(0);
}
