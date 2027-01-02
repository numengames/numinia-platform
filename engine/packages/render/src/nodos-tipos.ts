// nodos-tipos: type helpers for the TSL node graphs the drawing files build (D1, strict types), and the ONE typed way into
// what three's typings do not declare. The functions hand back what they are given: they only change the type. The aliases name the GENERIC node of each shader type: the
// `ReturnType<typeof float>` form pins the node to one concrete class (`VarNode<"float", ConvertNode<"float">>`) and then
// rejects every other float expression that three's typings otherwise accept.
import type * as THREE from "three/webgpu";
import type { contarCompiles } from "./compilaciones.ts";

/** A shader float / vec2 / vec3 / vec4 expression. */
export type NodoF = THREE.Node<"float">;
export type NodoV2 = THREE.Node<"vec2">;
export type NodoV3 = THREE.Node<"vec3">;
export type NodoV4 = THREE.Node<"vec4">;

/** The Lambert node material, with the emissive input every node material has at runtime but its typings only declare on the standard one. */
export type LambertEmisivo = THREE.MeshLambertNodeMaterial & { emissiveNode: THREE.Node | null };

/** A matrix node's row accessor: `element(i)` exists on every array-like node at runtime, but three's typings do not declare it for `mat4`. */
export type ConFila = { element(i: number): THREE.Node<"vec4"> };

/** The named parts of a vec3 / vec4 attribute or varying, which three's typings leave as an opaque node. Read only the parts its shader type has. */
export type Partes = { x: NodoF; y: NodoF; z: NodoF; w: NodoF; xyz: NodoV3; rgb: NodoV3 };

/** Read an expression (or a uniform) as the given shader type, where three's typings lose it. */
export const comoF = (n: unknown): NodoF => n as NodoF;
export const comoV2 = (n: unknown): NodoV2 => n as NodoV2;
export const comoV3 = (n: unknown): NodoV3 => n as NodoV3;
export const comoV4 = (n: unknown): NodoV4 => n as NodoV4;
export const comoPartes = (n: unknown): Partes => n as Partes;

/** What the engine reads inside three's renderer: the backend it ended up with and the frame counters. An upgrade of three is checked against this. */
export type Interior = {
  backend: Parameters<typeof contarCompiles>[0] & {
    isWebGPUBackend?: boolean;
    device?: { adapterInfo?: Record<string, string> };
    gl?: WebGL2RenderingContext;
    capabilities?: { getMaxAnisotropy?(): number };
  };
  info: { render: { drawCalls: number; triangles: number }; memory: { programs?: number } };
};
export const interior = (renderer: THREE.WebGPURenderer): Interior => renderer as unknown as Interior;
