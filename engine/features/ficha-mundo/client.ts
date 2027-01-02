// ficha-mundo — client part (H7): the world's settings as the server last said them, who may change them, and a way to ask. The page
// (apps/plaza/main.ts) listens with `alCambiar` to put the title in the tab; the panel (apps/plaza/ficha-mundo.ts) draws the form. It only asks:
// the server checks who, writes aventura/ficha.json and every page — this one too — applies the new state through the same `onChange`.
import { clientPart } from "../../packages/feature/src/index.ts";
import { compartirDe } from "../../packages/feature/src/index.ts";
import type { ClientApi, Compartir } from "../../packages/feature/src/index.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import { AJUSTES, fichaMundo } from "./feature.ts";
import type { outcomes } from "./feature.ts";

export type LiveNotice = { screen: string; applicant: number; ticket: number; outcome: typeof outcomes[number] };

/** EFX1 `viaje`: the loading screen's journey as the page plays it; `propio` false = the world sets none and plays the house's jump. */
export type Ajustes = { nombre: string; portada: string; avatar: string; aforo: number; capacidad: number; guardado: boolean; viaje: string; compartir: Compartir };
/** `viaje` present = the form carries the journey, written «estilo,#c1,#c2,frase» ("" = the house's); absent = leave it as the file has it. */
type Entrada = { nombre: string; portada: string; avatar: string; aforo: number; viaje?: string; compartir?: string };

/** One per page (tests make one per client). */
export function crearCliente() {
  let api: ClientApi | null = null;
  const oyentes: ((a: Ajustes) => void)[] = [];
  const permisos: (() => void)[] = [];
  /** `compartir`: may this person show things on the screens? null = the server has not said. */
  const estado = { puede: false, compartir: null as boolean | null, ultimoRechazo: "", cambios: 0, ultimoAviso: "" };
  const leer = (): Ajustes | null => {
    const v = api?.state.get(AJUSTES);
    return v ? { nombre: String(v.nombre ?? ""), portada: String(v.portada ?? ""), avatar: String(v.avatar ?? ""), aforo: Number(v.aforo ?? 0), capacidad: Number(v.capacidad ?? 1000), guardado: v.guardado !== false, viaje: String(v.viaje ?? ""), compartir: compartirDe(v.compartir) } : null;
  };
  const inbox = new Map<number, LiveNotice>();
  const listeners = new Set<() => void>();
  const changed = () => { for (const fn of listeners) fn(); };
  const live = {
    inbox, mine: null as LiveNotice | null,
    allowed: (key?: string | null): boolean => !!key && live.mine?.screen === key && live.mine.outcome === "allowed",
    request: (screen: string, cancel = false) => api?.send("requestLive", { screen, cancel }),
    decide: (ticket: number, action: "allow" | "deny" | "revoke") => api?.send("decideLive", { ticket, action }),
    subscribe(fn: () => void) { listeners.add(fn); return () => listeners.delete(fn); },
    clear() { inbox.clear(); live.mine = null; changed(); },
  };
  const ajustes = {
    live,
    estado,
    /** The world's settings as the server last said (null = a server without the piece). */
    actual: leer,
    /** Ask the server to set them all (the message carries the whole form). */
    guardar: (c: Entrada) => api?.send("ajustar", { nombre: c.nombre, portada: c.portada, avatar: c.avatar, aforo: c.aforo, viaje: c.viaje ?? "-", compartir: c.compartir ?? "" }) ?? { ok: false as const, why: tx("the page has not started yet", "la página aún no ha arrancado") },
    /** Change only who may share on the screens (whoever rules the world). */
    compartir: (quien: Compartir) => api?.send("compartir", { quien }) ?? { ok: false as const, why: tx("the page has not started yet", "la página aún no ha arrancado") },
    /** Be told when the server says again what this person may do. Returns the way to stop. */
    alPermiso: (fn: () => void) => { permisos.push(fn); return () => { const i = permisos.indexOf(fn); if (i >= 0) permisos.splice(i, 1); }; },
    /** Be told when they change (on arrival and after every save, from anybody). Returns the way to stop. */
    alCambiar: (fn: (a: Ajustes) => void) => { oyentes.push(fn); const a = leer(); if (a) fn(a); return () => { const i = oyentes.indexOf(fn); if (i >= 0) oyentes.splice(i, 1); }; },
  };
  const part = clientPart(fichaMundo, (a) => {
    api = a;
    a.on("liveAccess", m => {
      const notice = { screen: String(m.screen), applicant: Number(m.applicant), ticket: Number(m.ticket), outcome: m.outcome as LiveNotice["outcome"] };
      if (!m.moderation) live.mine = notice;
      else if (!notice.ticket) inbox.clear();
      else if (notice.outcome === "pending" || notice.outcome === "allowed") inbox.set(notice.ticket, notice);
      else inbox.delete(notice.ticket);
      changed();
    });
    a.state.onChange((key) => { if (key !== AJUSTES) return; estado.cambios++; const v = leer(); if (v) for (const fn of oyentes) { try { fn(v); } catch { /* a listener never breaks the others */ } } });
    a.on("permiso", (m) => { estado.puede = m.ajustar === true; estado.compartir = m.compartir === true; for (const fn of permisos) { try { fn(); } catch { /* a listener never breaks the others */ } } });
    a.on("rechazado", (m) => { estado.ultimoRechazo = String(m.motivo); });
    a.on("cambiado", (m) => { estado.ultimoAviso = String(m.nombre); });
  });
  return { part, ajustes };
}

const pagina = crearCliente();
export const ajustes = pagina.ajustes;
export default pagina.part;
