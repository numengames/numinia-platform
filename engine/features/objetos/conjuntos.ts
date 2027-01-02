// An operator installs a set in the world folder. No client can request an import.
import type { Msg, ServerApi } from "../../packages/feature/src/index.ts";
import { defineSchema, validate } from "../../packages/schema/src/index.ts";
import { objetos, EXTENSIONES, OBJETOS_MAX, type Tipo } from "./feature.ts";
import { archivoVideo } from "./fuentes-video.ts";
import { leerListas, LISTAS_MAX, type Programa } from "./listas-video.ts";
import { leerMandos, REGLAS_MAX, type Regla } from "./mandos-video.ts";
export const CONJUNTOS = "conjuntos.json";
const schema = defineSchema("objetos.state", objetos.version, objetos.state!.fields);
const refs = ["fuenteVideo", "emisorObjeto", "superficieDestino"];
const clave = /^[a-z0-9_-]{1,16}$/;
export function limpiar(o: Msg): Msg {
  const limpio: Msg = {};
  for (const k of Object.keys(schema.fields)) if (Object.hasOwn(o, k)) limpio[k] = o[k];
  // No free text, URLs, external identifiers, stored permissions or collision metadata.
  return { ...limpio, nombre: "", enlace: "", solido: false, colision: "ninguna", trepable: false, fijado: false,
    huecoAncho: 0, huecoAlto: 0, huecoLleno: false, decorado: false };
}
/** Optional. In a set each `id` is one of its piece keys; once installed it is the new world ID. */
export type Automatizaciones = { reglas: Regla[]; listas: Programa[] };
export type Conjunto = { id: string; desplazar: number[]; piezas: { id: string; valor: Msg }[] } & Partial<Automatizaciones>;
// Use local piece keys, never world IDs. A missing dependency invalidates the entire selection.
// Rules and playlists travel only when they drive a selected object; those of other objects are left out.
export function copiarConjunto(id: string, objetos: readonly (Msg & { id: string })[], auto?: Automatizaciones) {
  const ids = objetos.map(o => o.id);
  if (!ids.length || ids.length > 64 || ids.some(id => !id) || new Set(ids).size !== ids.length) return;
  const piezas = [];
  for (const [i, o] of objetos.entries()) {
    const valor = limpiar(o);
    for (const campo of refs) if (valor[campo]) {
      const target = valor[campo];
      if (typeof target !== "string") return;
      const j = ids.indexOf(target);
      if (j < 0) return;
      valor[campo] = `p${j}`;
    }
    piezas.push({ id: `p${i}`, valor });
  }
  const propias = <T extends { id: string }>(filas: readonly T[] = []) =>
    filas.flatMap(f => ids.includes(f.id) ? [{ ...f, id: `p${ids.indexOf(f.id)}` }] : []);
  return prepararConjunto({ id, piezas, reglas: propias(auto?.reglas), listas: propias(auto?.listas) });
}
// Same readers as the world files. A target must be a local source with a mirror in the set.
function leerAutomatizaciones(c: Conjunto, lote: ReadonlyMap<string, Msg>, avisar: (ruta: string) => void): Partial<Automatizaciones> | undefined {
  let ok = true;
  const mal = (ruta: string) => { ok = false; avisar(ruta); };
  const reglas = leerMandos(c.reglas, (_, ruta) => mal(`.reglas${ruta}`)).map(r => ({ ...r }));
  const listas = c.listas === undefined ? [] : leerListas(c.listas, (_, ruta) => mal(`.listas${ruta}`)) ?? [];
  for (const [campo, filas] of [["reglas", reglas], ["listas", listas]] as const) for (const [i, { id }] of filas.entries()) {
    const o = lote.get(id);
    if (!archivoVideo(o) || o.fuenteVideo || ![...lote.values()].some(v => v.fuenteVideo === id)) mal(`.${campo}[${i}].id`);
  }
  return ok ? { ...(reglas.length ? { reglas } : {}), ...(listas.length ? { listas } : {}) } : undefined;
}
/** Signals are plain names that stay as they were: the operator checks them at the destination. */
export const senalesDe = (c: Conjunto) => [...new Set((c.reglas ?? []).map(r => `${r.tipo}:${r.evento}`))];
// Validate the translated positions, but keep the original coordinates in a portable draft.
export function prepararConjunto(raw: unknown, instalar = false, avisar: (ruta: string) => void = () => {}): Conjunto | undefined {
    const c = raw as Conjunto;
    if (!c || typeof c.id !== "string" || !clave.test(c.id) || !Array.isArray(c.piezas) || !c.piezas.length || c.piezas.length > 64) return;
    const d = c.desplazar ?? [0,0,0];
    if (!Array.isArray(d) || d.length !== 3 || !d.every(Number.isFinite)) return;
    const lote = new Map<string, Msg>();
    for (const it of c.piezas) {
      if (!it || typeof it.id !== "string" || !clave.test(it.id) || lote.has(it.id) || !it.valor || typeof it.valor !== "object") break;
      const v = limpiar(it.valor);
      if (![v.x,v.y,v.z].every(Number.isFinite)) break;
      v.x = Number(v.x) + d[0]; v.y = Number(v.y) + d[1]; v.z = Number(v.z) + d[2];
      const r = validate(schema, v);
      if (!r.ok) break;
      const o = r.value;
      if (!["video", "sonido", "modelo", "imagen"].includes(String(o.tipo)) || !EXTENSIONES[o.tipo as Tipo].includes(String(o.ext)) ||
          !/^[0-9a-f]{64}$/.test(String(o.modelo))) break;
      if (!instalar) {
        o.x = it.valor.x; o.y = it.valor.y; o.z = it.valor.z;
      }
      lote.set(it.id, o);
    }
    const mallas = new Set<string>();
    const mal = [...lote.values()].some(v => {
      const f = lote.get(String(v.fuenteVideo));
      if (v.fuenteVideo && (v.tipo !== "video" || f?.tipo !== "video" || f.fuenteVideo)) return true;
      if (v.emisorObjeto) {
        const host = lote.get(String(v.emisorObjeto));
        if (v.tipo !== "sonido" || !host || host.tipo === "sonido") return true;
      }
      if (v.superficie === "malla") {
        const model = String(v.superficieDestino), mesh = String(v.superficieMalla);
        if (v.tipo !== "video" || lote.get(model)?.tipo !== "modelo" || !mesh.trim() || !/^[a-zA-Z0-9_. -]+$/.test(mesh)) return true;
        const slot = `${model}:${mesh}`;
        if (mallas.has(slot)) return true;
        mallas.add(slot);
      } else v.superficieDestino = v.superficieMalla = "";
      return false;
    });
    if (mal || lote.size !== c.piezas.length) return;
    const auto = leerAutomatizaciones(c, lote, avisar);
    if (!auto) return;
    return { id:c.id, desplazar:[...d], piezas:[...lote].map(([id,valor]) => ({ id,valor })), ...auto };
}
/** Installs each set once. Returns the rules and playlists of installed sets, pointing at their world IDs.
 * `usadas`: how many the world files already hold, because both share the same limits. */
