// Wiring: a draft is a numbered chain. The server validates the entire edit on save.
import { fraseDeCadena, moverPaso } from "../../features/disparadores/cable-cadena.ts";
import { pausaAntes } from "../../features/disparadores/cable-voz.ts";
import { destinoPaso, ESTILO_PASOS } from "./cable-pasos.ts";
import { botonIcono, rotulo } from "./lista-mundo-boton.ts";
import { decirALectores } from "./paneles.ts";
import { mountExperiments } from "./experiment-panel.ts";
import type { ExperimentSource } from "./experiment-controls.ts";
import { accionCable, insigniaCable, confirmacionBorrado, controlesDeFila, criteriosCable, reglasCable, ojoCable, type MandosCable, type ReglaCable } from "./cable-controles.ts";
import type { Coleccion } from "./lista-mundo.ts";
import { icono } from "./iconos.ts";
import { boton, botonera, campo, fila as filaLibro, grupo as rotuloGrupo, interruptor, selector } from "./piezas.ts";
import { ESTILO_DECIR, montarDecir } from "./cable-decir.ts";
import type { OpcionesDecir } from "./cable-decir.ts";
import { accion, idiomaDe, FRASES } from "../../features/disparadores/cable-frase.ts";
import type { ClaveFrase } from "../../features/disparadores/cable-frase.ts";
import { CONTEXTO_VACIO, huecosDeCable, receptorNuevo } from "../../features/disparadores/cable-huecos.ts";
import type { BorradorCable, ContextoCable, Parte } from "../../features/disparadores/cable-huecos.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
type Res = { ok: true } | { ok: false; why: string };
type Tipo = "zona" | "boton" | "senal";
export type Disparador = { id: string; nombre: string; tipo: Tipo; senal?: string; cooldown: number; unSoloUso: boolean; invisible?: boolean; bloqueada?: boolean; activa?: boolean; usos: number; enEspera: boolean; agotado: boolean; receptores: Record<string, unknown>[]; alSalir?: Record<string, unknown>[] };
/** What «Crear cable» sends: one line of disparadores.json (the server fills nothing in and checks everything). */
export type NuevoCable = { id: string; tipo: Tipo; nombre: string; x: number; y: number; z: number; radio: number; frase: string; senal: string; cooldown: number; unSoloUso: boolean; invisible?: boolean; receptores: Record<string, unknown>[] };
export type CambioCable = { id: string; nombre: string; tipo: Tipo; senal: string; cooldown: number; unSoloUso: boolean; invisible?: boolean; receptores: Record<string, unknown>[]; mover?: { x: number; y: number; z: number } };
type DecirDelCable = OpcionesDecir["decir"];
export type OpcionesCable = {
  experiments?: ExperimentSource;
  constructor: { estado: { puede: boolean }; lista?(): readonly { id: string }[]; escuchar(fn: (que: string) => void): () => void };
  disparadores: MandosCable & {
    lista(): Disparador[]; pulsar(id: string): Res; editarReceptores(id: string, receptores: Record<string, unknown>[]): Res; crearDisparador(d: NuevoCable): Res; borrarDisparador(id: string): Res;
    probar?(id: string, regla?: Record<string, unknown>): Res; alProbar?(fn: (r: { id: string; ok: boolean; informe: string }) => void): () => void;
    editarDisparador(c: CambioCable): Res; decir?: DecirDelCable; alResponder(fn: (r: { que: "ok" | "no"; motivo: string; id: string }) => void): () => void; alCambiar(fn: (id: string) => void): () => void;
  };
  aqui?(): { x: number; y: number; z: number } | null; // where the builder stands: a new cable goes there
  contexto?(): ContextoCable; // what the world offers to choose (objects, movers, quests, sounds); empty if not given
  decir(texto: string): void; // soltar.ts' status line (role=status)
  idioma?: string;            // language of the sentences (default: the page's <html lang>, then Spanish)
  panel: HTMLElement | null;  // the builder's «Cable» drawer: the list goes inside it (its heading says «Cable»)
};

const estadoTexto = (d: Disparador): string => d.agotado ? tx("used up", "agotado") : d.enEspera ? tx("waiting", "en espera") : tx("ready", "listo");
// Touch targets of 44 px, wrapping lines (360 px wide), a visible focus ring; nothing hover-only.
const ESTILO = `/* i18n-ok: CSS */
#cable-panel .cable-edicion{min-inline-size:0;max-inline-size:100%;margin:0;padding:0;border:0}
#cable-panel .cable-confirmar{display:inline-flex;flex-wrap:wrap;align-items:center;gap:6px;max-width:100%}
#cable-panel .cable-frase{margin:var(--n-e3) 0;line-height:1.4}
#cable-panel:has(.cable-borrador) #cable-lista > .lb-vacio{display:none}
#cable-panel .cable-linea{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
/* the sentence flows as inline text (punctuation stays glued to the control before it and the line wraps at any width) */
#cable-panel .cable-frase .cable-linea{display:block;margin:0 0 6px}
#cable-panel .cable-frase .cable-linea>*{vertical-align:middle;margin:2px 0}
#cable-panel .lb-campo{max-width:100%;width:auto;min-height:var(--n-control)}
#cable-panel textarea.lb-campo{display:block;width:100%;margin-block:var(--n-e2)}
#cable-panel input[type=number]{width:6em}
#cable-panel label.cable-casilla,#cable-panel summary{display:inline-flex;align-items:center;gap:8px;min-height:var(--lm-alto);cursor:pointer}
#cable-panel [aria-invalid=true]{outline:2px solid var(--n-grana)}
#cable-panel .cable-error{color:var(--n-grana);font-weight:bold}
#cable-panel .cable-nota{margin:4px 0}
#cable-lista > li{list-style:none;min-width:0;margin-bottom:12px}
#cable-lista [data-apagada=true] .lb-fila{border-bottom-style:dashed}
#cable-lista .cable-acciones:not([hidden]),#cable-lista .cable-controles{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
#cable-panel .cable-accion{display:inline-flex;align-items:center;gap:6px;max-width:100%;font-weight:600}
#cable-panel .cable-accion[data-familia=roto]{color:var(--n-grana)}
#cable-panel .cable-accion svg{flex:none}
#cable-lista .cable-detalle,#cable-panel .cable-borrador{padding:8px 0;border-top:var(--lm-borde)}
#cable-lista.lm-grid [data-abierta=true]{grid-column:1/-1}
`;

