// MIS-046: one body through the whole course (run, jump, crawl, climb, get over a wall, come down, swim), measured at 60 frames a second with no
// browser and no GPU: a real server and page session (20 Hz, prediction on), the real `createAvatares` dressing a real house VRM with its real clips,
// and the play camera's own pivot. Every frame keeps where the bones are relative to the body, so a cut in the pose is a number.
// Run: node test/util/recorrido-46.ts [avatar] [--reducido] [--json file]
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import * as THREE from "three/webgpu";
import "../../tools/medir-poses.ts"; // files instead of URLs, textures that need no decoding
import { createAvatares } from "../../packages/render/src/avatares.ts";
import { crearOrbita } from "../../packages/render/src/camara-orbita.ts";
import { getBody, setBody, groundHeight, BTN_JUMP, BTN_REPTAR, BTN_RUN, BTN_TREPAR } from "../../packages/sim/src/index.ts";
import type { SimState } from "../../packages/sim/src/index.ts";
import { fx, fxToFloat } from "../../packages/core/src/index.ts";
import { serverPart, defineFeature } from "../../packages/feature/src/index.ts";
import type { ServerApi } from "../../packages/feature/src/index.ts";
import { Instance } from "../../packages/instance/src/index.ts";
import { ClientSession } from "../../packages/client/src/index.ts";
import { crearTrepar } from "../../features/trepar/server.ts";
import { crearCliente } from "../../features/trepar/client.ts";
import { keeper } from "./base.ts";

const RAIZ = resolve(import.meta.dirname, "../.."), FX = { kind: "fixed", min: -100, max: 100, step: 1 / 64 } as const;
export const HUESOS = ["hips", "head", "leftHand", "rightHand", "leftFoot", "rightFoot"] as const;
/** The deck (top at 3 m) with a climbable wall on it, and deep water after its end. */
export const PISO = 3, MURO = { x0: 6, x1: 8, y: 5.5 }, FIN = 16, AGUA = 2.5;
export type Cuadro = { fase: string; x: number; y: number; z?: number; rel: number[][]; camara: number; clip: string | null; trepando: boolean; estado: string; postura: number };

/** What the player holds at `x`, going +x all the way. */
function mando(x: number, y: number, s: { salto: boolean }): [number, string] {
  if (x < -5) { const salta = x > -8.5 && !s.salto; if (salta) s.salto = true; return [BTN_RUN | (salta ? BTN_JUMP : 0), x > -8.5 && y > PISO + 0.01 ? "jump" : "run"]; }
  if (x < -2) return [BTN_REPTAR, "crawl"];
  if (x < 5.4) return [BTN_RUN, "run"];
  if (x < MURO.x1 + 0.4) return [BTN_TREPAR, x < 5.7 ? (y < PISO + 0.01 ? "run" : y < MURO.y - 0.4 ? "climb" : "edge") : y >= MURO.y - 1e-3 ? "top" : "descent"];
  if (x < 11) return [BTN_RUN, "run"];
  return [BTN_REPTAR, x < FIN + 0.3 ? "crawl" : "swim"]; // it crawls off the end, into the water
}

/** The house avatar whose id holds `avatar`, with its real clips, read from the files. */
export function catalogoDe(avatar: string) {
  const cat = JSON.parse(readFileSync(join(RAIZ, "activos/avatares/catalogo.json"), "utf8")) as { modelos: { id: string; nombre: string; fichero: string }[]; animaciones: Record<string, { fichero: string; pasoPorCadera: number; duracion?: number }> };
  const url = (f: string) => `file://${join(RAIZ, f)}`, modelo = cat.modelos.find((m) => m.id.toLowerCase().includes(avatar))!;
  const catalogo = { modelos: [{ nombre: modelo.nombre, url: url(modelo.fichero) }], animaciones: Object.fromEntries(Object.entries(cat.animaciones).map(([k, a]) => [k, { url: url(a.fichero), pasoPorCadera: a.pasoPorCadera, duracion: a.duracion }])) };
  return catalogo;
}

/** The way in and out of both postures, standing still and on the move, with the mode said by hand (the course never leaves the water).
 * Frames as in `recorrer`, the phase named after the change; no camera. */
