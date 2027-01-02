// An unknown distance is not a nearby person. Only the server's roster supplies names.
import { idiomaActivo, tx } from "../../packages/feature/src/idioma.ts";
import type { Criterios } from "./lista-mundo-estado.ts";

export type FilaGente = { nombre: string; metros: number | null; relacion: string };
export const relacionGente = (ia: boolean, amigo: boolean) =>
  ia ? tx("Assistant", "Asistente") : amigo ? tx("Friend", "Amistad") : tx("Visitor", "Visitante");

export const criteriosGente: Criterios<FilaGente> = {
  texto: p => `${p.nombre} ${p.relacion}`,
  grupos: [
    { get nombre() { return tx("Relationship", "Relación"); }, valores: p => p.relacion },
    { get nombre() { return tx("Distance", "Distancia"); }, valores: p => p.metros === null
      ? tx("Unknown distance", "Sin distancia") : p.metros <= 10 ? tx("Up to 10 m", "Hasta 10 m") : tx("Over 10 m", "Más de 10 m") },
  ],
  ordenes: [
    { get nombre() { return tx("Nearest", "Más cerca"); }, get inverso() { return tx("Farthest", "Más lejos"); },
      get columna() { return tx("Distance", "Distancia"); },
      comparar: (a, b) => a.metros === b.metros ? 0 : (a.metros ?? Infinity) - (b.metros ?? Infinity) },
    { nombre: "A–Z", inverso: "Z–A", get columna() { return tx("Name", "Nombre"); },
      comparar: (a, b) => a.nombre.localeCompare(b.nombre, idiomaActivo(), { sensitivity: "base" }) },
    { get nombre() { return tx("Relationship", "Relación"); },
      comparar: (a, b) => a.relacion.localeCompare(b.relacion, idiomaActivo()) },
  ],
};
