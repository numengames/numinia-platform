// disparadores — named signals: what fires the «senal» triggers (another piece's event, or an app's script) and
// the door through which a script asks the cable for something.
import { motivoVerbo, SALTOS_APP_MAX, senalDeApp, VERBOS_APP } from "../../packages/feature/src/index.ts";
import type { EnlaceApps, ServerApi } from "../../packages/feature/src/index.ts";
import type { Accion } from "./feature.ts";
import { leerReceptor } from "./esquema.ts";
import type { Disparador, Receptor } from "./esquema.ts";
import { cortar } from "../valores.ts";

/** Deepest chain of signals firing signals (B02 loop guard). */
export const SENAL_PROFUNDIDAD = 4;
/** A feature's server-only event that fires named signals: `feature.evento` carries the signal's name in `campo`. */
export type FuenteSenal = { feature: string; evento: string; campo: string };
/** A10-M1: what a script may do is part of this catalogue; a name that is not in it does not compile. */
const VERBOS_DE_APP: readonly Accion[] = VERBOS_APP;

/** What signals take from the running cable (server.ts). `salto` is written here and read when a trigger fires. */
export type ContextoSenales = {
  api: ServerApi; lang: string; fuentes: readonly FuenteSenal[];
  porSenal: Map<string, Disparador[]>;
  disparar: (d: Disparador, quien: number | null) => boolean;
  hacer: (id: string, r: Receptor, q: number) => number;
  /** while a script's request runs: how long its chain is, and that it was a script */
  salto: { largo: number; deApp: boolean };
};

/** Listen to every source. Returns who to tell a script a firing was for, and the bridge its requests go through. */
export const montarSenales = ({ api, lang, fuentes, porSenal, disparar, hacer, salto: enCurso }: ContextoSenales) => {
  // D-041 h5: «senal» triggers fire not from a place or a press but from another piece's own event — a lock that
  // opens (cerradura.abierta.evento), a movedor that arrives (movedores.llegada.evento) — matched by name, not by
  // id: several locks or movedores may share the same senal, and one senal may wire several triggers. Nobody
  // pressed it, so there is no one to tell «todavía no» or «ya se usó»; the log carries that instead.
  // B02: a signal can start a chain (quest step → signal → `da_paso` → quest step → signal …). One signal at a time is
  // allowed to nest at most SENAL_PROFUNDIDAD deep; deeper is dropped and the log says so (a cable that loops must not hang the server).
  let hondo = 0;
  const dispararSenal = (nombre: string, quien: number | null = null) => {
    const ds = porSenal.get(nombre);
    if (!ds?.length) return;
    if (hondo >= SENAL_PROFUNDIDAD) { api.log(`[disparadores] señal «${nombre}» descartada: ya van ${hondo} señales encadenadas (¿un bucle aventura → señal → da_paso → aventura?)`); return; }
    hondo++;
    try { for (const d of ds) disparar(d, quien); } finally { hondo--; }
  };
  /** Listen to ANOTHER feature's server-only event and fire the «senal» triggers named by one of its fields. One line in
   * FUENTES_SENAL = one more feature that can drive the cable. `quien` (the entity the event names) is handed on so receivers can act on that person. */
  const oirSenal = (f: FuenteSenal) => api.listen(f.feature, f.evento, (m) => {
    const nombre = String(m[f.campo] ?? "");
    if (!nombre) return false;
    const q = Number(m.quien);
    dispararSenal(nombre, Number.isInteger(q) && q > 0 ? q : null);
    return true;
  });
  for (const f of fuentes) oirSenal(f);

  // A10-M1: an app's script on the cable. It hears a firing (see `disparar` in server.ts) and asks for two things only: its own signal, always named
  // «<app>.<evento>», and a reviewed receiver that acts on the world, read by the same reader as disparadores.json. Nothing here names a person:
  // the receiver goes out with quien = 0. A script that answers itself is cut by the length of the chain, which travels with each call.
  const alias = new Map<number, string>(); let aliasN = 0;
  const quienParaApp = (e: number | null): { quien: string; alias: string } => {
    if (e === null) return { quien: "", alias: "" };
    let a = alias.get(e); if (!a) alias.set(e, a = `p${++aliasN}`);
    return { quien: cortar(api.who(e)?.nombre ?? "", 40), alias: a };
  };
  api.onLeave((e) => { alias.delete(e); });
  const conSalto = (salto: number, fn: () => string | null): string | null => {
    if (salto >= SALTOS_APP_MAX) return `el script se responde a sí mismo: van ${salto} pasos encadenados y el tope es ${SALTOS_APP_MAX}; quita el cable que lo vuelve a llamar o deja de emitir en ese manejador`;
    const antes = enCurso.largo, antesApp = enCurso.deApp; enCurso.largo = salto; enCurso.deApp = true;
    try { return fn(); } finally { enCurso.largo = antes; enCurso.deApp = antesApp; }
  };
  const puente: Pick<EnlaceApps, "senal" | "hacer"> = {
    senal: (app, evento, salto) => conSalto(salto, () => { dispararSenal(senalDeApp(app, evento)); return null; }),
    hacer: (verbo, datos, salto) => conSalto(salto, () => {
      if (!(VERBOS_DE_APP as readonly string[]).includes(verbo)) return motivoVerbo(verbo);
      const r = leerReceptor({ ...(typeof datos === "object" && datos !== null ? datos : {}), accion: verbo }, lang);
      if (typeof r === "string") return `«${verbo}»: ${r}`;
      if (r.espera) return `«${verbo}»: «espera» solo vale en disparadores.json; quítala`;
      return hacer("", r, 0) ? null : `«${verbo}»: nadie lo hizo en este mundo (¿existe ese objeto o movedor?, ¿está puesta la pieza que lo hace?)`;
    }),
  };
  return { quienParaApp, puente };
};
