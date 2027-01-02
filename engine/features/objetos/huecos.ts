// objetos — U12, holes (huecos): a picture becomes a frame that waits for a work; it is filled, emptied and given a scene's map.
import type { Msg } from "../../packages/feature/src/index.ts";
import { PASO, EXTENSIONES, HUECO_MIN_M, HUECO_PX_MAX, ESCALA_MIN, encajar } from "./feature.ts";
import { q } from "./geometria.ts";
import type { Obra } from "./obra.ts";

/** U12: what a hole shows when it is empty (its card), kept when it became a hole. */
type Cartel = { modelo: string; ext: string; sx: number; sy: number; sz: number; nombre: string; decorado: boolean };
export const esHueco = (o: Msg | undefined | null) => Number(o?.huecoAncho) > 0 && Number(o?.huecoAlto) > 0;

export function escucharHuecos({ api, idioma, tx, rechazar, puede, objeto, apuntar, conCaja, hecho, trasMapa }: Obra & { /** A scene's map changed a hole's size: nobody in particular did it. */ trasMapa: (id: string) => void }): void {
  const noEsHueco = (from: number, o: Msg, id: string) => rechazar(from, tx("no_es_hueco", { nombre: String(o.nombre || id) }));
  api.on("hueco", (from, m) => {
    if (!puede(from)) return;
    const o = objeto(from, m.id), id = String(m.id);
    if (!o) return;
    if (o.fijado) return void rechazar(from, tx("fijado_hueco"));
    const ancho = q(m.ancho, PASO.pos), alto = q(m.alto, PASO.pos);
    if (ancho === 0 && alto === 0) { // no longer a hole: it keeps the picture it shows now
      if (!esHueco(o)) return void noEsHueco(from, o, id);
      apuntar(from, { id, antes: o });
      api.state.set(id, { ...o, huecoAncho: 0, huecoAlto: 0, huecoLleno: false });
      api.store.delete(`v:${id}`);
      return void hecho(from, id, "hueco");
    }
    if (o.tipo !== "imagen") return void rechazar(from, tx("hueco_imagen"));
    if (ancho < HUECO_MIN_M || alto < HUECO_MIN_M) return void rechazar(from, tx("hueco_minimo", { min: idioma === "en" ? String(HUECO_MIN_M) : String(HUECO_MIN_M).replace(".", ",") }));
    // the picture it shows now is its card, unless it is already a hole (then the card stays the one it had)
    if (!esHueco(o) || !api.store.get(`v:${id}`)) api.store.set(`v:${id}`, { modelo: String(o.modelo), ext: String(o.ext), sx: Number(o.sx), sy: Number(o.sy), sz: Number(o.sz), nombre: String(o.nombre), decorado: o.decorado === true } satisfies Cartel);
    apuntar(from, { id, antes: o });
    api.state.set(id, { ...o, huecoAncho: ancho, huecoAlto: alto, huecoLleno: esHueco(o) && o.huecoLleno === true });
    hecho(from, id, "hueco");
  });

  /** The one way a work gets into a hole (a builder's `rellenar` and a scene's `mapa` both come here). Returns the new entry, or why not. */
  const llenado = (o: Msg, id: string, modeloIn: unknown, extIn: unknown, nombreIn: unknown): { ok: true; nuevo: Msg } | { ok: false; motivo: string } => {
    const modelo = String(modeloIn), ext = String(extIn).toLowerCase(), nombre = String(nombreIn ?? "").trim();
    if (!EXTENSIONES.imagen.includes(ext)) return { ok: false, motivo: tx("en_hueco", { lista: EXTENSIONES.imagen.map((e) => `.${e}`).join(", "), ext }) };
    if (!api.activo(modelo, ext)) return { ok: false, motivo: tx("imagen_no_subida", { ext }) };
    const px = api.medidas(modelo, ext);
    if (!px) return { ok: false, motivo: tx("sin_pixeles") };
    if (px.ancho > HUECO_PX_MAX || px.alto > HUECO_PX_MAX) return { ok: false, motivo: tx("imagen_grande", { ancho: px.ancho, alto: px.alto, max: HUECO_PX_MAX }) };
    const s = encajar(Number(o.huecoAncho), Number(o.huecoAlto), px.ancho, px.alto);
    if (s < ESCALA_MIN) return { ok: false, motivo: tx("imagen_alargada", { ancho: px.ancho, alto: px.alto, cm: Math.round(ESCALA_MIN * 100) }) };
    return { ok: true, nuevo: conCaja(id, { ...o, modelo, ext, sx: s, sy: s, sz: s, huecoLleno: true, ...(nombre ? { nombre, decorado: false } : {}) }) };
  };
  api.on("rellenar", (from, m) => {
    if (!puede(from)) return;
    const o = objeto(from, m.id), id = String(m.id);
    if (!o) return;
    if (!esHueco(o)) return void noEsHueco(from, o, id);
    const r = llenado(o, id, m.modelo, m.ext, m.nombre);
    if (!r.ok) return void rechazar(from, r.motivo);
    apuntar(from, { id, antes: o });
    api.state.set(id, r.nuevo);
    hecho(from, id, "rellenar");
  });
  // Lote 8 (mesa): a Director's scene brings a map for the table. The world's own file asked for it (the director already checked who may
  // direct), so no builder permission is read — the same as the cable's `muestra` — but it is the same piece a builder uses (`llenado`/vaciar), only
  // into a hole a builder made, and it touches nothing else. `hueco` = id or exact name; empty = the zone's only hole. No undo step: nobody built it.
  api.listen("director", "mapa", (m) => {
    const ref = String(m.hueco ?? "").trim();
    const huecos = api.state.keys().filter((k) => esHueco(api.state.get(k)));
    const id = ref ? (api.state.get(ref) && esHueco(api.state.get(ref)) ? ref : huecos.find((k) => String(api.state.get(k)?.nombre ?? "") === ref)) : huecos.length === 1 ? huecos[0] : undefined;
    const o = id ? api.state.get(id) : undefined;
    if (!id || !o) { api.log(`[objetos] la escena trae un mapa y ${ref ? `no hay hueco «${ref.slice(0, 60)}»` : huecos.length === 0 ? "no hay ningún hueco" : `hay ${huecos.length} huecos (la escena dice cuál con "hueco")`}`); return true; }
    if (!m.modelo) { // "obra": "" → empty it
      const v = api.store.get(`v:${id}`) as Cartel | undefined;
      if (v && o.huecoLleno === true) api.state.set(id, conCaja(id, { ...o, modelo: v.modelo, ext: v.ext, sx: v.sx, sy: v.sy, sz: v.sz, nombre: v.nombre, decorado: v.decorado, huecoLleno: false }));
      trasMapa(id);
      return true;
    }
    const r = llenado(o, id, m.modelo, m.ext, m.titulo);
    if (!r.ok) { api.log(`[objetos] el mapa de la escena no se pone en «${id}»: ${r.motivo}`); return true; }
    api.state.set(id, r.nuevo);
    trasMapa(id);
    return true;
  });

  api.on("vaciar", (from, m) => {
    if (!puede(from)) return;
    const o = objeto(from, m.id), id = String(m.id);
    if (!o) return;
    const v = api.store.get(`v:${id}`) as Cartel | undefined;
    if (!esHueco(o) || !v) return void noEsHueco(from, o, id);
    if (o.huecoLleno !== true) return void rechazar(from, tx("hueco_vacio"));
    apuntar(from, { id, antes: o });
    api.state.set(id, conCaja(id, { ...o, modelo: v.modelo, ext: v.ext, sx: v.sx, sy: v.sy, sz: v.sz, nombre: v.nombre, decorado: v.decorado, huecoLleno: false }));
    hecho(from, id, "vaciar");
  });
}
