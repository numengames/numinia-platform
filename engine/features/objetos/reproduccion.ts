// Session only. One anchor per controlled source, never a stream or a saved edit.
import { conectarListas, type Programa, type Reloj } from "./listas-video.ts";
import { conectarMandos, type Regla } from "./mandos-video.ts";
import type { Obra } from "./obra.ts";
import { archivoVideo } from "./fuentes-video.ts";
import { MS_MAX, MS_POR_TIC, TICK_MAX } from "../reloj-pista.ts";

export function escucharReproduccion({ api, puede, tx, rechazar, suyo }: Obra, reglas: readonly Regla[] = [], programacion?: unknown, deConjuntos: readonly Programa[] = []) {
  const relojes = new Map<string, Reloj>();
  const siguiendo = new Set<number>();
  // Resolve delayed commands before the playlist poll can publish an intermediate clock.
  const cancelar = conectarMandos(api, reglas, (e, r) => mandar(e, r, false));
  const listas = conectarListas(programacion, api, relojes, r => {
    if (siguiendo.size) api.emit("relojVideo", r, { only: [...siguiendo] });
  }, deConjuntos);
  api.onLeave(e => { siguiendo.delete(e); });
  api.on("seguirVideos", from => {
    if (siguiendo.has(from)) return;
    siguiendo.add(from);
    for (const r of relojes.values()) api.emit("relojVideo", r, { to: from });
  });
  api.on("mandarVideo", (from, m) => mandar(from, m, true));
  function mandar(from: number, m: Record<string, unknown>, manual: boolean) {
    if (!puede(from)) return;
    const id = String(m.id), origen = api.state.get(id), desde = api.tick();
    const invalida = () => rechazar(from, tx("fuente_invalida"));
    if (!id || !archivoVideo(origen) || origen.fuenteVideo || desde > TICK_MAX) return void invalida();
    const copias = api.state.keys().filter(k => api.state.get(k)?.fuenteVideo === id);
    if (!copias.length) return void invalida();
    for (const k of [id, ...copias]) {
      const o = api.state.get(k);
      if (!archivoVideo(o) || !api.activo(o.modelo, o.ext)) return void invalida();
      if (!suyo(from, k) || (o.superficie === "malla" && !suyo(from, String(o.superficieDestino)))) return void rechazar(from, tx("ajeno"));
    }
    // Sample UTC and track transitions even before the first playlist poll.
    const antes: Reloj = listas?.antesDeOrden(id, desde) ?? relojes.get(id) ?? { id, sonando: true, desde: 0, ms: 0 };
    const anterior = antes.ms + (antes.sonando ? (desde - antes.desde) * MS_POR_TIC : 0);
    const ms = m.accion === "posicion" ? Number(m.ms) : m.accion === "parar" ? 0 : anterior;
    if (ms > MS_MAX) return void rechazar(from, tx("posicion_larga"));
    const archivo = antes.archivo;
    const command = { id, desde, ms, ...(archivo ? { archivo } : {}), sonando: m.accion === "posicion" ? antes.sonando : m.accion === "alternar" ? !antes.sonando : m.accion === "play" };
    const r = listas?.manual(command) ?? command;
    relojes.set(id, r);
    if (manual && (antes.sonando !== r.sonando || anterior !== ms)) {
      const accion = m.accion === "posicion" ? "situa_video" : r.sonando ? "reanuda_video" : "pausa_video";
      api.emit("hizo", { quien: from, id, accion }, "server");
    }
    api.emit("relojVideo", r, { only: siguiendo.has(from) ? [...siguiendo] : [...siguiendo, from] });
  }
  return { olvidar: (id: string) => { relojes.delete(id); listas?.olvidar(id); cancelar?.(id); }, limpiar: () => { relojes.clear(); listas?.limpiar(); cancelar?.(); } };
}