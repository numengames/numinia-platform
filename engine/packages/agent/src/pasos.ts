// pasos: an inhabitant may take several steps inside one request: look, act, see what the world confirmed, go on.
// Here: the caps, the wait for the world after a walk or a use, and the words. The loop itself is in mente.ts (`seguir`).
// Born at ONE step (PASOS = 1): with it nothing of this runs. Every step is one model call and counts in every daily cap.
import type { Cuerpo } from "./index.ts";
import { limpia } from "./index.ts";
import type { Msg } from "../../feature/src/index.ts";
import { estadoDe, juntar, razon, respuestaRecibo, sinFalsas } from "./recibo.ts";
import type { Apunte, Idioma } from "./recibo.ts";
import type { Resultado } from "./obra.ts";

export const PASOS = 1;               // steps (model calls) per request; CEREBRO_PASOS raises it
export const PASOS_MAX = 8;           // …up to this, whatever the variable says
export const GASTO_ENCARGO = 40_000;  // tokens (input + cache + output) per request; CEREBRO_ENCARGO_TOKENS
const ANDAR_TICKS = 400;       // 20 s: the longest walk one step waits for
const ATASCO_TICKS = 40;       // 2 s without getting closer: it is stuck
export const USAR_TICKS = 40;         // 2 s for the world to answer a use
/** What deserves another look. A gesture or a «stay here» does not: it would only cost a call. */
export const SE_COMPRUEBA: ReadonlySet<string> = new Set(["ir_a", "usar", "ordenar", "colocar", "mover", "borrar", "deshacer"]);

const entero = (v: unknown, def: number, max: number) => { const n = Number(v); return v !== undefined && v !== "" && Number.isInteger(n) && n >= 1 ? Math.min(n, max) : def; };
export const leerPasos = (v: unknown): number => entero(v, PASOS, PASOS_MAX);
export const leerGasto = (v: unknown): number => entero(v, GASTO_ENCARGO, 1_000_000);

/** What the body did, for the receipt: a walk, a use or its own Bag put in order. */
type DelCuerpo = { tipo: "ir" | "usar" | "ordenar"; nombre: string };
export type Hecho = Resultado & { apunte?: Apunte; cuerpo?: DelCuerpo; visto?: string };
/** Why a request stopped before the brain said it was done. */
export type Paro = "" | "pasos" | "gasto" | "dia" | "tope" | "cerebro" | { permiso: string };

/** Wait, tick by tick, until `listo` or `ticks` pass or the request is cancelled. The clock is only for a body that lost its world (no ticks). */
export function esperarTicks(c: Cuerpo, listo: () => boolean, ticks: number, signal?: AbortSignal): Promise<void> {
  return new Promise((ok) => {
    if (signal?.aborted || listo()) return ok();
    const hasta = c.tick + ticks;
    const fin = () => { quitar(); clearTimeout(reloj); signal?.removeEventListener("abort", fin); ok(); };
    const quitar = c.alPaso(() => { if (c.tick >= hasta || listo()) fin(); });
    const reloj = setTimeout(fin, ticks * 50 + 2000);
    signal?.addEventListener("abort", fin, { once: true });
  });
}

/** After `irA`: did the body get there? A walk that is stuck, late or cancelled stops where it is. */
export async function llegar(c: Cuerpo, signal?: AbortSignal): Promise<{ ok: boolean; motivo?: string }> {
  const meta = c.meta;
  if (meta?.tipo !== "ir") return { ok: false, motivo: "no eché a andar" };
  const falta = () => { const p = c.posicion(); return Math.hypot(p.x - meta.x, p.z - meta.z); };
  let mejor = falta(), desde = c.tick;
  await esperarTicks(c, () => {
    const d = falta();
    if (d < mejor - 0.05) { mejor = d; desde = c.tick; }
    return c.meta !== meta || c.tick - desde >= ATASCO_TICKS;
  }, ANDAR_TICKS, signal);
  if (c.cumplido === meta) return { ok: true };
  if (c.meta === meta) { c.parar(); return { ok: false, motivo: signal?.aborted ? "encargo cancelado" : `me quedé a ${falta().toFixed(1)} m` }; }
  return { ok: false, motivo: "me dieron otra orden por el camino" };
}

