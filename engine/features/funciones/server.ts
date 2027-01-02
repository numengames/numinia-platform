// funciones — server part (f1, R-1). Keeps one switch per piece of the world and tells every page (state «normas», «dardos», «pesca», each
// { activa, fija }); whoever may build flips one with the intent `poner` (the same rule as the espacio base: `api.puede \"construir\"`).
// The file decides (funciones.json, esquema.ts): the server re-reads it, changes ONLY that function's key (every other key kept; no file = it
// creates { schema, <función> }), validates it, writes it atomically and applies it live:
//   · normas — the gate of the conditions of entry (packages/server/src/condiciones-puerta.ts), through the seam `enlace`. Off: whoever was
//     reading gets in. On: only whoever arrives afterwards is asked (nobody already inside is put out). The file beats condiciones.json's
//     `puerta`; MOTOR_CONDICIONES_PUERTA and startServer's `condicionesPuerta` beat the file (then `fija` is true and the switch refuses).
//     The switch exists only if the world has conditions (its own condiciones.json, a community source, or the gate forced from outside).
//   · dardos, pesca — f1 keeps and publishes the state (default on, as today); f2: their own servers read it (`api.estadoDe("funciones")`) and refuse + close what ran, their pages draw nothing.
//   · elegir-avatar (ELE1) — a switch for the page's chooser shown before entering; OFF until the world turns it on (APAGADAS_AL_NACER); needs the `avatar` piece. The server enforces nothing: the choice goes through the usual `avatar.elegir`.
//   · cerradura, teletransporte, frases (SW1) — as dardos and pesca: on by default; their servers read the state and refuse with a line that says how to turn them on.
// A world with no funciones.json behaves exactly as before. No folder to write in: the change lasts until the server restarts.
import { esIA } from "../../packages/feature/src/es-ia.ts";
import { conDeshacer, puedeInterruptor } from "../interruptor.ts";
import { serverPart } from "../../packages/feature/src/index.ts";
import type { CambioFuncion, EnlaceFunciones, EstadoFuncion, ParteConEnlace, PuenteNormas } from "../../packages/feature/src/index.ts";
import { funciones, FUNCIONES, APAGADAS_AL_NACER, DE_DIRECCION } from "./feature.ts";
import type { Funcion } from "./feature.ts";
import { conFuncion, FICHERO, leerFunciones } from "./esquema.ts";
import type { FuncionesMundo } from "./esquema.ts";
import { textoFunciones } from "./textos.ts";
import type { WorldPart } from "../../packages/feature/src/index.ts";

/** How the server touches the world's folder (features/mundo.ts passes them; none = no folder: the switch changes only this run). */
export type OpcionesFunciones = {
  leer?: (fichero: string) => unknown;
  /** `nuevo`: the file did not exist, create it only if it still does not (a broken file that `leer` could not parse is never overwritten). */
  escribir?: (fichero: string, datos: unknown, o?: { nuevo?: boolean }) => void;
};

/** A07-M12: the conditions of entry are what a person accepts, so only a person switches them. An AI hears this, with a request open or not (English: packages/agent/src/recibo.ts). */
export const NORMAS_PERSONAS = textoFunciones("es", "normas_personas");
/** Which value of `poner` is for people only, as the verb declares it (feature.ts). */
const SOLO_PERSONAS = funciones.intents!.poner!.peopleOnly!;
const cortar = (t: string, n = 150) => (new TextEncoder().encode(t).length <= n ? t : `${t.slice(0, n - 1)}…`);

