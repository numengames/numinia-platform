// J5 on the page: the quest book (key J or the «Misiones» button): active quests with their steps, «Seguir» (a column
// of light over the target, and the map gets it from objetivos()), «Abandonar», and the completed ones with what they
// gave. Plus a small line with the tracked step at the top of the screen and a short note when something happens.
// Everything is real HTML (buttons, headings, lists): keyboards and screen readers use it as is.
// Steps of a grupo (U14) are done in any order: all the ones still to do of the current block show as «now», and the
// top line shows the block's counter («Piezas reunidas 1/3») and the nearest of them.
// U14 (3), the TRG26 spec's states: every step is done (a green check, dimmed), to do now (a marker in the world's
// emphasis colour, full strength) or locked (a lock, dimmed: it comes after the current block). The book opens by
// itself when you accept a quest, once the conversation has closed — never in VR (its panel lists the same states) and
// without taking the keyboard (you keep walking; J or «Cerrar» closes it). Getting a thing puts its icon in the note,
// and every step done plays a short positive sound.
// U14 (5): a step that still waits shows locked with its countdown («· en 7 s», in the book and the top line), and a
// sequence the server sent you (features/misiones/secuencia.ts) has its lines read aloud and its house sounds played.
import { teclas } from "./teclas.ts";
import { teclaPuerta } from "./tecla-puerta.ts";
import { escribiendo } from "./interactuar.ts";
import { icono } from "./iconos.ts";
import { anunciar, flotante } from "./paneles.ts";
import { hacerArrastrable } from "./arrastrar.ts";
import { registrarEnPagina, ventanas } from "./ventanas.ts";
import { tx, ligar, alCambiarIdioma } from "../../packages/feature/src/idioma.ts";
import { esTactil, perfil } from "./perfil-aparato.ts"; // U25: touch controls or not, one answer for the whole page
import { cercaDeAlguien } from "../../packages/client/src/movil.ts"; // U24: no «pulsa E» on a phone
import { audio } from "../../packages/render/src/audio/nucleo.ts"; // S1: one audio graph for the whole engine
import type { Evaluacion } from "./evaluacion-tarjeta.ts"; // P13: the end card of a completed quest that has `evaluacion` (features/misiones/client.ts EvaluacionVista); the card itself is a lazy chunk
import { pintarCerrar } from "./cerrar.ts";
import { lineaDeGrupo, lineaDePaso } from "./ahora.ts"; // A6: the distance goes right after the star, so «…» never eats it

import type { Conversacion } from "./libro-aventuras-lista.ts";
import { sesionLibro } from "./libro-contexto.ts";
import { informeJugador } from "./informe.ts";
import { cadaVisible } from "../../packages/client/src/cada-visible.ts"; // principle 2: no repaint wake-ups while the page is hidden
import { el, ocultar } from "./dom.ts";
import { pedirAventura, ponerEnSeguimiento } from "./seguimiento-datos.ts";

export type Res = { ok: true } | { ok: false; why: string };
export type Paso = { n: number; texto: string; pista?: string; instruccion?: string; hecho: boolean; donde: string; tipo?: string; que?: string; espera?: number; listoEn?: number };
export type Mision = { id: string; titulo: string; descripcion: string; estado: "activa" | "hecha"; paso: number; pasos: number; seguida: boolean; recompensa: string; lista: Paso[]; pistas?: false; evaluacion?: Evaluacion };
export type Objetivo = { mision: string; paso: number; nombre: string; texto: string; x: number; z: number; seguida: boolean };
export type Grupo = { nombre: string; hechos: number; total: number };
export type Ctl = {
  libro(): Mision[]; objetivos(): Objetivo[]; senalados?(): Objetivo[]; seguir(id: string): Res; abandonar(id: string): Res; estado: { nota: string }; // P3: senalados = the objectives that point (a quest with pistas:false has none)
  bookComplete?(): boolean;
  resumen(): { seguida: { mision: string; grupo: Grupo | null } | null };
  dialogo(): Conversacion | null;
  marcas?(): { tiene: string[] };
  catalogo?(): readonly { mision: string; titulo: string; pasos: number; pnj: string; recomendada?: true }[]; // misiones@16: what the world offers me now
  practica?(): { mision: string; paso: number } | null;
  practicable?(mision: string, n: number): boolean;
  practicar?(mision: string, paso: number): Res;
  ofrece?(feature: string, key: string): boolean;
  alCambiar(fn: (que: "libro" | "dialogo" | "nota") => void): unknown;
  alSecuencia?(fn: (s: { tipo: string; texto?: string; sonido?: string }) => void): unknown; // U14 (5)
};
export type Lugar = { beacon(x: number, z: number, text: string, ms: number): void; rayoDestello?(): void; vr?: { active: boolean } };
/** Hear every event the server sends this page (main.ts: session.features.tap): the book wants «aceptada» and «avance». */
type Oir = (fn: (feature: string, event: string, msg: Record<string, unknown>) => void) => void;

/** How long the column of light stays when you start following something (it costs drawing: phones stay cool). */
export const BALIZA_MS = 15_000;

/** A step's state in the book and in the VR panel (the TRG26 spec, §3: completado, disponible, pendiente/bloqueado). */
export type EstadoPaso = "hecho" | "ahora" | "bloqueado";
/** How each state reads: the word for screen readers (aria-label), the house icon on the page («ahora» is a dot drawn
 * by tema.css in the world's emphasis colour) and the mark on the VR panel (plain glyphs, no emoji font). */
export const ESTADOS: Record<EstadoPaso, { dice: string; icono: string; vr: string }> = {
  hecho: { get dice() { return tx("Done", "Hecho"); }, icono: "check", vr: "✓" },
  ahora: { get dice() { return tx("Now", "Ahora"); }, icono: "", vr: "→" },
  bloqueado: { get dice() { return tx("Locked", "Bloqueado"); }, icono: "lock-key", vr: "□" },
};
/** «<quest>:<step>» of every step to do now — the controller's objetivos(): every step still to do of each active
 * quest's current block (a grupo: several at once). */
export const ahorasDe = (obs: readonly { mision: string; paso: number }[]): Set<string> => new Set(obs.map((x) => `${x.mision}:${x.paso}`));
/** Done (or the quest is complete: all its steps are done); to do now; otherwise locked: still to do, after the current
 * block (it opens when the block before it is done) or, U14 (5), in it but still waiting (`espera`: it opens by itself). */