export async function transiciones(avatar = "nomad", o: { reducido?: boolean; xr?: boolean } = {}): Promise<Cuadro[]> {
  const catalogo = catalogoDe(avatar), world = new THREE.Group(), ancla = new THREE.Object3D(), v = new THREE.Vector3();
  let modo = 0, x = 0, ahora = 1e5;
  const avs = createAvatares({ world, mobile: false, xr: () => o.xr === true, catalogo, yo: () => 0, mando: () => true, reducido: () => o.reducido === true, suelo: () => 0, modo: () => modo, agua: () => 1.3 });
  world.add(ancla);
  const cuadros: Cuadro[] = [];
  const cuadro = async (paso: number, fase: string | null) => {
    x += paso; ancla.position.set(x, 0.85, 0); ahora += 1000 / 60; avs.sync(ancla, new Map(), false, ahora);
    if (fase === null) { await new Promise((r) => setTimeout(r, 1)); return; }
    avs.raiz("yo")!.updateWorldMatrix(true, true);
    const e = avs.stats().lista[0];
    cuadros.push({ fase, x, y: 0, rel: HUESOS.map((n) => { avs.hueso("yo", n)!.getWorldPosition(v); return [v.x - x, v.y, v.z]; }), camara: 0, clip: e.clip, trepando: false, estado: e.estado, postura: e.postura ?? 0 });
  };
  avs.precargar(["quieto", "andar", "brioso", "trotar", "correr"]);
  for (let f = 0; f < 5000 && !(avs.raiz("yo") && avs.stats().animaciones.length >= 5); f++) await cuadro(0, null);
  for (let f = 0; f < 90; f++) await cuadro(0, null);
  for (const [nombre, paso] of [["still", 0], ["moving", 1 / 60]] as const) {
    for (const [fase, m] of [["land", 0], ["crawl in", 4], ["crawl out", 0], ["swim in", 5], ["swim out", 0], ["crawl again", 4], ["crawl to swim", 5], ["swim to crawl", 4], ["land again", 0]] as const) {
      modo = m;
      for (let f = 0; f < 60; f++) await cuadro(paso, `${nombre}: ${fase}`);
    }
  }
  return cuadros;
}

export async function recorrer(avatar = "nomad", o: { reducido?: boolean; segundos?: number; saltoAPared?: boolean; /** the swim zones of the course (`aguaZonas`); none = water everywhere */ zonas?: string } = {}): Promise<Cuadro[]> {
  const catalogo = catalogoDe(avatar);
  let api!: ServerApi, agua!: ServerApi;
  const caja = { bx0: FX, by0: FX, bz0: FX, bx1: FX, by1: FX, bz1: FX }, bool = { kind: "bool", default: false } as const;
  const cosas = defineFeature({ id: "cosas", version: 1, describe: "Solid things (test).", state: { describe: "Boxes.", fields: { solido: bool, trepable: bool, ...caja } } });
  const entorno = defineFeature({ id: "entorno", version: 1, describe: "Water (test).", state: { describe: "Water.", fields: { agua: bool, aguaNivel: FX, aguaZonas: { kind: "text", maxBytes: 64, default: "" } } } });
  const inst = new Instance({ seed: 3, capacity: 4, k: 50, snapshotEvery: 2, features: [serverPart(cosas, (a) => { api = a; }), serverPart(entorno, (a) => { agua = a; }), crearTrepar({ activa: true })] });
  api.state.set("a", { solido: true, trepable: false, bx0: -30, by0: 0, bz0: -3, bx1: FIN, by1: PISO, bz1: 3 });
  api.state.set("b", { solido: true, trepable: true, bx0: MURO.x0, by0: PISO, bz0: -3, bx1: MURO.x1, by1: MURO.y, bz1: 3 });
  agua.state.set("zona", { agua: true, aguaNivel: AGUA, aguaZonas: o.zonas ?? "" });
  const t = inst.join(0), s = new ClientSession(t, { features: [{ feature: cosas } as never, { feature: entorno } as never, crearCliente().parts[0]], identity: keeper(), view: { label() {}, bounce() {}, lleva() {} } });
  const tic = (mx: number, b: number, mz = 0) => { s.tick(mx, mz, b); t.flush(); inst.tick(); t.flush(); };
  for (let i = 0; i < 4; i++) tic(0, 0);
  setBody(inst.sim, s.entity, { ...getBody(inst.sim, s.entity), x: fx(-14), y: fx(PISO), z: 0, vy: 0 });
  for (let i = 0; i < 10; i++) tic(0, 0);
  const local = (s as unknown as { local: SimState }).local;

  const world = new THREE.Group(), ancla = new THREE.Object3D(), cam = crearOrbita();
  world.add(ancla);
  const avs = createAvatares({
    world, mobile: false, xr: () => false, catalogo, yo: () => 0, mando: () => true, reducido: () => o.reducido === true,
    suelo: (x, z, y) => fxToFloat(groundHeight(fx(x), fx(z), local, fx(y))), modo: (c) => s.modoDe(c), agua: (x, z) => s.agua(x, z) ?? undefined,
    trepable: (x, y, z) => s.caraDeTrepar(Math.round(x * 65536), Math.round(y * 65536), Math.round(z * 65536)), // as apps/plaza/main.ts
  });
  let ahora = 1e5;
  const cuadros: Cuadro[] = [], v = new THREE.Vector3();
  const cuadro = async (alfa: number, fase: string | null) => {
    const p = s.selfPosition(alfa);
    ancla.position.set(p.x, p.y + 0.85, p.z);
    ahora += 1000 / 60; avs.sync(ancla, new Map(), false, ahora);
    cam.seguir(p.y); cam.agachar(avs.bajada("yo")); cam.paso(1 / 60);
    if (fase === null) { await new Promise((r) => setTimeout(r, 1)); return; }
    avs.raiz("yo")!.updateWorldMatrix(true, true);
    const e = avs.stats().lista[0];
    cuadros.push({ fase, x: p.x, y: p.y, z: p.z, rel: HUESOS.map((n) => { avs.hueso("yo", n)!.getWorldPosition(v); return [v.x - p.x, v.y - p.y, v.z - p.z]; }), camara: cam.pivote({ x: p.x, y: p.y, z: p.z }).y, clip: e.clip, trepando: !!e.trepando, estado: e.estado, postura: e.postura ?? 0 });
  };
  const clips = ["quieto", "andar", "brioso", "trotar", "correr", "saltar", "rodar", "agachado", "trepar"];
  avs.precargar(clips);
  for (let f = 0; f < 5000 && !(avs.raiz("yo") && avs.stats().animaciones.length >= clips.length); f++) await cuadro(1, null);
  for (let f = 0; f < 60; f++) await cuadro(1, null);
  const estado = { salto: false };
  let nadando = 0, jumped = false, traverse = 0;
  for (let k = 0; k < (o.segundos ?? 40) * 20 && nadando < 60; k++) {
    const p = s.predicho();
    let [b, fase] = mando(p.x, p.y, estado);
    let mz = 0;
    if (o.saltoAPared && !jumped && p.x >= 4) {
      jumped = true; b |= BTN_JUMP;
    }
    if (o.saltoAPared && jumped && p.x < 5.4) fase = "wall jump";
    if (o.saltoAPared && fase === "climb" && p.y >= PISO + 1.35 && traverse < 30) {
      fase = "traverse"; mz = 127; traverse++;
    }
    if (s.modoDe("yo") === 5) nadando++;
    tic(nadando > 35 || mz ? 0 : 127, b, mz); // it stops and treads at the end
    for (const a of [1 / 3, 2 / 3, 1]) await cuadro(a, fase);
  }
  return cuadros;
}

