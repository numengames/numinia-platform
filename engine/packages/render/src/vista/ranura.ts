// ranura: what the view keeps for each placed thing (its slot), and the shapes of the parsed file and baked parts it holds.
import type * as THREE from "three/webgpu";
import type { Thing } from "../index.ts";
import type { Medio } from "../medios.ts";
import type { Parte } from "../lotes.ts";
import type { Fase, Giro, Reposo, Gesto } from "../vida.ts";

export type Gltf = { scene: THREE.Object3D; animations: THREE.AnimationClip[] };
export type Pieza = { geo: THREE.BufferGeometry; mat: THREE.Material; sombra: boolean; sinSombra?: boolean };
/** P2: what a living person carries between frames (all written in place: no allocation per frame). `ca`: how far its drawn place still is from `want` (it is walking); `clip`: the model's own idle clip plays instead of the procedural one. */
// `gestos` (feat/pnj-gestures): the model's own clips for standing / talking / walking, and the one that plays now
export type EstadoVida = { fase: Fase; giro: Giro; rep: Reposo; ca: { dx: number; dz: number }; clip: boolean; anda: boolean; gestos?: { acciones: Partial<Record<Gesto, THREE.AnimationAction>>; actual: Gesto } };
export type Slot = { girando?: boolean; vida?: EstadoVida; group: THREE.Group; want: Thing; model: string; loaded: boolean; failed: boolean; mixer?: THREE.AnimationMixer; /** the clip it plays by itself (idle), paused with «reduce motion»; talking and walking gestures are other actions */ propio?: THREE.AnimationAction; medio?: Medio; color?: string; telaClave?: string; horneado?: boolean;
  /** The model file the copy on show came from: it is not freed while a thing shows it (modelos-cache.ts). */
  usa?: string;
  /** N12: the baked parts (copies of one model share them: a lote draws them), and a sphere round the group's origin that holds the model (m, before scale). */
  partes?: Parte[]; radio?: number;
  /** J14: a baked figure's two LODs (cerca = its baked parts, lejos = one piece) */
  piezaCerca?: Pieza[]; piezaLejos?: Pieza; lod?: "cerca" | "lejos";
  /** B3: set while this copy's shaders are being prepared (precompilar.ts); a new model or pose for the slot drops it. */
  preparando?: object;
  /** H13: the level of detail this copy was loaded from (0/undefined = the whole model), and set while the whole model loads to replace it. */
  nivel?: number; mejorando?: boolean; sinNivel?: boolean;
  /** The longest side (px) this picture's texture was capped at when it loaded (calidad.ts IMAGEN_PX of the tier then). */
  imgPx?: number };
