// web — client part (N17): the screens as data (url, place, size, what the site says about framing) and whether this
// page may put or take them. It only asks: the server decides. Drawing them (the iframe in CSS3D, the VR card) is the
// view's (packages/render/src/web.ts) and the page's (apps/plaza/web.ts); agents and tests use the controller below.
import { clientPart } from "../../packages/feature/src/index.ts";
import type { ClientApi } from "../../packages/feature/src/index.ts";
import { web } from "./feature.ts";
import { tx } from "../../packages/feature/src/idioma.ts";

export type Pantalla = { id: string; url: string; titulo: string; texto: string; x: number; y: number; z: number; ry: number; ancho: number; alto: number; marco: string; fichero: boolean; inicio: number; en: string;
  /** Shared browsing: `url`, `marco` and `inicio` are then what the operator opened; `propia` = the screen's own address. */
  compartida: boolean; propia: string };
/** Who drives a screen. `operador` -1 = nobody; `mando` = what THIS page may do («mio» = it operates it, «puede» = it may take it);
 * `serie` grows with each navigation (the same address opened again included). */
export type Control = { compartida: boolean; url: string; serie: number; operador: number; nombre: string; mando: "no" | "puede" | "mio" };
export type Cambio = "pantallas" | "permiso" | "hecho" | "rechazado" | "dominioHecho" | "control" | "relevo";
export type Poner = { id?: string; url: string; titulo?: string; texto?: string; x: number; y?: number; z: number; ry?: number; ancho?: number; alto?: number; en?: string };

const SIN_MANDO: Control = { compartida: false, url: "", serie: 0, operador: -1, nombre: "", mando: "no" };

/** The wire's fixed point back to the numbers the server wrote (2 decimals, no float noise). */
const r = (v: unknown) => Math.round(Number(v) * 100) / 100;

/** One per page (tests make one per client). */
export function crearCliente() {
  let api: ClientApi | null = null;
  /** `monitores`: may put a link on a monitor. `mias`: ids of the links this person put and may remove (when they cannot put everything). */
  const estado = { puede: false, monitores: false, mias: [] as string[], ultimoRechazo: "", ultimoHecho: "", ultimoDominio: "", ultimoSitio: "", ultimoRelevo: "" };
  const compartidas = new Map<string, Control & { marco: string; inicio: number }>();
  const oyentes = new Set<(que: Cambio) => void>();
  const avisar = (q: Cambio) => { for (const f of oyentes) { try { f(q); } catch { /* a page's listener must not stop the rest */ } } };
  const enviar = (intent: string, msg: Record<string, unknown>) => api?.send(intent, msg as never) ?? { ok: false as const, why: tx("the page has not started yet", "la página aún no ha arrancado") };
  const ctl = {
    estado,
    /** Every screen of the world, as the server last said. */
    pantallas(): Pantalla[] {
      if (!api) return [];
      return api.state.keys().sort().map((id) => {
        const v = api!.state.get(id)!, propia = String(v.url), c = compartidas.get(id), va = c?.url ? c : { url: propia, marco: String(v.marco ?? "?"), inicio: Number(v.inicio) || 0 };
        return { id, url: va.url, titulo: String(v.titulo), texto: String(v.texto ?? ""), x: r(v.x), y: r(v.y), z: r(v.z), ry: r(v.ry), ancho: r(v.ancho), alto: r(v.alto), marco: va.marco, fichero: v.fichero === true, inicio: va.inicio, en: String(v.en ?? ""), compartida: !!c, propia };
      });
    },
    poner: (p: Poner) => enviar("poner", { id: "", texto: "", titulo: "", y: 1.6, ry: 0, ancho: 3.2, alto: 1.8, en: "", ...p }),
    quitar: (id: string) => enviar("quitar", { id }),
    /** N17 corte 2: add a domain to this world's allow-list, in hot (no file, no restart). */
    dominioPoner: (dominio: string) => enviar("dominioPoner", { dominio }),
    /** Remove a domain added this way (not the file's). */
    dominioQuitar: (dominio: string) => enviar("dominioQuitar", { dominio }),
    /** Who drives this screen and what this page may do with it; an individual screen has no operator. */
    control: (id: string): Control => compartidas.get(id) ?? SIN_MANDO,
    /** Shared (this page becomes the operator) or back to individual. Who may: whoever may edit that screen; the server decides. */
    compartir: (id: string, activa = true) => enviar("compartir", { id, activa }),
    tomar: (id: string) => enviar("tomar", { id }),
    /** To a person who may already edit that screen (their connection number); without it, the screen is left with no operator. */
    ceder: (id: string, a = -1) => enviar("ceder", { id, a }),
    /** Operator only: everybody sees this address. */
    navegar: (id: string, url: string) => enviar("navegar", { id, url }),
    alCambiar: (f: (que: Cambio) => void) => { oyentes.add(f); return () => oyentes.delete(f); },
  };
  const part = clientPart(web, (a) => {
    api = a; compartidas.clear(); // a new session: the server tells what is shared now
    a.on("control", (m) => {
      const id = String(m.id);
      if (m.compartida === true) compartidas.set(id, m as unknown as Control & { marco: string; inicio: number }); // typed by the schema
      else compartidas.delete(id);
      avisar("control"); avisar("pantallas"); // the page draws from pantallas()
    });
    a.on("relevo", (m) => { estado.ultimoRelevo = String(m.texto); avisar("relevo"); });
    a.on("permiso", (m) => { estado.puede = m.poner === true; estado.monitores = m.monitores === true; estado.mias = String(m.mias ?? "").split(",").filter(Boolean); avisar("permiso"); });
    a.on("hecho", (m) => { estado.ultimoHecho = `${String(m.accion)} ${String(m.id)}`; avisar("hecho"); });
    a.on("rechazado", (m) => { estado.ultimoRechazo = String(m.motivo); estado.ultimoSitio = String(m.sitio ?? ""); avisar("rechazado"); });
    a.on("dominioHecho", (m) => { estado.ultimoDominio = `${String(m.accion)} ${String(m.dominio)}`; avisar("dominioHecho"); });
    a.state.onChange(() => avisar("pantallas"));
  });
  return { part, web: ctl };
}

const pagina = crearCliente();
export const pantallasWeb = pagina.web;
export default pagina.part;