export type Medida = { fase: string; cuadros: number; /** farthest any bone goes in one frame, seen from the body (cm), and which */ salto_cm: number; hueso: string; /** biggest change of that movement from one frame to the next (cm) */ tiron_cm: number; /** the camera's pivot: most in a frame, and its biggest change (cm) */ camara_cm: number; camaraTiron_cm: number; clips: number };
export function medir(c: Cuadro[]): Medida[] {
  const por = new Map<string, Medida>(), cm = (x: number) => Math.round(x * 1000) / 10;
  for (let i = 2; i < c.length; i++) {
    const m = por.get(c[i].fase) ?? { fase: c[i].fase, cuadros: 0, salto_cm: 0, hueso: "", tiron_cm: 0, camara_cm: 0, camaraTiron_cm: 0, clips: 0 };
    por.set(c[i].fase, m); m.cuadros++;
    if (c[i].clip !== c[i - 1].clip) m.clips++;
    c[i].rel.forEach((r, k) => {
      const d = r.map((x, j) => x - c[i - 1].rel[k][j]), e = c[i - 1].rel[k].map((x, j) => x - c[i - 2].rel[k][j]);
      const v = cm(Math.hypot(...d)), t = cm(Math.hypot(...d.map((x, j) => x - e[j])));
      if (v > m.salto_cm) { m.salto_cm = v; m.hueso = `${HUESOS[k]}@${i}`; }
      m.tiron_cm = Math.max(m.tiron_cm, t);
    });
    const a = c[i].camara - c[i - 1].camara, b = c[i - 1].camara - c[i - 2].camara;
    m.camara_cm = Math.max(m.camara_cm, cm(Math.abs(a))); m.camaraTiron_cm = Math.max(m.camaraTiron_cm, cm(Math.abs(a - b)));
  }
  return [...por.values()];
}
/** On the way over the edge: the farthest (cm) the nearest hand is from the lip, from the feet 0.4 m under it until the body's centre is over it. */
export function manosEnBorde(c: Cuadro[]): number {
  let lejos = 0;
  for (const q of c) if (q.x < MURO.x0 && q.x > 5 && q.y >= MURO.y - 0.4) lejos = Math.max(lejos, Math.min(...[2, 3].map((k) => Math.hypot(Math.max(0, MURO.x0 - (q.x + q.rel[k][0])), q.y + q.rel[k][1] - MURO.y))));
  return Math.round(lejos * 1000) / 10;
}

if (import.meta.main) {
  const i = process.argv.indexOf("--json"), nombre = process.argv[2] && !process.argv[2].startsWith("--") ? process.argv[2] : "nomad";
  const reducido = process.argv.includes("--reducido");
  const c = await recorrer(nombre, { reducido });
  console.table(medir(await transiciones(nombre, { reducido })).map(({ fase, salto_cm, hueso, tiron_cm }) => ({ fase, salto_cm, hueso, tiron_cm })));
  console.table(medir(c)); console.log("hands to lip (cm):", manosEnBorde(c), "frames", c.length);
  if (i > 0) writeFileSync(process.argv[i + 1], JSON.stringify(c));
  process.exit(0);
}