type Borrador = { alSalir?: Disparador["alSalir"]; nombre: string; tipo: Tipo; senal: string; cooldown: number; unSoloUso: boolean; invisible?: boolean; receptores: Record<string, unknown>[] };
const copiar = (d: BorradorCable & Pick<Disparador, "alSalir">): Borrador => ({
  alSalir: d.alSalir,
  nombre: String(d.nombre ?? ""), tipo: d.tipo === "zona" || d.tipo === "senal" ? d.tipo : "boton", senal: String(d.senal ?? ""), cooldown: Number(d.cooldown) || 0, unSoloUso: d.unSoloUso === true, invisible: d.invisible === true,
  receptores: (Array.isArray(d.receptores) ? d.receptores : []).map((r) => ({ ...(r as Record<string, unknown>) })),
});
const firmaDe = (d: Disparador): string => JSON.stringify([d.nombre, d.tipo, d.senal ?? "", d.cooldown, d.unSoloUso, d.invisible === true, d.receptores, d.alSalir]);
const CAMPOS = ["nombre", "tipo", "senal", "cooldown", "unSoloUso", "invisible", "receptores"] as const;
// Key order is not a change: compare with sorted keys.
const igual = (a: unknown, b: unknown): boolean => {
  const orden = (v: unknown): string => JSON.stringify(v, (_, x) => x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort()) : x);
  return orden(a) === orden(b);
};
/** «receptor 2: …» in a server reason → the index (1) of that action, so the control can be marked. */
const marcaDeError = (motivo: string): number | null => { const m = /receptor (\d+)/i.exec(motivo); return m ? Number(m[1]) - 1 : null; };

// Both lazy chunks may arrive first. Watch only the dock's open/close flag, never world data.
export function montarCable(o: OpcionesCable) {
  let lista: ReturnType<typeof import("./lista-mundo.ts").crearListaMundo<ReglaCable>> | undefined;
  let cajon: HTMLElement | null = null;
  const panel = o.panel;
  const cargar = async () => {
    const [{ crearListaMundo }, { libroConstructor }] = await Promise.all([import("./lista-mundo.ts"), import("./constructor-libro.ts")]);
    const extras = document.createElement("div");
    const c = coleccionCable(o, extras, () => document.getElementById("cable-nuevo")?.focus(), () => lista?.cerrar());
    lista = crearListaMundo(c);
    libroConstructor(lista);
    const cuerpo = lista.ventana.querySelector<HTMLElement>(".lm-cuerpo")!;
    cuerpo.id = "cable-panel"; cuerpo.prepend(extras);
    if (o.experiments) mountExperiments(lista.ventana, extras, o.experiments, o.decir);
    const filas = cuerpo.querySelector<HTMLElement>(".lm-filas")!;
    filas.id = "cable-lista"; filas.setAttribute("role", "list");
    // Keep the original event parent: the builder highlights wires on focus or click under this node.
    if (panel) { document.body.append(panel); panel.append(lista.ventana); }
    lista.ventana.addEventListener("close", () => {
      if (!lista?.abierta() && cajon && !cajon.hidden) cajon.querySelector<HTMLButtonElement>(".cerrar")?.click();
    });
    return lista;
  };
  let carga: ReturnType<typeof cargar> | undefined;
  const mostrar = async () => {
    if (!o.constructor.estado.puede) return;
    let ui: Awaited<ReturnType<typeof cargar>>;
    try { ui = await (carga ??= cargar()); } catch (e) { // forget the failure: opening the drawer again asks once more
      carga = undefined;
      console.warn(`[cable] did not load: ${(e as Error)?.message ?? e}`);
      o.decir(tx("Could not load the cable list. Close it and open it again.", "No se pudo cargar la lista de cables. Ciérrala y vuelve a abrirla."));
      return;
    }
    if (o.constructor.estado.puede && !cajon?.hidden) ui.abrir();
  };
  const sincronizar = () => { if (cajon?.hidden) lista?.cerrar(); else void mostrar(); };
  const conectar = () => {
    cajon = document.getElementById("cajon-cable");
    if (!cajon) return;
    esperar.disconnect();
    cajon.style.display = "none"; // The drawer signals visibility; its dialog lives outside the dock.
    const boton = document.getElementById("dock-cable");
    boton?.setAttribute("aria-controls", "lista-cable"); boton?.setAttribute("aria-haspopup", "dialog");
    new MutationObserver(sincronizar).observe(cajon, { attributes: true, attributeFilter: ["hidden"] });
    sincronizar();
  };
  const esperar = new MutationObserver(conectar);
  const constructor = document.getElementById("panel-construir");
  if (constructor) esperar.observe(constructor, { childList: true });
  conectar();
  return { mostrar: () => { void mostrar(); }, refrescar: () => lista?.repintar() };
}

