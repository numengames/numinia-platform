// ia-confirma (D-186): what an AI asks for and cannot be undone waits for a person's yes, given to the SERVER. The AI's own «a person said yes»
// counts for nothing. The world keeps the request exactly as it came, asks whoever could do it by hand, and runs that same request when one of them
// writes /confirmar <number>. The chat refuses «/» orders from an AI, and this file refuses them again. Which verbs: the ones that declare `confirm`
// (feature/intent-care.ts), so a new one is held here too. The owner may lift it with /ia-sin-confirmar sí (roles-mundo.ts; factory: no).
// Memory only: a restart, the AI leaving or CONFIRMA_MIN minutes drop the request, and nothing is done.
import type { Msg, ServerApi } from "../../feature/src/index.ts";
import { esIA } from "../../feature/src/es-ia.ts";

export const CONFIRMA_MIN = 2;             // how long a request waits for a person
export const NEGADA_PAUSA_MS = 60_000;     // after a no, that AI waits this long before asking for anything irreversible again
const DETALLE_MAX = 32;

/** What each verb loses, as the person reads it; `accion` = who can do it by hand (the same question the piece asks); `campos` = which ones to show. */
type Ficha = { que: string; accion: string; campos?: readonly string[] };
const FICHAS: Readonly<Record<string, Ficha>> = {
  "objetos.reiniciar": { que: "quitar TODOS los objetos construidos, también los de otras personas", accion: "construir-ajeno" },
  "elementos.vaciar": { que: "quitar TODOS los elementos (agua, fuego, humo, polvo)", accion: "construir-ajeno" },
  "entorno.restaurar": { que: "perder los ajustes de cielo, luz y suelo que tiene ahora el mundo", accion: "construir-ajeno" },
  "espacio-base.restaurar": { que: "perder los ajustes del espacio base", accion: "construir" },
  "disparadores.borrarDisparador": { que: "borrar un cable, también del fichero del mundo", accion: "construir", campos: ["disparador"] },
  "misiones.reiniciarClase": { que: "borrar los totales de la clase", accion: "dirigir" },
  "misiones.abandonar": { que: "perder lo que lleva hecho en una aventura", accion: "", campos: ["mision"] },
  "inventario.soltar": { que: "tirar un objeto suyo, que no se recupera", accion: "", campos: ["id"] },
  "espejo.pedir": { que: "cambiar algo fuera del mundo", accion: "dirigir", campos: ["verbo", "objeto"] },
};
/** A verb that declares `confirm` without its line above is held all the same, and shown by its name. */
const fichaDe = (verbo: string): Ficha => (Object.hasOwn(FICHAS, verbo) ? FICHAS[verbo]! : { que: `hacer «${verbo}»`, accion: "" });
const limpio = (s: string): string => [...s.replace(/[\p{C}«»]/gu, " ").trim()].slice(0, DETALLE_MAX).join("");

type Pendiente = { n: number; entidad: number; id: string; verbo: string; huella: string; accion: string; hasta: number; seguir: () => void };
export type OpcionesConfirma = {
  api: Pick<ServerApi, "who" | "players" | "puede" | "retener">;
  /** Says something to one player, in the world's language. */
  avisar: (e: number, texto: string) => void;
  enSuIdioma: (texto: string) => string;
  /** The owner's setting: true = AIs do not need a person's yes. */
  relajado: () => boolean;
  ahora: () => number;
  log: (linea: string) => void;
};

