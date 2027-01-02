// medir-poses: how far above (+) or under (-) the ground the LOWEST point of an avatar's mesh sits while it holds each calm posture of the
// movement wheel (sitting on a seat, crouching, lying dead, sitting on the floor, …). No browser and no GPU: the real `createAvatares` (the code the
// page runs) dresses a real VRM with the real clips, frame by frame at 60 fps, and every vertex of the skinned mesh is read as the skeleton moves it.
// A posture is right when the lowest vertex is within 1 cm under the ground and 3 cm over it once it has settled (the acceptance of story GES1).
// Run: node tools/medir-poses.ts [--avatar nomad|skelly|polybot|astrodisco] [--moves id,id] [--json out.json] [--sin-suelo]
//   --sin-suelo  plays the postures as if they had no `suelo` flag (the numbers before the fix, for comparison)
// As a module: `medirPoses(avatar, ids, opciones)` → one row per posture (test/poses-suelo.test.ts uses it).
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import * as THREE from "three/webgpu";
import { createAvatares } from "../packages/render/src/avatares.ts";
import { MOVIMIENTOS } from "../features/gestos/movimientos.ts";
import type { Movimiento } from "../features/gestos/movimientos.ts";

const RAIZ = resolve(import.meta.dirname, "..");

// --- a page-less environment: files instead of URLs, textures that need no decoding ---------------------------------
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

export type FilaPose = {
  id: string; avatar: string; ok: boolean;
  /** the lowest vertex over the ground once settled (cm; negative = sunk), and the lowest and highest it was at any frame after the first 1.2 s */
  final_cm: number; peor_cm: number; maximo_cm: number;
  /** the lowest vertex the upper legs carry (the thigh and the underside of the buttock: what a seated body rests on) over the ground once settled (cm; NaN = the
   * skeleton has no upper-leg bone to read). A seat on the floor is right when this is within a few cm of it, whatever the toes do. */
  asiento_cm: number;
  /** the posture was still playing at the end (a move that ended by itself reads standing) */
  sigue: boolean;
};
export type Opciones = { sinSuelo?: boolean; segundos?: number };

/** Every house avatar (catalogue id substring). */
export const AVATARES = ["nomad", "skelly", "polybot", "astrodisco"];

