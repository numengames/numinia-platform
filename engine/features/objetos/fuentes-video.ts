// A mirror borrows only a world file. Never follow a URL, a web panel or a capture.
import type { Msg } from "../../packages/feature/src/index.ts";
import type { Obra } from "./obra.ts";
import { LIMITES, PASO } from "./feature.ts";

export const archivoVideo = (o: Msg | undefined): o is Msg & { tipo: "video"; modelo: string; ext: "mp4" | "webm" } =>
  o?.tipo === "video" && typeof o.modelo === "string" && /^[a-f0-9]{64}$/.test(o.modelo) && (o.ext === "mp4" || o.ext === "webm");

export function escucharFuentes({ api, puede, tx, rechazar, hecho, apuntar, suyo }: Obra, olvidar?: (id: string) => void) {
  const { state } = api;
  const origen = (id: string) => state.keys().some(k => state.get(k)?.fuenteVideo === id);
  const valida = (o: Msg | undefined) => archivoVideo(o) && api.activo(o.modelo, o.ext);
  // Check a snapshot before repairing it: no arbitrary survivor of a saved cycle.
  const malas = state.keys().filter(k => {
    const o = state.get(k);
    if (!o?.fuenteVideo) return false;
    const f = state.get(String(o.fuenteVideo));
    return !valida(o) || !valida(f) || f?.fuenteVideo;
  });
  const soltar = (k: string) => state.set(k, { ...state.get(k), fuenteVideo: "", salidaVideo: "auto" });
  for (const k of malas) soltar(k);

  function admite(from: number, id: string, o: Msg, fuente: string): string {
    const anterior = String(o.fuenteVideo || "");
    for (const k of [id, anterior, fuente]) if (k && !suyo(from, k)) return tx("ajeno");
    if (o.superficie === "malla" && !suyo(from, String(o.superficieDestino))) return tx("ajeno");
    if (o.tipo !== "video") return tx("fuente_invalida");
    if (!fuente) return "";
    const f = state.get(fuente);
    return id === fuente || !valida(o) || !valida(f) || f?.fuenteVideo || origen(id) ? tx("fuente_invalida") : "";
  }
  function revisar(anterior: unknown) {
    if (anterior && !origen(String(anterior))) olvidar?.(String(anterior));
  }
  function reemplazo(from: number, id: string, actual: Msg | undefined, anterior: unknown, nuevo: Msg) {
    if (!archivoVideo(actual) || `${actual.modelo}.${actual.ext}` !== anterior) return tx("video_cambio");
    const motivo = admite(from, id, actual, "");
    if (motivo) return motivo;
    if (actual.fuenteVideo || origen(id)) return tx("video_vinculado");
    if (!archivoVideo(nuevo) || !api.activo(nuevo.modelo, nuevo.ext)) return tx("fichero_no", { ext: String(nuevo.ext) });
    if (nuevo.modelo === actual.modelo && nuevo.ext === actual.ext) return tx("video_igual");
    const sx = Number(nuevo.sx);
    if (!(sx >= LIMITES.escala[0] && sx <= LIMITES.escala[1]) || (actual.solido && sx !== actual.sx)) return tx("video_tamano");
    return "";
  }
  api.on("sustituirVideo", (from, m) => {
    if (!puede(from)) return;
    const id = String(m.id), o = state.get(id);
    // The plane is one metre high and as wide as the file's aspect ratio. Only
    // compensate its width, using the current server scale, never a client pose.
    const sx = Number((Math.round(Number(o?.sx) * Number(m.proporcion) / 1e6 / PASO.escala) * PASO.escala).toFixed(2));
    const nuevo = { ...o, modelo: m.modelo, ext: m.ext, sx };
    const motivo = reemplazo(from, id, o, m.anterior, nuevo);
    if (!o || motivo) return void rechazar(from, motivo);
    apuntar(from, { id, antes: o, video: { archivo: `${m.modelo}.${m.ext}`, sx } });
    state.set(id, nuevo);
    api.emit("hecho", { id, accion: "ajustar", op: m.op }, { to: from });
    api.emit("hizo", { quien: from, id, accion: "ajustar", mueve: false, gira: false, escala: false, oculto: o.oculto === true }, "server");
  });
  api.on("salidaVideo", (from, m) => {
    if (!puede(from)) return;
    const id = String(m.id), o = state.get(id);
    if (!archivoVideo(o) || (!o.fuenteVideo && !origen(id))) return void rechazar(from, tx("fuente_invalida"));
    const no = admite(from, id, o, String(o.fuenteVideo || ""));
    if (no) return void rechazar(from, no);
    if ((o.salidaVideo ?? "auto") !== m.modo) {
      apuntar(from, { id, antes: o });
      state.set(id, { ...o, salidaVideo: m.modo });
    }
    hecho(from, id, "ajustar");
  });
  api.on("vincularVideo", (from, m) => {
    if (!puede(from)) return;
    const id = String(m.id), fuente = String(m.fuente), o = state.get(id);
    if (!id || !o) return void rechazar(from, tx("fuente_invalida"));
    const motivo = admite(from, id, o, fuente);
    if (motivo) return void rechazar(from, motivo);
    if ((o.fuenteVideo ?? "") !== fuente) {
      apuntar(from, { id, antes: o });
      state.set(id, { ...o, fuenteVideo: fuente, salidaVideo: "auto" });
      revisar(o.fuenteVideo);
      api.emit("hizo", { quien: from, id, accion: fuente ? "vincula_video" : "desvincula_video" }, "server");
    }
    hecho(from, id, "ajustar");
  });
  return {
    admite, revisar, reemplazo,
    baja(id: string, anterior: unknown) {
      olvidar?.(id);
      revisar(anterior);
      for (const k of state.keys()) if (state.get(k)?.fuenteVideo === id) soltar(k);
    },
  };
}