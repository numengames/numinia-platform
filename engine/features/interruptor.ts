// interruptor — what every piece that can be turned on and off from inside the world shares (2026-10-21: every piece
// is a SWITCH, not only a file). The pattern is features/naturaleza and features/espaciobase: the page only ASKS (intent
// `encender { activa }`), the SERVER decides who may and writes the world's file (the world's folder, atomically), and every
// page then follows the state the server publishes. Here the part that is the same for every piece: WHO may flip it, how a
// page learns whether it may (event `permiso`, only to that person) and how the file is changed.
//   Who: whoever may DIRECT here (`api.puede "dirigir"` = STD-052 manage-rituals: by a role, by /dueño or by holding the
//   Director's staff) or rules the world (`api.puede "mandar"` = administrator; owners hold every permission). Nobody
//   else: their row is not shown and the server refuses the order. No role of its own (roles are numinia.com's).
import { serverPart } from "../packages/feature/src/index.ts";
import type { Msg, Paso, ServerApi, ServerPart } from "../packages/feature/src/index.ts";
import { encendida } from "./encendida.ts";

export const NO_PUEDE = "Encender o apagar una pieza del mundo es cosa de quien dirige aquí (permiso «Gestionar rituales», o el báculo del Director) o de quien manda en el mundo.";
/** The same refusal in the world's language: Spanish for «es», English for any other. */
export const textoNoPuede = (idioma: string): string => (idioma === "es" ? NO_PUEDE : "Switching a piece of the world on or off is up to whoever directs here (the «manage rituals» permission) or rules the world.");
/** May this person flip a piece of the world on or off? The server asks it on every `encender`. */
export const puedeInterruptor = (api: ServerApi, e: number): boolean => api.puede(e, "dirigir") || api.puede(e, "mandar");

// ---- B5-08: a verb of a piece that is off says how to turn it on ----------------------------------------------------
/** What a person reads when they use a verb of a piece that is off: the WORLD's language (omitted = Spanish, unknown = English). */
const APAGADAS = {
  asiento: { es: "Los asientos están apagados en este mundo (quien dirige los enciende en Funcionalidades).", en: "Seats are switched off in this world (whoever directs switches them on in Features)." },
  aspecto: { es: "El cambio de aspecto está apagado en este mundo (quien dirige lo enciende en Funcionalidades).", en: "Changing looks is switched off in this world (whoever directs switches it on in Features)." },
  baculo: { es: "Los báculos están apagados en este mundo (quien dirige los enciende en Funcionalidades).", en: "The staffs are switched off in this world (whoever directs switches them on in Features)." },
  jetpack: { es: "Las mochilas están apagadas en este mundo (quien dirige las enciende en Funcionalidades).", en: "Jetpacks are switched off in this world (whoever directs switches them on in Features)." },
  trepar: { es: "El trepar está apagado en este mundo (quien dirige lo enciende en Funcionalidades).", en: "Climbing is switched off in this world (whoever directs switches it on in Features)." },
} as const;
export const textoApagada = (idioma: string | undefined, pieza: keyof typeof APAGADAS): string => APAGADAS[pieza][idioma === undefined || idioma === "es" ? "es" : "en"];
/** `api.on` for a piece's VERBS: while it is off the verb does nothing and `decirApagada` answers. Ticks and loops keep their own silent check. */
export const verbosDe = (api: ServerApi, encendida: () => boolean, decirApagada: (e: number) => unknown) => (intent: string, fn: (e: number, m: Msg) => unknown): void => {
  api.on(intent, (e, m) => { if (!encendida()) decirApagada(e); else fn(e, m); });
};

/** How the server touches the world's folder (features/mundo.ts passes them; none = no folder: the switch only lasts this run). */
export type EntornoMundo = {
  leer?: (fichero: string) => unknown;
  /** `nuevo`: the file did not exist, create it only if it still does not (a broken file `leer` could not parse is never overwritten). */
  escribir?: (fichero: string, datos: unknown, o?: { nuevo?: boolean }) => void;
};

/** Change ONLY these keys of the world's file (every other key kept verbatim; no file = it creates `{ schema, …cambios }`). Pure. null = not an object. */
export function conCambios(crudo: unknown, esquema: string, cambios: Record<string, unknown>): Record<string, unknown> | null {
  if (crudo === undefined) return { schema: esquema, ...cambios };
  if (typeof crudo !== "object" || crudo === null || Array.isArray(crudo)) return null;
  return { ...(crudo as Record<string, unknown>), ...cambios };
}
/** Write the change to the world's file. "" = written; "sin carpeta" = this world has no folder to write (the change lasts until restart); else why not. */
export function guardarEnMundo(io: EntornoMundo | undefined, fichero: string, esquema: string, cambios: Record<string, unknown>, log: (l: string) => void): string {
  if (!io?.escribir) return "sin carpeta";
  const crudo = io.leer ? io.leer(fichero) : undefined, nuevo = conCambios(crudo, esquema, cambios);
  if (!nuevo) return `${fichero} no es un objeto JSON: arréglalo a mano antes de usar el interruptor.`;
  try { io.escribir(fichero, nuevo, { nuevo: crudo === undefined }); return ""; }
  catch (err) { log(`no pude escribir ${fichero}: ${(err as Error).message}`); return `No he podido guardar ${fichero} (${(err as NodeJS.ErrnoException).code ?? "error"}; más en el registro del servidor): no cambia.`; }
}
/** Tell a person whether they may flip the pieces (event `permiso`, only to them). Each piece's feature declares the event. */
export const decirPermiso = (api: ServerApi, e: number): void => { api.emit("permiso", { encender: puedeInterruptor(api, e) } as Msg, { to: e }); };
/** The three moments a person's permission is told: entering, showing who they are, and their roles (or a loan) changing. */
export function vigilarPermiso(api: ServerApi): void {
  api.onJoin((e) => decirPermiso(api, e));
  api.onIdentify((e) => decirPermiso(api, e));
  api.listen("roles", "cambio", (m) => { decirPermiso(api, Number(m.quien)); return true; });
}

