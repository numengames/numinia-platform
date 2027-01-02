// Keymap v1: ONE table of the keys of the world, one key one function, the same in every world (2026-11-11).
// Every listener of the page asks this module («does this event mean `bolsa`?»), Settings → Controls draws it in two
// columns (Default, fixed · Yours, empty = the default) and F1 and the bar's key badges read the key in effect from it.
// Pure: no DOM except the optional localStorage the page hands it; tests build their own with a Map.
// Every word the person reads comes in English and Spanish (`nombre`/`es`), read at use time so the language can change.
// Build mode and photo mode keep their own keyboard while open (approved exception): see OTROS_MODOS.

import { tx } from "../../packages/feature/src/idioma.ts";
import { extrasVisibles } from "./teclas-extras.ts";

export type Grupo = "Move" | "Act" | "Panels" | "Social" | "Camera" | "Interface";
export type Accion = {
  id: string;
  /** What the person reads in Settings and F1: English, then Spanish. Read them with `nombreDe`. */
  nombre: string;
  es: string;
  grupo: Grupo;
  /** The keys that do it out of the box (the event's `code`; `Ctrl+KeyH` = with Ctrl or ⌘). Empty = no key until you pick one. */
  defecto: readonly string[];
  /** Keys that always do it too and cannot be rebound (the arrows walk as well as WASD). */
  extra?: readonly string[];
  /** Cannot be rebound (Esc, F1, the camera keys, Alt): shown in the table, greyed in «Yours». */
  fija?: boolean;
};