export function instalarConjuntos(raw: unknown, api: ServerApi, biblioteca: ReadonlyMap<string, unknown>, nuevo: () => string, guardar: (id: string, v: Msg) => void,
  usadas = { reglas: 0, listas: 0 }): Automatizaciones {
  const activas: Automatizaciones = { reglas: [], listas: [] };
  if (raw === undefined) return activas;
  const error = (path: string) => api.log(`${CONJUNTOS}${path}: invalid set or missing local resource; see docs/extender/conjuntos.md`);
  if (!Array.isArray(raw) || raw.length > 32) { error(""); return activas; }
  const vistos = new Set<string>();
  for (const [n, entrada] of raw.entries()) {
    let ruta = ".piezas";
    const c = prepararConjunto(entrada, true, r => { ruta = r; });
    if (!c) { error(`[${n}]${ruta}`); continue; }
    const marca = `set:${c.id}`, previa = api.store.get(marca);
    const { reglas = [], listas = [] } = c, dirigidas = [...new Set([...reglas, ...listas].map(a => a.id))];
    if (previa && (!dirigidas.length || vistos.has(c.id))) continue;
    if ((reglas.length && usadas.reglas + activas.reglas.length + reglas.length > REGLAS_MAX) ||
        (listas.length && usadas.listas + activas.listas.length + listas.length > LISTAS_MAX)) {
      api.log(`${CONJUNTOS}[${n}]: over ${REGLAS_MAX} rules or ${LISTAS_MAX} playlists in this world; remove some, see docs/extender/conjuntos.md`); continue;
    }
    if (!listas.every(l => l.pistas.every(p => api.activo(p.archivo.slice(0,64), p.archivo.slice(65))))) { error(`[${n}].listas`); continue; }
    let ids: Map<string, string>;
    if (previa) {
      // A plain mark comes from a set installed without automations: it never gains them by itself.
      ids = new Map(Object.entries((previa as { ids?: Record<string, string> }).ids ?? {}));
      if (dirigidas.some(k => !ids.has(k))) {
        api.log(`${CONJUNTOS}[${n}]: already installed without these rules or playlists, left off; use a new set id`); continue;
      }
    } else {
      if (api.state.keys().length + c.piezas.length > OBJETOS_MAX || c.piezas.some(({valor:v}) =>
        !(v.tipo === "modelo" && biblioteca.has(String(v.modelo))) && !api.activo(String(v.modelo), String(v.ext)))) {
        error(`[${n}]`); continue;
      }
      ids = new Map(c.piezas.map(p => [p.id, nuevo()]));
      // A restart needs the world IDs of the driven pieces. Other sets keep the plain mark.
      if (!api.store.set(marca, dirigidas.length ? { ids: Object.fromEntries(dirigidas.map(k => [k, ids.get(k)!])) } : true)) { error(`[${n}].id`); continue; }
      for (const { id, valor: v } of c.piezas) {
        for (const campo of refs) if (v[campo]) v[campo] = ids.get(String(v[campo]))!;
        guardar(ids.get(id)!, v);
      }
    }
    vistos.add(c.id);
    // What a builder deleted since then is not driven any more.
    const quedan = new Set(api.state.keys());
    const enMundo = <T extends { id: string }>(filas: readonly T[]) => filas.map(f => ({ ...f, id: ids.get(f.id)! })).filter(f => quedan.has(f.id));
    activas.reglas.push(...enMundo(reglas));
    activas.listas.push(...enMundo(listas));
  }
  return activas;
}
