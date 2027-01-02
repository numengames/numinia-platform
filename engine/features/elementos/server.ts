// elementos — server part (H4/H8). The server decides who may place (api.puede "construir"), the zone's limit and the
// default names (a pond or a fire is named so screen readers say it; dust is decoration). Each element is a state
// entry with `at` (J9: only who is near gets it), saved (S4). A world may ship its elements (MUNDO_DIR/elementos.json,
// `numinia-engine/elementos@1`): they are placed once, when the zone has nothing saved yet.
import { descartar } from "../../packages/feature/src/descartes.ts";
import { quitarFirmas, serverPart } from "../../packages/feature/src/index.ts";
import type { Msg } from "../../packages/feature/src/index.ts";
import { estanqueHeredado } from "../estanque-heredado.ts";
import { CONSERVA, elementos, ELEMENTOS_MAX, MINIMOS, NOMBRES, SIN_CAMBIO, TIPOS } from "./feature.ts";
import type { WorldPart } from "../../packages/feature/src/index.ts";
import { textoElementos } from "./textos.ts";

const CLAVE_HEREDADA = "estanque-heredado";
type Tipo = (typeof TIPOS)[number];
const q = (v: unknown, paso: number) => Number((Math.round(Number(v) / paso) * paso).toFixed(2));
/** Round what the wire would round, so what is saved is what every page receives. */
const limpio = (m: Msg, tipo: Tipo): Msg => {
  const nombre = String(m.nombre ?? "").trim();
  return {
    tipo, x: q(m.x, 0.01), y: q(m.y, 0.01), z: q(m.z, 0.01), ancho: q(m.ancho, 0.1), largo: q(m.largo, 0.1), alto: q(m.alto, 0.1),
    tamano: q(m.tamano, 0.05), giro: q(m.giro, 0.1), color: Number(m.color), intensidad: q(m.intensidad, 0.01),
    nombre: nombre || NOMBRES[tipo],
  };
};

