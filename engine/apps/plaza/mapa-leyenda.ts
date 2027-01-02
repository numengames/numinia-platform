// The list's clock also keeps the two page headings and the switches in sync. No second poll while the book sleeps.
import { CAPAS, capaDe, type Capas } from "../../packages/client/src/mapa-interes.ts";
import { t as tr } from "../../packages/client/src/idioma.ts";
import { tx, idiomaActivo } from "../../packages/feature/src/idioma.ts";
import type { MisionVista } from "../../features/misiones/client.ts";
import { abrirLibroEn } from "./libro-contexto.ts";
import { pedirAventura } from "./seguimiento-datos.ts";
import { cabeza, fila, nota } from "./piezas.ts";
import { teclas } from "./teclas.ts";
import type { EstadoMapa, HostMapa } from "./mapa-contexto.ts";

export function nombreCapa(id: string): string {
  switch (id) {
    case "zonas": return tx("Zones", "Zonas");
    case "agenda": return tx("Schedule", "Agenda");
    case "gente": return tx("People", "Gente");
    default: return tr(`mapa.capa.${id}`);
  }
}

export function crearLeyenda(h: HostMapa, est: EstadoMapa, poner: (id: string, si: boolean) => void) {
  const leyenda = document.createElement("div"), cabecera = document.createElement("div"), aventura = document.createElement("div");
  leyenda.className = "lb-mapa-capas";
  let firma = "", portada = "";
  const aviso = nota(""); aviso.setAttribute("role", "status");
  function pintar(capas: Capas, enLibro: boolean, incompleto: boolean): void {
    const idioma = idiomaActivo(), tecla = teclas.etiqueta("mapa"), j = teclas.etiqueta("misiones");
    const mensaje = incompleto ? tx("Some markers are missing. The map will try again.", "Faltan algunas marcas. El mapa volverá a buscarlas.") : "";
    if (aviso.textContent !== mensaje) aviso.textContent = mensaje;
    const f = JSON.stringify([capas, idioma, tecla]);
    if (firma !== f) {
      firma = f;
      const foco = leyenda.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.capa : undefined;
      leyenda.replaceChildren(...cabeza([tecla, tx("Map", "Mapa")].filter(Boolean).join(" · "), tx("Layers", "Capas")));
      // A layer is a saved preference, even before the first marker of its kind arrives.
      for (const { id } of CAPAS) {
        const activa = capas[id];
        const b = fila({ icono: "eye", nombre: nombreCapa(id), sub: activa ? tx("Visible", "Visible") : tx("Hidden", "Oculta"), va: true,
          datos: { capa: id }, alPulsar: () => poner(id, !activa) });
        b.setAttribute("aria-pressed", String(activa)); leyenda.append(b);
        if (foco === id) b.focus({ preventScroll: true });
      }
    }
    const cuentas = new Map<string, number>();
    for (const m of est.todos) if (m.tipo !== "tu") { const id = capaDe(m); cuentas.set(id, (cuentas.get(id) ?? 0) + 1); }
    for (const b of leyenda.querySelectorAll<HTMLButtonElement>("[data-capa]")) {
      const n = cuentas.get(b.dataset.capa!) ?? 0;
      const texto = tx(`Markers: ${n}`, `Marcas: ${n}`);
      if (b.title !== texto) b.title = texto;
    }
    // Only the visible objectives from the map source may point to a step, never a quest that forbids hints.
    const ids = new Set(est.ultimos.filter(m => m.tipo === "objetivo").map(m => m.id.slice(2, m.id.lastIndexOf(":"))));
    const libro: MisionVista[] = ids.size ? h.otros().misiones?.libro?.() ?? [] : [];
    const activas = libro.filter(m => ids.has(m.id) && m.estado === "activa" && m.pistas !== false);
    const actual = activas.find(m => m.seguida) ?? activas[0];
    const p = JSON.stringify([idioma, enLibro, actual?.id, actual?.titulo, j]);
    if (portada === p) return;
    portada = p;
    cabecera.replaceChildren(...cabeza(actual ? tx("Steps with coordinates · Sketch", "Pasos con coordenadas · Esquema") : tx("North up · Overview", "Norte arriba · Esquema"), actual?.titulo || tx("Area map", "Mapa de la zona")));
    aventura.replaceChildren(aviso);
    if (enLibro) aventura.append(fila({ icono: "scroll", nombre: actual ? tx("View adventure", "Ver aventura") : tx("View adventures", "Ver aventuras"), marca: j || undefined,
      alPulsar: () => { if (actual) pedirAventura(actual.id); abrirLibroEn("aventuras"); } }));
  }
  return { leyenda, cabecera, aventura, pintar };
}
