// Local visibility and server-owned controls for the builder's cable drawer.
import { idiomaActivo, tx } from "../../packages/feature/src/idioma.ts";
import { estiloDe, familiaPrincipal, type ContextoImportancia } from "../../features/disparadores/importancia.ts";
import { FRASES, fraseDeCable, idiomaDe } from "../../features/disparadores/cable-frase.ts";
import type { Criterios } from "./lista-mundo-estado.ts";
import type { Disparador } from "./cable.ts";
import type { disparadores } from "../../features/disparadores/client.ts";
import { icono } from "./iconos.ts";

/** Only the current request can be confirmed, and only once. */
export function confirmacionBorrado<T>() {
  let actual: T | null = null;
  return {
    pendiente: () => actual,
    pedir(solicitud: T) { actual = solicitud; },
    cancelar() { actual = null; },
    confirmar(solicitud: T) {
      if (actual === null || solicitud !== actual) return false;
      actual = null;
      return true;
    },
  };
}

export function accionCable(r: Record<string, unknown>, contexto: ContextoImportancia, idioma: string) {
  const e = estiloDe(r, contexto, idioma), t = FRASES[idiomaDe(idioma)];
  const verbo = r.accion === "da_paso" ? t["cadena.mision"] : r.accion === "teletransporta" ? t["cadena.viaje"]
    : r.accion === "suena" ? t["cadena.sonido"] : e.verbo.charAt(0).toUpperCase() + e.verbo.slice(1);
  return { ...e, verbo, descripcion: e.verbo };
}

/** Both the row and its open editor use this badge. Only a fixed catalogue icon is markup. */
export function insigniaCable(a: ReturnType<typeof accionCable>, i: number, idioma: string, salida = false, compacto = false) {
  const t = FRASES[idiomaDe(idioma)];
  const p = document.createElement("span"); p.className = "cable-accion"; p.dataset.familia = a.familia;
  p.innerHTML = icono(a.icono, 17); // trusted catalogue icon, not the action text
  const fallo = !compacto && a.familia === "roto" ? ` · ${t["familia.fallo"]}` : "";
  p.append(`${i + 1} · ${salida ? t["familia.salida"] + " · " : ""}${a.verbo}${fallo}`);
  p.title = t[`familia.${a.familia}`];
  return p;
}

/** Put broken first in the filter without reordering receivers or losing the server's sequence. */
export function reglasCable(ds: readonly Disparador[], contexto: ContextoImportancia, idioma: string) {
  const t = FRASES[idiomaDe(idioma)];
  return ds.map((d, orden) => {
    const acciones = [...d.receptores, ...(d.alSalir ?? [])].map(r => accionCable(r, contexto, idioma));
    const familias = [...new Set(acciones.map(a => a.familia))];
    const principal = familiaPrincipal(familias);
    const etiquetas = [...new Set([principal, ...familias])].map(f => t[`familia.${f}`]);
    const origen = d.tipo === "senal" ? tx("Signal", "Señal") : d.tipo === "zona" ? tx("Zone", "Zona") : tx("Button", "Botón");
    const estado = d.activa === false ? tx("Off", "Apagada") : tx("On", "Encendida");
    const proteccion = d.bloqueada ? tx("Locked", "Con candado") : tx("Unlocked", "Sin candado");
    return { d, orden, acciones, familias, etiquetas, principal, origen, estado, proteccion, frase: fraseDeCable(d, idioma) };
  }).sort((a, b) => Number(b.principal === "roto") - Number(a.principal === "roto"));
}
export type ReglaCable = ReturnType<typeof reglasCable>[number];
export const criteriosCable: Criterios<ReglaCable> = {
  texto: r => [r.origen, r.d.nombre, r.d.senal, r.frase, r.estado, r.proteccion, ...r.etiquetas, ...r.acciones.flatMap(a => [a.verbo, a.descripcion])].join(" "),
  resumen: rs => `${tx("Adventure", "Aventura")} ${rs.filter(r => r.familias.includes("mision")).length}`,
  grupos: [
    { get nombre() { return tx("Family", "Familia"); }, valores: r => r.etiquetas },
    { get nombre() { return tx("Source", "Origen"); }, valores: r => r.origen },
    { get nombre() { return tx("State", "Estado"); }, valores: r => r.estado },
    { get nombre() { return tx("Protection", "Protección"); }, valores: r => r.proteccion },
  ],
  ordenes: [
    { get nombre() { return tx("Order", "Orden"); }, comparar: (a, b) => a.orden - b.orden },
    { get nombre() { return tx("Name", "Nombre"); }, comparar: (a, b) => a.d.nombre.localeCompare(b.d.nombre, idiomaActivo(), { sensitivity: "base" }) },
    { get nombre() { return tx("Actions", "Acciones"); }, comparar: (a, b) => a.acciones.length - b.acciones.length },
  ],
};

