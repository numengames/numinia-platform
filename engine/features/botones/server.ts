// botones — server part (v1, J4). The server owns the press: counts it, lights the button LUZ_TICKS, tells the near
// ones, and emits `senal` with scope "server" so features/puertas (or any other) can act. No page decides anything.
import { serverPart } from "../../packages/feature/src/index.ts";
import { conmutable } from "../interruptor.ts";
import type { Msg, ServerApi } from "../../packages/feature/src/index.ts";
import { botones, CERCA_M, LUZ_TICKS } from "./feature.ts";
import type { WorldPart } from "../../packages/feature/src/index.ts";
import { interaccionesDelMundo } from "../interacciones.ts";
import { cortar } from "../valores.ts";
export type Boton = { id: string; nombre: string; x: number; z: number; y?: number; radio?: number; puerta?: string };
export const ID_RE = /^[a-z0-9][a-z0-9-]{0,15}$/;
const entre = (v: unknown, min: number, max: number, def: number) => { const n = Number(v); return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : def; };

export function leerBoton(b: unknown): Boton | string {
  const o = (b ?? {}) as Record<string, unknown>;
  if (!ID_RE.test(String(o.id))) return `id «${String(o.id).slice(0, 16)}»: minúsculas, cifras y guiones, hasta 16`;
  if (!Number.isFinite(Number(o.x)) || !Number.isFinite(Number(o.z))) return `«${o.id}»: x y z en metros`;
  if (o.puerta !== undefined && o.puerta !== "" && !ID_RE.test(String(o.puerta))) return `«${o.id}»: puerta debe ser el id de una puerta`;
  return { id: String(o.id), nombre: cortar(String(o.nombre || "Botón"), 60) || "Botón", x: Number(o.x), z: Number(o.z), y: entre(o.y, -100, 500, 0), radio: entre(o.radio, 1, 16, 2), puerta: o.puerta ? String(o.puerta) : "" };
}

const TEXTOS: Record<string, Record<string, string>> = {
  en: { no_hay: "There is no button «{id}».", lejos: "Get closer to {nombre} to press it." },
  es: { no_hay: "No hay ningún botón «{id}».", lejos: "Acércate a {nombre} para pulsarlo." },
};
const t = (lang: string, k: string, v: Record<string, string> = {}) => (TEXTOS[lang]?.[k] ?? TEXTOS.en[k] ?? k).replace(/\{(\w+)\}/g, (_m, n) => v[n] ?? "");

const enMundo: WorldPart = {
  files: ["interacciones.json"],
  load: (w) => {
    const { botones } = interaccionesDelMundo(w);
    return Array.isArray(botones) ? crearBotones({ botones: botones as Boton[], idioma: w.language }) : undefined;
  },
};
export const crearBotones = (opts: { botones?: Boton[]; idioma?: string } = {}) => conmutable(serverPart(botones, (api: ServerApi) => {
  const lang = opts.idioma ?? "es", lista = new Map<string, Boton>();
  const apagados = new Map<string, number>(); // button → tick at which its light goes out
  for (const crudo of opts.botones ?? []) {
    const b = leerBoton(crudo);
    if (typeof b === "string") { api.log(`botones: ${b}: no se pone`); continue; }
    const v: Msg = { nombre: b.nombre, x: b.x, y: b.y, z: b.z, radio: b.radio, pulsado: false, pulsaciones: 0, puerta: b.puerta ?? "" };
    if (api.state.set(b.id, v, { at: { x: b.x, z: b.z } })) lista.set(b.id, b); else api.log(`botones: el botón «${b.id}» no cabe en el esquema y no se pone`);
  }
  if (lista.size) api.log(`botones: ${lista.size} botón(es)`);

  api.on("pulsar", (e, m) => {
    const id = String(m.boton ?? ""), b = lista.get(id), v = api.state.get(id);
    if (!b || !v) return api.rechazar(e, t(lang, "no_hay", { id: cortar(id, 16) }));
    if (!api.within(e, id)) return api.rechazar(e, t(lang, "lejos", { nombre: b.nombre }));
    const n = Number(v.pulsaciones) + 1;
    api.state.set(id, { ...v, pulsado: true, pulsaciones: n }, { at: { x: b.x, z: b.z } });
    apagados.set(id, api.tick() + LUZ_TICKS);
    const texto = cortar(`${api.nombreDe(e)} pulsa ${b.nombre}`, 120);
    api.emit("pulsado", { quien: e, boton: id, nombre: b.nombre, n, texto }, { near: { x: b.x, z: b.z }, radius: CERCA_M });
    api.emit("senal", { quien: e, boton: id, nombre: b.nombre, puerta: b.puerta ?? "" }, "server");
    api.log(`[botones] ${texto} (${n})`);
  });

  api.onTick((t) => {
    if (!apagados.size) return;
    for (const [id, cuando] of apagados) if (t >= cuando) {
      apagados.delete(id);
      const b = lista.get(id), v = api.state.get(id);
      if (b && v) api.state.set(id, { ...v, pulsado: false }, { at: { x: b.x, z: b.z } });
    }
  });
}, enMundo));

export default crearBotones();
