// The shapes the builder's files share: what it asks of the client, of the 3D view and of the camera (types only).
import type { Donde, Editor } from "../../packages/render/src/index.ts";

export type Res = { ok: true } | { ok: false; why: string };
export type Par = readonly [string, string]; // [English, Español]
export type Obj = Record<string, unknown> & { id: string };
export type Herr = "coger" | "mover" | "girar" | "escalar";
export type Punto = { x: number; y: number; z: number };
/** What the editor may change of a sound's own area (features/objetos/client.ts `area`); what is not given stays. */
export type CambioArea = { forma?: "auto" | "esfera" | "cupula" | "cilindro"; radio?: number; altura?: number; escucha?: "espacial" | "uniforme"; inicio?: number; borde?: number };
/** What a sound comes out of (features/objetos/feature.ts `EMISORES`). */
export type Emisor = "esfera" | "invisible" | "altavoz" | "objeto";
export type Builder = {
  estado: { puede: boolean; seleccionado: string; seleccionados: string[]; ultimoRechazo: string; modo: string };
  biblioteca: { id: string; nombre: string; modelo: string }[];
  seleccion(): Obj | null;
  objeto(id: string): Obj | null;
  /** Every object of the zone (MIS-241: the «Objetos del mundo» drawer lists them). */
  lista(): Obj[];
  colocar(id: string): Res; colocarEn(id: string, p: Punto, ry?: number): Res;
  girar(grados: number): Res; subir(metros: number): Res; desplazar(dx: number, dz: number): Res; escalar(factor: number): Res;
  duplicar(): Res; borrar(): Res; fijar(): Res; nombrar(nombre: string, decorado?: boolean): Res; deshacer(): Res; rehacer(): Res;
  ajustar(c: { oculto?: boolean; volumen?: number; solido?: boolean; caja?: [number, number, number, number, number, number] | null; alcance?: "burbuja" | "zona" | "todos"; radio?: number; enlace?: string; grupo?: "auto" | "musica" | "efectos" | "ambiente" }): Res;
  area?(cambio: CambioArea, id?: string): Res;
  emisor?(emisor: Emisor, objeto?: string, id?: string): Res;
  salidaVideo?(id: string, modo: string): Res;
  vincularVideo?(id: string, fuente: string): Res;
  seleccionar(id: string): Res; transformar(id: string, t: Partial<Donde>, lote?: string): Res; modo(m: string): Res;
  /** TRE1: mark the selected solid thing climbable (or take the mark off); the server says no for a thing that is not solid. */
  trepable?(on: boolean): Res;
  /** M22c: select several (replaces), add/remove one (shift+click), delete by id with a batch (grouped undo). */
  seleccionarVarios(ids: string[]): Res; alternarSeleccion(id: string): Res;
  borrarId(id: string, lote?: string): Res; nuevoLote(): string;
  escuchar(fn: (que: string) => void): () => void;
};
export type Cam = { modo?(m: "juego" | "construir"): void; frame?(centro: Punto, radio: number): void; bloquear?(on: boolean): void };
export type Vista = {
  renderer: { domElement: HTMLCanvasElement };
  editor: Editor & { cajaPropia?(key: string): [number, number, number, number, number, number] | null };
  verOcultos?(si: boolean): void;
  place(key: string, t: (Donde & { model: string; animate: boolean }) | null): void;
};
