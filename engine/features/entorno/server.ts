// entorno — server part (H4). The server decides: who may change the environment (api.puede "construir"), what a
// preset means (presets.json), the sun from the time of day, and the day cycle when the world asks for one. The
// environment is one state entry ("zona", no `at`), saved (S4); a world brings its own default (crearEntorno(json)).
import { serverPart } from "../../packages/feature/src/index.ts";
import type { Msg } from "../../packages/feature/src/index.ts";
import { LEYES, leerLeyes, activeLaws } from "./leyes.ts";
import { anomalyNotices } from "./anomalies.ts";
import { visualZones } from "./visual-zones.ts";
import { entorno, ZONA } from "./feature.ts";
import { textoEntorno } from "./textos.ts";
import { validarEntorno, porDefecto, solDeHora } from "./esquema.ts";
import type { Plano } from "./esquema.ts";
import casa from "./por-defecto.json" with { type: "json" };
import presets from "./presets.json" with { type: "json" };
import type { WorldPart } from "../../packages/feature/src/index.ts";
import { leerEspacioBase } from "../espaciobase/esquema.ts";

const TICK_HZ = 20;
/** Every how many ticks the day cycle moves the clock (5 s): small steps, one state message to everyone each time. */
export const CICLO_TICKS = 5 * TICK_HZ;
/** The house default, then the world's file over it. A file with mistakes is not used: the log says why and where. */
export function baseDelMundo(mundo: unknown, log: (l: string) => void = () => {}): Plano {
  const c = validarEntorno(casa);
  const base = c.ok ? c.value : porDefecto();
  if (mundo === undefined || mundo === null) return base;
  const m = validarEntorno(mundo, base);
  if (m.ok) return m.value;
  log(`entorno.json del mundo no se usa: ${m.issues.map((i) => `${i.path}: ${i.message}`).join("; ")}`);
  return base;
}

/** The sun follows the clock when the environment says so. */
export function conSol(v: Plano): Plano {
  if (v.solHora !== true) return v;
  const s = solDeHora(Number(v.hora));
  return { ...v, solAltura: s.altura, solRumbo: s.rumbo };
}

