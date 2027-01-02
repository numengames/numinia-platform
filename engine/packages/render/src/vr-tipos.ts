// What VR takes from the view and hands back: the hands, the hooks, the settings' values and a conversation.
import type * as THREE from "three/webgpu";
import type { Lado, Panel } from "./manos.ts";
import type { PathsIcono } from "./vr-pintura.ts";
import type { ModoXR } from "./menu-vr.ts";

/** The hands (manos.ts) as the view hands them over: loaded on entering (`cargar`), then mounted. */
export type ManosXR = { cargar(): Promise<unknown>;
  /** MIS-200: the hands' root group (once loaded), so its programs can be warmed before the session. */
  raiz?(): THREE.Object3D | null; montar(p: THREE.Object3D | null): void; update(c: THREE.Camera | null): void; andar?(excluida?: Lado | null): [number, number] | null;
  /** MIS-229 (rowing): the tracked hands pinching in empty air, world space. */
  remar?(excluida?: Lado | null): { lado: Lado; x: number; y: number; z: number }[];
  /** t_d2f3e43c (arm swing): each free tracked hand's wrist, world space; none when the hand pinches, holds something or is the watch's. */
  brazos?(excluida?: Lado | null): { lado: Lado; x: number; y: number; z: number }[];
  /** t_8d0bc2dd: true once per jump made with the hands (both wrists flicked up); reiniciarSalto forgets the gesture's history. */
  takeSalto?(): boolean; reiniciarSalto?(): void;
  /** t_bf8947cf: where a controller points, flattened (world, unit); null without that controller. */
  dirMando?(lado: "izq" | "der"): [number, number] | null;
  /** Rediseño v2: a hand's wrist (world) and what presses by touch on the other hand (manos.ts). */
  muneca?(lado: Lado, pos: THREE.Vector3, rot: THREE.Quaternion): { esMano: boolean } | null;
  pellizcaEnAire?(lado: Lado): boolean;
  punta?(lado: Lado, pos: THREE.Vector3): boolean;
  /** t_41d8e44c: a feature holds a hand (manos.ts `ocupar`; the view's facade keeps it until the hands arrive). */
  ocupar?(nombre: string, fn: (lado: Lado) => boolean): () => void;
  /** c8 (the entry bubble's panel is taken by its bar): what a hand's buttons say, what its ray points at, and the ray (manos.ts). */
  entrada?(lado: Lado): { gatillo: number; agarre: number; mano: boolean } | null;
  /** `panel`: the panel «panel:n» is a row of (rows of different panels share numbers; C2's drag manager needs which one). */
  sondeo?(lado: Lado): { candidato: string | null; apunta: string | null; panel?: Panel | null } | null;
  rayo?(lado: Lado): { origen: { x: number; y: number; z: number }; dir: { x: number; y: number; z: number } } | null };
/** t_bf8947cf (MVL1): how the left stick's push becomes a world direction — settings menu, remembered.
 * mirada: forward is where the head looks (as shipped). mando: forward is where the left controller points.
 * cuerpo: forward is the rig's own facing (only snap turns move it) — looking around does not redirect it. */
export type ModoMovimientoVR = "mirada" | "mando" | "cuerpo";
/** MIS-229: how tracked hands walk — point (pinch and hold: go where the hand points, as shipped), row (pull back = faster, push forward = brake) or swing (t_d2f3e43c: both arms swung a little, walk where the head looks). */
export type GestoAndarVR = "apuntar" | "remar" | "brazos";

export type VRState = "off" | "on";
export type VRHooks = {
  renderer: THREE.WebGPURenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  manos?: ManosXR;
  onChange?: (state: VRState) => void;
  /** MIS-200: true while the world still has loading work (models, compiles); the VR extras wait for it to end (entrada-estable.ts). */
  ocupado?: () => boolean;
  /** t_159e18d2: the session was handed to three (the VR tier is in force): link the world for it now. */
  alEntrar?: () => void;
  /** The house's Phosphor icons for the watch and the menu (apps/plaza/iconos.ts); without them, text only. */
  iconos?: PathsIcono;
  /** The AR session lends the SAME watch and menu its place (2026-12-01: one menu to go between AR, VR and the flat page):
   * `enSesion` = an AR session of ours is presenting, `visor` = it has a headset's hands or controllers (a phone has no wrist: nothing runs),
   * `salir` ends it. Without it VR behaves as before. */
  ar?: { enSesion(): boolean; visor(): boolean; salir(): Promise<void> };
  /** «Ir a AR/VR» (the menu's header): the view ends this session and starts `a` (index.ts `cambiarXR`). */
  cambiarXR?: (a: ModoXR) => void;
  /** Can the other mode be entered from `desde`? (false hides «Ir a …»). */
  otroXR?: (desde: ModoXR) => boolean;
};
/** A conversation as the dialogue panel shows it. */
export type DialogoVR = { nombre: string; texto: string; opciones: string[] };