export function coleccionCable(o: OpcionesCable, extras: HTMLElement, volver: () => void, cerrar: () => void): Coleccion<ReglaCable> {
  const idioma = (): string => idiomaDe(o.idioma ?? document.documentElement.lang);
  const T = (k: ClaveFrase, v: Record<string, string> = {}): string => FRASES[idiomaDe(idioma())][k].replace(/\{(\w+)\}/g, (m, n: string) => v[n] ?? m);
  const ctx = (): ContextoCable => o.contexto?.() ?? CONTEXTO_VACIO;
  if (!document.getElementById("cable-estilo")) { const st = document.createElement("style"); st.id = "cable-estilo"; st.textContent = ESTILO + ESTILO_PASOS + ESTILO_DECIR; document.head.append(st); }
  // A modal sheet makes live regions outside the dialog inert. Keep this one through list repaints.
  const voz = document.createElement("span"); voz.className = "cable-voz";
  voz.setAttribute("role", "status"); voz.setAttribute("aria-atomic", "true"); extras.append(voz);
  const borrado = confirmacionBorrado<{ b: HTMLButtonElement; fila: HTMLElement }>();
  function cancelarBorrado(dentro?: HTMLElement) {
    const p = borrado.pendiente();
    if (!p || (dentro && !dentro.contains(p.b))) return;
    p.fila.remove(); p.b.hidden = false;
    borrado.cancelar();
  }
  function papelera(nombre: string, objetivo: () => string, borrar: () => void, paso?: HTMLElement) {
    const b = botonIcono(nombre, "trash", () => {
      cancelarBorrado();
      const fila = document.createElement("span"); fila.className = "cable-confirmar";
      const solicitud = { b, fila }; borrado.pedir(solicitud);
      const aviso = document.createElement("span"); aviso.setAttribute("role", "alert");
      const texto = objetivo();
      aviso.textContent = tx(`Delete «${texto}»? This cannot be undone.`, `¿Borrar «${texto}»? Esto no se puede deshacer.`);
      const si = boton(tx("Delete", "Borrar"), { tipo: "destructivo" }), no = boton(tx("Cancel", "Cancelar"));
      si.classList.add("cable-borrar-si"); no.classList.add("cable-borrar-no"); no.dataset.escPropio = "1";
      si.onclick = () => {
        if (!borrado.confirmar(solicitud)) return;
        fila.remove(); b.hidden = false; borrar();
      };
      no.onclick = () => { cancelarBorrado(); b.focus(); };
      if (paso) {
        no.setAttribute("aria-label", `${no.textContent}: ${texto}`);
        si.setAttribute("aria-label", tx(`Confirm deletion: ${texto}`, `Confirmar borrado: ${texto}`));
        fila.append(aviso, no, si); paso.append(fila);
      } else { fila.append(aviso, si, no); b.hidden = true; b.after(fila); }
      no.focus();
    });
    return b;
  }
  let repintar: (() => void) | undefined;

  /** The sentence as controls: one per hueco of the pure parts function. `alCambiar` runs after every edit. */
  function editor(b: Borrador, grupo: HTMLElement, alCambiar: () => void, error: () => { receptor: number | null; id: string } | null) {
    let abierto = -1;
    const lista = document.createElement("ol"); lista.className = "cable-cadena"; lista.setAttribute("role", "list");
    const resumenes: ((contexto: ReturnType<typeof contextoPasos>) => void)[] = [];
    const frase = () => {
      const contexto = contextoPasos();
      lista.setAttribute("aria-label", fraseDeCadena(b, idioma(), contexto));
      for (const actualizar of resumenes) actualizar(contexto);
    };
    const pintar = (foco?: string) => {
      cancelarBorrado(grupo);
      const activo = foco ?? (grupo.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.k : undefined);
      const c = huecosDeCable(b, idioma(), ctx());
      const e = error();
      if (e?.receptor != null && !foco) abierto = e.receptor;
      resumenes.length = 0;
      const nodo = (p: Parte): Node => {
        if ("texto" in p) return document.createTextNode(p.texto);
        const k = `${p.hueco}:${p.receptor ?? -1}`;
        const marca = <E extends HTMLElement>(el: E): E => {
          el.dataset.k = k; el.setAttribute("aria-label", p.etiqueta); el.classList.add("cable-hueco");
          if (e && e.receptor !== null && e.receptor === (p.receptor ?? null)) { el.setAttribute("aria-invalid", "true"); el.setAttribute("aria-describedby", e.id); }
          return el;
        };
        const receptor = (): Record<string, unknown> => b.receptores[p.receptor ?? 0]!;
        switch (p.control) {
          case "select": {
            const s = marca(selector((p.opciones ?? []).map(op => ({ id: op.valor, texto: op.texto })), p.valor, () => {
              if (p.hueco === "tipo") { b.tipo = s.value as Tipo; alCambiar(); pintar(k); }
              else if (p.hueco === "accion") { b.receptores[p.receptor ?? 0] = receptorNuevo(s.value, ctx(), o.aqui?.() ?? null); alCambiar(); pintar(k); }
              else if (p.hueco === "esperaAntes") { const r = receptor(); if (Number(s.value) > 0) r.espera = Number(s.value); else delete r.espera; alCambiar(); pintar(k); }
              else { if (p.hueco === "espera") b.cooldown = Number(s.value); else receptor()[p.hueco] = s.value; alCambiar(); frase(); }
            }));
            return s;
          }
          case "texto": {
            const i = marca(campo({ tipo: p.hueco === "enlace" ? "url" : "text", valor: p.valor }));
            if (p.largoMax) i.maxLength = p.largoMax;
            i.autocapitalize = "off"; i.autocomplete = "off"; i.spellcheck = false;
            i.addEventListener("input", () => { if (p.hueco === "nombre") b.nombre = i.value; else if (p.hueco === "senal") b.senal = i.value; else receptor()[p.hueco] = i.value; alCambiar(); frase(); });
            return i;
          }
          case "numero": {
            const i = marca(campo({ tipo: "number", valor: p.valor })); i.inputMode = "decimal";
            if (p.min !== undefined) i.min = String(p.min);
            if (p.max !== undefined) i.max = String(p.max);
            if (p.paso !== undefined) i.step = String(p.paso);
            i.addEventListener("input", () => { receptor()[p.hueco] = i.value === "" ? "" : Number(i.value); alCambiar(); frase(); });
            return i;
          }
          case "boton": {
            const x = marca(boton(p.visible ?? ""));
            x.addEventListener("click", () => {
              const q = o.aqui?.();
              if (!q) { o.decir(tx("I do not know where you are yet.", "No sé dónde estás todavía.")); return; }
              const r = receptor(); r.x = Math.round(q.x * 10) / 10; r.y = Math.round(q.y * 10) / 10; r.z = Math.round(q.z * 10) / 10;
              alCambiar(); pintar(k);
            });
            return x;
          }
          case "casilla": {
            const l = document.createElement("label"); l.className = "cable-casilla";
            const c2 = marca(interruptor(p.valor === "1", v => { b[p.hueco === "invisible" ? "invisible" : "unSoloUso"] = v; alCambiar(); frase(); }));
            c2.removeAttribute("aria-label"); // the visible text names it
            l.append(c2, document.createTextNode(p.visible ?? ""));
            return l;
          }
        }
      };
      const linea = (partes: Parte[], extra: Node[] = []): HTMLElement => { const d = document.createElement("div"); d.className = "cable-linea"; d.append(...partes.map(nodo), ...extra); return d; };
      const cuando = linea(c.cuando.filter(p => !("texto" in p) || p.texto !== ","));
      cuando.classList.add("cable-cuando");
      const t = FRASES[idiomaDe(idioma())];
      const pasos = c.acciones.map((partes, i) => {
        const r = b.receptores[i]!, n = String(i + 1), total = c.acciones.length;
        const li = document.createElement("li");
        if (i) {
          const tramo = document.createElement("span"); tramo.className = "cable-tramo";
          tramo.textContent = pausaAntes(r, t) || t["cadena.sin"]; li.append(tramo);
        }
        const paso = document.createElement("div"); paso.className = "cable-paso";
        const resumen = document.createElement("div"); resumen.className = "cable-resumen";
        const destino = document.createElement("span");
        const mandos = document.createElement("div"); mandos.className = "cable-mandos";
        const verbo = accionCable(r, {}, idioma()).verbo;
        const mover = (delta: -1 | 1) => {
          const j = i + delta;
          b.receptores = moverPaso(b.receptores, i, delta);
          if (abierto === i) abierto = j; else if (abierto === j) abierto = i;
          alCambiar();
          const subir = j === total - 1 || (j !== 0 && delta < 0);
          pintar(`${subir ? "subir" : "bajar"}:${j}`);
          voz.textContent = T("cadena.movido", { verbo, n: String(j + 1), total: String(total) });
        };
        const subir = botonIcono(T("cadena.subir", { n }), "arrow-up", () => mover(-1));
        const bajar = botonIcono(T("cadena.bajar", { n }), "arrow-up", () => mover(1));
        subir.disabled = !i; subir.dataset.k = `subir:${i}`;
        bajar.disabled = i === total - 1; bajar.dataset.k = `bajar:${i}`;
        const detalle = botonIcono(T(abierto === i ? "cadena.cerrar" : "cadena.abrir", { n }), "caret-down", () => {
          abierto = abierto === i ? -1 : i; pintar(`detalle:${i}`);
        });
        detalle.dataset.k = `detalle:${i}`; detalle.setAttribute("aria-expanded", String(abierto === i));
        const quitar = papelera(T("cadena.borrar", { n, verbo }), () => `${T("cadena.paso", { n })}: ${verbo}`, () => {
          b.receptores.splice(i, 1); abierto = -1; alCambiar(); pintar(`detalle:${Math.min(i, total - 2)}`);
        }, paso);
        quitar.className = "cable-quitar"; quitar.dataset.k = `quitar:${i}`; quitar.disabled = total <= 1;
        for (const b of [subir, bajar, detalle, quitar]) b.classList.add("lb-btn");
        mandos.append(subir, bajar, detalle, quitar);
        paso.append(resumen, mandos);
        resumenes.push(contexto => {
          const a = accionCable(r, contexto, idioma());
          destino.textContent = destinoPaso(r, idioma());
          if (a.familia === "roto") {
            const aviso = document.createElement("strong");
            aviso.textContent = `${T("familia.fallo")}. ${T("cadena.roto")}`; destino.append(aviso);
          }
          resumen.replaceChildren(insigniaCable(a, i, idioma(), false, true), destino);
        });
        if (abierto === i) {
          const campos = document.createElement("div"); campos.className = "cable-campos";
          for (const p of partes) {
            if ("texto" in p) continue;
            if (p.control === "boton") campos.append(nodo(p));
            else {
              const etiqueta = document.createElement("label"); etiqueta.append(p.etiqueta, nodo(p)); campos.append(etiqueta);
            }
          }
          paso.append(campos);
        }
        li.append(paso); return li;
      });
      lista.replaceChildren(...pasos); frase();
      const otra = boton(T("boton.otra")); otra.classList.add("cable-otra"); otra.dataset.k = "otra";
      otra.disabled = b.receptores.length >= c.maxAcciones;
      otra.title = otra.disabled ? T("nota.maximo", { max: String(c.maxAcciones) }) : T("boton.otra");
      otra.addEventListener("click", () => {
        b.receptores.push(receptorNuevo("suena", ctx(), o.aqui?.() ?? null));
        abierto = b.receptores.length - 1; alCambiar(); pintar(`accion:${abierto}`);
      });
      const pie = document.createElement("div"); pie.className = "cable-pie"; pie.append(otra);
      for (const p of c.espera) {
        if ("texto" in p) continue;
        if (p.hueco !== "espera") { pie.append(nodo(p)); continue; }
        const reloj = document.createElement("label"); reloj.innerHTML = icono("clock", 18);
        const nombre = T(b.tipo === "boton" ? "cadena.otra" : "cadena.nuevo");
        reloj.append(nombre, nodo({ ...p, etiqueta: nombre })); pie.append(reloj);
      }
      grupo.replaceChildren(cuando, lista, pie);
      if (activo) Array.from(grupo.querySelectorAll<HTMLElement>("[data-k]")).find((x) => x.dataset.k === activo && !(x as HTMLButtonElement).disabled)?.focus();
    };
    pintar();
    return { pintar, frase };
  }

  let pendiente: string | null = null, elegido = "";
  const mandos = (d: Disparador) => {
    const texto = document.createElement("span"), probar = boton("");
    probar.classList.add("cable-probar"); probar.id = `cable-probar-${d.id}`;
    const controles = controlesDeFila(d, { disparadores: o.disparadores, decir: o.decir, anunciar: decirALectores, texto, probar });
    return { texto, probar, controles };
  };
  type Mandos = ReturnType<typeof mandos>;
  const filas = new Map<string, Mandos>();
  const detalles = new Map<string, ReturnType<typeof detalle>>();

  /** A11-M7: «dry run» beside an editor — the server says what would happen and does nothing. `que` = what to try now. */
  const salidasEnsayo = new Map<string, HTMLElement>();
  const ensayo = (que: () => { id: string; regla?: Record<string, unknown> }): HTMLElement[] => {
    if (!o.disparadores.probar) return [];
    const b = boton(tx("Dry run (nothing happens)", "Ensayar (sin que pase nada)")), salida = document.createElement("p");
    b.classList.add("cable-ensayar");
    salida.className = "cable-nota cable-informe"; salida.setAttribute("role", "status");
    b.addEventListener("click", () => {
      const { id, regla } = que();
      salidasEnsayo.clear(); salidasEnsayo.set(id, salida); salida.textContent = "";
      const r = o.disparadores.probar!(id, regla);
      if (!r.ok) salida.textContent = `${r.why}.`;
    });
    return [b, salida];
  };
  /** The editor's blanks as a line of disparadores.json. */
  const lineaDe = (b: Borrador): Record<string, unknown> => ({ nombre: b.nombre, tipo: b.tipo, senal: b.senal, cooldown: b.cooldown, un_solo_uso: b.unSoloUso, invisible: b.invisible === true, receptores: b.receptores });

  // Only an expanded rule needs an editor. Keep its draft while searching, switching views or receiving state.
  function detalle(d0: Disparador, { texto, probar }: Mandos) {
    const id = d0.id;
    let d = d0, firma = firmaDe(d0), sucio = false, motivo = "", receptorErr: number | null = null;
    const b = copiar(d0);
    // `origen` is the server data the draft started from; `choque` = both sides changed the same field.
    let origen = structuredClone(b), choque = false, mandado: Borrador | null = null;
    /** Take the server's newer values for the fields the person did not touch; keep the touched ones. */
    const ponerAlDia = (x: BorradorCable & Pick<Disparador, "alSalir">): boolean => {
      const nuevo = structuredClone(copiar(x));
      let cambiado = false;
      for (const k of CAMPOS) {
        if (igual(b[k], origen[k])) { if (!igual(b[k], nuevo[k])) { Object.assign(b, { [k]: structuredClone(nuevo[k]) }); cambiado = true; } }
        else if (!igual(nuevo[k], origen[k]) && !igual(nuevo[k], b[k])) choque = true;
      }
      b.alSalir = nuevo.alSalir; origen = nuevo;
      sucio = CAMPOS.some(k => !igual(b[k], origen[k]));
      if (!sucio) choque = false;
      return cambiado;
    };
    const li = document.createElement("div"); li.className = "cable-detalle";
    const salida = document.createElement("p");
    const arriba = document.createElement("div"); arriba.className = "cable-linea";
    arriba.append(texto, probar);
    const grupo = document.createElement("div");
    grupo.className = "cable-frase"; grupo.setAttribute("role", "group");
    const errId = `cable-error-${id}`;
    const err = document.createElement("p"); err.id = errId; err.className = "cable-error"; err.setAttribute("role", "alert");
    const nota = document.createElement("p"); nota.className = "cable-nota";
    // H5 (Lumen redesign): «Probar» used to answer nothing when it worked; now its row says so in its own status line.
    if (probar) probar.addEventListener("click", () => {
      const r = o.disparadores.pulsar(id);
      if (!r.ok) { o.decir(`No: ${r.why}.`); return; }
      voz.textContent = nota.textContent = tx(`Tested: you pressed «${d.nombre}». See what changed in the world.`, `Probado: has pulsado «${d.nombre}». Mira qué ha cambiado en el mundo.`);
    });
    const guardar = boton(T("boton.guardar")); guardar.classList.add("cable-guardar-frase");
    guardar.title = tx(`Save the changes to «${d.nombre}»`, `Guardar los cambios de «${d.nombre}»`);
    const ed = editor(b, grupo, () => { sucio = true; nota.textContent = ""; }, () => (motivo ? { receptor: receptorErr, id: errId } : null));
    guardar.addEventListener("click", () => {
      motivo = ""; receptorErr = null; err.textContent = ""; nota.textContent = ""; enviado = null; mandado = null;
      const ahora = o.disparadores.lista().find(x => x.id === id);
      if (ahora && ponerAlDia(ahora)) ed.pintar();
      if (choque) { // warn once; saving again replaces on purpose
        choque = false;
        err.textContent = tx("Not saved: the wire changed while you were editing. Your changes are kept; press Save again to replace the newer ones.", "Sin guardar: el cable ha cambiado mientras editabas. Tus cambios siguen aquí; pulsa Guardar otra vez para sustituir los más nuevos.");
        o.decir(err.textContent);
        return;
      }
      const q = o.aqui?.();
      const cambio: CambioCable = { id, nombre: b.nombre, tipo: b.tipo, senal: b.senal, cooldown: b.cooldown, unSoloUso: b.unSoloUso, invisible: b.invisible, receptores: b.receptores };
      // a cable that listened to a signal had no place; turning it into a button or zone puts it where the builder stands
      if (d.tipo === "senal" && b.tipo !== "senal" && q) cambio.mover = { x: Math.round(q.x * 100) / 100, y: Math.round(q.y * 100) / 100, z: Math.round(q.z * 100) / 100 };
      pendiente = id; mandado = structuredClone(copiar(b));
      const r = o.disparadores.editarDisparador(cambio);
      if (!r.ok) { pendiente = null; mandado = null; motivo = `${r.why}.`; err.textContent = motivo; o.decir(`No: ${r.why}.`); }
    });
    // Story B: the JSON stays, folded away in a native <details> (keyboard: Tab to the summary, Enter/Space opens it).
    const area = document.createElement("textarea");
    area.className = "cable-receptores"; area.rows = 3; area.setAttribute("aria-label", tx(`Receivers of ${d.nombre} (JSON)`, `Receptores de ${d.nombre} (JSON)`));
    // defaultValue is the server data the text started from; `enviado` is the text of the save in flight.
    const datosDe = (receptores: unknown): string => JSON.stringify(receptores, null, 1);
    let enviado: string | null = null;
    const guardarJson = boton(tx("Save", "Guardar")); area.classList.add("lb-campo");
    guardarJson.title = tx(`Replace the receivers of «${d.nombre}» live`, `Reemplazar en vivo los receptores de «${d.nombre}»`);
    guardarJson.addEventListener("click", () => {
      let receptores: unknown;
      try { receptores = JSON.parse(area.value); }
      catch { o.decir(tx("No: receivers is not valid JSON.", "No: receptores no es JSON válido.")); return; }
      if (!Array.isArray(receptores)) { o.decir(tx("No: receivers must be a list.", "No: receptores debe ser una lista.")); return; }
      const actual = datosDe(o.disparadores.lista().find(x => x.id === id)?.receptores ?? d.receptores);
      if (actual !== area.defaultValue) {
        // Stale: never overwrite a newer change unasked. An edited text stays; saving again replaces on purpose.
        const intacto = area.value === area.defaultValue;
        area.defaultValue = actual;
        if (intacto) area.value = actual;
        err.textContent = intacto
          ? tx("The wire changed: the data has been updated.", "El cable ha cambiado: los datos se han actualizado.")
          : tx("Not saved: the wire changed while you were editing. Your text is kept; press Save again to replace the change.", "Sin guardar: el cable ha cambiado mientras editabas. Tu texto sigue aquí; pulsa Guardar otra vez para sustituir el cambio.");
        o.decir(err.textContent);
        return;
      }
      err.textContent = ""; pendiente = id; enviado = area.value; mandado = null;
      const r = o.disparadores.editarReceptores(id, receptores as Record<string, unknown>[]);
      if (!r.ok) { pendiente = null; enviado = null; o.decir(`No: ${r.why}.`); }
    });
    const datos = document.createElement("details");
    datos.className = "cable-datos";
    const resumen = document.createElement("summary"); resumen.textContent = tx("View data", "Ver datos");
    datos.append(resumen, area, " ", guardarJson);
    const abajo = document.createElement("div"); abajo.className = "cable-linea";
    const edicion = document.createElement("fieldset"); edicion.className = "cable-edicion";
    edicion.append(grupo, guardar, err, datos, abajo);
    const plegar = boton(tx("Close details", "Cerrar detalle"));
    plegar.onclick = () => { cancelarBorrado(li); elegido = ""; repintar?.(); };
    // outside the fieldset: a locked wire can be dry-run too. A saved wire is tried as it is now; a draft, with its blanks
    li.append(arriba, nota, edicion, salida, ...ensayo(() => (sucio ? { id, regla: lineaDe(b) } : { id })), plegar);

    const borrar = papelera("", () => d.nombre, () => {
      const r = o.disparadores.borrarDisparador(id);
      if (!r.ok) o.decir(`No: ${r.why}.`);
      volver();
    });
    borrar.className = "cable-borrar"; borrar.classList.add("lb-btn"); borrar.dataset.cableBf = id; abajo.append(borrar);

    const actualizar = (r: ReglaCable) => {
      const f = firmaDe(r.d);
      if (r.d.bloqueada || f !== firma) cancelarBorrado(li);
      d = r.d;
      salida.hidden = !d.alSalir?.length;
      if (!salida.hidden) salida.textContent = `${T("cadena.salida")}: ${d.alSalir!.map((a, i) => `${i + 1}, ${accion(FRASES[idiomaDe(idioma())], a)}`).join("; ")}.`;
      probar.hidden = d.tipo !== "boton";
      probar.textContent = tx("Test", "Probar");
      probar.title = tx(`Test ${d.nombre}`, `Probar ${d.nombre}`);
      if (d.activa !== false) texto.textContent = `${estadoTexto(d)} · ${tx(`Uses: ${d.usos}`, `Usos: ${d.usos}`)}`;
      edicion.disabled = !!d.bloqueada;
      edicion.setAttribute("aria-label", d.nombre);
      rotulo(borrar, tx(`Delete wire ${d.nombre}`, `Borrar el cable ${d.nombre}`));
      // the server changed the cable: show it in every field nobody is editing (a touched field keeps the draft)
      const cambiado = f !== firma && ponerAlDia(d);
      firma = f;
      if (cambiado) ed.pintar(); else ed.frase();
      if (area.value === area.defaultValue) area.value = area.defaultValue = datosDe(d.receptores);
    };
    return {
      li, actualizar, sucio: () => sucio,
      ok: () => {
        motivo = ""; receptorErr = null; err.textContent = "";
        const aceptada = o.disparadores.lista().find(x => x.id === id) ?? b;
        if ("id" in aceptada) firma = firmaDe(aceptada);
        // After a sentence save, only what was edited since sending is still a draft.
        if (mandado) { origen = mandado; mandado = null; choque = false; }
        ponerAlDia(aceptada); ed.pintar();
        if (enviado !== null) { // the JSON save was accepted; text typed since then stays
          const intacto = area.value === enviado;
          area.defaultValue = datosDe(aceptada.receptores);
          if (intacto) area.value = area.defaultValue;
          enviado = null;
        }
        nota.textContent = sucio ? `${T("nota.guardado")} ${tx("Your unsaved changes in the sentence are kept.", "Tus cambios sin guardar de la frase siguen aquí.")}` : T("nota.guardado");
        voz.textContent = `${nota.textContent} ${fraseDeCadena(aceptada, idioma(), contextoPasos())}`;
      },
      no: (m: string) => { enviado = null; mandado = null; motivo = m; receptorErr = marcaDeError(m); err.textContent = m; ed.pintar(); o.decir(`No: ${m}`); },
    };
  };

  // ---- «+ Nuevo cable»: the same blanks with starting values; the cable exists only after «Crear cable» ----
  let borradorNuevo: { li: HTMLElement; ok(): void; no(m: string): void; quitar(): void } | null = null;
  /** The first free «cable-N» id (the server still has the last word: unique, 16 chars). */
  const idLibre = (): string => { const usados = new Set(o.disparadores.lista().map((x) => x.id)); for (let n = 1; ; n++) if (!usados.has(`cable-${n}`)) return `cable-${n}`; };
  const abrirNuevo = () => {
    if (borradorNuevo) { borradorNuevo.li.querySelector<HTMLElement>("[data-k]")?.focus(); return; }
    const b: Borrador = { nombre: tx(`Wire ${idLibre().slice(6)}`, `Cable ${idLibre().slice(6)}`), tipo: "boton", senal: "", cooldown: 0, unSoloUso: false, receptores: [receptorNuevo("suena", ctx(), o.aqui?.() ?? null)] };
    const li = document.createElement("section"); li.className = "cable-borrador";
    const bajas: (() => void)[] = [];
    const decir = o.disparadores.decir;
    if (decir) {
      const ui = montarDecir({ idioma, avisar: o.decir, decir: {
        ...decir,
        alResponder(fn) { const baja = decir.alResponder(fn); bajas.push(baja); return baja; },
        alCambiar(fn) { const baja = decir.alCambiar(fn); bajas.push(baja); return baja; },
      } });
      li.append(ui.raiz);
    }
    const titulo = rotuloGrupo(tx("New wire · draft", "Nuevo cable · borrador"));
    const grupo = document.createElement("div"); grupo.className = "cable-frase"; grupo.setAttribute("role", "group");
    const err = document.createElement("p"); err.id = "cable-error-nuevo"; err.className = "cable-error"; err.setAttribute("role", "alert");
    let motivo = "", receptorErr: number | null = null;
    const ed = editor(b, grupo, () => {}, () => (motivo ? { receptor: receptorErr, id: err.id } : null));
    const crear = boton(T("boton.crear"), { tipo: "primario" }); crear.classList.add("cable-crear");
    const cancelar = boton(T("boton.cancelar")); cancelar.classList.add("cable-cancelar");
    crear.addEventListener("click", () => {
      motivo = ""; receptorErr = null; err.textContent = "";
      const p = o.aqui?.() ?? { x: 0, y: 0, z: 0 };
      pendiente = "nuevo";
      const r = o.disparadores.crearDisparador({ id: idLibre(), tipo: b.tipo, nombre: b.nombre, x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100, z: Math.round(p.z * 100) / 100, radio: b.tipo === "zona" ? 3 : 2, frase: "E: pulsar", senal: b.senal, cooldown: b.cooldown, unSoloUso: b.unSoloUso, invisible: b.invisible, receptores: b.receptores });
      if (!r.ok) { pendiente = null; motivo = `${r.why}.`; err.textContent = motivo; o.decir(`No: ${r.why}.`); }
    });
    const quitar = () => { for (const baja of bajas) baja(); cancelarBorrado(li); li.remove(); borradorNuevo = null; };
    cancelar.addEventListener("click", () => { quitar(); volver(); });
    li.append(titulo, grupo, botonera(crear, cancelar), err, ...ensayo(() => {
      const p = o.aqui?.() ?? { x: 0, y: 0, z: 0 };
      return { id: idLibre(), regla: { ...lineaDe(b), x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100, z: Math.round(p.z * 100) / 100, radio: b.tipo === "zona" ? 3 : 2 } };
    }));
    borradorNuevo = {
      li, quitar,
      ok: () => { quitar(); voz.textContent = `${T("nota.creado")} ${fraseDeCadena(b, idioma(), contextoPasos())}`; volver(); },
      no: (m: string) => { motivo = m; receptorErr = marcaDeError(m); err.textContent = m; ed.pintar(); o.decir(`No: ${m}`); },
    };
    extras.append(li);
    li.querySelector<HTMLElement>("[data-k]")?.focus();
  };

  let idiomaFilas = idioma();
  function elementos() {
    if (idiomaFilas !== idioma()) { // rows and editors keep the words they were built with: build them again, except a draft being written
      idiomaFilas = idioma();
      for (const id of filas.keys()) if (!detalles.get(id)?.sucio()) { filas.delete(id); detalles.delete(id); }
    }
    const ds = o.disparadores.lista(), ids = new Set(ds.map(d => d.id));
    for (const id of filas.keys()) if (!ids.has(id)) {
      filas.delete(id); detalles.delete(id); ojoCable.olvidar(id);
      if (elegido === id) elegido = "";
    }
    return reglasCable(ds, contextoPasos(), idioma());
  }

  // The book only contains accepted quests. Absence there does not mean a broken step.
  function contextoPasos() {
    const c = o.contexto?.();
    return { objetos: c?.objetos, movedores: c?.movedores, sonidos: c?.sonidos.length ? c.sonidos : undefined,
      idsObjetos: o.constructor.lista && new Set(o.constructor.lista().map(obj => obj.id)) };
  }

  return {
    ...criteriosCable, id: "cable", titulo: () => tx("Wiring", "Cable"), vistaInicial: "lista", columnas: [0, 1, 2],
    elementos, clave: r => r.d.id,
    crear: { nombre: () => tx("New wire", "Nuevo cable"), permitido: () => o.constructor.estado.puede, ejecutar: abrirNuevo },
    tarjeta(r, vista) {
      const { d, principal, acciones } = r;
      const abierta = elegido === d.id;
      const li = document.createElement("li"); li.dataset.cable = d.id; li.dataset.familia = principal;
      li.dataset.apagada = String(d.activa === false); li.dataset.abierta = String(abierta);
      const nombre = [r.origen, d.nombre, d.activa === false && r.estado].filter(Boolean).join(" · ");
      const elegir = filaLibro({ nombre, actual: abierta, va: true, datos: { elegir: "" } });
      elegir.setAttribute("aria-expanded", String(abierta));
      const rotulos = document.createElement("span"); rotulos.className = "cable-acciones";
      acciones.forEach((a, i) => rotulos.append(insigniaCable(a, i, idioma(), i >= d.receptores.length)));
      rotulos.hidden = abierta;
      elegir.querySelector(".lb-fila-t")?.append(rotulos);
      if (vista === "cuadricula") {
        const pie = document.createElement("span"); pie.className = "lm-pie";
        pie.textContent = acciones.length === 1 ? tx("1 action", "1 acción") : tx(`${acciones.length} actions`, `${acciones.length} acciones`);
        elegir.append(pie);
      }
      const fila = filas.get(d.id) ?? mandos(d); filas.set(d.id, fila);
      fila.controles.actualizar(d);
      li.append(elegir, fila.controles);
      if (abierta) {
        const ed = detalles.get(d.id) ?? detalle(d, fila); detalles.set(d.id, ed);
        ed.actualizar(r); li.append(ed.li);
      }
      return li;
    },
    elegir({ d }) {
      cancelarBorrado();
      elegido = elegido === d.id ? "" : d.id;
      repintar?.();
      const b = filas.get(d.id)?.controles.parentElement?.querySelector<HTMLButtonElement>("[data-elegir]");
      b?.focus({ preventScroll: true }); b?.scrollIntoView({ block: "nearest" });
    },
    suscribir(pintar) {
      const mas = extras.closest("dialog")?.querySelector<HTMLButtonElement>(".lm-acciones > button:last-child");
      if (mas) mas.id = "cable-nuevo";
      repintar = pintar;
      const informes = o.disparadores.alProbar?.(r => { const el = salidasEnsayo.get(r.id); if (el) { el.style.whiteSpace = "pre-line"; el.textContent = r.informe; } });
      const responder = o.disparadores.alResponder(r => {
        if (r.id && pendiente !== "nuevo" && r.id !== pendiente) return;
        const f = pendiente === "nuevo" ? borradorNuevo : pendiente && detalles.get(pendiente);
        pendiente = null;
        if (f) { if (r.que === "ok") f.ok(); else f.no(r.motivo); }
      });
      let revisando = false;
      const actualizar = () => {
        if (revisando) return;
        revisando = true;
        queueMicrotask(() => {
          revisando = false;
          if (repintar !== pintar) return;
          const activo = document.activeElement;
          pintar();
          if (activo instanceof HTMLElement && activo.isConnected && activo.closest("#cable-lista")) activo.focus({ preventScroll: true });
        });
      };
      const cambio = o.disparadores.alCambiar(actualizar);
      const objetos = o.constructor.escuchar(que => {
        if (que === "permiso" && !o.constructor.estado.puede) cerrar();
        else if (que === "estado") actualizar();
      });
      return () => {
        objetos(); cambio(); responder(); informes?.(); salidasEnsayo.clear(); repintar = undefined; pendiente = null;
        elegido = ""; voz.textContent = ""; cancelarBorrado(); borradorNuevo?.quitar();
        detalles.clear(); filas.clear();
      };
    },
  };
}
