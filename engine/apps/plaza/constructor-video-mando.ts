// Shared file timeline, not a local decoder or a live broadcast.
import { tx } from "../../packages/feature/src/idioma.ts";
import type { ClientSession } from "../../packages/client/src/index.ts";
import type { Res } from "./constructor-tipos.ts";
import { el } from "./dom.ts";
import { sesionLibro } from "./libro-contexto.ts";

type Accion = "play" | "pausa" | "posicion";
export type Mandos = {
  mandarVideo?(id: string, accion: Accion, ms?: number): Res;
  relojVideo?(id: string): { sonando: boolean; desdeMs: number; ms: number } | undefined;
};
const max = 2_000_000;

// The page supplies the same session to late panels via conectarLibro. Never use wall time.
function ahora() {
  const session: Partial<Pick<ClientSession, "relojServidorMs">> & ReturnType<typeof sesionLibro> | null = sesionLibro();
  return session?.relojServidorMs?.() ?? null;
}

export function mandoCompartido(c: Mandos, id: string, enviar: (accion: Accion, ms?: number) => void) {
  const titulo = el("legend"), nota = el("p"), estado = el("p"), tiempo = el("p");
  estado.setAttribute("role", "status");
  tiempo.setAttribute("role", "timer");
  const boton = () => el("button", { type: "button" });
  const play = boton(), pausa = boton(), ir = boton();
  const etiqueta = el("span"), exacta = el("span");
  const barra = el("input", { type: "range", min: "0", max: "60", step: "0.001", value: "0" });
  const valor = el("input", { type: "number", min: "0", max: String(max), step: "0.001", inputMode: "decimal" });
  const caja = el("fieldset", {}, titulo, nota, estado, tiempo, play, pausa,
    el("label", {}, etiqueta, barra), el("label", {}, exacta, valor), ir);
  caja.style.minWidth = "0";
  barra.style.width = "100%";
  valor.style.maxWidth = "100%";
  for (const control of [play, pausa, ir, barra, valor]) control.style.minHeight = "44px";
  function validar() {
    const s = Number(valor.value);
    ir.disabled = !valor.value || !Number.isFinite(s) || s < 0 || s > max;
  }
  validar();
  valor.addEventListener("input", validar);
  ir.addEventListener("click", () => {
    validar();
    if (!ir.disabled) enviar("posicion", Math.round(Number(valor.value) * 1000));
  });
  play.addEventListener("click", () => enviar("play"));
  pausa.addEventListener("click", () => enviar("pausa"));
  // The range is a seek window, not a guessed duration. Keep it stable during a drag.
  function describir() {
    barra.setAttribute("aria-valuetext", `${barra.value} s`);
    etiqueta.textContent = tx(`Seek on release: ${barra.value} s `, `Situar al soltar: ${barra.value} s `);
  }
  let arrastrando = false;
  barra.addEventListener("input", () => { arrastrando = true; describir(); });
  barra.addEventListener("pointercancel", () => { arrastrando = false; });
  barra.addEventListener("blur", () => { arrastrando = false; });
  barra.addEventListener("change", () => {
    arrastrando = false;
    enviar("posicion", Math.round(Number(barra.value) * 1000));
  });
  function traducir(nombre: string) {
    titulo.textContent = tx(`Shared file · ${nombre}`, `Archivo compartido · ${nombre}`);
    nota.textContent = tx("Affects the source and all mirrors, not live streams or personal controls. Times are cumulative, not file duration.",
      "Afecta al origen y a todas las réplicas, no al directo ni a los mandos personales. El tiempo es acumulado, no la duración del archivo.");
    play.textContent = tx("Resume for everyone", "Reanudar para todos");
    pausa.textContent = tx("Pause for everyone", "Pausar para todos");
    exacta.textContent = tx("Absolute seconds (0–2000000) ", "Segundos absolutos (0–2000000) ");
    ir.textContent = tx("Seek for everyone", "Situar para todos");
    describir();
  }
  function actualizar() {
    const r = c.relojVideo?.(id);
    const texto = !r ? tx("Automatic loop or awaiting sync.", "Bucle automático o pendiente de sincronización.")
      : r.sonando ? tx("Shared clock running.", "Reloj compartido en marcha.") : tx("Shared clock paused.", "Reloj compartido en pausa.");
    if (estado.textContent !== texto) estado.textContent = texto;
    const t = r?.sonando ? ahora() : null;
    const ms = !r ? null : !r.sonando ? r.ms : t === null ? null : r.ms + Math.max(0, t - r.desdeMs);
    const linea = ms === null ? (r ? tx("Waiting for server time.", "Esperando la hora del servidor.") : "") : `${Math.floor(ms) / 1000} s`;
    if (tiempo.textContent !== linea) tiempo.textContent = linea;
    if (!arrastrando && document.activeElement !== barra) {
      const s = Math.min(max, Math.floor(ms ?? 0) / 1000);
      const limite = String(Math.min(max, (Math.floor(s / 60) + 1) * 60));
      if (barra.max !== limite) barra.max = limite;
      if (barra.value !== String(s)) { barra.value = String(s); describir(); }
    }
  }
  return { caja, traducir, actualizar, id };
}