export const ACCIONES: readonly Accion[] = [
  { id: "adelante", nombre: "Walk forward", es: "Andar hacia delante", grupo: "Move", defecto: ["KeyW"], extra: ["ArrowUp"] }, // i18n-ok: Spanish half of a pair
  { id: "izquierda", nombre: "Walk left", es: "Andar a la izquierda", grupo: "Move", defecto: ["KeyA"], extra: ["ArrowLeft"] }, // i18n-ok: Spanish half of a pair
  { id: "atras", nombre: "Walk back", es: "Andar hacia atrás", grupo: "Move", defecto: ["KeyS"], extra: ["ArrowDown"] }, // i18n-ok: Spanish half of a pair
  { id: "derecha", nombre: "Walk right", es: "Andar a la derecha", grupo: "Move", defecto: ["KeyD"], extra: ["ArrowRight"] }, // i18n-ok: Spanish half of a pair
  { id: "correr", nombre: "Run (hold; with «Always run» on, hold to walk)", es: "Correr (mantener; con «Correr siempre», mantener para andar)", grupo: "Move", defecto: ["ShiftLeft"], extra: ["ShiftRight"] }, // i18n-ok: Spanish half of a pair
  { id: "saltar", nombre: "Jump", es: "Saltar", grupo: "Move", defecto: ["Space"] }, // i18n-ok: Spanish half of a pair
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((n): Accion => ({ id: `barra${n}`, nombre: `Action bar slot ${n} (with Shift: the second row)`, es: `Hueco ${n} de la barra de acciones (con Shift: la segunda fila)`, grupo: "Act", defecto: [`Digit${n}`] })), // i18n-ok: Spanish half of a pair
  { id: "usar", nombre: "Main action: talk, take, sit, accept, reel in", es: "Acción principal: hablar, coger, sentarte, aceptar, recoger el sedal", grupo: "Act", defecto: ["KeyE"] }, // i18n-ok: Spanish half of a pair
  { id: "soltar", nombre: "Opposite action: drop, decline, let the line go", es: "Acción contraria: soltar, rechazar, dejar ir el sedal", grupo: "Act", defecto: ["KeyQ"] }, // i18n-ok: Spanish half of a pair
  { id: "lanzar", nombre: "Throw what you carry (hold to charge, release to throw where you look)", es: "Lanzar lo que llevas (mantén para cargar, suelta para lanzar hacia donde miras)", grupo: "Act", defecto: ["Semicolon"] }, // i18n-ok: Spanish half of a pair
  { id: "impulso", nombre: "Dash (6 m the way you head, instantly; every 2 seconds, on the ground)", es: "Impulso (6 m hacia donde vas, al instante; cada 2 segundos, en el suelo)", grupo: "Move", defecto: ["KeyT"] }, // i18n-ok: Spanish half of a pair
  { id: "voltereta", nombre: "Roll (about 3 m the way you head, along the ground; every 1.5 seconds; where the world has it on)", es: "Voltereta (unos 3 m hacia donde vas, por el suelo; cada 1,5 segundos; donde el mundo la tenga activada)", grupo: "Move", defecto: ["KeyX"] }, // i18n-ok: Spanish half of a pair
  { id: "trepar", nombre: "Climb (hold; no default key: walking into a climbable face already climbs)", es: "Trepar (mantener; sin tecla de serie: andar contra una pared trepable ya trepa)", grupo: "Move", defecto: [] }, // i18n-ok: Spanish half of a pair
  { id: "reptar", nombre: "Crawl (hold)", es: "Reptar (mantener)", grupo: "Move", defecto: ["KeyY"] }, // i18n-ok: Spanish half of a pair
  { id: "bailar", nombre: "Dance", es: "Bailar", grupo: "Act", defecto: ["KeyH"] }, // i18n-ok: Spanish half of a pair
  { id: "gestos", nombre: "Gestures wheel (hold)", es: "Rueda de gestos (mantener)", grupo: "Act", defecto: ["KeyG"] }, // i18n-ok: Spanish half of a pair
  { id: "frases", nombre: "Phrases", es: "Frases", grupo: "Act", defecto: ["Backquote"] }, // i18n-ok: Spanish half of a pair
  { id: "microfono", nombre: "Microphone (hold to talk)", es: "Micrófono (mantener para hablar)", grupo: "Social", defecto: ["KeyV"] }, // i18n-ok: Spanish half of a pair
  { id: "chat", nombre: "Chat", es: "Chat", grupo: "Social", defecto: ["Enter"] }, // i18n-ok: Spanish half of a pair
  // consola-ia: write to the AI whose bubble you are in. No key of its own by default: while the console is up, the chat key (Enter) does it (Shift+Enter and «/» keep the chat); pick a key here to write to it without touching Enter.
  { id: "qa-terminar", nombre: "End the QA session (QA mode only; asks first, press again to confirm; no default key)", es: "Terminar la sesión de QA (solo en modo QA; pregunta antes, pulsa otra vez para confirmar; sin tecla de serie)", grupo: "Social", defecto: [] }, // i18n-ok: Spanish half of a pair
  { id: "ia-escribir", nombre: "Write to the AI whose bubble you are in (Enter does it too while you are inside one)", es: "Escribir a la IA en cuya burbuja estás (Enter también lo hace mientras estás dentro de una)", grupo: "Social", defecto: [] }, // i18n-ok: Spanish half of a pair
  // consola-ia story 2: say the AI's last spoken answer again (press again while it sounds to stop it). Only does something while you are inside an AI's bubble and it has spoken.
  { id: "ia-escuchar", nombre: "Listen again: the last thing the AI whose bubble you are in said out loud (again to stop)", es: "Escuchar otra vez: lo último que dijo en voz alta la IA en cuya burbuja estás (otra vez para parar)", grupo: "Social", defecto: ["KeyL"] }, // i18n-ok: Spanish half of a pair
  // consola-ia story 3: record a voice message for the AI whose bubble you are in (press again to stop and send; Esc cancels). Only does something while you are inside an AI's bubble. Build mode keeps R for «rotate» while it is open.
  { id: "ia-grabar", nombre: "Record a voice message for the AI whose bubble you are in (again to stop and send; Esc cancels)", es: "Grabar un mensaje de voz para la IA en cuya burbuja estás (otra vez para parar y enviar; Esc cancela)", grupo: "Social", defecto: ["KeyR"] }, // i18n-ok: Spanish half of a pair
  // consola-ia story 5: the hands-free conversation (an interruptor) and «cut» (stop the AI talking now). No key by default: both have a button in the console and a chip in the action bar; pick a key in Settings → Controls. No default key so that no letter is taken that other pieces may need.
  { id: "ia-conversar", nombre: "Conversation with the AI whose bubble you are in: hands free, turn by turn (again to end; Esc cancels the turn, then ends it)", es: "Conversación con la IA en cuya burbuja estás: manos libres, por turnos (otra vez para terminar; Esc cancela el turno y después la termina)", grupo: "Social", defecto: [] }, // i18n-ok: Spanish half of a pair
  { id: "ia-cortar", nombre: "Cut the AI whose bubble you are in: it stops talking now", es: "Cortar a la IA en cuya burbuja estás: deja de hablar ya", grupo: "Social", defecto: [] }, // i18n-ok: Spanish half of a pair
  { id: "gente", nombre: "People", es: "Gente", grupo: "Social", defecto: ["Tab"] }, // i18n-ok: Spanish half of a pair
  { id: "bolsa", nombre: "Bag", es: "Mochila", grupo: "Panels", defecto: ["KeyI"] }, // i18n-ok: Spanish half of a pair
  { id: "ficha", nombre: "Character sheet: Character, Reserve, Badges", es: "Hoja de personaje: Personaje, Reserva, Insignias", grupo: "Panels", defecto: ["KeyC"] }, // i18n-ok: Spanish half of a pair
  { id: "avatar", nombre: "Choose avatar", es: "Elegir avatar", grupo: "Panels", defecto: [] }, // i18n-ok: Spanish half of a pair
  { id: "bienes", nombre: "Goods and receipts", es: "Bienes y recibos", grupo: "Panels", defecto: [] }, // i18n-ok: Spanish half of a pair
  { id: "combate", nombre: "Combat", es: "Combate", grupo: "Panels", defecto: [] }, // i18n-ok: Spanish half of a pair
  { id: "editar", nombre: "Edit interface", es: "Editar interfaz", grupo: "Panels", defecto: [] }, // i18n-ok: Spanish half of a pair
  { id: "directos", nombre: "Live requests", es: "Peticiones de directo", grupo: "Panels", defecto: [] }, // i18n-ok: Spanish half of a pair
  { id: "construir", nombre: "Build", es: "Construir", grupo: "Panels", defecto: ["KeyB"] }, // i18n-ok: Spanish half of a pair
  // the two windows of whoever sets the world up: no default key (each has its button in the bar); pick one in Settings → Controls
  { id: "entorno", nombre: "Environment (only who may change it)", es: "Entorno (solo quien puede cambiarlo)", grupo: "Panels", defecto: [] }, // i18n-ok: Spanish half of a pair
  { id: "funcionalidades", nombre: "Features of the world (only who may switch them)", es: "Funciones del mundo (solo quien puede activarlas)", grupo: "Panels", defecto: [] }, // i18n-ok: Spanish half of a pair
  { id: "mapa", nombre: "Map", es: "Mapa", grupo: "Panels", defecto: ["KeyM"] }, // i18n-ok: Spanish half of a pair
  { id: "misiones", nombre: "Adventures", es: "Aventuras", grupo: "Panels", defecto: ["KeyJ"] }, // i18n-ok: Spanish half of a pair
  { id: "actividades", nombre: "Activities", es: "Actividades", grupo: "Panels", defecto: [] }, // i18n-ok: Spanish half of a pair
  { id: "avisos", nombre: "Notices", es: "Avisos", grupo: "Panels", defecto: ["KeyN"] }, // i18n-ok: Spanish half of a pair
  { id: "menu", nombre: "Settings", es: "Ajustes", grupo: "Panels", defecto: ["KeyO"] }, // i18n-ok: Spanish half of a pair
  { id: "pantalla", nombre: "Watch a screen full screen", es: "Ver una pantalla a pantalla completa", grupo: "Panels", defecto: ["KeyF"] }, // i18n-ok: Spanish half of a pair
  { id: "ponerEnPantalla", nombre: "Screen: put something on a video screen", es: "Pantalla: poner algo en una pantalla de vídeo", grupo: "Panels", defecto: [] }, // i18n-ok: Spanish half of a pair
  { id: "camara", nombre: "Camera menu: photo, record, share", es: "Menú de cámara: foto, grabar, compartir", grupo: "Camera", defecto: ["KeyP"] }, // i18n-ok: Spanish half of a pair
  { id: "director", nombre: "Director (narrator)", es: "Director (narrador)", grupo: "Camera", defecto: ["KeyK"] }, // i18n-ok: Spanish half of a pair
  { id: "grabar", nombre: "Start or stop recording", es: "Empezar o parar la grabación", grupo: "Camera", defecto: [] }, // i18n-ok: Spanish half of a pair
  { id: "girarIzq", nombre: "Turn camera left", es: "Girar la cámara a la izquierda", grupo: "Camera", defecto: ["Comma"], fija: true }, // i18n-ok: Spanish half of a pair
  { id: "girarDer", nombre: "Turn camera right", es: "Girar la cámara a la derecha", grupo: "Camera", defecto: ["Period"], fija: true }, // i18n-ok: Spanish half of a pair
  { id: "inclinarArriba", nombre: "Tilt camera up", es: "Inclinar la cámara hacia arriba", grupo: "Camera", defecto: ["PageUp"], fija: true }, // i18n-ok: Spanish half of a pair
  { id: "inclinarAbajo", nombre: "Tilt camera down", es: "Inclinar la cámara hacia abajo", grupo: "Camera", defecto: ["PageDown"], fija: true }, // i18n-ok: Spanish half of a pair
  { id: "camaraInicio", nombre: "Camera back to place", es: "Cámara a su sitio", grupo: "Camera", defecto: ["Home"], fija: true }, // i18n-ok: Spanish half of a pair
  { id: "acercar", nombre: "Zoom in (fully in = first person)", es: "Acercar (del todo = primera persona)", grupo: "Camera", defecto: ["Equal"], extra: ["NumpadAdd"], fija: true }, // i18n-ok: Spanish half of a pair
  { id: "alejar", nombre: "Zoom out", es: "Alejar", grupo: "Camera", defecto: ["Minus"], extra: ["NumpadSubtract"], fija: true }, // i18n-ok: Spanish half of a pair
  { id: "densidad", nombre: "Interface density", es: "Densidad de la interfaz", grupo: "Interface", defecto: ["KeyU"] }, // i18n-ok: Spanish half of a pair
  { id: "ocultarUI", nombre: "Hide or show the whole interface", es: "Ocultar o mostrar toda la interfaz", grupo: "Interface", defecto: ["Ctrl+KeyH"] }, // i18n-ok: Spanish half of a pair
  { id: "nombres", nombre: "Show all names (hold)", es: "Ver todos los nombres (mantener)", grupo: "Interface", defecto: ["AltLeft"], fija: true }, // i18n-ok: Spanish half of a pair
  { id: "ayuda", nombre: "Keys and help", es: "Teclas y ayuda", grupo: "Interface", defecto: ["F1"], fija: true }, // i18n-ok: Spanish half of a pair
  { id: "cerrar", nombre: "Back / close", es: "Volver / cerrar", grupo: "Interface", defecto: ["Escape"], fija: true }, // i18n-ok: Spanish half of a pair
];