/** One per page. The builder's renderer reads visible(id) only while building. */
export function crearOjoCable() {
  const ocultos = new Set<string>();
  const cambios = new Set<(id: string) => void>();
  return {
    visible: (id: string) => !ocultos.has(id),
    alternar(id: string) {
      if (!ocultos.delete(id)) ocultos.add(id);
      for (const fn of cambios) fn(id);
    },
    olvidar: (id: string) => ocultos.delete(id),
    alCambiar(fn: (id: string) => void) { cambios.add(fn); return () => cambios.delete(fn); },
  };
}
export const ojoCable = crearOjoCable();
export type MandosCable = Pick<typeof disparadores, "activar" | "bloquear">;
type Regla = { id: string; nombre: string; bloqueada?: boolean; activa?: boolean };
type Contexto = { disparadores: MandosCable; decir(m: string): void; anunciar?(m: string): void; texto: HTMLElement; probar: HTMLButtonElement | null; ojo?: typeof ojoCable };

/** Reuse the three buttons across state updates so keyboard focus stays put. */
export function controlesDeFila(inicial: Regla, ctx: Contexto) {
  const ojo = ctx.ojo ?? ojoCable;
  const grupo = document.createElement("span");
  grupo.className = "cable-controles";
  grupo.setAttribute("role", "group");
  const boton = (fn: () => void) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "lb-btn";
    b.addEventListener("click", fn);
    grupo.append(b);
    return b;
  };
  let d = inicial;
  const ver = boton(() => { ojo.alternar(d.id); pintarOjo(); });
  // Both SVGs are fixed house icons; world names only go into text and attributes.
  ver.innerHTML = icono("eye");
  const raya = document.createElement("span");
  raya.style.cssText = "position:absolute;width:24px;height:2px;transform:rotate(45deg);background:currentColor";
  ver.append(raya);
  function pintarOjo() {
    const visible = ojo.visible(d.id);
    ver.setAttribute("aria-pressed", String(visible));
    ver.title = visible ? tx("Hide wire on this page", "Ocultar el hilo en esta página") : tx("Show wire on this page", "Mostrar el hilo en esta página");
    raya.hidden = visible;
  }
  const pedir = (verbo: keyof MandosCable, si: boolean) => {
    const r = ctx.disparadores[verbo](d.id, si);
    if (!r.ok) ctx.decir(r.why);
  };
  const candado = boton(() => pedir("bloquear", !d.bloqueada));
  candado.innerHTML = icono("lock-key");
  const interruptor = boton(() => pedir("activar", d.activa === false));
  interruptor.setAttribute("role", "switch");
  const pista = document.createElement("span"), punto = document.createElement("span");
  pista.style.cssText = "display:flex;align-items:center;width:34px;height:20px;padding:0 3px;border-radius:11px;box-sizing:border-box";
  punto.style.cssText = "width:14px;height:14px;background:var(--n-fondo);border-radius:50%";
  pista.append(punto); interruptor.append(pista);
  function actualizar(nueva: Regla) {
    if (!!d.bloqueada !== !!nueva.bloqueada) {
      ctx.anunciar?.(nueva.bloqueada ? tx(`Locked: ${nueva.nombre}`, `Bloqueada: ${nueva.nombre}`)
        : tx(`Unlocked: ${nueva.nombre}`, `Desbloqueada: ${nueva.nombre}`));
    }
    d = nueva;
    const activa = d.activa !== false;
    ver.setAttribute("aria-label", tx(`Show wire: ${d.nombre}`, `Ver hilo: ${d.nombre}`));
    pintarOjo();
    candado.setAttribute("aria-label", tx(`Lock rule: ${d.nombre}`, `Bloquear regla: ${d.nombre}`));
    candado.setAttribute("aria-pressed", String(!!d.bloqueada));
    candado.title = d.bloqueada ? tx("Unlock to edit", "Quitar el candado para editar") : tx("Lock against changes", "Poner el candado para impedir cambios");
    grupo.setAttribute("aria-label", d.nombre);
    candado.className = "cable-bloqueo"; candado.classList.add("lb-btn");
    // Fixed open padlock. The catalogue only has the locked variant.
    candado.innerHTML = d.bloqueada ? icono("lock-key") : '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="4" y="9" width="16" height="12" rx="1"/><path d="M8 9V6a4 4 0 0 1 8 0"/></svg>';
    interruptor.setAttribute("aria-label", tx(`Enable rule: ${d.nombre}`, `Activar regla: ${d.nombre}`));
    interruptor.setAttribute("aria-checked", String(activa));
    interruptor.disabled = !!d.bloqueada;
    interruptor.title = d.bloqueada ? candado.title : activa ? tx("Turn off", "Apagar") : tx("Turn on", "Encender");
    pista.style.background = activa ? "var(--n-texto)" : "var(--n-texto2)";
    pista.style.justifyContent = activa ? "flex-end" : "flex-start";
    if (ctx.probar) ctx.probar.disabled = !activa;
    ctx.texto.style.opacity = activa ? "" : "0.75";
    if (!activa) ctx.texto.textContent = `${d.nombre} · ${tx("off: will not fire", "apagada: no se dispara")}`;
  }
  actualizar(inicial);
  return Object.assign(grupo, { actualizar });
}