export function estadoPaso(m: { id: string; estado: string; paso?: number }, s: { n: number; hecho: boolean }, ahoras: ReadonlySet<string>): EstadoPaso {
  if (s.hecho || m.estado === "hecha") return "hecho";
  if (ahoras.has(`${m.id}:${s.n}`)) return "ahora";
  // H3: a step that is done by doing something (`hace`: open Construir, move, tick a box…) has no place in the world, so the
  // controller's objetivos() never lists it. When the quest has NO step to do «now» there, the current step is the one the
  // server says (`paso`): without this every step of such a quest read «Bloqueado» in the book, even the one you must do.
  const conLugar = [...ahoras].some((k) => k.startsWith(`${m.id}:`));
  return !conLugar && m.paso !== undefined && s.n === m.paso ? "ahora" : "bloqueado";
}

/** Accepting a challenge never schedules a window, even while a conversation is open. */
export const pideLibro = (event: string, vr: boolean) => event === "abrirLibro" && !vr;

/** Whether a step done means you got a thing (the note then shows the item icon): someone gave it to you (the server
 * says «Has recibido: …» or «You received: …», U14) or you took it (a `coge` step: its note is the step's own text). */
export function esObjeto(texto: string, m: { lista: readonly Paso[] } | undefined): boolean {
  return /^(Has recibido|You received): /.test(texto) || !!m?.lista.some((s) => s.tipo === "coge" && s.texto === texto);
}

/** MIS-017: what was achieved in each quest, read from the book alone. One step turning done while the page watches is
 * named. The server does not send the order of a grupo's steps, so with several done on first sight (a reload) or turning
 * done at once, it says how many: the highest number is not necessarily the last one. It announces nothing; events are never
 * sent again on reconnect. A book still arriving is ignored. */
export function crearHilo() {
  const vistos = new Map<string, Set<number>>(), ultimo = new Map<string, number>();
  return {
    /** The text of that step, or the count of done steps ("" = none done yet). */
    hecho(m: { id: string; pasos: number; lista: readonly Paso[] }): string {
      if (m.lista.length !== m.pasos) return "";
      const hechos = m.lista.filter((s) => s.hecho), antes = vistos.get(m.id);
      const nuevos = hechos.filter((s) => !antes?.has(s.n));
      if (nuevos.length === 1) ultimo.set(m.id, nuevos[0].n);
      else if (nuevos.length) ultimo.delete(m.id);
      vistos.set(m.id, new Set(hechos.map((s) => s.n)));
      const uno = hechos.find((s) => s.n === ultimo.get(m.id));
      return uno?.texto ?? (hechos.length ? tx(`${hechos.length} of ${m.pasos} steps`, `${hechos.length} de ${m.pasos} pasos`) : "");
    },
  };
}
/** MIS-017: the two parts of the persistent line. `donde` = what the page already worked out as next (with place and
 * distance; "" when it has none: a step with no place, such as `hace`, still shows its text). With no active quest it says
 * which one was closed; its evaluation card, if the server sent one, is named apart from the closing. */
export function lineaPersistente(libro: readonly Mision[], hilo: ReturnType<typeof crearHilo>, donde: string): { siguiente: string; hecho: string } {
  const activas = libro.filter((m) => m.estado === "activa");
  const confirmados = new Map(activas.map((m) => [m.id, hilo.hecho(m)])); // every active quest is watched, followed or not
  const seg = activas.find((m) => m.seguida);
  if (seg) {
    const s = seg.lista.find((x) => x.n === seg.paso), h = confirmados.get(seg.id);
    return { siguiente: donde || (s ? `★ ${seg.titulo} (${s.n + 1}/${seg.pasos}): ${s.texto}` : ""), hecho: h ? tx(`✓ Done: ${h}`, `✓ Conseguido: ${h}`) : "" };
  }
  const cerrada = activas.length ? undefined : libro.filter((m) => m.estado === "hecha").pop();
  if (!cerrada) return { siguiente: donde, hecho: "" };
  return { siguiente: tx(`✓ Adventure closed: ${cerrada.titulo}`, `✓ Aventura cerrada: ${cerrada.titulo}`), hecho: cerrada.evaluacion ? tx("Evaluation card in the book", "Tarjeta de evaluación en el libro") : "" };
}

/** S6: the house sounds are FILES now (`features/sonido/catalogo.json`, all CC0), played on the audio core's
 * «interfaz» bus and WITHOUT a panner: a notice lives in the head, not in the world. These oscillator notes stay as
 * the **fallback** for when the catalogue is not there yet (the first seconds of the page, a browser with no Web
 * Audio, a world that does not serve `/sonidos.json`): per sound a wave and its notes [Hz, start s, length s]. Every
 * notice keeps its text in the announcement, catalogue or not (XAUR, WCAG 2.2): whoever does not hear, reads. */
export const NOTAS_CASA: Record<string, { onda: OscillatorType; notas: [number, number, number][] }> = {
  exito: { onda: "triangle", notas: [[523.25, 0, 0.1], [659.25, 0.08, 0.1], [783.99, 0.16, 0.24]] },
  magia: { onda: "sine", notas: [[783.99, 0, 0.14], [1046.5, 0.07, 0.14], [1318.51, 0.14, 0.16], [1567.98, 0.21, 0.4]] },
  campana: { onda: "sine", notas: [[880, 0, 1.1], [1760, 0, 0.5], [2637, 0, 0.25]] },
  suave: { onda: "sine", notas: [[659.25, 0, 0.22]] },
  aviso: { onda: "triangle", notas: [[880, 0, 0.12], [880, 0.18, 0.12]] },
  error: { onda: "triangle", notas: [[233.08, 0, 0.14], [196, 0.14, 0.26]] },
  paso: { onda: "triangle", notas: [[392, 0, 0.07]] },
};
/** The step-done notes (Hz, start s, length s): C5 E5 G5 rising. */
export const NOTAS_EXITO: readonly (readonly [number, number, number])[] = NOTAS_CASA.exito.notas;
/** U14 (6): «Misión completada» — a C major chord (C5 E5 G5 C6) held under a second, coming in just after the three
 * notes of the step that completed the quest (both arrive in the same moment): one short fanfare, no file to load. */