/** The name of an action and the title of a group, in the active language. */
export const nombreDe = (a: Pick<Accion, "nombre" | "es">): string => tx(a.nombre, a.es);
export const GRUPOS: Readonly<Record<Grupo, readonly [en: string, es: string]>> = {
  Move: ["Move", "Moverte"], Act: ["Act", "Actuar"], Panels: ["Panels", "Paneles"], Social: ["Social", "Social"], Camera: ["Camera", "Cámara"], Interface: ["Interface", "Interfaz"], // i18n-ok: Spanish half of a pair
};
export const nombreGrupo = (g: Grupo): string => tx(...GRUPOS[g]);

/** Modes that keep their own keyboard while they are open (approved exception, so they may reuse world keys). */
export const OTROS_MODOS: ReadonlyArray<{ modo: string; es: string; teclas: string; teclasEs: string }> = [ // i18n-ok: Spanish half of a pair
  { modo: "Build mode", es: "Modo construcción", teclas: "1 grab · 2 or G move · 3 or R rotate · 4 scale · X Y Z axis · T space · P pin · F frame · Ctrl fine step · B or Esc leave", teclasEs: "1 agarrar · 2 o G mover · 3 o R girar · 4 escalar · X Y Z eje · T espacio · P fijar · F encuadrar · Ctrl paso fino · B o Esc salir" }, // i18n-ok: Spanish half of a pair
  { modo: "Photo mode", es: "Modo foto", teclas: "Space or Enter shoot · F frame · P or Esc leave · Shift faster", teclasEs: "Space o Enter disparar · F encuadrar · P o Esc salir · Shift más rápido" }, // i18n-ok: Spanish half of a pair
  { modo: "Dart board", es: "Diana", teclas: "WASD or arrows aim · hold Space or E and release to throw · Esc leave", teclasEs: "WASD o flechas apuntar · mantén Space o E y suelta para lanzar · Esc salir" }, // i18n-ok: Spanish half of a pair
];

