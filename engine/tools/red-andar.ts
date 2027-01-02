// red-andar: the network bench carried to the PICTURE. What tools/red-banco.ts says the observer's page receives is animated by the real
// `createAvatares` (a real house VRM with the real clips, as tools/medir-poses.ts does) and by the real baked crowd (multitud.ts, with a
// two-bone body), frame by frame at 60 fps. «Walking on the spot» = the body did not move and its animation was a walking one.
//   node tools/red-andar.ts
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import * as THREE from "three/webgpu";
import "./medir-poses.ts"; // the page-less environment (files instead of URLs, textures that need no decoding)
import { createAvatares } from "../packages/render/src/avatares.ts";
import * as politica from "../packages/render/src/avatares-politica.ts";
import { crearMultitud } from "../packages/render/src/multitud.ts";
import type { Gltf } from "../packages/render/src/crowd.ts";
import { correr } from "./red-banco.ts";
import type { Guion } from "./red-banco.ts";

const RAIZ = resolve(import.meta.dirname, "..");

/** The page's own way of placing a remote (so this also measures a tree that does not have it yet: the red run). */
const colocar: typeof politica.colocarRemoto = politica.colocarRemoto ?? ((m, o) => { m.position.set(o.x, (o.y ?? 0) + 0.85, o.z); });

export type Andar = {
  fotogramas: number; congeladosPct: number; andaEnSitioPct: number;
  /** metres the body advanced on screen with its legs still (held, or standing) */
  deslizaM: number;
  /** times the legs stopped, the shortest and longest such stop (ms), and how many times it changed to the standing pose (a held pose does not) */
  paradas: number; paradaMinMs: number; paradaMaxMs: number; aReposo: number;
  /** what was drawn, frame by frame (to compare two runs) */
  cuadros: string;
};

/** Two bones and a clip called Walking: all the baked crowd needs to bake. */
function cuerpo(): Gltf {
  const b0 = new THREE.Bone(), b1 = new THREE.Bone();
  b0.name = "b0"; b1.name = "b1"; b1.position.y = 1; b0.add(b1);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 0, 1, 0, 0, 2, 0], 3));
  g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute([0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4));
  g.setAttribute("skinWeight", new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4));
  g.setIndex([0, 1, 2]);
  const mesh = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial());
  const scene = new THREE.Group();
  scene.add(b0, mesh);
  mesh.bind(new THREE.Skeleton([b0, b1]));
  const clip = new THREE.AnimationClip("Walking", 1, [new THREE.NumberKeyframeTrack("b1.position[x]", [0, 1], [0, 1])]);
  return { scene, animations: [clip] };
}

const vuelta = () => new Promise<void>((r) => setTimeout(r, 1));

function resumen(filas: { avance: number; quieto: boolean; anda: boolean; reposo: boolean; dibujo: string }[]): Andar {
  let desliza = 0, aReposo = 0, quietos = 0, enSitio = 0, paradas = 0, racha = -1, min = Infinity, max = 0;
  for (const [i, f] of filas.entries()) {
    if (f.quieto) { quietos++; if (f.anda) enSitio++; }
    else if (!f.anda) desliza += f.avance;
    if (i && filas[i - 1].anda && !f.anda) { paradas++; racha = 0; }
    if (i && !filas[i - 1].reposo && f.reposo) aReposo++;
    if (!f.anda && racha >= 0) racha++;
    else if (racha > 0) { min = Math.min(min, racha); max = Math.max(max, racha); racha = -1; }
  }
  const pct = (n: number) => Math.round((1000 * n) / filas.length) / 10, ms = (c: number) => Math.round((c * 1000) / 60);
  return { fotogramas: filas.length, congeladosPct: pct(quietos), andaEnSitioPct: pct(enSitio), deslizaM: Math.round(desliza * 100) / 100, paradas, paradaMinMs: max ? ms(min) : 0, paradaMaxMs: ms(max), aReposo, cuadros: filas.map((f) => f.dibujo).join(";") };
}