export const ACORDE_COMPLETADA: readonly (readonly [number, number, number])[] = [[523.25, 0.3, 0.9], [659.25, 0.3, 0.9], [783.99, 0.3, 0.9], [1046.5, 0.3, 0.9]];
/** S6: the catalogue of the house, as `sonarCasa` needs it. Injectable so a test can play without Web Audio. */
export type CatalogoCasa = { listo(): boolean; casa(nombre: string): string | null; suena(p: { id: string; donde?: null; texto?: string; bus?: "interfaz"; gain?: number }): boolean; fila?(id: string): unknown };
/** S6: which catalogue `sonarCasa` asks first. The page sets it once (apps/plaza/main.ts); a test puts a fake one. */
let catalogoCasa: CatalogoCasa | null = null;
export function ponerCatalogoCasa(c: CatalogoCasa | null): void { catalogoCasa = c; }

/** Play one house sound at the settings' general × notices volume (0 = silent). Returns whether it sounded.
 *  `salida` (S1) is the audio core's «interfaz» bus: when it is there, the person's volume lives in the graph's VCA
 *  (packages/render/src/audio/nucleo.ts) and is not applied twice here.
 *  S6: the FILE first (the catalogue's `ui-*`, on the «interfaz» bus and with no panner: a notice is in your head);
 *  the oscillator notes only when the catalogue cannot (no table yet, no audio, an id it does not know). */
export function sonarCasa(ctx: () => AudioContext | null, ajuste: (id: string) => unknown, sonido = "exito", salida?: (c: AudioContext) => AudioNode | null): boolean {
  if (sonarDelCatalogo(sonido)) return true;
  const s = NOTAS_CASA[sonido];
  return !!s && sonar(ctx, ajuste, s.onda, s.notas, 0.2, salida);
}
export function sonarCompletada(ctx: () => AudioContext | null, ajuste: (id: string) => unknown, salida?: (c: AudioContext) => AudioNode | null): boolean {
  return sonarAviso("completada", ctx, ajuste, salida);
}

/** t_d7411a07: the three quest notices that have a sound of their own — the quest is received (accepted), a delivery step is
 * done, the quest is completed. The world picks the sound of each from the catalogue (`ficha.json` → `audio.avisos`); a silent
 * one is `""`. Step-by-step progress is not one of these notices: it has its own short feedback (crearSonidoAvance). */
export const AVISOS_MISION = ["recibida", "entregada", "completada"] as const;
export type AvisoMision = (typeof AVISOS_MISION)[number];
export type AvisosMundo = Partial<Record<AvisoMision, string>>;
/** The house default of each notice (ids of `features/sonido/catalogo.json`), when the world says nothing. */
export const SONIDO_AVISO_DEF: Readonly<Record<AvisoMision, string>> = { recibida: "ui-confirmar", entregada: "coger-soltar", completada: "ui-logro" };
/** The oscillator notes of each notice, only for when the catalogue is not there (see NOTAS_CASA). */
const NOTAS_AVISO: Record<AvisoMision, { onda: OscillatorType; notas: readonly (readonly [number, number, number])[]; fuerza: number }> = {
  recibida: { ...NOTAS_CASA.magia, fuerza: 0.2 }, entregada: { ...NOTAS_CASA.exito, fuerza: 0.2 }, completada: { onda: "triangle", notas: ACORDE_COMPLETADA, fuerza: 0.07 },
};
/** Which notice an event of the server is, if any: «aceptada» = recibida; «avance» of a step of type `entrega` = entregada;
 * «completada» = completada. No other step is a notice. `libro` is the page's book (the step is found by its own text). */
export function avisoDeEvento(event: string, msg: Record<string, unknown>, libro: readonly { id: string; lista: readonly { texto: string; tipo?: string }[] }[]): AvisoMision | null {
  if (event === "aceptada") return "recibida";
  if (event === "completada") return "completada";
  if (event !== "avance") return null;
  const texto = String(msg.texto ?? "");
  return libro.find((m) => m.id === String(msg.mision))?.lista.some((x) => x.texto === texto && x.tipo === "entrega") ? "entregada" : null;
}
/** MIS-017: how long the progress sound waits for a quest notice of the same server burst, which would replace it. */
export const ESPERA_AVANCE_MS = 80;
/** MIS-017: the general «a step is done» sound. One per burst of `avance` events, and none when a quest notice (received,
 * delivered, completed, silenced by the world or not) comes with it: that step already has its feedback. */
export function crearSonidoAvance(sonar: () => void): (event: string, aviso: AvisoMision | null) => void {
  let pendiente: ReturnType<typeof setTimeout> | undefined, hito: ReturnType<typeof setTimeout> | undefined;
  return (event, aviso) => {
    if (aviso) {
      clearTimeout(pendiente); clearTimeout(hito); pendiente = undefined;
      hito = setTimeout(() => { hito = undefined; }, ESPERA_AVANCE_MS);
    } else if (event === "avance" && !hito) pendiente ??= setTimeout(() => { pendiente = undefined; sonar(); }, ESPERA_AVANCE_MS);
  };
}
let avisosMundo: AvisosMundo = {};
/** The page sets the world's choices once, from /status (`audio.avisos`); anything that is not a notice name or a text is left out. */
export function ponerAvisosMundo(a: unknown): void {
  avisosMundo = {};
  if (!a || typeof a !== "object" || Array.isArray(a)) return;
  for (const n of AVISOS_MISION) { const v = (a as Record<string, unknown>)[n]; if (typeof v === "string") avisosMundo[n] = v; }
}
/** Which catalogue id a notice plays: the world's choice, else the house default; null = silent (the world said `""`). */
export function sonidoDeAviso(aviso: AvisoMision, mundo: AvisosMundo = avisosMundo, catalogo: CatalogoCasa | null = catalogoCasa): string | null {
  const v = mundo[aviso];
  if (v === "") return null;
  if (v) return v;
  return (aviso === "completada" ? catalogo?.casa("completada") : null) ?? SONIDO_AVISO_DEF[aviso];
}
/** Default «Effects» (80) over default «Notices» (100): what moves to the notices bus keeps the level it had. */
const COMO_EFECTOS = 0.8;
/** Play a quest notice: the world's catalogue sound (or the house default) in the head on the «interfaz» bus; the oscillator
 * notes only when the catalogue cannot (no table yet, no audio, an id it does not know or one with no file). Returns whether it sounded. */
