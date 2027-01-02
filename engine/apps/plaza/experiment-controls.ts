// Both surfaces use the real wire buttons. A successful send is not a phase change.
import type { Experiment, constructor } from "../../features/objetos/client.ts";
import type { disparadores } from "../../features/disparadores/client.ts";
import { alAlcanceEnAltura } from "../../packages/feature/src/declaracion.ts";
import { tx } from "../../packages/feature/src/idioma.ts";

export type ExperimentSource = {
  builder: Pick<typeof constructor, "experiments" | "escuchar">;
  wires: Pick<typeof disparadores, "buttonState" | "pulsar" | "alCambiar">;
  here(): { x: number; y: number; z: number } | null;
};
const actions = ["iniciar", "pausar", "reiniciar", "cerrar"] as const;
type Action = typeof actions[number];

function reason(source: ExperimentSource, group: Experiment, action: Action) {
  if (action === "pausar" && group.fase !== "iniciar") return tx("Not running", "No está en marcha");
  if (action === "iniciar" && group.fase === action && !group.sinReloj) return tx("Already running", "Ya está en marcha");
  const button = source.wires.buttonState(group[action]);
  if (!button || button.tipo !== "boton") return tx("Button unavailable", "Botón no disponible");
  if (button.activa === false) return tx("Button switched off", "Botón apagado");
  if (button.agotado) return tx("Already used", "Uso agotado");
  if (button.enEspera) return tx("Cooling down", "En espera");
  const p = source.here();
  if (!p) return tx("Waiting for position", "Esperando posición");
  if (!(Number(button.alcance) > 0 && Math.hypot(p.x - Number(button.x), p.z - Number(button.z)) <= Number(button.alcance)) || !alAlcanceEnAltura(p.y, button.y)) {
    return tx(`Move closer: ${button.nombre}`, `Acércate: ${button.nombre}`);
  }
  return "";
}

export function experimentControls(source: ExperimentSource, notify: (message: string) => void) {
  return source.builder.experiments().map(group => {
    const phase = { sinDatos: tx("No command yet", "Sin orden aún"), iniciar: tx("Running", "En marcha"), pausar: tx("Paused", "En pausa"),
      reiniciar: tx("Reset", "Restaurado"), cerrar: tx("Closed", "Cerrado") }[group.fase];
    const status = group.sinReloj ? phase + tx(" · timer stopped", " · temporizador parado") : phase;
    const labels = {
      iniciar: group.sinReloj ? tx("Start timer", "Iniciar cuenta") : group.fase === "pausar" ? tx("Resume", "Reanudar") : tx("Start", "Iniciar"),
      pausar: tx("Pause", "Pausar"), reiniciar: tx("Reset", "Reiniciar"), cerrar: tx("Close", "Cerrar"),
    };
    return { id: group.id, status, controls: actions.map(action => ({
      label: labels[action], disabled: reason(source, group, action),
      press() {
        const current = source.builder.experiments().find(g => g.id === group.id);
        if (!current || current.fase !== group.fase || current.sinReloj !== group.sinReloj || current[action] !== group[action])
          return notify(tx("State changed. Check again.", "El estado cambió. Vuelve a comprobarlo."));
        const why = reason(source, current, action);
        if (why) return notify(why);
        const result = source.wires.pulsar(current[action]);
        if (!result.ok) notify(result.why ?? tx("Could not send", "No se pudo enviar"));
      },
    })) };
  });
}

export function experimentRows(source: ExperimentSource, notify: (message: string) => void) {
  return experimentControls(source, notify).flatMap(group => group.controls.map(control => ({
    texto: `${group.id} · ${group.status}`, detalle: control.disabled,
    botones: [{ texto: control.label, accion: control.press, ancho: 260, estilo: control.disabled ? "desactivado" as const : "accion" as const }],
  })));
}