const enMundo: WorldPart = {
  files: ["funciones.json"],
  load: (w) => {
    // a folder to write in lets whoever builds flip the switches; no file and no folder = the house piece
    return w.io.escribir || w.read("funciones.json") !== undefined ? crearFunciones(w.io, w.language) : undefined;
  },
};
/** `idioma`: the world's, for the refusals; omitted = Spanish. */
export function crearFunciones(opts: OpcionesFunciones = {}, idioma?: string): ParteConEnlace {
  const tx = (clave: Parameters<typeof textoFunciones>[1], vars?: Record<string, string | number>) => textoFunciones(idioma, clave, vars);
  // what the file says now (a missing or wrong file says nothing; a wrong one is logged once the piece starts)
  const crudo0 = opts.leer?.(FICHERO), leido = crudo0 === undefined ? null : leerFunciones(crudo0);
  const escrito: FuncionesMundo = leido?.ok ? { ...leido.value } : {};
  let seam: { normas: PuenteNormas | null; presentes: readonly string[] } | null = null;
  // e1: what the piece can do once it has started (it needs the plug's `api`); the HTTP door reaches it through the seam
  let control: { estado(): EstadoFuncion[]; cambiar(f: string, activa: boolean, quien: string, via: string): CambioFuncion } | null = null;
  const enlace: EnlaceFunciones = {
    normasEscritas: () => escrito.normas, conectar: (s) => { seam = s; },
    estado: () => control?.estado() ?? null,
    cambiar: (f, activa, quien) => control?.cambiar(f, activa, quien, "el panel") ?? { ok: false, motivo: "arrancando", texto: tx("arrancando") },
  };

  const part = serverPart(funciones, (api) => {
    if (leido && !leido.ok) api.log(`${FICHERO} no se usa (todo como siempre): ${leido.issues.map((i) => `${i.path}: ${i.message}`).join("; ")}`);
    const rechazar = (e: number, motivo: string) => { api.emit("rechazado", { motivo: cortar(motivo) }, { to: e }); return false; };
    const valor = (f: Funcion): { activa: boolean; fija: boolean } | null => {
      if (!seam) return null;
      if (f === "normas") return seam.normas ? { activa: seam.normas.activa(), fija: seam.normas.fija } : null;
      return seam.presentes.includes(f === "elegir-avatar" ? "avatar" : f) ? { activa: escrito[f] ?? !APAGADAS_AL_NACER.includes(f), fija: false } : null; // every piece but normas: loaded by default (ELE1: APAGADAS_AL_NACER start off)
    };
    const publicar = (f: Funcion) => { const v = valor(f); if (v) api.state.set(f, v); else api.state.delete(f); };
    for (const f of FUNCIONES) publicar(f);
    if (seam) api.log(`funciones: ${FUNCIONES.filter((f) => valor(f)).map((f) => `${f} ${valor(f)!.activa ? "sí" : "no"}${valor(f)!.fija ? " (fija)" : ""}`).join(", ") || "ninguna con interruptor"}`);

    /** The ONE way a switch changes: the intent `poner` (from inside the world) and the HTTP door (/funciones, from numinia.com's panel) both come here. */
    const cambiar = (f0: string, activa: boolean, quien: string, via: string): CambioFuncion => {
      const no = (motivo: Extract<CambioFuncion, { ok: false }>["motivo"], texto: string): CambioFuncion => ({ ok: false, motivo, texto });
      if (!(FUNCIONES as readonly string[]).includes(f0)) return no("desconocida", tx("desconocida", { nombre: cortar(f0, 40), hay: FUNCIONES.join(", ") }));
      const f = f0 as Funcion, ahora = valor(f);
      if (!ahora) return no("ausente", f === "normas" ? tx("sin_normas") : tx("ausente", { que: tx(`nombre_${f === "elegir-avatar" ? "elegir_avatar" : f}`) }));
      if (ahora.fija) return no("fija", tx("fija"));
      if (opts.leer) {
        const crudo = opts.leer(FICHERO), nuevo = conFuncion(crudo, f, activa);
        if (!nuevo) return no("fichero", tx("no_objeto", { fichero: FICHERO }));
        const r = leerFunciones(nuevo);
        if (!r.ok) return no("fichero", tx("con_errores", { fichero: FICHERO, path: r.issues[0].path }));
        if (opts.escribir) {
          try { opts.escribir(FICHERO, nuevo, { nuevo: crudo === undefined }); }
          catch (err) { api.log(`no pude escribir ${FICHERO}: ${(err as Error).message}`); return no("servidor", tx("no_guardado", { fichero: FICHERO, codigo: (err as NodeJS.ErrnoException).code ?? "error" })); }
        } else api.log("sin carpeta del mundo donde escribir: el cambio vale hasta que el servidor se reinicie");
      } else api.log("sin carpeta del mundo donde escribir: el cambio vale hasta que el servidor se reinicie");
      escrito[f] = activa;
      if (f === "normas") seam!.normas!.poner(activa); // the gate itself; the instance lets the readers in (off) or leaves everyone inside alone (on)
      publicar(f);
      api.emit("cambiada", { funcion: f, estado: activa ? "encendida" : "apagada" }, "all");
      api.log(`${quien} ${activa ? "enciende" : "apaga"} ${f} desde ${via}`);
      return { ok: true, estado: { id: f, ...valor(f)! } };
    };
    control = {
      cambiar,
      estado: () => FUNCIONES.flatMap((f) => { const v = valor(f); return v ? [{ id: f, ...v }] : []; }),
    };

    api.on("poner", conDeshacer(api, (m) => `función ${String(m.funcion)}`, (m) => valor(m.funcion as Funcion)?.activa, (e, m) => {
      if (m[SOLO_PERSONAS.field] === SOLO_PERSONAS.value && esIA(api.who(e)?.id)) return rechazar(e, tx("normas_personas")); // undo and redo come through here too
      if (DE_DIRECCION.includes(m.funcion as Funcion)) { if (!puedeInterruptor(api, e)) return rechazar(e, tx("no_puede")); }
      else if (!api.puede(e, "construir")) return rechazar(e, tx("no_construir"));
      const r = cambiar(m.funcion as string, m.activa === true, `la entidad ${e}`, "el mundo");
      return r.ok ? true : rechazar(e, r.texto);
    }));
  }, enMundo);
  return Object.assign(part, { enlace });
}

export default crearFunciones();