// ---- A07-M11: undoing a switch --------------------------------------------------------------------------------------
/** Which change each switch carries now (absent = as the server started): tells «somebody changed it since» even when the value is the same again. */
const marcas = new WeakMap<ServerApi, Map<string, object | undefined>>();

/** Wrap a piece's switch handler so that what it changes can be undone. `leer` = the value now; `cambiar` = the piece's own handler, which
 * checks the permission again and says why not; `decir` = how to tell the person. A refused or idle order leaves no trace. */
export function conDeshacer(api: ServerApi, clave: string | ((m: Msg) => string), leer: (m: Msg) => boolean | undefined, cambiar: (e: number, m: Msg) => unknown, decir?: (e: number, motivo: string) => void) {
  const mapa = marcas.get(api) ?? new Map<string, object | undefined>();
  marcas.set(api, mapa);
  return (e: number, m: Msg): void => {
    const k = typeof clave === "function" ? clave(m) : clave, antes = leer(m);
    cambiar(e, m);
    const despues = leer(m);
    if (antes === undefined || despues === antes) return;
    const previa = mapa.get(k), mia = {};
    mapa.set(k, mia);
    const paso: Paso = {
      puede: (quien) => puedeInterruptor(api, quien),
      volver: (quien, rehacer) => {
        const esperado = rehacer ? antes : despues, destino = !esperado;
        if (mapa.get(k) !== (rehacer ? previa : mia) || leer(m) !== esperado) {
          const motivo = `No lo ${rehacer ? "rehago" : "deshago"}: otra persona cambió después «${k}» y no piso su cambio.`;
          paso.porQue = motivo.slice(0, 140);
          if (decir) decir(quien, motivo); else api.emit("rechazado", { motivo: motivo.slice(0, 140) }, { to: quien });
          return "caducado";
        }
        cambiar(quien, { ...m, activa: destino });
        if (leer(m) !== destino) { if (!puedeInterruptor(api, quien)) paso.porQue = NO_PUEDE.slice(0, 140); return "no"; }
        mapa.set(k, rehacer ? mia : previa);
        return "hecho";
      },
    };
    api.apuntarPaso(e, paso);
  };
}

/** Is this piece turned off on the world's list of functions? The one way a server part reads its switch. */
export const apagadaEn = (api: ServerApi, id: string): boolean => !encendida(api.estadoDe("funciones").get(id));

// ---- A07-M7: a piece with no switch of its own ----------------------------------------------------------------------
/** Put a whole piece behind the world's switch of its id (`funciones`, on unless turned off; kept in funciones.json). Off:
 * its things leave the shared state (kept aside, they come back; a persisted state stays, so nothing saved is lost), its verbs are refused, and it hears, ticks and says nothing. */
export function conmutable(part: ServerPart): ServerPart {
  const id = part.feature.id;
  return serverPart(part.feature, (api) => {
    const cosas = new Map<string, { v: Msg; o?: { at?: { x: number; z: number } } }>();
    let puesta = true;
    const mirar = (): boolean => {
      const ahora = !apagadaEn(api, id);
      if (ahora !== puesta) {
        puesta = ahora;
        if (!part.feature.state?.persist) for (const [k, c] of cosas) if (ahora) api.state.set(k, c.v, c.o); else api.state.delete(k);
      }
      return puesta;
    };
    part.setup({
      ...api,
      state: {
        get: (k) => cosas.get(k)?.v ?? api.state.get(k),
        set: (k, v, o) => { if (puesta && !api.state.set(k, v, o)) return false; cosas.set(k, { v, o }); return true; },
        delete: (k) => { cosas.delete(k); api.state.delete(k); },
        keys: () => [...new Set([...cosas.keys(), ...api.state.keys()])],
      },
      emit: (ev, msg, scope) => (puesta ? api.emit(ev, msg, scope) : 0),
      on: (intent, fn) => api.on(intent, (e, m) => { if (mirar()) fn(e, m); else api.emit("rechazado", { motivo: "Esto está apagado en este mundo (quien dirige lo enciende en Funcionalidades)." }, { to: e }); }),
      listen: (f, ev, fn) => api.listen(f, ev, (m) => (mirar() ? fn(m) : false)),
      onTick: (fn) => api.onTick((t) => { if (mirar()) fn(t); }),
    });
    mirar();
    api.onTick(() => { mirar(); }); // a piece with no tick of its own follows the switch too
  }, part.world);
}
