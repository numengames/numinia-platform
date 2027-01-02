// dardos: the way in from afar. A board whose world turned `remoto` on (dardos.json) takes players who are NOT at its throwing
// line: from a real wall (AR) or from a flat screen. Until now the only way to such a board was the test hook; this is the
// real one: while the page knows a remote board (every `remoto` board is known to everybody, wherever they stand) a chip
// «Dardos: jugar en <diana>» with its state («Esperando rival 1/2», «Libre», «Partida en marcha») sits on the page; it opens the
// darts view in its lobby (apps/plaza/dardos.ts: «Jugar desde aquí» / «En tu pared (AR)»). The server still decides who may join.
// Pure part first (tests: test/dardos-unirse.test.ts), the little DOM piece after it.

import { tx, ligar } from "../../packages/feature/src/idioma.ts";
import { fila } from "./piezas.ts";
import { teclaDeBoton } from "./interruptor-ui.ts";
import { cadaVisible } from "../../packages/client/src/cada-visible.ts"; // principle 2: no repaint wake-ups while the page is hidden
export type SitioU = { id: string; nombre: string; x: number; z: number; radio: number; ocupado: boolean; duelo?: boolean; remoto?: boolean; espera?: boolean; jugadores?: number; equipos?: number };
export type Entrada = {
  id: string; nombre: string;
  /** «Dardos: jugar en Diana de la Torre» */ titulo: string;
  /** «Esperando rival · 1/2» */ estado: string;
  /** somebody can sit down now */ libre: boolean;
  /** somebody waits for a rival (listed first) */ espera: boolean;
};

/** You are «at» a board (its E prompt works) within its throwing radius plus this many metres: no chip then. */
export const CERCA_EXTRA_M = 1.5;
export const tituloEntrada = (nombre: string): string => tx(`Darts: play at ${nombre || "the board"}`, `Dardos: jugar en ${nombre || "la diana"}`);

/** What a remote board offers right now, from its shared state. Pure. */
export function estadoEntrada(s: Pick<SitioU, "ocupado" | "duelo" | "espera" | "jugadores" | "equipos">): { texto: string; libre: boolean } {
  const n = s.jugadores ?? 0, max = s.equipos ?? 2;
  if (!s.duelo) return s.ocupado ? { texto: tx("Someone is throwing", "Alguien está tirando"), libre: false } : { texto: tx("Free", "Libre"), libre: true };
  if (s.espera && n >= max) return { texto: tx("Full · about to start", "Completa · va a empezar"), libre: false };
  if (s.espera) return { texto: n <= 1 && max === 2 ? tx("Waiting for a rival · 1/2", "Esperando rival · 1/2") : tx(`Waiting for players · ${n}/${max}`, `Esperando jugadores · ${n}/${max}`), libre: true };
  if (s.ocupado) return { texto: tx("Match under way", "Partida en marcha"), libre: false };
  return { texto: max > 2 ? tx(`Free · up to ${max} players`, `Libre · hasta ${max} jugadores`) : tx("Free · be the first", "Libre · sé el primero"), libre: true };
}

/** The remote boards to offer to somebody standing at `yo` (null = unknown): the ones with somebody waiting first, then the free
 *  ones, then the busy ones; none for a board you stand at (its «E» prompt is already there). Pure. */
export function entradas(sitios: readonly SitioU[], yo: { x: number; z: number } | null): Entrada[] {
  const orden = (e: Entrada) => (e.espera ? 0 : e.libre ? 1 : 2);
  return sitios
    .filter((s) => s.remoto === true && !(yo && Math.hypot(yo.x - s.x, yo.z - s.z) <= s.radio + CERCA_EXTRA_M))
    .map((s): Entrada => { const e = estadoEntrada(s); return { id: s.id, nombre: s.nombre, titulo: tituloEntrada(s.nombre), estado: e.texto, libre: e.libre, espera: !!s.duelo && !!s.espera }; })
    .sort((a, b) => orden(a) - orden(b));
}

/** True when a board is farther than its throwing line (the camera must not turn to face it, and the join says `lejos`). */
export const estaLejos = (s: { x: number; z: number; radio: number }, yo: { x: number; z: number } | null): boolean => !yo || Math.hypot(yo.x - s.x, yo.z - s.z) > s.radio + CERCA_EXTRA_M;

const CSS = `
#dardos-unirse { position: fixed; left: 50%; top: 64px; transform: translateX(-50%); z-index: 29; width: min(92vw, 350px); max-height: max(160px, 38dvh); overflow: auto; padding: 0 var(--n-e2); }
#dardos-unirse[hidden] { display: none; }
@media (max-width: 600px) { #dardos-unirse { top: calc(var(--st, 0px) + 76px); } }
@media (orientation: portrait) { html[data-aparato^="movil"]:has(#voz-qa.visible) #dardos-unirse { top: calc(max(env(safe-area-inset-top, 0px), var(--zs-t, 0px)) + 250px); } } /* a QA session on a phone held upright: under the QA console (voz-qa.ts) and the event card, so «Terminar QA» can always be pressed */
#dardos-unirse button:disabled { color: var(--n-texto2); cursor: not-allowed; }
#dardos-unirse button:focus-visible { outline-offset: -2px; }`;

export type Ctl = { sitios(): SitioU[]; alCambiar(fn: (que: string) => void): () => void };

/** The chip(s) on the page. `ocupado()`: true while the darts view or a match or AR/VR already has the player (no chip then);
 *  `abrir(id)`: the click (opens the lobby of that board). `yo()`: where the player stands. */
export function montarEntrada(o: { dardos: Ctl; yo: () => { x: number; z: number } | null; ocupado: () => boolean; abrir: (id: string) => void }) {
  if (!document.getElementById("dardos-unirse-css")) { const st = document.createElement("style"); st.id = "dardos-unirse-css"; st.textContent = CSS; document.head.appendChild(st); }
  const caja = document.createElement("section"); caja.id = "dardos-unirse"; caja.hidden = true; ligar(caja, "aria-label", "Darts: play from afar", "Dardos: jugar desde lejos");
  caja.addEventListener("pointerdown", (e) => e.stopPropagation()); // not a joystick touch, nor a camera drag
  caja.addEventListener("keydown", e => { if (teclaDeBoton(e)) e.stopPropagation(); });
  caja.tabIndex = -1;
  document.body.appendChild(caja);
  let firma = "";
  const refrescar = (): Entrada[] => {
    const l = o.ocupado() ? [] : entradas(o.dardos.sitios(), o.yo());
    const f = JSON.stringify(l);
    if (f !== firma) { // repaint only when something changed
      const foco = caja.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.sitio : undefined;
      firma = f; caja.textContent = "";
      for (const e of l) {
        const b = fila({ nombre: e.titulo, sub: e.estado, va: e.libre, datos: { sitio: e.id }, alPulsar: () => { if (e.libre) o.abrir(e.id); } });
        if (!e.libre) { b.setAttribute("aria-disabled", "true"); b.disabled = true; }
        caja.append(b);
        if (foco === e.id) b.focus({ preventScroll: true });
      }
    }
    const mostrar = caja.hidden && l.some(e => e.libre);
    caja.hidden = l.length === 0;
    if (mostrar && document.activeElement === document.body) caja.focus({ preventScroll: true });
    return l;
  };
  o.dardos.alCambiar(() => refrescar());
  const reloj = cadaVisible(refrescar, 1000); // the player's own steps (near a board = no chip), the HUD opening and AR ending change nothing in the controller
  refrescar();
  return { refrescar, lista: () => entradas(o.dardos.sitios(), o.yo()), caja, parar: () => reloj.parar() };
}