const enMundo: WorldPart = {
  files: ["elementos.json"],
  load: (w) => {
    return crearElementos(w.read("elementos.json"), w.language);
  },
};
/** `mundo`: the world's elementos@1 ({ elementos: [...] }); placed only when the zone has nothing saved yet. `idioma`: the world's; omitted = Spanish. */
export const crearElementos = (mundo?: unknown, idioma = "es") => serverPart(elementos, (api) => {
  const rechazar = (from: number, motivo: string) => { api.emit("rechazado", { motivo }, { to: from }); return false; };
  const tx = (clave: Parameters<typeof textoElementos>[1], vars?: Record<string, string | number>) => textoElementos(idioma, clave, vars);
  const puede = (from: number) => api.puede(from, "construir") || rechazar(from, tx("cerrado"));
  const hecho = (from: number, id: string, accion: string) => api.emit("hecho", { id, accion }, { to: from });
  // An AI changes only what IT placed, unless the world's owner says otherwise («construir-ajeno»). No author = another's. People are not limited by this.
  const soloLoSuyo = (from: number) => api.who(from)?.id.startsWith("ia-") === true && !api.puede(from, "construir-ajeno");
  const suyo = (from: number, id: string) => !soloLoSuyo(from) || (api.store.get(`a:${id}`) as { autor?: string | null } | undefined)?.autor === api.who(from)?.id;
  const nuevoId = () => { const n = Number(api.store.get("siguiente") ?? 1); api.store.set("siguiente", n + 1); return `e${n.toString(36)}`; };
  const poner = (id: string, v: Msg) => api.state.set(id, v, { at: { x: Number(v.x), z: Number(v.z) } });

  // the world's own elements, once (nothing saved and never numbered: a fresh zone)
  const lista = (mundo as { elementos?: unknown } | undefined)?.elementos;
  if (lista !== undefined && !Array.isArray(lista)) descartar({ fichero: "elementos.json", ruta: "elementos", motivo: "must be a list" });
  if (Array.isArray(lista) && lista.length > ELEMENTOS_MAX) descartar({ fichero: "elementos.json", ruta: "elementos", motivo: `only the first ${ELEMENTOS_MAX} are placed` });
  if (Array.isArray(lista) && api.state.keys().length === 0 && api.store.get("siguiente") === undefined) {
    let puestos = 0;
    for (const e of lista.slice(0, ELEMENTOS_MAX)) {
      const tipo = (e as Msg)?.tipo as Tipo;
      if (!TIPOS.includes(tipo)) { api.log(`elementos.json del mundo: tipo «${String(tipo)}» desconocido (hay: ${TIPOS.join(", ")})`); continue; }
      if (poner(nuevoId(), limpio({ ...defaults(), ...(e as Msg) }, tipo))) puestos++;
    }
    api.log(`elementos del mundo: ${puestos} puestos`);
  }

  const avisar = (e: number) => { api.emit("permiso", { construir: api.puede(e, "construir") }, { to: e }); };
  api.onJoin(avisar);
  api.onIdentify((e) => avisar(e));
  api.listen("roles", "cambio", (m) => { avisar(Number(m.quien)); return true; }); // H3: a role given or taken, /construir

  api.onPersona({ olvidar: (id) => quitarFirmas(api.store, "a:", id) });
  api.on("poner", (from, m) => {
    if (!puede(from)) return;
    if (api.state.keys().length >= ELEMENTOS_MAX) return void rechazar(from, tx("lleno", { max: ELEMENTOS_MAX }));
    const id = nuevoId();
    if (!poner(id, limpio(m, m.tipo as Tipo))) return void rechazar(from, tx("esquema"));
    const w = api.who(from);
    api.store.set(`a:${id}`, { autor: w?.id ?? null, nombre: w?.nombre ?? null, cuando: new Date().toISOString() });
    hecho(from, id, "poner");
  });
  api.on("cambiar", (from, m) => {
    if (!puede(from)) return;
    const id = String(m.id), o = api.state.get(id);
    if (!o) return void rechazar(from, tx("no_hay", { id }));
    if (!suyo(from, id)) return void rechazar(from, tx("ajeno_uno"));
    const v: Msg = { ...m, nombre: m.nombre === undefined || m.nombre === CONSERVA ? o.nombre : m.nombre };
    let bajo = false;
    for (const k of Object.keys(SIN_CAMBIO) as (keyof typeof SIN_CAMBIO)[]) {
      if (v[k] === undefined || v[k] === SIN_CAMBIO[k]) v[k] = o[k];
      else if (Math.round(Number(v[k]) * 100) < Math.round(MINIMOS[k] * 100)) bajo = true; // between «keep» and the real minimum
    }
    if (bajo || !poner(id, limpio(v, o.tipo as Tipo))) return void rechazar(from, tx("esquema"));
    hecho(from, id, "cambiar");
  });
  // B9 (D-086): the pond is a water element. `aguaHeredada` puts one where the nature's pond was (naturaleza:mundo → estanqueHeredado), once: key `estanque-heredado`.
  api.on("aguaHeredada", (from) => {
    if (!puede(from)) return;
    if (api.state.get(CLAVE_HEREDADA)) return void rechazar(from, tx("estanque_ya"));
    const sitio = estanqueHeredado(api.estadoDe("naturaleza").get("mundo"));
    if (!sitio) return void rechazar(from, tx("sin_estanque"));
    if (api.state.keys().length >= ELEMENTOS_MAX) return void rechazar(from, tx("lleno", { max: ELEMENTOS_MAX }));
    if (!poner(CLAVE_HEREDADA, limpio({ ...defaults(), ...sitio }, "agua"))) return void rechazar(from, tx("esquema"));
    const w = api.who(from);
    api.store.set(`a:${CLAVE_HEREDADA}`, { autor: w?.id ?? null, nombre: w?.nombre ?? null, cuando: new Date().toISOString() });
    hecho(from, CLAVE_HEREDADA, "aguaHeredada");
  });
  // H8 (R-1): «restaurar el mundo» — every element goes (whoever may build).
  api.on("vaciar", (from) => {
    if (!puede(from)) return;
    if (soloLoSuyo(from)) return void rechazar(from, tx("ajeno_todo")); // it takes everything
    for (const k of [...api.state.keys()]) { api.state.delete(k); api.store.delete(`a:${k}`); }
    hecho(from, "", "vaciar");
  });
  api.on("quitar", (from, m) => {
    if (!puede(from)) return;
    const id = String(m.id);
    if (!api.state.get(id)) return void rechazar(from, tx("no_hay", { id }));
    if (!suyo(from, id)) return void rechazar(from, tx("ajeno_uno"));
    api.state.delete(id);
    api.store.delete(`a:${id}`);
    hecho(from, id, "quitar");
  });
}, enMundo);

/** Field defaults (what a world's file may leave out). */
export function defaults(): Msg {
  const out: Msg = {};
  for (const [k, f] of Object.entries(elementos.state!.fields)) if ((f as { default?: unknown }).default !== undefined) out[k] = (f as { default?: unknown }).default;
  return out;
}

export default crearElementos();