/** Keys nobody may take (they would lock the person out). */
export const RESERVADAS: readonly string[] = ["Escape", "F1"];
const FORMA = /^(?:Ctrl\+)?[A-Za-z0-9]{1,24}$/;
export const CLAVE_GUARDADO = "numinia.teclas";
const VERSION = 1;

export type Guardado = { leer(clave: string): string | null; escribir(clave: string, texto: string): void };
export type Resultado = { ok: true } | { ok: false; why: string; conflicto?: string };

/** The key of an event as the table writes it: `KeyE`, `Ctrl+KeyH`. */
export const claveDeEvento = (e: { code: string; ctrlKey?: boolean; metaKey?: boolean }): string => `${e.ctrlKey || e.metaKey ? "Ctrl+" : ""}${e.code}`;

/** How a key reads on screen: `KeyE` → E, `Space` → Space, `Ctrl+KeyH` → Ctrl+H. */
const NOMBRES: Record<string, string> = {
  Space: "Space", Enter: "Enter", Tab: "Tab", Escape: "Esc", Backquote: "`", Semicolon: ";", Comma: ",", Period: ".", Slash: "/", Minus: "−", Equal: "+",
  ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→", ShiftLeft: "Shift", ShiftRight: "Shift", AltLeft: "Alt", AltRight: "Alt",
  ControlLeft: "Ctrl", ControlRight: "Ctrl", PageUp: "PgUp", PageDown: "PgDn", NumpadAdd: "Num +", NumpadSubtract: "Num −", Home: "Home", End: "End", Backspace: "Backspace", Delete: "Delete",
};
export function nombreTecla(clave: string): string {
  if (!clave) return "";
  const ctrl = clave.startsWith("Ctrl+"), code = ctrl ? clave.slice(5) : clave;
  const n = NOMBRES[code] ?? code.replace(/^Key/, "").replace(/^Digit/, "").replace(/^Numpad/, "Num ");
  return ctrl ? `Ctrl+${n}` : n;
}

