// Switches in the two management windows always reflect the server, not the last click.
import { tx } from "../../packages/feature/src/idioma.ts";
import { ajuste, boton } from "./piezas.ts";

export type EstadoInterruptor = { activa: boolean; esperando?: boolean; pulsable?: boolean };
export type VisualInterruptor = "encendido" | "apagado" | "esperando" | "bloqueado";
export const CONTRATO_INTERRUPTOR = {
  role: "switch",
  estados: ["encendido", "apagado", "esperando", "bloqueado"],
  atributos: { activa: "aria-checked", esperando: "aria-busy", bloqueado: "disabled", nombre: "aria-labelledby", ayuda: "aria-description" },
  objetivoTactilPx: 44,
  teclas: ["Space", "Enter"],
} as const;

export function visualDe(e: EstadoInterruptor): VisualInterruptor {
  if (e.pulsable === false) return "bloqueado";
  if (e.esperando === true) return "esperando";
  return e.activa === true ? "encendido" : "apagado";
}

export function atributosInterruptor(e: EstadoInterruptor, o: { etiquetaId: string; ayuda?: string }): { atributos: Record<string, string>; propiedades: { disabled: boolean } } {
  const a = CONTRATO_INTERRUPTOR.atributos;
  const atributos: Record<string, string> = { role: CONTRATO_INTERRUPTOR.role, [a.activa]: String(e.activa === true), [a.esperando]: String(e.esperando === true), [a.nombre]: o.etiquetaId };
  if (o.ayuda) atributos[a.ayuda] = o.ayuda;
  return { atributos, propiedades: { disabled: e.pulsable === false } };
}

export function teclaDeBoton(e: { code: string; target: unknown }): boolean {
  return (e.code === "Space" || e.code === "Enter" || e.code === "NumpadEnter") && (e.target as { tagName?: string } | null)?.tagName === "BUTTON";
}

/** A button rather than a native checkbox: pending is not checked. Enter and Space both work. */
export function crearFila(o: { id: string; etiqueta: string; titulo?: string; alPulsar: (conPuntero: boolean) => void }) {
  const b = boton("", { titulo: o.titulo, alPulsar: (ev) => o.alPulsar(ev.detail > 0) });
  b.id = `${o.id}-interruptor`;
  const fila = ajuste({ nombre: o.etiqueta, control: b }); fila.classList.add("interruptor");
  const texto = fila.querySelector("label")!; texto.id = `${o.id}-etiqueta`;
  const aplicar = (e: EstadoInterruptor, ayuda?: string): void => {
    const r = atributosInterruptor(e, { etiquetaId: texto.id, ayuda });
    for (const [k, v] of Object.entries(r.atributos)) if (b.getAttribute(k) !== v) b.setAttribute(k, v);
    if (!ayuda) b.removeAttribute(CONTRATO_INTERRUPTOR.atributos.ayuda);
    if (b.disabled !== r.propiedades.disabled) b.disabled = r.propiedades.disabled;
    const valor = e.esperando ? tx("Waiting…", "En espera…") : e.activa ? tx("On", "Sí") : tx("Off", "No");
    if (b.textContent !== valor) b.textContent = valor;
  };
  aplicar({ activa: false });
  return { fila, texto, boton: b, aplicar };
}
export type FilaInterruptor = ReturnType<typeof crearFila>;