/** `sinMarca`: drop the client's `sinDatos` on the way to the picture (what the page drew before it had it). */
export async function medirAndar(g: Guion, o: { sinMarca?: boolean } = {}): Promise<{ avatares: Andar; multitud: Andar }> {
  const vistos: { ahora: number; x: number; y: number; z: number; sinDatos?: boolean }[] = [];
  correr(g, (ahora, r) => vistos.push({ ahora, ...r, ...(o.sinMarca ? { sinDatos: false } : {}) }));

  const cat = JSON.parse(readFileSync(join(RAIZ, "activos/avatares/catalogo.json"), "utf8")) as { modelos: { nombre: string; fichero: string }[]; animaciones: Record<string, { fichero: string; pasoPorCadera: number; duracion?: number }> };
  const url = (f: string) => `file://${join(RAIZ, f)}`;
  const avs = createAvatares({ world: new THREE.Group(), mobile: false, xr: () => false, catalogo: {
    modelos: [{ nombre: cat.modelos[0].nombre, url: url(cat.modelos[0].fichero) }],
    animaciones: Object.fromEntries(Object.entries(cat.animaciones).map(([k, a]) => [k, { url: url(a.fichero), pasoPorCadera: a.pasoPorCadera, duracion: a.duracion }])),
  } });
  const padre = new THREE.Group(), horneado = crearMultitud({ padre, capacidad: 1, cargar: async () => cuerpo() });

  const ancla = new THREE.Mesh(), otros = new Map([[1, ancla]]), ids = new Set([1]);
  colocar(ancla, { ...vistos[0], sinDatos: false });
  const clips = ["quieto", "andar", "trotar", "correr"];
  avs.precargar(clips); horneado.pedir();
  let antes = vistos[0].ahora - 4000;
  for (let i = 0; i < 3000; i++) {
    avs.sync(null, otros, false, antes += 1); await vuelta();
    if (horneado.lista() && avs.raiz(1) && clips.every((c) => avs.stats().animaciones.includes(c))) break;
  }
  if (!avs.raiz(1) || !horneado.lista()) throw new Error("red-andar: the avatar or the baked crowd did not load");
  const lejana = () => (padre.children[0].children[0] as THREE.Mesh).geometry;
  let pierna: THREE.Object3D | undefined;
  avs.raiz(1)!.traverse((q) => { pierna ??= (q as THREE.SkinnedMesh).skeleton?.bones.find((b) => /UpLeg$/.test(b.name)); });
  if (!pierna) throw new Error("red-andar: the avatar has no upper-leg bone to read");
  const antesPierna = pierna.quaternion.clone();

  const cerca: Parameters<typeof resumen>[0] = [], far: typeof cerca = [];
  let prev = vistos[0];
  for (const v of vistos) {
    colocar(ancla, v);
    avs.sync(null, otros, false, v.ahora);
    horneado.dibujar(ids, otros, v.ahora);
    const e = avs.stats().lista[0], avance = Math.hypot(v.x - prev.x, v.z - prev.z), quieto = avance < 1e-4;
    const paso = pierna.quaternion.angleTo(antesPierna) > 1e-4;
    antesPierna.copy(pierna.quaternion);
    cerca.push({ avance, quieto, anda: e.clip !== "quieto" && paso, reposo: e.clip === "quieto", dibujo: `${e.clip} ${pierna.quaternion.toArray().join(",")}` });
    const fase = lejana().getAttribute("aInst").getW(0), ritmo = lejana().getAttribute("aExtra").getY(0);
    far.push({ avance, quieto, anda: ritmo > 0, reposo: ritmo === 0 && fase === Math.fround(0.618034), dibujo: `${fase} ${ritmo}` });
    prev = v;
  }
  return { avatares: resumen(cerca.slice(60)), multitud: resumen(far.slice(60)) }; // the first second: both starting to walk
}

export const CASOS: Record<string, Guion> = {
  estable: { ticks: 380, latenciaMs: 40 },
  jitter: { ticks: 1200, latenciaMs: 40, jitterMs: 150 },
  parones200: { ticks: 380, latenciaMs: 40, cortes: [{ desde: 61, ticks: 4, cada: 60, sentido: "bajada" }] },
  parones1000: { ticks: 600, latenciaMs: 40, cortes: [{ desde: 60, ticks: 20, cada: 100, sentido: "bajada" }] },
  vaiven400: { ticks: 1200, latenciaMs: 40, jitterMs: 400 },
  hz18: { ticks: 380, latenciaMs: 40, pasoMs: 1000 / 18 },
  hz15: { ticks: 380, latenciaMs: 40, pasoMs: 1000 / 15 },
  hz10: { ticks: 380, latenciaMs: 40, pasoMs: 100 },
  sube340: { ticks: 380, latenciaMs: 40, sube: { desde: 200, latenciaMs: 340 } },
  sube540: { ticks: 380, latenciaMs: 40, sube: { desde: 200, latenciaMs: 540 } },
  parones60: { ticks: 380, latenciaMs: 40, cortes: [{ desde: 60, ticks: 6, cada: 60, sentido: "bajada" }] },
  parones61: { ticks: 380, latenciaMs: 40, cortes: [{ desde: 61, ticks: 6, cada: 60, sentido: "bajada" }] },
};

if (import.meta.main) {
  for (const [caso, g] of Object.entries(CASOS)) for (const sinMarca of [true, false]) {
    const r = await medirAndar(g, { sinMarca });
    console.log(caso, sinMarca ? "sin marca" : "con marca", JSON.stringify(r, (k, v) => (k === "cuadros" ? undefined : v)));
  }
  process.exit(0);
}