export function sonarAviso(aviso: AvisoMision, ctx: () => AudioContext | null, ajuste: (id: string) => unknown, salida?: (c: AudioContext) => AudioNode | null): boolean {
  const id = sonidoDeAviso(aviso);
  if (id === null) return false; // the world silenced it; the text still reaches the notices region
  const c = catalogoCasa;
  if (c?.listo()) {
    const fila = c.fila ? (c.fila(id) as { fuente?: string; bus?: string } | null) : { fuente: "fichero" };
    // a notice follows the «Notices» slider even when its file belongs to another bus (effects at 0 must not mute it)
    const aAvisos = fila?.bus && fila.bus !== "interfaz" ? { bus: "interfaz" as const, gain: COMO_EFECTOS } : {};
    if (fila?.fuente === "fichero") { try { return c.suena({ id, donde: null, ...aAvisos }); } catch { /* the notes below */ } } // a file: it sounded, or its cooldown cut it — the notes never stack on it
  }
  const n = NOTAS_AVISO[aviso];
  return sonar(ctx, ajuste, n.onda, n.notas, n.fuerza, salida);
}
/** S6: try the house catalogue for this notice name. `donde: null` = no panner, in the head. */
function sonarDelCatalogo(nombre: string): boolean {
  const c = catalogoCasa;
  if (!c?.listo()) return false;
  const id = c.casa(nombre);
  if (!id) return false;
  try { return c.suena({ id, donde: null }); } catch { return false; }
}
function sonar(ctx: () => AudioContext | null, ajuste: (id: string) => unknown, onda: OscillatorType, notas: readonly (readonly [number, number, number])[], fuerza: number, salida?: (c: AudioContext) => AudioNode | null): boolean {
  try {
    const c = ctx();
    if (!c) return false;
    const destino = salida?.(c) ?? null;
    // the ids carry their group («sonido.general», not «general»): the settings registry indexes them as
    // `${grupo}.${nombre}` (packages/client/src/ajustes.ts), so a bare name read undefined and nothing ever moved
    const vol = destino ? fuerza : (Number(ajuste("sonido.general") ?? 80) / 100) * (Number(ajuste("sonido.avisos") ?? 100) / 100) * COMO_EFECTOS * fuerza;
    if (!(vol > 0)) return false;
    if (c.state === "suspended") void c.resume().catch(() => {});
    const t = c.currentTime;
    for (const [f, t0, dur] of notas) {
      const o = c.createOscillator(), g = c.createGain();
      o.type = onda; o.frequency.value = f;
      g.gain.setValueAtTime(0, t + t0); g.gain.linearRampToValueAtTime(vol, t + t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.001, t + t0 + dur);
      o.connect(g).connect(destino ?? c.destination); o.start(t + t0); o.stop(t + t0 + dur + 0.05);
    }
    return true;
  } catch { return false; } // no audio here: the note and the screen reader still say it
}
/** U14 (5): how many seconds a step still waits on this page's clock — 0 = none; at least 1 until the server sends the
 * book that opens it. */
export const segundosDe = (s: { espera?: number; listoEn?: number }, ahora = performance.now()): number =>
  (s.espera ? Math.max(1, Math.ceil(((s.listoEn ?? 0) - ahora) / 1000)) : 0);

/** U14 (6), the TRG26 spec §6/§12: how long the «Misión completada» banner stays (it never takes the keyboard). */
export const BANNER_MS = 4000;
/** The names of the rewards inside a `completada` event's `recompensa` («Insignia «Sello del Artífice · TRG26»» → that
 * name); the text itself when it names none that way. */
export function insigniasDe(recompensa: string): string[] {
  const nombres = [...recompensa.matchAll(/«([^«»]+)»/g)].map((m) => m[1].trim()).filter(Boolean);
  return nombres.length ? nombres : recompensa.trim() ? [recompensa.trim()] : [];
}

/** N10: each reward in a `completada` text with its kind («Objeto «Brújula»» → objeto; «Insignia «…»» or a bare name → insignia). */
export function recompensasDe(recompensa: string): { tipo: "insignia" | "objeto"; nombre: string }[] {
  const xs = [...recompensa.matchAll(/(Objeto|Item|Insignia|Badge)?\s*«([^«»]+)»/g)].map((m) => ({ tipo: m[1] === "Objeto" || m[1] === "Item" ? "objeto" as const : "insignia" as const, nombre: m[2].trim() })).filter((x) => x.nombre);
  return xs.length ? xs : insigniasDe(recompensa).map((nombre) => ({ tipo: "insignia" as const, nombre }));
}

/** «a 12 m al norte» (−z is north, the way the camera looks when you arrive). */
export function rumbo(dx: number, dz: number): string {
  const d = Math.hypot(dx, dz);
  if (d < 2) return tx("here", "aquí");
  const ns = dz > 0 ? tx("south", "sur") : tx("north", "norte"), ew = dx > 0 ? tx("east", "este") : tx("west", "oeste");
  const lado = Math.abs(dx) > Math.abs(dz) * 2 ? ew : Math.abs(dz) > Math.abs(dx) * 2 ? ns : tx(`${ns}${ew}`, `${dz > 0 ? "sur" : "nor"}${ew}`);
  return tx(`${Math.round(d)} m ${lado}`, `a ${Math.round(d)} m al ${lado}`);
}

/** One row of the book: the mark (an icon or the «now» dot, hidden from screen readers), the state in words for them,
 * the step and, while it is to do now, where; while it waits (U14 (5)), in how long it opens. */
function filaPaso(s: Paso, e: EstadoPaso): HTMLLIElement {
  const d = ESTADOS[e], donde = e === "ahora" ? s.donde : "", falta = e === "bloqueado" ? segundosDe(s) : 0;
  const li = el("li", { className: `paso ${e}` });
  li.dataset.estado = e;
  li.setAttribute("aria-label", `${d.dice}: ${s.texto}${donde ? ` (${donde})` : ""}${falta ? tx(` (opens in ${falta} s)`, ` (se abre en ${falta} s)`) : ""}`);
  const marca = el("span", { className: "marca" });
  marca.setAttribute("aria-hidden", "true");
  if (d.icono) marca.innerHTML = icono(d.icono, 16); // a fixed house glyph, never text from the wire
  li.append(marca, el("span", { textContent: `${d.dice}: `, className: "solo-lector" }), el("span", { textContent: s.texto, className: "texto" }));
  if (donde) { const lugar = el("span", { className: "donde" }); lugar.append(el("span", { textContent: " (", className: "solo-lector" }), donde, el("span", { textContent: ")", className: "solo-lector" })); li.append(lugar); }
  if (falta) li.append(el("span", { textContent: tx(` · in ${falta} s`, ` · en ${falta} s`), className: "donde espera" }));
  return li;
}