export function crearTeclas(almacen?: Guardado | null) {
  const porId = new Map(ACCIONES.map((a) => [a.id, a]));
  let suyas: Record<string, string> = {};
  const oyentes = new Set<() => void>();
  // A pre-existing custom Y binding takes precedence over the new crawl default.
  const porDefecto = (a: Accion, s: Record<string, string>) =>
    a.id === "reptar" && Object.values(s).includes("KeyY") ? [] : a.defecto;
  const efectivasDe = (a: Accion, s: Record<string, string>): string[] => [...(s[a.id] ? [s[a.id]] : porDefecto(a, s)), ...(a.extra ?? [])];
  const duenoDe = (clave: string, s: Record<string, string>, salvo?: string): Accion | undefined => ACCIONES.find((a) => a.id !== salvo && efectivasDe(a, s).includes(clave));

  const guardar = (): void => {
    try { almacen?.escribir(CLAVE_GUARDADO, JSON.stringify({ v: VERSION, suyas })); } catch { /* storage full or blocked: the choice lasts until the page closes */ }
    for (const f of [...oyentes]) { try { f(); } catch { /* a listener never breaks the others */ } }
  };
  // load: unknown ids, odd shapes, fixed actions, reserved keys and anything that would put two actions on one key are dropped
  try {
    const t = almacen?.leer(CLAVE_GUARDADO);
    const d = t ? JSON.parse(t) as { v?: number; suyas?: Record<string, unknown> } : null;
    if (d && d.v === VERSION && d.suyas && typeof d.suyas === "object") {
      const lim: Record<string, string> = {};
      for (const [id, c] of Object.entries(d.suyas)) {
        const a = porId.get(id);
        if (!a || a.fija || typeof c !== "string" || !FORMA.test(c) || RESERVADAS.includes(c) || a.defecto[0] === c) continue;
        lim[id] = c;
      }
      // anything that would put two actions on one key is not trusted: back to the defaults
      const dup = ACCIONES.some((a) => efectivasDe(a, lim).some((c) => duenoDe(c, lim, a.id)));
      suyas = dup ? {} : lim;
    }
  } catch { suyas = {}; }

  const api = {
    acciones: ACCIONES,
    accion: (id: string): Accion | undefined => porId.get(id),
    /** The keys in effect for an action: Yours if set, else the Default, plus the fixed extras. */
    efectivas: (id: string): string[] => { const a = porId.get(id); return a ? efectivasDe(a, suyas) : []; },
    /** The one key to show (badges, help): Yours if set, else the Default. Empty = none. */
    principal: (id: string): string => { const a = porId.get(id); return a ? (suyas[id] ?? porDefecto(a, suyas)[0] ?? "") : ""; },
    /** The same, as the person reads it. */
    etiqueta: (id: string): string => nombreTecla(api.principal(id)),
    suya: (id: string): string => suyas[id] ?? "",
    suyasTodas: (): Record<string, string> => ({ ...suyas }),
    /** Does this key event mean the action? Plain keys need no Ctrl/⌘/Alt; `Ctrl+…` entries need Ctrl or ⌘ and no Alt. */
    es(e: { code: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean }, id: string): boolean {
      const a = porId.get(id); if (!a) return false;
      if (e.altKey && !efectivasDe(a, suyas).some((c) => c.startsWith("Alt"))) return false;
      const cl = claveDeEvento(e);
      return efectivasDe(a, suyas).includes(cl);
    },
    /** Is any key of the action in this set of held codes (`keys.has("KeyW")` for walking)? */
    sujeta: (keys: { has(c: string): boolean }, id: string): boolean => api.efectivas(id).some((c) => !c.startsWith("Ctrl+") && keys.has(c)),
    /** Who has this key (other than `salvo`)? */
    dueno: (clave: string, salvo?: string): Accion | undefined => duenoDe(clave, suyas, salvo),
    /** Put a key on an action. A key somebody else has is a conflict: say who, change nothing (see `intercambiar`). */
    asignar(id: string, clave: string): Resultado {
      const a = porId.get(id);
      if (!a) return { ok: false, why: tx(`no action called ${id}`, `no hay ninguna acción llamada ${id}`) };
      if (a.fija) return { ok: false, why: tx(`${a.nombre} cannot be changed`, `${a.es}: no se puede cambiar`) };
      if (!FORMA.test(clave)) return { ok: false, why: tx("that key cannot be used", "esa tecla no se puede usar") };
      if (RESERVADAS.includes(clave)) return { ok: false, why: tx(`${nombreTecla(clave)} is reserved`, `${nombreTecla(clave)} está reservada`) };
      const otro = duenoDe(clave, suyas, id);
      if (otro) return { ok: false, why: tx(`${nombreTecla(clave)} already does «${otro.nombre}»`, `${nombreTecla(clave)} ya hace «${otro.es}»`), conflicto: otro.id };
      if (a.defecto[0] === clave) delete suyas[id]; else suyas[id] = clave;
      guardar();
      return { ok: true };
    },
    /** Give `clave` to `id` and hand `id`'s old key to whoever had it (never two actions on one key). */
    intercambiar(id: string, clave: string): Resultado {
      const a = porId.get(id), otro = duenoDe(clave, suyas, id);
      if (!a) return { ok: false, why: tx(`no action called ${id}`, `no hay ninguna acción llamada ${id}`) };
      if (!otro) return api.asignar(id, clave);
      if (a.fija || otro.fija) return { ok: false, why: tx(`${(a.fija ? a : otro).nombre} cannot be changed`, `${(a.fija ? a : otro).es}: no se puede cambiar`) };
      const mia = api.principal(id);
      if (!mia) return { ok: false, why: tx(`${a.nombre} has no key to hand over`, `${a.es}: no tiene tecla que ceder`), conflicto: otro.id };
      if (RESERVADAS.includes(clave) || !FORMA.test(clave)) return { ok: false, why: tx("that key cannot be used", "esa tecla no se puede usar") };
      const antes = { ...suyas };
      const pon = (x: Accion, c: string): void => { if (x.defecto[0] === c) delete suyas[x.id]; else suyas[x.id] = c; };
      pon(a, clave); pon(otro, mia);
      if (ACCIONES.some((x) => efectivasDe(x, suyas).some((c) => duenoDe(c, suyas, x.id)))) { suyas = antes; return { ok: false, why: tx(`${nombreTecla(mia)} is taken too`, `${nombreTecla(mia)} también está ocupada`), conflicto: otro.id }; }
      guardar();
      return { ok: true };
    },
    /** Back to the Default for one action. */
    limpiar(id: string): void { if (id in suyas) { delete suyas[id]; guardar(); } },
    /** «Reset all»: the Yours column is emptied; the Default never changes. */
    restablecer(): void { if (Object.keys(suyas).length) { suyas = {}; guardar(); } },
    alCambiar(f: () => void): () => void { oyentes.add(f); return () => oyentes.delete(f); },
    /** Two actions with the same key in effect (must be empty: a test pins it for the Default). */
    choques(): Array<[string, string, string]> {
      const out: Array<[string, string, string]> = [], visto = new Map<string, string>();
      for (const a of ACCIONES) for (const c of efectivasDe(a, suyas)) { const p = visto.get(c); if (p && p !== a.id) out.push([p, a.id, c]); else visto.set(c, a.id); }
      return out;
    },
  };
  return api;
}
export type Teclas = ReturnType<typeof crearTeclas>;