export async function medirPoses(avatar: string, ids: string[], opc: Opciones = {}): Promise<FilaPose[]> {
  const cat = JSON.parse(readFileSync(join(RAIZ, "activos/avatares/catalogo.json"), "utf8")) as { modelos: { id: string; nombre: string; fichero: string }[]; animaciones: Record<string, { fichero: string; pasoPorCadera: number; duracion?: number }> };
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
  const ancla = new THREE.Object3D(); world.add(ancla); ancla.position.set(0, 0.85, 0); // the capsule's centre: the feet stand on y = 0
  let ahora = 1e5;
  const cuadro = async () => { ahora += pasoMs; avs.sync(ancla, new Map(), false, ahora); await vuelta(); await new Promise((r) => setTimeout(r, 1)); };
  const clips = [...new Set(ids.flatMap((id) => MOVIMIENTOS.find((m) => m.id === id)?.clips ?? []))];
  avs.precargar(["quieto", ...clips]);
  for (let f = 0; f < 3000; f++) { await cuadro(); if (avs.stats().animaciones.length >= clips.length + 1 && avs.raiz("yo")) break; }
  if (!avs.raiz("yo")) throw new Error(`the avatar ${avatar} did not dress`);
  for (let f = 0; f < 60; f++) await cuadro(); // settle on the idle

  const _v = new THREE.Vector3();
  const mallas: THREE.SkinnedMesh[] = [];
  avs.raiz("yo")!.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) mallas.push(o as THREE.SkinnedMesh); });
  /** per mesh, which vertices an upper leg moves most (its strongest bone): the thigh and the underside of the buttock, what a sitting body rests on */
  const muslo = mallas.map((m) => {
    const idx = m.geometry.getAttribute("skinIndex"), pes = m.geometry.getAttribute("skinWeight"), es = new Uint8Array(idx.count);
    for (let i = 0; i < idx.count; i++) {
      let k = 0;
      for (let j = 1; j < 4; j++) if (pes.getComponent(i, j) > pes.getComponent(i, k)) k = j;
      es[i] = /UpLeg$/.test(m.skeleton.bones[idx.getComponent(i, k)]?.name ?? "") ? 1 : 0;
    }
    return es;
  });
  /** the lowest vertex in the world (m): every vertex as the skeleton moves it; and the lowest of those the upper legs carry (the seat) */
  const bajo = (): { todo: number; asiento: number } => {
    world.updateMatrixWorld(true);
    let min = Infinity, asiento = Infinity;
    for (const [k, m] of mallas.entries()) {
      if (m.bindMode === "attached") m.bindMatrixInverse.copy(m.matrixWorld).invert();
      m.skeleton.update();
      const p = m.geometry.getAttribute("position");
      for (let i = 0; i < p.count; i++) { m.getVertexPosition(i, _v).applyMatrix4(m.matrixWorld); if (_v.y < min) min = _v.y; if (muslo[k][i] && _v.y < asiento) asiento = _v.y; }
    }
    return { todo: min, asiento };
  };

  const filas: FilaPose[] = [];
  for (const id of ids) {
    const m0 = MOVIMIENTOS.find((m) => m.id === id);
    if (!m0) throw new Error(`no move «${id}»`);
    const mov: Movimiento = opc.sinSuelo ? { ...m0, suelo: false } : m0;
    // back to the idle, then the posture
    avs.movimiento("yo", null);
    for (let f = 0; f < 30; f++) await cuadro();
    if (!avs.movimiento("yo", mov)) throw new Error(`the avatar cannot play «${id}» (clips ${mov.clips.join(",")})`);
    const durClips = mov.clips.reduce((s, c) => s + (catalogo.animaciones[c]?.duracion ?? 1), 0);
    const total = opc.segundos ?? Math.min(mov.hastaS, durClips + 3);
    const n = Math.round((total * 1000) / pasoMs), desde = Math.round(1200 / pasoMs);
    let peor = Infinity, maximo = -Infinity, ultimo = 0;
    for (let f = 0; f < n; f++) {
      await cuadro();
      if (f >= desde && f % 3 === 0) { const b = bajo().todo; peor = Math.min(peor, b); maximo = Math.max(maximo, b); ultimo = b; }
    }
    const fin = bajo();
    ultimo = fin.todo;
    const sigue = avs.stats().lista[0]?.movimiento === id;
    const cm = (x: number) => Math.round(x * 1000) / 10;
    filas.push({ id, avatar: modelo.nombre, final_cm: cm(ultimo), peor_cm: cm(peor), maximo_cm: cm(maximo), asiento_cm: Number.isFinite(fin.asiento) ? cm(fin.asiento) : NaN, sigue, ok: sigue && ultimo >= -0.01 && ultimo <= 0.03 });
  }
  return filas;
}

if (import.meta.main) {
  const arg = (k: string): string | undefined => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
  const avatares = arg("--avatar") ? [arg("--avatar")!] : AVATARES;
  const ids = arg("--moves")?.split(",") ?? MOVIMIENTOS.filter((m) => m.suelo || m.apoya).map((m) => m.id);
  const todas: FilaPose[] = [];
  for (const a of avatares) todas.push(...(await medirPoses(a, ids, { sinSuelo: process.argv.includes("--sin-suelo") })));
  console.log("avatar".padEnd(24) + "move".padEnd(20) + "final cm".padStart(9) + "worst".padStart(9) + "max".padStart(9) + "  seat cm" + "  playing ok");
  for (const f of todas) console.log(f.avatar.padEnd(24) + f.id.padEnd(20) + String(f.final_cm).padStart(9) + String(f.peor_cm).padStart(9) + String(f.maximo_cm).padStart(9) + String(f.asiento_cm).padStart(9) + `  ${f.sigue ? "yes" : "NO "}     ${f.ok ? "ok" : "FAIL"}`);
  if (arg("--json")) writeFileSync(arg("--json")!, JSON.stringify(todas, null, 1) + "\n");
  process.exit(todas.every((f) => f.ok) ? 0 : 1);
}