type Escucha = (feature: string, event: string, m: Msg) => void;
/** After `use`: what the world said about it. Confirmed = an event of that feature that names this body and this thing, or the
 * thing's `ocupante` is now this body (a seat). Its row changing is not enough: another person may have touched it. */
export function esperarUso(c: Cuerpo, feature: string, key: string, escuchar: (f: Escucha | null) => void, signal?: AbortSignal): { enviar(): { ok: boolean; why?: string }; fin(): Promise<Hecho> } {
  let r: { ok: boolean; motivo?: string; visto?: string } | null = null;
  const ocupa = () => c.s.features.stateOf(feature).get(key)?.ocupante === c.entidad;
  const antes = ocupa(), accion = `usar ${limpia(`${feature}/${key}`, 40)}`;
  return {
    enviar() {
      escuchar((f, e, m) => {
        if (f !== feature || r) return;
        if (e === "rechazado") r = { ok: false, motivo: String(m.motivo ?? "") || "el mundo no lo dejó" };
        else if (m.quien === c.entidad && Object.values(m).includes(key)) r = { ok: true, visto: String(m.texto ?? "") };
      });
      const env = c.s.features.use(feature, key);
      return env.ok ? { ok: true } : { ok: false, why: env.why };
    },
    async fin() {
      await esperarTicks(c, () => !!r || (!antes && ocupa()), USAR_TICKS, signal);
      escuchar(null);
      if (r) return { accion, ...(r as { ok: boolean; motivo?: string; visto?: string }) };
      return !antes && ocupa() ? { accion, ok: true } : { accion, ok: false, motivo: "el mundo no contestó", sinConfirmar: true };
    },
  };
}

/** What the brain reads before its next step (inside <material>: names and reasons are people's words). */
export function lineasPasos(hechos: readonly Hecho[], paso: number, pasos: number, obra: readonly string[]): string[] {
  return [`Lo que llevas de ESTE encargo (vas por el paso ${paso} de ${pasos}; es lo que confirmó el mundo):`,
    ...hechos.filter((h) => !h.apunte).map((h) => `- ${limpia(h.accion, 60)} · ${h.ok ? `hecho${h.visto ? `: «${limpia(h.visto, 120)}»` : ""}` : h.sinConfirmar ? "SIN CONFIRMAR: el mundo no ha contestado" : `SIN HACER: ${limpia(h.motivo ?? "", 160)}`}`),
    ...obra];
}

const bytes = (t: string) => new TextEncoder().encode(t).length;
const corto = (t: string, max: number) => (t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t);

function fraseParo(p: Paro, pasos: number, l: Idioma): string {
  if (!p) return "";
  const es = l === "es";
  const por = typeof p === "object" ? corto(razon(p.permiso, l), 60)
    : p === "pasos" ? (es ? `he usado mis ${pasos} pasos` : `I used my ${pasos} steps`)
    : p === "gasto" ? (es ? "llegué al tope de gasto de este encargo" : "I reached this request's spending cap")
    : p === "dia" ? (es ? "llegué a mi tope de hoy" : "I reached my cap for today")
    : p === "tope" ? (es ? "llegué a mi tope de consultas" : "I reached my cap of calls")
    : es ? "no pude pensar el paso siguiente" : "I could not think the next step";
  return `${es ? "Paro aquí" : "I stop here"}: ${por}.`;
}

/** The body's things, the last of each; a failure that a later step put right is left out. */
function delCuerpo(hechos: readonly Hecho[]): Hecho[] {
  const ultimos = new Map<string, Hecho>();
  for (const h of hechos) if (h.cuerpo) { const k = `${h.cuerpo.tipo} ${h.accion}`; if (h.ok || !ultimos.get(k)?.ok) ultimos.set(k, h); }
  return [...ultimos.values()];
}