export function montarLibro(c: Ctl, o: {
  boton: HTMLButtonElement; panel: HTMLElement; linea: HTMLElement; nota: HTMLElement; view: Lugar; here: () => { x: number; z: number } | null;
  oir?: Oir; ajuste?: (id: string) => unknown;
  /** Everybody's results, at the top of the book for whoever may direct (the server decides). */
  informe?: { puede(): boolean; abrir(): void; descargar(): void };
  /** U14 (6): the «Misión completada» banner (a polite live region, always in the page, empty when idle). */
  banner?: HTMLElement;
  /** P13: the end evaluation card (hidden until a quest with `evaluacion` is completed or «Ver evaluación» is pressed in the book). */
  evaluacion?: HTMLElement;
  /** H3 (Lumen redesign): the followed quest as a small card, shown only while building (tema.css), when the book and the
   * top line are hidden: what to do now, where, and how far along. The book is still the complete view. */
  ahora?: HTMLElement;
}) {
  const senalados = () => (c.senalados ?? c.objetivos)();
  const balizar = (ob: Objetivo | undefined) => { if (ob) o.view.beacon(ob.x, ob.z, ob.nombre, BALIZA_MS); };
  const tactil = esTactil();
  // the head stays (its close button keeps its focus across repaints); the body is the traveller's book (libro-vista.ts: a rail of
  // sections, Adventures first), a lazy chunk with its own look and faces. It paints from this controller's book and calls back for the
  // actions below; nothing here lost what the book did before (the top line, the notes, the column of light, VR, the announcements).
  const shortcut = () => teclas.etiqueta("misiones").replace(/^Ctrl\+/, "Control+");
  const titulo = ligar(el("h2"), "textContent", "Book", "Libro"), cerrar = pintarCerrar(el("button", { className: "cerrar" }), { tecla: shortcut }), cuerpo = el("div", { className: "cuerpo" });
  const cabeza = el("header", { className: "cabeza" });
  titulo.tabIndex = -1;
  // The keyboard shortcut skips the launcher. Give both focus paths the same non-live progress summary.
  if (o.linea.id) titulo.setAttribute("aria-describedby", o.linea.id);
  cerrar.type = "button";
  cabeza.append(titulo, cerrar);
  o.panel.replaceChildren(cabeza, cuerpo);
  const mover = hacerArrastrable(o.panel, cabeza, "numinia.panel.libro", flotante); // on a computer the book floats and moves by its head (arrastrar.ts); on a phone it stays a sheet
  registrarEnPagina({ id: "libro", familia: "libro", el: o.panel, titulo: () => titulo.textContent || "libro", abierta: () => !o.panel.hidden, cerrar: () => abrir(false) }); // ventanas.ts: stacked with the other windows, Escape closes the one in front
  type Vista = ReturnType<typeof import("./libro-vista.ts").crearVista>;
  let vista: Vista | undefined, vistaLista: Promise<Vista> | undefined;
  teclaPuerta("combate-panel", "combate", () => {
    void import("./libro-conjuros.ts").then(m => m.abrirCombate().click())
      .catch(() => anunciar(tx("Combat could not load; try again.", "No se ha podido cargar Combate; vuelve a probar.")));
  });
  const cargarVista = () => (vistaLista ??= import("./libro-vista.ts").then((m) => (vista = m.crearVista({
    panel: o.panel, cuerpo, titulo, libro: () => c.libro(), ahoras: () => ahorasDe(c.objetivos()),
    aventuras: {
      informe: o.informe,
      conversacion: () => c.dialogo(),
      catalogo: () => c.catalogo?.() ?? [],
      practice: {
        current: () => c.practica?.() ?? null,
        can: (id, n) => c.practicable?.(id, n) === true,
        start: (id, n) => c.practicar?.(id, n),
      },
      oferentes() {
        // A ! also marks a conversation required by a current step. Do not list it as another quest.
        const ids = new Set(c.marcas?.().tiene.filter(id => c.ofrece?.("pnj", id) !== false));
        const ahora = ahorasDe(senalados());
        for (const m of c.libro()) for (const s of m.lista) {
          if (s.que && ahora.has(`${m.id}:${s.n}`) && (s.tipo === "habla_con" || s.tipo === "recibe" || s.tipo === "entrega")) ids.delete(s.que);
        }
        return ids;
      },
      suscribir(repintar) {
        // The book arrives one event per step, followed by the marks. Batch the burst, not a polling clock.
        let cuadro = 0;
        const baja = c.alCambiar(que => {
          if (que !== "nota" && !cuadro) cuadro = requestAnimationFrame(() => { cuadro = 0; repintar(); });
        });
        return () => { if (typeof baja === "function") baja(); cancelAnimationFrame(cuadro); };
      },
      seguir: (id, seguida) => {
        const r = c.seguir(seguida ? "" : id);
        if (r.ok && !seguida) { ponerEnSeguimiento(id, true); balizar(senalados().find((x) => x.mision === id)); }
        return r;
      },
      abandonar: (id) => c.abandonar(id),
      verEvaluacion: tarjeta ? (id) => { void verEvaluacion(id, true); } : undefined,
      rumbo: (id) => {
        const yo = o.here(), obs = senalados().filter((x) => x.mision === id);
        if (!yo || !obs.length) return null;
        const ob = obs.reduce((p, q) => (Math.hypot(q.x - yo.x, q.z - yo.z) < Math.hypot(p.x - yo.x, p.z - yo.z) ? q : p));
        return { nombre: ob.nombre, texto: rumbo(ob.x - yo.x, ob.z - yo.z), dx: ob.x - yo.x, dz: ob.z - yo.z };
      },
      vacio: () => tx(`No adventures yet. To talk to a guide, ${cercaDeAlguien(perfil().clase)}.`, `Aún no tienes aventuras. Para hablar con un guía, ${cercaDeAlguien(perfil().clase)}.`),
    },
  }))).catch((e) => { vistaLista = undefined; throw e; }));
  const abierto = () => o.boton.getAttribute("aria-expanded") === "true"; // true from the press, while the chunk comes
  const pintar = () => { if (abierto()) vista?.pintar(); };
  let returnTo: HTMLElement | null = null;
  let opening = 0;
  /** Open or close it. Opened by hand (J, the button), the focus goes to its title; opened by itself, it stays where it
   * was (the keys keep walking). Closing, a focus left inside lets go. Every opening starts on Adventures, unless `seccion`
   * names another one (the sheet's «See them in the book» opens it on Badges). */
  const abrir = (si: boolean, foco = true, seccion?: Parameters<Vista["abrir"]>[0]) => {
    const request = ++opening;
    const active = document.activeElement;
    // Capture before the lazy import. Internal section changes keep the original launcher.
    if (si && !abierto()) returnTo = foco && active instanceof HTMLElement && active !== document.body && !o.panel.contains(active) ? active : null;
    o.boton.setAttribute("aria-expanded", String(si));
    if (!si) {
      const target = returnTo;
      returnTo = null;
      const inside = active instanceof HTMLElement && o.panel.contains(active);
      if (inside) active.blur();
      o.panel.hidden = true; ventanas.cerro("libro");
      if (inside && target) {
        // Countdown and progress updates may have replaced the tracker button.
        const origin = target.isConnected ? target : target.classList.contains("seg-fila")
          ? [...document.querySelectorAll<HTMLElement>("#seguimiento .seg-fila")].find(b => b.dataset.id === target.dataset.id) ?? document.querySelector<HTMLElement>("#seguimiento .seg-cabeza")
          : null;
        origin?.focus({ preventScroll: true });
      }
      return;
    }
    const mostrar = (v: Vista) => {
      if (request !== opening || !abierto()) return;
      ventanas.turno("libro"); o.panel.hidden = false; ventanas.abrio("libro", !flotante()); mover.recolocar(true); v.abrir(seccion); v.pintar();
      if (foco) titulo.focus({ preventScroll: true });
    };
    if (vista) mostrar(vista);
    else cargarVista().then(mostrar, () => {
      if (request !== opening) return;
      returnTo = null;
      o.boton.setAttribute("aria-expanded", "false"); anunciar(tx("The book could not be loaded. Try again.", "No se pudo cargar el libro. Inténtalo otra vez."));
    });
  };
  const precargar = () => { void cargarVista().catch(() => {}); }; // a moment after the first frame, so J answers at once
  if (typeof requestIdleCallback === "function") requestIdleCallback(precargar, { timeout: 8000 }); else setTimeout(precargar, 4000);
  alCambiarIdioma(() => pintar()); // the open book is written again in the new language
  teclas.alCambiar(() => {
    cerrar.setAttribute("aria-keyshortcuts", `${shortcut()} Escape`.trim());
    pintar();
  });
  // The Book button opens the index; J opens Adventures. A press the page makes itself (the sheet's «open the journal», the
  // phone map's «Adventures» tab) is not the person's press on the Book: it keeps opening Adventures.
  // With a mouse the button keeps its focus: `abrir` must see it as the place to come back to when the book closes.
  // On a touch screen it lets go, so no focus ring stays on the button after a tap.
  o.boton.addEventListener("click", (e) => { if (e.detail && tactil) o.boton.blur(); abrir(!abierto(), true, e.isTrusted ? "indice" : undefined); });
  cerrar.addEventListener("click", () => abrir(false));
  for (const x of [o.boton, o.panel]) x.addEventListener("pointerdown", (ev) => ev.stopPropagation()); // not a joystick touch
  addEventListener("keydown", (e) => {
    // Escape: ventanas.ts closes the window in front (the book when it is the one)
    if (!teclas.es(e, "misiones") || e.defaultPrevented || e.repeat || e.isComposing || escribiendo(e)) return;
    if (e.ctrlKey || e.metaKey) e.preventDefault();
    // A shortcut shown beside Adventures must take you there even from a different page of the open book.
    abrir(!abierto() || !cuerpo.querySelector('.lb-av[data-hoja="lista"]'));
  });

  // the column of light follows the tracked objective: a new step or a new tracked quest lights it again (the book
  // arrives in several messages, so an empty moment in between does not count as a change)
  let marcado = "";
  const revisarBaliza = () => {
    const ob = senalados().find((x) => x.seguida), firma = ob ? `${ob.mision}:${ob.paso}` : "";
    if (firma && firma !== marcado) { balizar(ob); marcado = firma; }
  };
  // H3: the card of the followed quest (a quest still active; else the first one). Repainted only when what it says changes.
  let firmaTarjeta = "";
  const pintarAhora = () => {
    const t = o.ahora;
    if (!t) return;
    const libro = c.libro(), m = libro.find((x) => x.seguida && x.estado === "activa") ?? libro.find((x) => x.estado === "activa");
    if (!m) { if (!t.hidden) { t.hidden = true; t.replaceChildren(); firmaTarjeta = ""; } return; }
    const ahoras = ahorasDe(c.objetivos());
    const estados = m.lista.map((s) => estadoPaso(m, s, ahoras));
    const firma = JSON.stringify([m.id, m.titulo, m.lista.map((s, i) => [s.texto, estados[i], s.donde, estados[i] === "bloqueado" ? segundosDe(s) : 0])]);
    if (firma === firmaTarjeta && !t.hidden) return;
    firmaTarjeta = firma;
    const hechos = estados.filter((e) => e === "hecho").length;
    const ahora = Math.min(hechos + 1, m.pasos), cab = el("p", { textContent: tx(`Current adventure · step ${ahora} of ${m.pasos}`, `Aventura en curso · paso ${ahora} de ${m.pasos}`), className: "cab" });
    const barra = el("div", { className: "barra" });
    barra.setAttribute("aria-hidden", "true");
    for (const e of estados) { const i = el("i"); i.className = e; barra.append(i); }
    const ol = el("ol", { className: "pasos" });
    m.lista.forEach((s, i) => ol.append(filaPaso(s, estados[i])));
    t.replaceChildren(cab, el("h2", { textContent: m.titulo }), barra, ol);
    t.hidden = false;
  };
  // the tracker under the map (several adventures at once): a lazy chunk, fetched with the first active adventure
  let seguimiento: ReturnType<typeof import("./seguimiento-panel.ts").crearSeguimiento> | undefined, trayendo = false;
  const pintarSeguimiento = () => {
    if (seguimiento) return seguimiento.pintar();
    if (trayendo || !c.libro().some((m) => m.estado === "activa")) return;
    trayendo = true;
    void import("./seguimiento-panel.ts").then((m) => {
      seguimiento = m.crearSeguimiento({
        libro: () => c.libro(), ahoras: () => ahorasDe(c.objetivos()),
        abrir: (id) => { pedirAventura(id); abrir(true, true, "aventuras"); },
        ver: () => abrir(true, true, "aventuras"),
      });
      seguimiento.pintar();
    }).catch(() => { trayendo = false; });
  };
  let notaHasta = 0;
  /** The short note in the middle of the screen; when you got a thing, with the item icon in place of the «✓». */
  const mostrarNota = (texto: string, objeto = false) => {
    if (objeto) { const i = el("span", { className: "objeto" }); i.innerHTML = icono("package", 18); o.nota.replaceChildren(i, texto.replace(/^✓ /, "")); }
    else o.nota.textContent = texto;
    o.nota.hidden = false; notaHasta = performance.now() + 4000;
  };
  // the tracked step in one line (on each change of the book and 4 times a second for the distance, only when the text
  // changes; not a live region: the distance changes too often to be read aloud — the book and the announcements carry
  // it for screen readers). Distance first (A6, ahora.ts). Inside a grupo: «★ Bianca, a 12 m al norte · Título · Piezas reunidas 1/3» (the nearest of
  // its steps to do, by the short name: «Bianca, la tejedora» → «Bianca», so the line stays short).
  // MIS-017: under what is next, what was last achieved. Rewritten only when either text changes.
  const hilo = crearHilo();
  let firmaLinea = "";
  const ponerLinea = (donde: string) => {
    const { siguiente, hecho } = lineaPersistente(c.libro(), hilo, donde), firma = `${siguiente}\n${hecho}`;
    if (firma !== firmaLinea) {
      firmaLinea = firma;
      o.linea.title = firma.trim();
      if (hecho) o.linea.replaceChildren(el("span", { className: "siguiente", textContent: siguiente }), " ", el("span", { className: "hecho", textContent: hecho }));
      else o.linea.textContent = siguiente;
    }
    ocultar(o.linea, !siguiente);
  };
  const linea = () => {
    const sinPistas = c.libro().find((x) => x.seguida && x.estado === "activa" && x.pistas === false);
    if (sinPistas) { // P3: it points at nothing — only the group and its counter (or the step), never a place or the nearest target
      const gr = c.resumen().seguida?.grupo, s = sinPistas.lista.find((x) => x.n === sinPistas.paso);
      const t = gr ? `★ ${gr.nombre} ${gr.hechos}/${gr.total}` : `★ ${sinPistas.titulo} (${sinPistas.paso + 1}/${sinPistas.pasos})${s ? `: ${s.texto}` : ""}`;
      ponerLinea(t);
      return;
    }
    const obs = senalados().filter((x) => x.seguida), m = obs[0] && c.libro().find((x) => x.id === obs[0].mision), yo = o.here();
    const g = m && c.resumen().seguida?.grupo;
    let t = "";
    if (m && g) {
      const cerca = yo ? obs.reduce((a, b) => (Math.hypot(b.x - yo.x, b.z - yo.z) < Math.hypot(a.x - yo.x, a.z - yo.z) ? b : a)) : null;
      t = lineaDeGrupo({ titulo: m.titulo, grupo: g.nombre, hechos: g.hechos, total: g.total, donde: cerca && yo ? `${cerca.nombre.split(",")[0]}, ${rumbo(cerca.x - yo.x, cerca.z - yo.z)}` : undefined });
    } else if (m) t = lineaDePaso({ titulo: m.titulo, n: obs[0].paso + 1, de: m.pasos, texto: obs[0].texto, donde: yo ? rumbo(obs[0].x - yo.x, obs[0].z - yo.z) : undefined });
    else { // U14 (5): the tracked quest's next step still waits: how long
      const seg = c.libro().find((x) => x.seguida && x.estado === "activa"), s = seg?.lista.find((x) => x.n === seg.paso), falta = s ? segundosDe(s) : 0;
      const gr = seg ? c.resumen().seguida?.grupo : null;
      if (seg && gr && gr.total > 0 && gr.hechos === gr.total) t = lineaDeGrupo({ titulo: seg.titulo, grupo: gr.nombre, hechos: gr.hechos, total: gr.total }); // the grupo is complete and the server holds it a moment (~2 s) before the next step: nothing is left to point at, the counter stays
      else if (seg && s && falta) t = `★ ${seg.titulo} (${s.n + 1}/${seg.pasos}): ${s.texto}${tx(` · in ${falta} s`, ` · en ${falta} s`)}`;
    }
    ponerLinea(t);
    pintarAhora();
  };
  // the way in: someone with no adventure hears which one the world suggests, without opening the book (a lazy chunk)
  let entrada: ReturnType<typeof import("../../features/misiones/entrada-pagina.ts").crearEntrada> | undefined, pidiendo = false;
  const guia = (pnj: string) => { const x = sesionLibro()?.features.cards().find((k) => k.feature === "pnj" && k.key === pnj); return x ? { name: x.name, at: x.at ?? null } : null; };
  const pintarEntrada = () => {
    const row = c.libro().length || o.view.vr?.active || c.dialogo() ? null : c.catalogo?.().find((r) => r.recomendada) ?? null; // in VR the panel lists it
    if (entrada) return entrada.pintar(entrada.dismissed() ? null : row);
    if (!row || pidiendo) return;
    pidiendo = true;
    void import("../../features/misiones/entrada-pagina.ts").then((m) => { entrada = m.crearEntrada({ guide: guia, show: (x, z, name, r) => { o.view.beacon(x, z, name, BALIZA_MS); informeJugador.actual?.ayuda(r.mision, r.titulo); }, say: anunciar }); pintarEntrada(); }).catch(() => { pidiendo = false; });
  };
  // A refresh clears the book, then sends one message per adventure and step.
  // Painting the empty header would discard the selection and keyboard focus on every follow action.
  let repintado = 0;
  c.alCambiar((que) => {
    if (que === "dialogo") pintarEntrada();
    if (que === "libro") {
      if (abierto() && !repintado) repintado = requestAnimationFrame(() => {
        repintado = 0;
        if (c.bookComplete?.() !== false) pintar();
      });
      pintarEntrada(); revisarBaliza(); linea(); tarjetaCargada?.pintar(); pintarSeguimiento();
    }
    if (que === "nota" && c.estado.nota) mostrarNota(c.estado.nota);
  });
  // the server's events after the controller has taken them (listeners run before taps): its note is already set
  // S1: the house avisos go out through the audio core's «interfaz» bus — one graph, one context, never their own
  const contexto = () => audio().ctx();
  const salida = () => audio().bus("interfaz");
  // U14 (6): «Misión completada» — the banner: what you finished and what you got, in the world's look (tema.css); it
  // takes neither the keyboard nor a click, it is read once by screen readers (main.ts leaves this event out of the
  // general announcements) and the small note that says the same steps aside while it shows
  let bannerHasta = 0;
  const mostrarCompletada = (msg: Record<string, unknown>) => {
    const b = o.banner;
    if (!b) return;
    const partes: HTMLElement[] = [el("p", { textContent: tx("Adventure completed", "Aventura completada"), className: "rotulo" }), el("p", { textContent: String(msg.titulo ?? ""), className: "titulo" })];
    for (const r of recompensasDe(String(msg.recompensa ?? ""))) { const p = el("p", { className: r.tipo === "objeto" ? "insignia objeto" : "insignia" }); p.append(el("span", { textContent: r.tipo === "objeto" ? tx("Item, it is yours now: ", "Objeto, ya es tuyo: ") : tx("Badge: ", "Insignia: "), className: "solo-lector" }), r.nombre); partes.push(p); }
    if (msg.texto) partes.push(el("p", { textContent: String(msg.texto), className: "solo-lector" }));
    b.replaceChildren(...partes);
    b.classList.add("visible");
    o.view.rayoDestello?.(); // MIS-229: the beam still standing swells once
    o.nota.hidden = true;
    bannerHasta = performance.now() + BANNER_MS;
  };
  const ocultarCompletada = () => { // P13: the card is up: the banner and the small note that say «completada» give way to it (a quest without a card keeps them)
    bannerHasta = 0; o.banner?.classList.remove("visible"); o.banner?.replaceChildren(); o.nota.hidden = true;
  };
  // P13: the end evaluation card — what the quest came to: the score, the time and the counters, in the order the world's author chose.
  // It opens by itself when the quest is completed (never taking the keyboard, never in VR) and from «Ver evaluación» in the book;
  // «Cerrar» or Escape close it. Screen readers get the same in one announcement (main.ts leaves the event out of the general ones).
  // Its code and look are a lazy chunk (evaluacion-tarjeta.ts): a world whose quests have no `evaluacion` never fetches them.
  const tarjeta = o.evaluacion;
  type Tarjeta = ReturnType<typeof import("./evaluacion-tarjeta.ts").crearTarjeta>;
  let tarjetaLista: Promise<Tarjeta> | undefined, tarjetaCargada: Tarjeta | undefined;
  const verEvaluacion = (id: string, foco: boolean, solo = false) => {
    if (!tarjeta) return Promise.resolve();
    tarjetaLista ??= import("./evaluacion-tarjeta.ts").then((m) => (tarjetaCargada = m.crearTarjeta(tarjeta, { tactil, libro: () => c.libro(), escribiendo })));
    return tarjetaLista.then((t) => t.ver(id, foco, solo), () => { tarjetaLista = undefined; });
  };
  // MIS-017: the sound the `avance` event declares («exito»); this page plays no event's declared sound by itself
  const sonidoAvance = crearSonidoAvance(() => { if (o.ajuste) sonarCasa(contexto, o.ajuste, "exito", salida); });
  o.oir?.((feature, event, msg) => {
    if (feature !== "misiones") return;
    const aviso = avisoDeEvento(event, msg, c.libro());
    if (aviso && o.ajuste) sonarAviso(aviso, contexto, o.ajuste, salida); // t_d7411a07: recibida / entregada / completada, each its own house sound
    sonidoAvance(event, aviso);
    if (event === "aceptada" && msg.mision) ponerEnSeguimiento(String(msg.mision), true); // taken again: back on the tracker
    if (event === "avance") {
      if (esObjeto(String(msg.texto ?? ""), c.libro().find((m) => m.id === String(msg.mision)))) mostrarNota(c.estado.nota, true);
    }
    if (event === "completada") mostrarCompletada(msg);
    if (event === "abrirEvaluacion") { // P13: the quest just completed has an end card (it came with the book): show it and say it once
      // a: the card replaces the «Misión completada» banner and its note (they were mounted behind it): they go once it is up, so nothing is left empty while its chunk comes
      if (tarjeta && !o.view.vr?.active) verEvaluacion(String(msg.mision), false, true).then(() => { if (!tarjeta.hidden) ocultarCompletada(); });
      else anunciar(tx(`${String(msg.titulo)}: ${Number(msg.puntos) || 0} points. ${String(msg.resumen ?? "")}`, `${String(msg.titulo)}: ${Number(msg.puntos) || 0} puntos. ${String(msg.resumen ?? "")}`)); // in VR there is no card: the score is said
    }
    if (pideLibro(event, !!o.view.vr?.active) && !abierto()) { // Explicit notebook pickup only.
      abrir(true, false);
      const key = teclas.etiqueta("misiones") || "Escape";
      anunciar(tactil ? tx("The adventure journal has opened.", "El libro de aventuras se ha abierto.") : tx(`The adventure journal has opened: ${key} closes it.`, `El libro de aventuras se ha abierto: ${key} lo cierra.`));
    }
  });
  // U14 (5): a sequence's lines are read aloud (the note itself is hidden from screen readers) and its sounds play
  c.alSecuencia?.((s) => {
    if (s.tipo === "texto" && s.texto) anunciar(s.texto);
    if (s.tipo === "sonido" && s.sonido && o.ajuste) sonarCasa(contexto, o.ajuste, s.sonido, salida);
  });
  cadaVisible(() => {
    if (!o.nota.hidden && performance.now() > notaHasta) o.nota.hidden = true;
    if (bannerHasta && performance.now() > bannerHasta && o.banner) { // it fades out, then it is emptied (nothing left to read)
      bannerHasta = 0; o.banner.classList.remove("visible");
      const b = o.banner;
      setTimeout(() => { if (!bannerHasta) b.replaceChildren(); }, 400);
    }
    linea();
    pintarSeguimiento();
    if (entrada) pintarEntrada(); // the guide comes into sight as you walk
    if (abierto() && c.bookComplete?.() !== false) vista?.latido(); // Never consume a half-received book on a timer tick.
  }, 250);
  return { abrir, pintar, /** Open the book on one of its sections (agents, the sheet). */ abrirEn: (seccion: Parameters<Vista["abrir"]>[0]) => abrir(true, true, seccion) };
}
