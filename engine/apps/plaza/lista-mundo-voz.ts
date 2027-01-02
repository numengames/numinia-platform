import { idiomaActivo, tx } from "../../packages/feature/src/idioma.ts";
import type { Reconocedor } from "./escribir-vr.ts";
import { textoErrorDictado } from "./escribir-vr-logica.ts";
import { anunciar } from "./paneles.ts";
import { icono } from "./iconos.ts";
import { montarTip } from "./tip.ts";

/** The name of an icon button, for readers and for the one tooltip. */
const nombrar = (b: HTMLElement, t: string): void => { montarTip(); b.setAttribute("aria-label", t); b.setAttribute("data-tip", t); };

type Pagina = {
  ia?: { lista(): { quien: number }[]; alCambiar(fn: () => void): () => void };
  llamar?: { puede(id: number): boolean; hablar(id: number): { ok: boolean; why?: string } };
};

let piezas: () => Record<string, unknown> = () => ({});
/** The page hands over what the assistant button uses (ia, llamar), asked each time a search box opens. */
export function conectarListaVoz(fuente: () => Record<string, unknown>): void { piezas = fuente; }

// Only while open. Dictation replaces the local query; nothing from it is sent to the assistant.
export function vozLista(caja: HTMLInputElement, grupo: HTMLElement): () => void {
  const w = window as Window & { SpeechRecognition?: new () => Reconocedor; webkitSpeechRecognition?: new () => Reconocedor };
  const C = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  // Only the two built-in icons use innerHTML, never a query or a world name.
  const micro = document.createElement("button");
  const nombre = tx("Search by voice", "Buscar por voz");
  let activo: Reconocedor | null = null;
  const terminar = () => {
    const r = activo; activo = null;
    if (r) { r.onresult = r.onerror = r.onend = null; r.abort(); }
    micro.setAttribute("aria-pressed", "false"); nombrar(micro, nombre);
    caja.placeholder = tx("Search…", "Buscar…");
  };
  terminar();
  if (typeof C === "function") {
    micro.type = "button"; micro.innerHTML = icono("microphone"); grupo.append(micro);
    micro.onclick = () => {
      if (activo) { activo.stop(); return; }
      try {
        const r = activo = new C();
        r.lang = idiomaActivo(); r.interimResults = r.continuous = false; r.maxAlternatives = 1;
        r.onresult = event => {
          const texto = event.results[0]?.[0]?.transcript.trim();
          terminar();
          if (texto) { caja.value = texto; caja.dispatchEvent(new Event("input")); }
        };
        r.onerror = e => { terminar(); const aviso = textoErrorDictado(e.error ?? "other"); if (aviso) anunciar(aviso); };
        r.onend = terminar;
        nombrar(micro, tx("Finish dictation", "Terminar dictado"));
        micro.setAttribute("aria-pressed", "true"); caja.placeholder = tx("Listening…", "Escuchando…");
        r.start();
      } catch { terminar(); anunciar(textoErrorDictado("other")); }
    };
  }
  const { ia, llamar } = piezas() as Pagina;
  const asistente = document.createElement("button"); asistente.type = "button";
  nombrar(asistente, tx("Open assistant", "Abrir el asistente"));
  asistente.innerHTML = icono("robot"); asistente.append(tx("AI", "IA"));
  const disponible = () => ia?.lista().find(x => llamar?.puede(x.quien));
  function actualizar() {
    if (!disponible()) asistente.remove();
    else if (!grupo.contains(asistente)) grupo.append(asistente);
  }
  asistente.onclick = () => {
    const x = disponible(); if (!x || !llamar) { actualizar(); return; }
    const r = llamar.hablar(x.quien); if (!r.ok && r.why) anunciar(r.why);
  };
  const baja = ia?.alCambiar(actualizar);
  return () => { baja?.(); terminar(); };
}