// The body's own reasons, in English. Kept apart from the receipt's list: that one also speaks for one-step requests.
const AL_INGLES: readonly (readonly [RegExp, string])[] = [[/^me quedé a ([\d.]+) m/, "I stopped $1 m short"], [/^me dieron otra orden/, "I was given another order on the way"], [/^no eché a andar/, "I did not set off"], [/^no la tengo al alcance/, "it is out of my reach"]];
const porque = (m: string, l: Idioma): string => {
  const h = l === "en" ? AL_INGLES.find(([r]) => r.test(m)) : undefined;
  return h ? h[1].replace("$1", h[0].exec(m)?.[1] ?? "") : razon(m, l);
};

const DICHO = { es: { ir: ["Fui hasta", "llegar"], usar: ["Usé", "usar"], ordenar: ["Ordené", "ordenar"] }, en: { ir: ["I went", "get"], usar: ["I used", "use"], ordenar: ["I sorted", "sort"] } } as const;
/** One sentence each. */
function fraseCuerpo(hechos: readonly Hecho[], l: Idioma, max: number): string {
  const es = l === "es";
  const v = delCuerpo(hechos), partes = v.map((h) => {
    const [hice, hacer] = DICHO[l][h.cuerpo!.tipo], n = h.cuerpo!.tipo === "ir" ? (es ? "allí" : "there") : `«${limpia(h.cuerpo!.nombre, 40)}»`;
    if (h.ok) return `${hice} ${n}.`;
    if (h.sinConfirmar) return es ? `No sé si llegué a ${hacer} ${n}: el mundo no ha contestado.` : `I don't know if I managed to ${hacer} ${n}: the world has not answered.`;
    return `${es ? "No pude" : "I couldn't"} ${hacer} ${n}: ${corto(porque(h.motivo ?? "", l), 60)}.`;
  });
  if (bytes(partes.join(" ")) <= max) return partes.join(" ");
  const n = (f: (h: Hecho) => boolean) => v.filter(f).length, si = n((h) => h.ok), duda = n((h) => !h.ok && !!h.sinConfirmar), no = v.length - si - duda;
  return `${[no && `${no} ${es ? "sin hacer" : "not done"}`, duda && `${duda} ${es ? "sin confirmar" : "unconfirmed"}`, si && `${si} ${es ? "confirmado" : "confirmed"}${es && si > 1 ? "s" : ""}`].filter(Boolean).join(", ")}.`;
}

/** The last words of a request of several steps: the brain's (only if it saw the results and nothing is left undone: next to a failure the receipt speaks alone), then what the world confirmed in ALL of them. */
export function respuestaPasos(voz: string, hechos: readonly Hecho[], paro: Paro, pasos: number, l: Idioma, max: number): string {
  const permiso = typeof paro === "object" ? paro.permiso : null;
  const apuntes = hechos.flatMap((h) => (h.apunte && !(permiso !== null && !h.apunte.enviado && h.motivo === permiso) ? [h.apunte] : []));
  const otros = hechos.filter((h) => !h.ok && !h.apunte && !h.cuerpo);
  const fin = fraseParo(paro, pasos, l);
  const cuerpo = fraseCuerpo(hechos, l, apuntes.length || otros.length ? 70 : max - bytes(fin) - 1);
  const resto = [cuerpo, fin].filter(Boolean).join(" ");
  const obra = apuntes.length || otros.length ? respuestaRecibo(apuntes, l, otros, false, max - bytes(resto) - 1) : "";
  const falta = otros.length > 0 || apuntes.some((a) => estadoDe(a).estado !== "hecho") || delCuerpo(hechos).some((h) => !h.ok);
  return juntar(falta ? "" : sinFalsas(voz, apuntes), [obra, resto].filter(Boolean).join(" "), max);
}
