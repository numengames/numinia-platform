// A book belongs to one traveller. Only the server knows which offers that traveller may see.
import { idiomaActivo, tx } from "../../packages/feature/src/idioma.ts";
import type { AventuraVista, VistaAventuras } from "./libro-logica.ts";
import type { Criterios } from "./lista-mundo-estado.ts";
import type { FilaCatalogo } from "../../features/misiones/client.ts";

export type Guia = { id: string; nombre: string; descripcion: string; at?: { x: number; z: number } };
export type Conversacion = { pnj: string; nombre: string; oferta?: {
  mision: string; titulo: string; resumen: string; objetivos: string[]; premios: string;
} };
export type Disponible = {
  estado: "oferta"; id: string; titulo: string; descripcion: string; guia: Guia;
  oferta?: Conversacion["oferta"];
  /** Steps, when the server's catalogue says (misiones@16). Absent = unknown: the duration stays «Por consultar». */
  total?: number;
};
export type Portada = AventuraVista | Disponible;

// A mark identifies the giver, not the quest. Replace it with the actual preview while talking.
// With the server's catalogue, each adventure a visible giver offers shows its real title and step count; a giver without rows keeps its mark.
export function portadas(v: VistaAventuras, guias: readonly Guia[], dialogo: Conversacion | null, catalogo: readonly FilaCatalogo[] = []): Portada[] {
  const todas: Portada[] = [...v.activas, ...v.hechas];
  const oferta = dialogo?.oferta;
  if (dialogo && oferta && !todas.some(a => a.id === oferta.mision)) {
    const guia = guias.find(g => g.id === dialogo.pnj) ?? { id: dialogo.pnj, nombre: dialogo.nombre, descripcion: "" };
    todas.push({ estado: "oferta", id: oferta.mision, titulo: oferta.titulo, descripcion: oferta.resumen, guia, oferta });
  }
  for (const guia of guias) {
    const filas = catalogo.filter(f => f.pnj === guia.id && !todas.some(a => a.id === f.mision));
    for (const f of filas) todas.push({ estado: "oferta", id: f.mision, titulo: f.titulo, descripcion: "", guia, total: f.pasos });
    if (catalogo.some(f => f.pnj === guia.id) || (oferta && guia.id === dialogo?.pnj)) continue;
    todas.push({ estado: "oferta", id: `pnj:${guia.id}`, titulo: guia.nombre, descripcion: guia.descripcion, guia });
  }
  return todas;
}

export function estadoPortada(a: Portada): string {
  if (a.estado === "oferta") return tx("Not accepted", "Por aceptar");
  return a.estado === "hecha" ? tx("Done", "Hecha") : tx("In progress", "En curso");
}
const prioridad = { activa: 0, oferta: 1, hecha: 2 };
export const criteriosAventuras: Criterios<Portada> = {
  tuyas: a => a.estado !== "oferta",
  texto(a) {
    const detalle = a.estado === "oferta" ? [a.guia.nombre, a.oferta?.premios, ...a.oferta?.objetivos ?? []]
      : [...a.pasos.map(p => `${p.texto} ${p.donde}`), ...a.recompensas.map(r => r.nombre)];
    return [a.titulo, a.descripcion, estadoPortada(a), ...detalle].join(" ");
  },
  grupos: [
    { get nombre() { return tx("Status", "Estado"); }, valores: estadoPortada },
    { get nombre() { return tx("Duration", "Duración"); }, valores: a => {
      // A dialogue can truncate its objectives. Its count is not a quest length; only the catalogue's `total` is.
      const total = a.total;
      if (total === undefined) return tx("Ask the giver", "Por consultar");
      return total < 3 ? tx("1 or 2 steps", "1 o 2 pasos") : tx("3 or more steps", "3 o más pasos");
    } },
  ],
  ordenes: [
    { get nombre() { return tx("In progress first", "En curso primero"); }, get inverso() { return tx("Done first", "Hechas primero"); },
      get columna() { return tx("Status", "Estado"); },
      comparar: (a, b) => prioridad[a.estado] - prioridad[b.estado] },
    { nombre: "A–Z", inverso: "Z–A", get columna() { return tx("Name", "Nombre"); },
      comparar: (a, b) => a.titulo.localeCompare(b.titulo, idiomaActivo(), { sensitivity: "base" }) },
    { get nombre() { return tx("Steps", "Pasos"); },
      comparar: (a, b) => (a.total ?? Infinity) - (b.total ?? Infinity) || 0 },
  ],
};
