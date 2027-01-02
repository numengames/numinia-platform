// capa-mundo: the page's door to layer 2 of «sitios» (packages/feature/src/sitios.ts): the spots the world's owner fixed for
// everyone in this world. Only apps/plaza/main.ts may import features/, so main.ts plugs the world piece in here with `conectar`,
// and every screen (2D panels, Edit interface, the headset panels through xr.ts) reads it from here. Until a server says
// anything the layer is empty and nobody may fix it: a world without the piece looks exactly as before.
//
//   capaMundo()              the world's layer as the server last said (never null)
//   alCambiarCapaMundo(fn)   be told on arrival and after every save, from anybody; returns the way to stop
//   puedeFijarMundo()        does the server let THIS person fix the world's spots (the owner, the administrator)
//   fijarMundo(capa)         ask the server to make `capa` the world's layer (the whole layer: what is missing goes back to the engine's)
//   conectarCapaMundo(f)     main.ts only: the world piece's client
import { interfazVacia, leerInterfazTolerante } from "../../packages/feature/src/sitios.ts";
import type { InterfazMundo } from "../../packages/feature/src/sitios.ts";

export type FuenteCapaMundo = {
  actual(): unknown;
  puede(): boolean;
  guardar(capa: InterfazMundo): { ok: true } | { ok: false; why: string };
  alCambiar(fn: () => void): () => void;
};

let fuente: FuenteCapaMundo | null = null;
let capa: InterfazMundo = interfazVacia();
const oyentes: ((c: InterfazMundo) => void)[] = [];
const avisar = (): void => { for (const fn of [...oyentes]) { try { fn(capa); } catch { /* a listener never breaks the others */ } } };

export function conectarCapaMundo(f: FuenteCapaMundo): void {
  fuente = f;
  const leer = (): void => { capa = leerInterfazTolerante(f.actual() ?? {}); avisar(); };
  f.alCambiar(leer);
  leer();
}

export const capaMundo = (): InterfazMundo => capa;
export const puedeFijarMundo = (): boolean => { try { return fuente?.puede() === true; } catch { return false; } };
export function fijarMundo(c: InterfazMundo): { ok: true } | { ok: false; why: string } {
  if (!fuente) return { ok: false, why: "this world has no interface piece" };
  return fuente.guardar(c);
}
export function alCambiarCapaMundo(fn: (c: InterfazMundo) => void): () => void {
  oyentes.push(fn);
  return () => { const i = oyentes.indexOf(fn); if (i >= 0) oyentes.splice(i, 1); };
}