export function crearConfirmaciones(o: OpcionesConfirma) {
  const { api, avisar } = o;
  const pendientes = new Map<number, Pendiente>(); // number shown to people -> request; at most one per AI
  const negadas = new Map<string, number>();       // AI id -> until when it may not ask again (outlives its connection)
  let ultimo = 0;

  const caducar = (): void => {
    const t = o.ahora();
    for (const [n, p] of pendientes) if (t >= p.hasta) pendientes.delete(n);
    for (const [id, hasta] of negadas) if (t >= hasta) negadas.delete(id);
  };
  /** A connected person who could do it by hand. What only touches the AI's own things asks for somebody who builds. */
  const responde = (e: number, accion: string): boolean => { const w = api.who(e); return !!w && !esIA(w.id) && api.puede(e, accion || "construir"); };

  api.retener((from, verbo, msg, seguir, confirm) => {
    const w = api.who(from);
    if (!w || !esIA(w.id) || !confirm || o.relajado()) return null;
    const f = fichaDe(verbo);
    if (f.accion && !api.puede(from, f.accion)) return null; // the piece refuses it itself, with its own reason: nobody is bothered
    caducar();
    const huella = `${verbo} ${JSON.stringify(msg)}`, mia = [...pendientes.values()].find((p) => p.id === w.id);
    if (mia) return o.enSuIdioma(mia.huella === huella ? "Tu petición sigue esperando el sí de una persona. No la repitas." : "Ya tienes otra petición esperando el sí de una persona: espera a que conteste.");
    if (negadas.has(w.id)) return o.enSuIdioma("Una persona te ha dicho que no: espera un minuto antes de pedirlo otra vez.");
    const personas = api.players().filter((e) => responde(e, f.accion));
    if (!personas.length) return o.enSuIdioma("Esto necesita el sí de una persona que pueda hacerlo aquí, y ahora no hay ninguna conectada.");
    const n = ++ultimo, detalle = (f.campos ?? []).map((c) => limpio(String((msg as Msg)[c] ?? ""))).filter(Boolean).join(", ");
    pendientes.set(n, { n, entidad: from, id: w.id, verbo, huella, accion: f.accion, hasta: o.ahora() + CONFIRMA_MIN * 60_000, seguir });
    for (const e of personas) avisar(e, detalle
      ? `Una IA pide ${f.que} («${detalle}»). No se puede deshacer. Escribe /confirmar ${n} o /denegar ${n} (${CONFIRMA_MIN} min). La IA: ${w.nombre}.`
      : `Una IA pide ${f.que}. No se puede deshacer. Escribe /confirmar ${n} o /denegar ${n} (${CONFIRMA_MIN} min). La IA: ${w.nombre}.`);
    o.log(`[roles] ${w.id} pide ${verbo}${detalle ? ` (${detalle})` : ""}: espera el sí de una persona (n.º ${n})`);
    return o.enSuIdioma("Falta el sí de una persona: ya se lo he pedido a quien puede darlo aquí. No lo repitas.");
  });

  const contestar = (from: number, resto: string, si: boolean): void => {
    const w = api.who(from);
    if (!w || esIA(w.id)) { avisar(from, "Solo una persona puede contestar a lo que pide una IA."); return; }
    caducar();
    const n = /^\d{1,9}$/.test(resto) ? Number(resto) : 0;
    if (!n) { avisar(from, "Escribe también el número que dice el aviso, por ejemplo /confirmar 3 o /denegar 3."); return; }
    const p = pendientes.get(n);
    if (!p || api.who(p.entidad)?.id !== p.id) { pendientes.delete(n); avisar(from, "Esa petición ya no está: alguien contestó, caducó o la IA se fue."); return; }
    if (!responde(from, p.accion)) { avisar(from, "No puedes contestar a esa petición: hace falta poder hacerlo tú aquí."); return; }
    pendientes.delete(n);
    o.log(`[roles] ${w.id} ${si ? "confirma" : "deniega"} ${p.verbo} de ${p.id} (n.º ${n})`);
    if (si) {
      avisar(from, "Has dicho que sí: el mundo lo hace ahora, si la IA todavía tiene permiso.");
      avisar(p.entidad, "Una persona ha dicho que sí a tu petición: el mundo la hace ahora.");
      p.seguir(); // the request the server kept, not a new one from the AI
    } else {
      negadas.set(p.id, o.ahora() + NEGADA_PAUSA_MS);
      avisar(from, "Has dicho que no: no se hace.");
      avisar(p.entidad, "Una persona ha dicho que no a tu petición: no se hace.");
    }
  };

  return {
    contestar,
    /** That connection is gone: what it asked for is dropped. */
    fuera(e: number): void { for (const [n, p] of pendientes) if (p.entidad === e) pendientes.delete(n); },
  };
}
