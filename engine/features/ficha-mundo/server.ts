// ficha-mundo — server part (H7). The server decides who (`mandar`) and what is valid; the composition root (packages/server/src/server.ts) owns
// the file and the door, and hands this piece `cambiar` and `ajustes` through the seam `ficha` (packages/feature/src/enlace-ficha.ts). Without
// that seam (a test server, a bench) the piece publishes nothing and refuses every change with a reason.
import { serverPart } from "../../packages/feature/src/index.ts";
import type { AjustesMundoVivo, CambioAjustes, Compartir, EnlaceFicha, ParteConFicha, WorldPart } from "../../packages/feature/src/index.ts";
import { viajeDeTexto } from "../../packages/schema/src/viaje.ts";
import { AJUSTES, fichaMundo } from "./feature.ts";
import { textoFicha } from "./textos.ts";
import { liveRequests } from "./live-requests.ts";

const cortar = (t: string, n = 150) => (new TextEncoder().encode(t).length <= n ? t : `${t.slice(0, n - 1)}…`);
export const NO_PUEDE = textoFicha("es", "no_puede");

// it reads no file of its own: a world only gives it its language (Spanish or none = the house piece)
const enMundo: WorldPart = { files: [], load: (w) => (w.language === undefined || w.language === "es" ? undefined : crearFichaMundo(w.language)) };
/** `idioma`: the world's, for the refusals; omitted = Spanish. */
export function crearFichaMundo(idioma?: string): ParteConFicha {
  let puente: Parameters<EnlaceFicha["conectar"]>[0] | null = null;
  const ficha: EnlaceFicha = { conectar: (s) => { puente = s; } };
  const part = serverPart(fichaMundo, (api) => {
    const publicar = (v: AjustesMundoVivo) => api.state.set(AJUSTES, { nombre: v.nombre, portada: v.portada, avatar: v.avatar, aforo: v.aforo, capacidad: v.capacidad, guardado: v.guardado, viaje: v.viaje.propio ? `${v.viaje.estilo},${v.viaje.colores},${v.viaje.frase}` : "", compartir: v.compartir });
    if (puente) publicar(puente.ajustes());
    const reviewLive = liveRequests(api, () => puente?.ajustes().compartir === "moderadores");
    const todos = (e: number) => puente?.ajustes().compartir === "todos" && !api.who(e)?.id.startsWith("ia-"); // «everyone» = people: an AI needs the permission
    const decir = (e: number) => api.emit("permiso", { ajustar: api.puede(e, "mandar"), compartir: todos(e) || api.puede(e, "dirigir") || api.puede(e, "mandar") }, { to: e });
    api.onJoin(decir);
    api.onIdentify((e) => decir(e));
    api.listen("roles", "cambio", (m) => { decir(Number(m.quien)); return true; });
    const rechazar = (e: number, motivo: string) => { api.emit("rechazado", { motivo: cortar(motivo) }, { to: e }); return false; };
    /** The checks every change shares; what was saved goes to every page, and each one is told what it may do now. */
    const guardar = (e: number, hacer: (p: NonNullable<typeof puente>) => CambioAjustes) => {
      if (!api.puede(e, "mandar")) return rechazar(e, textoFicha(idioma, "no_puede"));
      if (!puente) return rechazar(e, textoFicha(idioma, "sin_guardado"));
      const r = hacer(puente);
      if (!r.ok) return rechazar(e, r.texto);
      publicar(r.ajustes);
      reviewLive();
      for (const p of api.players()) decir(p);
      api.emit("cambiado", { nombre: r.ajustes.nombre }, "all");
      return true;
    };
    api.on("ajustar", (e, m) => guardar(e, (p) => p.cambiar({ nombre: String(m.nombre ?? ""), portada: String(m.portada ?? ""), avatar: String(m.avatar ?? ""), aforo: Number(m.aforo ?? 0), compartir: String(m.compartir ?? ""),
      ...(m.viaje !== "-" ? { viaje: viajeDeTexto(String(m.viaje ?? "")) } : {}) }, `la entidad ${e}`)));
    api.on("compartir", (e, m) => guardar(e, (p) => p.compartir(m.quien as Compartir, `la entidad ${e}`)));
  }, enMundo);
  return Object.assign(part, { ficha });
}

export default crearFichaMundo();