/** The one instance of the page, saved in this browser's localStorage next to the other settings. */
const navegador = (): Guardado | null => {
  try { const l = globalThis.localStorage; return l ? { leer: (k) => l.getItem(k), escribir: (k, t) => l.setItem(k, t) } : null; } catch { return null; }
};
export const teclas: Teclas = crearTeclas(navegador());

/** The help line at the foot of the screen, from the table (what a person can do on a keyboard, in the keys in effect). */
export function lineaDeAyuda(t: Teclas = teclas): string {
  const k = (id: string): string => t.etiqueta(id);
  return tx(`${k("adelante")}${k("izquierda")}${k("atras")}${k("derecha")}: walk · ${k("correr")}: run · ${k("saltar")}: jump · ${k("impulso")}: dash · drag: look · wheel: zoom · ${k("chat")}: chat · ${k("usar")}: talk or take · ${k("soltar")}: drop or decline · ${k("lanzar")}: throw · ${k("microfono")}: microphone · ${k("bolsa")}: bag · ${k("ficha")}: character · ${k("mapa")}: map · ${k("misiones")}: adventures · ${k("gente")}: people · ${k("camara")}: camera · ${k("construir")}: build · F1: all keys`, `${k("adelante")}${k("izquierda")}${k("atras")}${k("derecha")}: andar · ${k("correr")}: correr · ${k("saltar")}: saltar · ${k("impulso")}: impulso · arrastrar: mirar · rueda: zoom · ${k("chat")}: chat · ${k("usar")}: hablar o coger · ${k("soltar")}: soltar o rechazar · ${k("lanzar")}: lanzar · ${k("microfono")}: micrófono · ${k("bolsa")}: mochila · ${k("ficha")}: personaje · ${k("mapa")}: mapa · ${k("misiones")}: aventuras · ${k("gente")}: gente · ${k("camara")}: cámara · ${k("construir")}: construir · F1: todas las teclas`);
}

/** The rows of F1: group, action, key in effect. */
export function filasDeTeclas(t: Teclas = teclas): Array<{ grupo: string; nombre: string; tecla: string }> {
  return ACCIONES.filter((a) => t.principal(a.id) !== "" || a.defecto.length > 0).map((a) => ({ grupo: nombreGrupo(a.grupo), nombre: nombreDe(a), tecla: [t.etiqueta(a.id), ...extrasVisibles(a).map(nombreTecla)].filter(Boolean).join(" / ") }));
}

/** Tab is the browser's way round the page: as a world key (People) it only counts when nothing has the focus and no panel is open. */
export function teclaLibre(e: { code: string; target?: EventTarget | null }): boolean {
  if (e.code !== "Tab") return true;
  if (typeof document === "undefined" || document.querySelector("dialog[open]")) return false;
  const t = e.target;
  return !t || t === document.body || t === document.documentElement;
}