const enMundo: WorldPart = {
  files: ["entorno.json", "espacio-base.json", LEYES],
  load: (w) => {
    // a world with the espacio base on and no entorno.json is born at night
    const crudo = w.read("entorno.json"), base = w.read("espacio-base.json"), leida = base === undefined ? null : leerEspacioBase(base);
    return crearEntorno(leida?.ok && leida.value.activa && crudo === undefined ? { hora: { valor: 0, mueveElSol: true } } : crudo, w.language, w.read(LEYES));
  },
};
/** `mundo`: the world's entorno@1 (MUNDO_DIR/entorno.json); none = the house default (por-defecto.json). `idioma`: the world's; omitted = Spanish. */
export const crearEntorno = (mundo?: unknown, idioma = "es", perfil?: unknown) => serverPart(entorno, (api) => {
  const leyes = leerLeyes(perfil, api.log);
  let activa = !!leyes.fisica && !leyes.iniciar;
  const enabled = leyes.zonas.map(() => false);
  const base = conSol(baseDelMundo(mundo, api.log));
  const visual = visualZones(api, leyes, { activa: i => leyes.zonas[i].iniciar ? enabled[i] : activa, global: () => activa, horaMundo: () => Number(actual().hora), cadaTicks: CICLO_TICKS });
  const notices = leyes.marker || leyes.zonas.some(z => z.anomaly) ? anomalyNotices(api, idioma, visual) : null;
  // Only a fresh or restored house profile opts into directional sky fill. Keep the
  // neutral merge base for authored files, director cues and saved states (including zero).
  // A sky map already fills the shade; without one the hemisphere must carry it
  // alone. See tools/banco-perfil-luz.mjs for the fixed-camera comparison.
  const inicio = mundo == null && perfil == null
    ? { ...base, ambiente: 0.62, ambienteSinHdr: 1.18, ambienteRelieve: 0.5 }
    : base;
  const rechazar = (from: number, motivo: string) => { api.emit("rechazado", { motivo }, { to: from }); return false; };
  const tx = (clave: Parameters<typeof textoEntorno>[1], vars?: Record<string, string | number>) => textoEntorno(idioma, clave, vars);
  // N6: whoever directs (api.puede "dirigir", STD-052 manage-rituals) changes it live too: the director's light and fog
  const puede = (from: number) => api.puede(from, "construir") || api.puede(from, "dirigir") || rechazar(from, tx("cerrado"));
  // the orders: the environment is the world's, not an AI's, so an AI changes it only with the owner's yes («construir-ajeno»). People are not limited by this.
  const cambia = (from: number) => puede(from) && (api.who(from)?.id.startsWith("ia-") !== true || api.puede(from, "construir-ajeno") || rechazar(from, tx("ajeno")));
  const actual = (): Plano => (api.state.get(ZONA) as Plano | undefined) ?? base;
  // P1: the camera of the world and the arrival's heading are the world's file's (no panel moves them), like the map cut; so is the ground's shape (a disc)
  const DE_ARCHIVO = ["camaraInicio", "camaraMax", "llegadaGira", "llegadaGiro", "movAndar", "movCorrer", "movFov", "sueloForma", "sueloRadio", "agua", "aguaNivel", "aguaZonas", "caminos", "caminosColor", "reactivo"] as const;
  const delArchivo = (v: Msg): Msg => { const o: Msg = { ...v }; for (const k of DE_ARCHIVO) o[k] = base[k]; return o; };
  const poner = (v: Msg, avisar = true) => {
    const active = activeLaws(leyes, activa, enabled);
    const ok = api.state.set(ZONA, conSol({ ...delArchivo(v), fisica: active.text }));
    if (ok) notices?.(active);
    if (ok && avisar) api.emit("cambiado", { preset: String(v.preset) }, "all");
    return ok;
  };
  if (!api.state.get(ZONA)) poner(inicio, false);
  else if (Number(actual().mapaCorte ?? 0) !== Number(base.mapaCorte ?? 0) || DE_ARCHIVO.some((k) => (actual()[k] ?? porDefecto()[k]) !== base[k])) poner({ ...actual(), mapaCorte: base.mapaCorte }, false); // U14: where the map is cut is the world's file's (no panel sets it): edit the file, restart, it shows

  // Only an actual start captures a baseline. Duplicate signals must not overwrite it.
  let previous: Plano = {};
  let reloj = Number(actual().hora);
  const ajustarPerfil = (iniciar: boolean, boot = false) => {
    if (!boot && activa === iniciar) return;
    const wasActive = activa, v = { ...actual() }, saved: Plano = {};
    for (const k of Object.keys(leyes.ajustes)) {
      if (iniciar) { saved[k] = v[k]; v[k] = leyes.ajustes[k]; }
      else if (!boot) v[k] = previous[k] ?? base[k];
      else if (v.fisica) v[k] = base[k];
    }
    activa = iniciar;
    if (!poner(v, false)) { activa = wasActive; return; }
    previous = saved;
    if (leyes.ajustes.hora !== undefined) reloj = Number(v.hora);
  };
  if (leyes.fisica || actual().fisica) ajustarPerfil(activa, true);
  if (leyes.iniciar || leyes.zonas.some(z => z.iniciar)) api.listen("disparadores", "senal", m => {
    if (!m.persona || !m.disparador) return;
    const id = m.disparador, e = Number(m.quien);
    if (id === leyes.iniciar || id === leyes.restaurar) {
      if (cambia(e)) ajustarPerfil(id === leyes.iniciar);
      return;
    }
    const i = leyes.zonas.findIndex(z => id === z.iniciar || id === z.restaurar);
    if (i < 0 || !cambia(e)) return;
    const next = id === leyes.zonas[i].iniciar;
    if (enabled[i] === next) return;
    enabled[i] = next;
    if (!poner(actual(), false)) enabled[i] = !next;
  });
  const avisar = (e: number) => { api.emit("permiso", { construir: api.puede(e, "construir") }, { to: e }); };
  api.onJoin(avisar);
  api.onIdentify((e) => avisar(e));
  api.listen("roles", "cambio", (m) => { avisar(Number(m.quien)); return true; }); // H3: a role given or taken, /construir

  api.on("preset", (from, m) => {
    if (!cambia(from)) return;
    const nombre = String(m.nombre), p = (presets.presets as Record<string, unknown>)[nombre];
    if (!p) return void rechazar(from, tx("no_hay", { nombre }));
    const r = validarEntorno(p, { ...actual(), ambienteSinHdr: 0, ambienteRelieve: 0 }); // a preset states its own light
    if (!r.ok) return void rechazar(from, tx("preset_error", { nombre, ruta: r.issues[0].path, motivo: r.issues[0].message }));
    poner({ ...r.value, preset: nombre });
  });
  api.on("ajustar", (from, m) => { if (cambia(from)) poner(m); });
  api.on("restaurar", (from) => {
    if (!cambia(from)) return;
    const wasActive = activa, zones = enabled.slice();
    activa = false; enabled.fill(false);
    if (!poner(inicio)) { activa = wasActive; Object.assign(enabled, zones); return; }
    previous = {}; reloj = Number(inicio.hora);
  });
  // N6: a director put a scene (features/director checked who and which): the world's own environment, then the
  // scene's preset, then what the scene changes. Never the ground nor the map cut (the world's). The director announces it.
  api.listen("director", "aplicar", (m) => {
    let v: Plano = { ...base, suelo: actual().suelo, sueloColor: actual().sueloColor, sueloEscala: actual().sueloEscala };
    const nombre = String(m.preset ?? "");
    const p = nombre ? (presets.presets as Record<string, unknown>)[nombre] : undefined;
    if (p) { const r = validarEntorno(p, { ...v, ambienteSinHdr: 0, ambienteRelieve: 0 }); if (r.ok) v = { ...r.value, preset: nombre }; }
    let cambios: unknown = null;
    try { cambios = m.entorno ? JSON.parse(String(m.entorno)) : null; } catch { cambios = null; }
    if (cambios) { const r = validarEntorno(cambios, (cambios as { luz?: { ambiente?: unknown } }).luz?.ambiente === undefined ? v : { ...v, ambienteSinHdr: 0 }); if (!r.ok) { api.log(`[entorno] escena con errores (no se pone): ${r.issues[0].path}: ${r.issues[0].message}`); return true; } v = { ...r.value, preset: "propio" }; }
    poner({ ...v, mapaCorte: base.mapaCorte }, false);
    return true;
  });

  // the day cycle (hora.cicloMinutos > 0): a whole day in that many minutes, the clock moved every 5 s. The exact clock
  // lives here (the wire carries 0.05 h steps); a builder who sets the time by hand moves it.
  api.onTick((t) => {
    if (t % CICLO_TICKS !== 0) return;
    const v = api.state.get(ZONA);
    const ciclo = Number(v?.ciclo ?? 0);
    if (!v || !(ciclo > 0)) return;
    if (Math.abs(Number(v.hora) - Math.round(reloj * 20) / 20) > 0.051) reloj = Number(v.hora);
    reloj = (reloj + (24 * CICLO_TICKS) / TICK_HZ / (ciclo * 60)) % 24;
    const hora = Math.round(reloj * 20) / 20 % 24;
    if (Math.abs(hora - Number(v.hora)) >= 0.05) poner({ ...v, hora }, false);
  });
}, enMundo);

export default crearEntorno();
