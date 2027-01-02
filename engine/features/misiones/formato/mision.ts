// mision@1: the quest, its steps, rewards and end evaluation, and its reader.
import type { Issue, Result } from "../../../packages/core/src/index.ts";
import biblioteca from "../../objetos/biblioteca.json" with { type: "json" }; // U14 (5): what a missing model can be instead
import { FOTO_DISTANCIA_MAX_M } from "../foto.ts"; // P10: the step `foto`'s numbers
import { bytes, campos, en, esObjeto, formato, id, lista, numero, objeto, resultado, SENAL_RE, SENALA, SHA, texto, unoDe } from "./comprobaciones.ts";
import type { O } from "./comprobaciones.ts";
import { ALTURA_MAX, FORMATOS, MUNDO, LIM } from "./comun.ts";
import { leerAprendizaje } from "./aprendizaje.ts";
import type { Aprendizaje } from "./aprendizaje.ts";
import { ESPERA_MAX } from "./secuencia.ts";
import { IDIOMA_MISIONES, textoMision } from "./textos.ts";

export const TIPOS_PASO = ["llega_a", "habla_con", "usa", "coge", "entrega", "recibe", "hace", "marca", "foto"] as const; // new kinds go at the end (the wire's enum)
/** T1, step `hace` (the builder DOES something): the closed list of actions. The server decides the first ten from events the
 * other pieces already emit (objetos `hizo`, disparadores `hizo` / `senal`); the last three happen on the page, which the server
 * cannot see: the page says so with the intent `hace`, and only for those (ACCIONES_PAGINA). After them, what any person does in
 * the world, with no permission to build (ACCIONES_JUEGO): the server sees every one of them itself. New ones go at the end. */
export const ACCIONES_MOVIMIENTO = ["camina", "corre", "salta", "doble_salto", "impulso", "trepa"] as const;
const CON_CUAL = ["pulsa_boton", "coge_objeto", "lanza_objeto", "tira_canasta", "encesta"] as const;
export const ACCIONES_JUEGO = [...ACCIONES_MOVIMIENTO, ...CON_CUAL] as const;
export const VECES_MAX = 50;
export const ACCIONES_MEDIA = ["vincula_video", "desvincula_video", "reanuda_video", "pausa_video", "situa_video", "area_sonido", "superficie_video", "tamano_video", "confirma_directo", "emite_confirmado", "crea_sonido", "crea_video", "inicia_directo"] as const;
const TARGETED_ACTIONS: readonly string[] = [...CON_CUAL, ...ACCIONES_MEDIA];
export const ACCIONES_HACE = ["coloca", "mueve", "gira", "escala", "oculta", "borra", "crea_cable", "edita_cable", "borra_cable", "dispara_cable", "abre_construir", "abre_cable", "abre_biblioteca", ...ACCIONES_MOVIMIENTO, ...CON_CUAL, ...ACCIONES_MEDIA] as const;
export const ACCIONES_PAGINA = ["abre_construir", "abre_cable", "abre_biblioteca"] as const;
export type AccionHace = (typeof ACCIONES_HACE)[number];
const CON_CABLE: readonly string[] = ["crea_cable", "edita_cable", "borra_cable", "dispara_cable"];
/** The sha256 of a library model by its id (`bloque`, `farolillo`…), or "" when the library has none. */
export const shaDeBiblioteca = (id: string): string => biblioteca.modelos.find((m) => m.id === id)?.modelo ?? "";

export type TipoPaso = (typeof TIPOS_PASO)[number];
/** Any step may carry `grupo` (1–40 bytes): CONSECUTIVE steps with the same grupo form a block done in any order (the
 * quest moves past it when all are done); the grupo also names the counter the player sees («Piezas reunidas 1/3»).
 * U14 (5), optional too: `secuencia` = the id of a secuencia@1 played for that player when the step is done; `espera` =
 * seconds (1–60) before it can be done, counted from when it became the step to do (in a grupo: from the block's start).
 * P3, optional: `antes` (1–80 bytes) = the notice the player gets when they try this step while an earlier one is not done.
 * P17, optional: `tema` (1–40 bytes) = what a student reviews when the question this step answers is missed (the end card groups by it). */
type PasoBase = { id: string; texto: string; pista?: string; instruccion?: string; grupo?: string; secuencia?: string; espera?: number; senala?: string; antes?: string; tema?: string;
  /** B02 (optional): a named signal sent to the cable (features/disparadores) when this step is done. */ senal?: string };
export type Paso = PasoBase & (
  | { tipo: "llega_a"; x: number; z: number; radio: number; lugar: string; y?: number } // y (optional, metres): the floor to reach it from
  | { tipo: "habla_con"; pnj: string }
  | { tipo: "recibe"; pnj: string; cosa: string } // the person gives you the thing: it goes to what you carry (`tiene`)
  | { tipo: "usa"; cosa: string }
  | { tipo: "coge"; cosa: string; otorga?: string; abreLibro?: true } // otorga (optional, Y3): the id of an objeto@1 of the adventure that picking it up hands over (inventario `otorga`); abreLibro (optional, P3): the page opens the mission book when it is done
  | { tipo: "entrega"; cosa: string; pnj: string } // one thing, as written…
  | { tipo: "entrega"; cosas: string[]; pnj: string } // …or several at once (1–8); cosasDe() reads either
  | { tipo: "hace"; accion: AccionHace; logro?: string; modelo?: string; disparador?: string; cual?: string; veces?: number; seguidas?: true } // T1: the person does something (modelo = a library id, only with coloca; disparador = a cable's id, only with the cable actions; cual = the button, thing or hoop; veces = how many times; seguidas = baskets in a row)
  | { tipo: "marca"; cosas: string[] } // P4: done when the things the player has marked are EXACTLY these (1–16 cosas marcables, order irrelevant)
  | { tipo: "foto"; objetivo: { x: number; y: number; z: number; radio: number }; distancia?: number } // P10: done by a photo of the engine's camera whose frame holds the objetivo's centre (≤ distancia m from the camera, nothing solid between)
);
/** What an entrega asks for (its `cosa` or its `cosas`); for coge, usa and recibe, their one thing; else nothing. */
export const cosasDe = (s: Paso): string[] => ("cosas" in s ? s.cosas : "cosa" in s ? [s.cosa] : []);
/** A quest's reward: an `insignia` (a memory of what you did) or, N10, an `objeto` — a digital good that becomes YOURS: the
 * world signs a receipt of ownership (features/bienes) and it waits in your inventory. `descripcion`, `modelo` (sha256 of a
 * .glb: how it looks) and `licencia` (what you may do with its art: «CC0-1.0», «CC-BY-4.0»…; owning ≠ the copyright) are
 * optional and travel inside the receipt. */
export type Recompensa = { tipo: "insignia"; id: string; nombre: string } | { tipo: "semilla"; color: ColorSemilla; n: number } | { tipo: "objeto"; id: string; nombre: string; descripcion: string; modelo: string; licencia: string };
/** N10: a licence as a short SPDX-like id (letters, digits, . - +), at most 40 characters. */
export const LICENCIA = /^[A-Za-z0-9][A-Za-z0-9.+-]{0,39}$/;
/** Y1: a Semilla del Conocimiento as a quest reward (lore 06: five colours, 1-5 prestige points). Goes to the inventory. */
export const COLORES_SEMILLA = ["verde", "azul", "plateada", "dorada", "roja"] as const;
export type ColorSemilla = (typeof COLORES_SEMILLA)[number];
/** `pistas: false` (P3; present only when the file says so, absent = true): this quest points at nothing — no «!»/«✓» from it,
 * no star or beacon on the map, no arrow, and the top line shows only its name and counter, never the nearest target. */
export type Mision = {
  formato: "mision@1"; id: string; titulo: string; descripcion: string; requisitos: { misiones: string[] }; pasos: Paso[];
  recompensas: Recompensa[]; textos: { aceptada: string; completada: string }; repetible: boolean; pistas?: false;
  /** P13 (optional): the evaluation card shown when the quest is completed. Absent = nothing of it anywhere. */
  evaluacion?: Evaluacion;
  /** B02 (optional): signals to the cable: when the quest is accepted, and when it is completed (a step's own is `paso.senal`). */
  senalInicio?: string; senalFinal?: string;
  /** Optional learning and validation notes of the author (aprendizaje.ts). Never read by evaluation or sent on the wire. */
  aprendizaje?: Aprendizaje;
};

// ---------- evaluacion (P13): the end-of-quest card ----------
/** The counters the engine keeps and how the card calls them (formal «usted» wording is for sentences; these are labels). Any other name is
 *  a counter too (a piece may add its own: `fotos_erroneas` from the photo step), and then the author gives its label in `etiquetas`. */
export const CONTADORES_CONOCIDOS: Readonly<Record<string, string>> = {
  marcas: "Marcas hechas", marcas_erroneas: "Marcas erróneas", desmarcados: "Marcas retiradas", desmarcados_correctos: "Indicios correctos desmarcados", fotos_erroneas: "Fotos no relevantes",
  preguntas: "Preguntas respondidas", aciertos_primera: "Acertadas a la primera", respuestas_erroneas: "Respuestas erróneas", // P17: counted by the dialogue questions (maquina.ts `juzgar`)
};
/** P17: the counters the questions of a quest keep (maquina.ts `cuenta`): the English label a world in another language gets (textoMision `cont_<name>`). */
export const CONTADORES_DE_PREGUNTA = ["preguntas", "aciertos_primera", "respuestas_erroneas"] as const;
/** The counters kept by the `marca` steps (maquina.ts `cuenta`): only a quest with such a step has them. */
export const CONTADORES_DE_MARCA = ["marcas", "marcas_erroneas", "desmarcados", "desmarcados_correctos"] as const;
export const TITULO_EVALUACION = "Evaluación";
export const ETIQUETA_TIEMPO = "Tiempo de la aventura";
export const ETIQUETA_REPASO = "Para repasar", ETIQUETA_TODAS_PRIMERA = "Todas a la primera"; // P17: the card's line about the questions
export const LIM_EVAL = { titulo: 80, etiqueta: 40, contadores: 12, tope: 9999, minutos: 999 } as const; // bytes / counts / points and weights / minutes
/** `resta`: points taken for each unit of a counter (integers, no formulas). `tiempo`: from `referencia_min` minutes on, `resta_por_minuto` for each whole
 *  minute over. `muestra`: the rows of the card, in order (`"tiempo"` or a counter); `etiquetas`: the author's own wording of a row. All resolved
 *  (a missing `muestra` is the time, if it counts, and every counter that takes points). */
export type Evaluacion = {
  titulo: string; base: number; minimo: number; resta: Record<string, number>; tiempo?: { referencia_min: number; resta_por_minuto: number };
  muestra: string[]; etiquetas: Record<string, string>;
  /** Named phases (optional): each runs from the end of the one before (or from accepting the quest) until the block holding the step `hasta` is done.
   *  With them the card shows these rows under the time instead of one per block. */
  fases?: { nombre: string; hasta: string }[];
};
export const LIM_FASES = 8; // most named phases of a card

// ---------- mision@1 ----------
function senalDe(v: unknown, path: string, is: Issue[]): string {
  if (typeof v === "string" && SENAL_RE.test(v)) return v;
  is.push({ path, message: "el nombre de la señal para el cable: minúsculas, cifras, «-» y «_», de 1 a 32, empezando por letra o cifra (p. ej. \"puente-abierto\"); un disparador del cable `tipo: \"senal\"` con ese mismo nombre la oye" });
  return "";
}
function paso(v: unknown, path: string, is: Issue[]): Paso {
  const o = objeto(v, path, is) ?? {};
  const tipo = TIPOS_PASO.includes(o.tipo as TipoPaso) ? (o.tipo as TipoPaso) : (is.push({ path: en(path, "tipo"), message: unoDe(TIPOS_PASO, o.tipo) }), "llega_a" as const);
  const base = { id: id(o.id, en(path, "id"), is), texto: texto(o.texto, en(path, "texto"), LIM.textoPaso, is) };
  const permite = (...k: string[]) => campos(o, ["id", "tipo", "texto", "pista", "instruccion", ...k, "grupo", "secuencia", "espera", "senala", "antes", "tema", "senal"], path, is); // any step may have these
  let p: Paso;
  if (tipo === "llega_a") {
    permite("x", "z", "radio", "lugar", "y");
    const l: Extract<Paso, { tipo: "llega_a" }> = { ...base, tipo, x: numero(o.x, en(path, "x"), -MUNDO, MUNDO, is), z: numero(o.z, en(path, "z"), -MUNDO, MUNDO, is), radio: numero(o.radio, en(path, "radio"), 1, 50, is, 4), lugar: texto(o.lugar, en(path, "lugar"), LIM.lugar, is) };
    if (o.y !== undefined) l.y = numero(o.y, en(path, "y"), 0, ALTURA_MAX, is); // optional: arriving also means standing at that height (± ALCANCE_ALTURA_M)
    p = l;
  } else if (tipo === "habla_con") { permite("pnj"); p = { ...base, tipo, pnj: id(o.pnj, en(path, "pnj"), is) }; }
  else if (tipo === "recibe") { permite("pnj", "cosa"); p = { ...base, tipo, pnj: id(o.pnj, en(path, "pnj"), is), cosa: id(o.cosa, en(path, "cosa"), is) }; }
  else if (tipo === "entrega") { permite("cosa", "cosas", "pnj"); p = entrega(o, base, path, is); }
  else if (tipo === "hace") { permite("accion", "logro", "modelo", "disparador", "cual", "veces", "seguidas"); p = hace(o, base, path, is); }
  else if (tipo === "marca") { // P4: done when the player has marked exactly these things (cargarAventura checks each is `marcable`)
    permite("cosas");
    const cosas = lista(o.cosas, en(path, "cosas"), 1, LIM.marcados, is).map((c, j) => id(c, en(en(path, "cosas"), j), is));
    cosas.forEach((c, j) => { if (c && cosas.indexOf(c) < j) is.push({ path: en(en(path, "cosas"), j), message: `«${c}» ya está en la lista: cada cosa, una vez` }); });
    p = { ...base, tipo, cosas };
  }
  else if (tipo === "foto") { // P10: done by a photo of the engine's camera with the objetivo in the frame (maquina.ts `fotografiar`)
    permite("objetivo", "distancia");
    const en_ = en(path, "objetivo"), ob = o.objetivo === undefined ? null : objeto(o.objetivo, en_, is);
    if (o.objetivo === undefined) is.push({ path: en_, message: 'el rincón a fotografiar, una esfera en metros: { "x": 5, "y": 0.5, "z": -8.3, "radio": 1 }' });
    if (ob) campos(ob, ["x", "y", "z", "radio"], en_, is);
    const objetivo = ob ? { x: numero(ob.x, en(en_, "x"), -MUNDO, MUNDO, is), y: numero(ob.y, en(en_, "y"), -ALTURA_MAX, ALTURA_MAX, is), z: numero(ob.z, en(en_, "z"), -MUNDO, MUNDO, is), radio: numero(ob.radio, en(en_, "radio"), 0.1, 20, is) } : { x: 0, y: 0, z: 0, radio: 1 };
    const f: Extract<Paso, { tipo: "foto" }> = { ...base, tipo, objetivo };
    if (o.distancia !== undefined) f.distancia = numero(o.distancia, en(path, "distancia"), 1, FOTO_DISTANCIA_MAX_M, is); // without it: FOTO_DISTANCIA_M
    p = f;
  }
  else if (tipo === "coge") { // Y3: a `coge` may hand over a weapon or relic the adventure defines (objeto@1); cargarAventura checks the id exists
    permite("cosa", "otorga", "abreLibro");
    const c: Extract<Paso, { tipo: "coge" }> = { ...base, tipo, cosa: id(o.cosa, en(path, "cosa"), is) };
    if (o.otorga !== undefined) c.otorga = id(o.otorga, en(path, "otorga"), is);
    if (o.abreLibro !== undefined) { // P3: the page opens the mission book when this pick-up is done
      if (o.abreLibro === true) c.abreLibro = true;
      else if (o.abreLibro !== false) is.push({ path: en(path, "abreLibro"), message: "true (al coger la cosa, la página abre el libro de misiones) o quítalo" });
    }
    p = c;
  } else { permite("cosa"); p = { ...base, tipo, cosa: id(o.cosa, en(path, "cosa"), is) }; }
  if (o.senala !== undefined) { // T1: the id of the page's button the arrow will point at (any step); only checked and carried here
    if (typeof o.senala === "string" && SENALA.test(o.senala)) p.senala = o.senala;
    else is.push({ path: en(path, "senala"), message: "el id del botón de la página que señala la flecha: minúsculas, cifras y guiones, de 1 a 32 (p. ej. \"dock-cable\")" });
  }
  if (o.senal !== undefined) p.senal = senalDe(o.senal, en(path, "senal"), is); // B02: the cable hears it when this step is done
  if (o.grupo !== undefined) p.grupo = texto(o.grupo, en(path, "grupo"), LIM.grupo, is);
  if (o.secuencia !== undefined) p.secuencia = id(o.secuencia, en(path, "secuencia"), is); // U14 (5): played for you when done
  if (o.espera !== undefined) p.espera = numero(o.espera, en(path, "espera"), 1, ESPERA_MAX, is); // U14 (5): seconds before it can be done
  if (o.pista !== undefined) p.pista = texto(o.pista, en(path, "pista"), LIM.textoPaso, is);
  if (o.instruccion !== undefined) {
    if (!p.pista) is.push({ path: en(path, "instruccion"), message: "añada primero una pista breve en pista" });
    p.instruccion = texto(o.instruccion, en(path, "instruccion"), LIM.textoPaso, is);
  }
  if (o.antes !== undefined) p.antes = texto(o.antes, en(path, "antes"), LIM.antes, is); // P3: the notice for trying it too early
  if (o.tema !== undefined) { // P17: what to review if the question this step answers is missed
    if (typeof o.tema === "string" && o.tema.trim() && bytes(o.tema.trim()) <= LIM.tema) p.tema = o.tema.trim();
    else is.push({ path: en(path, "tema"), message: `el tema de la pregunta: un texto corto de 1 a ${LIM.tema} bytes en UTF-8 (las letras con tilde cuentan 2), p. ej. \"Los ríos\"; es lo que el alumno repasa si falla. Acórtelo o quítelo (sin «tema» sale el texto del paso)` });
  }
  return p;
}
/** hace: `accion` (one of ACCIONES_HACE); `modelo` (a library id) only with coloca; `disparador` (a cable id) only with the cable actions;
 * `cual` only with targeted actions; `veces` (1–VECES_MAX) with anything the server sees; `seguidas` only with encesta. */
function hace(o: O, base: { id: string; texto: string }, path: string, is: Issue[]): Paso {
  const accion = ACCIONES_HACE.includes(o.accion as AccionHace) ? (o.accion as AccionHace) : (is.push({ path: en(path, "accion"), message: `qué hace la persona, una de: ${ACCIONES_HACE.join(", ")}` }), "coloca" as const);
  const p: Extract<Paso, { tipo: "hace" }> = { ...base, tipo: "hace", accion };
  if (o.modelo !== undefined) {
    if (accion !== "coloca") is.push({ path: en(path, "modelo"), message: "«modelo» solo va con la acción \"coloca\" (cuenta solo un objeto de ese modelo); quítalo o cambia la acción" });
    else if (typeof o.modelo !== "string" || !shaDeBiblioteca(o.modelo)) is.push({ path: en(path, "modelo"), message: `el id de un modelo de la biblioteca (${biblioteca.modelos.map((m) => m.id).join(", ")}), no su sha256` });
    else p.modelo = o.modelo;
  }
  if (o.disparador !== undefined) {
    if (!CON_CABLE.includes(accion)) is.push({ path: en(path, "disparador"), message: `«disparador» solo va con las acciones de cable (${CON_CABLE.join(", ")}); quítalo o cambia la acción` });
    else p.disparador = id(o.disparador, en(path, "disparador"), is);
  }
  if (o.logro !== undefined) {
    if (!([...ACCIONES_JUEGO,...ACCIONES_MEDIA] as readonly string[]).includes(accion) || o.veces !== undefined || o.seguidas !== undefined)
      is.push({ path: en(path, "logro"), message: "use una acción de juego individual, sin veces ni seguidas" });
    p.logro = texto(o.logro, en(path, "logro"), 80, is);
  }
  if (o.cual !== undefined) {
    if (!TARGETED_ACTIONS.includes(accion)) is.push({ path: en(path, "cual"), message: `«cual» (id del objeto) solo va con ${TARGETED_ACTIONS.join(", ")}; quítelo o cambie la acción` });
    else p.cual = id(o.cual, en(path, "cual"), is);
  }
  if (o.veces !== undefined) {
    if ((ACCIONES_PAGINA as readonly string[]).includes(accion)) is.push({ path: en(path, "veces"), message: "«veces» solo va con lo que ve el servidor; abrir un panel cuenta una vez: quítalo" });
    else p.veces = entero(o.veces, en(path, "veces"), 1, VECES_MAX, is);
  }
  if (o.seguidas !== undefined && o.seguidas !== false) {
    if (o.seguidas !== true || accion !== "encesta" || !((p.veces ?? 1) > 1)) is.push({ path: en(path, "seguidas"), message: "true, y solo con la acción \"encesta\" y «veces» de 2 o más (un fallo vuelve a empezar la cuenta); quítalo si no" });
    else p.seguidas = true;
  }
  return p;
}
/** entrega: `cosa` (one thing) or `cosas` (1–8, given all at once), never both; kept as written (cosasDe reads either). */
function entrega(o: O, base: { id: string; texto: string }, path: string, is: Issue[]): Paso {
  const pnj = id(o.pnj, en(path, "pnj"), is);
  if (o.cosas === undefined) {
    if (o.cosa === undefined) is.push({ path: en(path, "cosa"), message: "qué se entrega: \"cosa\": \"<id>\" (una) o \"cosas\": [\"<id>\", …] (varias a la vez)" });
    return { ...base, tipo: "entrega", cosa: o.cosa === undefined ? "" : id(o.cosa, en(path, "cosa"), is), pnj };
  }
  if (o.cosa !== undefined) is.push({ path: en(path, "cosa"), message: "o \"cosa\" (una) o \"cosas\" (varias), no las dos: pon la cosa dentro de \"cosas\"" });
  const cosas = lista(o.cosas, en(path, "cosas"), 1, LIM.cosasEntrega, is).map((c, j) => id(c, en(en(path, "cosas"), j), is));
  cosas.forEach((c, j) => { if (c && cosas.indexOf(c) < j) is.push({ path: en(en(path, "cosas"), j), message: `«${c}» ya está en la lista: cada cosa, una vez` }); });
  return { ...base, tipo: "entrega", cosas, pnj };
}
/** A grupo is ONE run of consecutive steps: the same name again further on would be a second block (a mistake). */
function gruposSeguidos(pasos: Paso[], is: Issue[]): void {
  const primero = new Map<string, number>(); // grupo → the first step of its run
  pasos.forEach((p, i) => {
    if (!p.grupo || pasos[i - 1]?.grupo === p.grupo) return;
    const antes = primero.get(p.grupo);
    if (antes === undefined) primero.set(p.grupo, i);
    else is.push({ path: en(en("pasos", i), "grupo"), message: `«${p.grupo}» ya es el grupo de pasos[${antes}]: los pasos de un grupo van seguidos (pon este junto a ellos, o dale otro nombre si es otro grupo)` });
  });
}

/** P3: `antes` is the notice for a step that is still locked behind an earlier one; the steps of the FIRST block are never locked. */
function antesInutil(pasos: Paso[], is: Issue[]): void {
  let fin = 1;
  if (pasos[0]?.grupo) while (fin < pasos.length && pasos[fin].grupo === pasos[0].grupo) fin++;
  pasos.slice(0, fin).forEach((p, i) => { if (p.antes !== undefined) is.push({ path: en(en("pasos", i), "antes"), message: "este paso es de los primeros: nunca está bloqueado detrás de otro, así que nunca saldría el aviso; quita «antes» o ponlo en un paso que venga después" }); });
}

/** One quest file, on its own (references to people, things and other quests are checked by cargarAventura). */
export function leerMision(v: unknown, idioma: string = IDIOMA_MISIONES): Result<Mision> {
  const is: Issue[] = [];
  const o = objeto(v, "", is);
  if (!o) return resultado(is, null as never);
  campos(o, ["formato", "id", "titulo", "descripcion", "requisitos", "pasos", "recompensas", "textos", "repetible", "pistas", "evaluacion", "notas", "senal_inicio", "senal_final", "aprendizaje"], "", is);
  formato(o, FORMATOS.mision, is);
  const req = objeto(o.requisitos, "requisitos", is, true);
  if (req) campos(req, ["misiones"], "requisitos", is);
  const pasos = lista(o.pasos, "pasos", 1, LIM.pasos, is).map((p, i) => paso(p, en("pasos", i), is));
  const vistos = new Set<string>();
  pasos.forEach((p, i) => { if (p.id && vistos.has(p.id)) is.push({ path: en(en("pasos", i), "id"), message: `«${p.id}» ya es otro paso: cada paso, un id distinto` }); vistos.add(p.id); });
  gruposSeguidos(pasos, is);
  pasos.forEach((s, i) => {
    if (s.tipo === "hace" && s.logro && (i !== 0 || s.espera || s.grupo))
      is.push({ path: `pasos[${i}].logro`, message: "reserve logro para el primer paso, sin grupo ni espera" });
  });
  antesInutil(pasos, is);
  const recompensas = lista(o.recompensas, "recompensas", 0, LIM.recompensas, is, true).map((r, i) => {
    const p = en("recompensas", i), ro = objeto(r, p, is) ?? {};
    if (ro.tipo === "objeto") return objetoRecompensa(ro, p, is);
    if (ro.tipo === "semilla") { // Y1: a Semilla del Conocimiento into the inventory (the Reserva, features/inventario)
      campos(ro, ["tipo", "color", "n"], p, is);
      const color = COLORES_SEMILLA.includes(ro.color as ColorSemilla) ? (ro.color as ColorSemilla) : (is.push({ path: en(p, "color"), message: unoDe(COLORES_SEMILLA, ro.color) }), "verde" as const);
      const n = ro.n === undefined ? 1 : Number.isInteger(ro.n) && (ro.n as number) >= 1 && (ro.n as number) <= 99 ? (ro.n as number) : (is.push({ path: en(p, "n"), message: "entero de 1 a 99 (cuántas semillas)" }), 1);
      return { tipo: "semilla" as const, color, n };
    }
    campos(ro, ["tipo", "id", "nombre"], p, is);
    if (ro.tipo !== "insignia") is.push({ path: en(p, "tipo"), message: "\"insignia\" (un recuerdo de lo hecho), \"semilla\" (una Semilla del Conocimiento al inventario) u \"objeto\" (un bien digital que pasa a ser de quien completa: recibo firmado e inventario)" });
    return { tipo: "insignia" as const, id: id(ro.id, en(p, "id"), is), nombre: texto(ro.nombre, en(p, "nombre"), LIM.nombre, is) };
  });
  const ids = new Set<string>();
  recompensas.forEach((r, i) => { if (r.tipo === "semilla") return; if (r.id && ids.has(r.id)) is.push({ path: en(en("recompensas", i), "id"), message: `«${r.id}» ya es otra recompensa de esta misión: cada una, un id distinto` }); ids.add(r.id); });
  const evaluacion = leerEvaluacion(o.evaluacion, is, pasos, idioma);
  if (evaluacion && !pasos.some((p) => p.tipo === "marca")) evaluacion.muestra.forEach((c, i) => { if ((CONTADORES_DE_MARCA as readonly string[]).includes(c)) is.push({ path: en("evaluacion.muestra", i), message: `«${c}» lo cuentan los pasos "marca" y esta misión no tiene ninguno: quítelo o añada un paso marca` }); });
  const tx = objeto(o.textos, "textos", is, true) ?? {};
  campos(tx, ["aceptada", "completada"], "textos", is);
  if (o.repetible !== undefined && typeof o.repetible !== "boolean") is.push({ path: "repetible", message: "true o false" });
  if (o.pistas !== undefined && typeof o.pistas !== "boolean") is.push({ path: "pistas", message: "true (lo de siempre: marcas, mapa y flecha señalan) o false (esta misión no señala nada: ni «!», ni mapa, ni flecha, ni el objetivo más cercano)" });
  if (o.notas !== undefined && typeof o.notas !== "string") is.push({ path: "notas", message: "un texto para quien escribe (no se muestra)" });
  return resultado(is, {
    formato: FORMATOS.mision, id: id(o.id, "id", is), titulo: texto(o.titulo, "titulo", LIM.titulo, is), descripcion: texto(o.descripcion, "descripcion", LIM.descripcion, is),
    requisitos: { misiones: lista(req?.misiones, "requisitos.misiones", 0, LIM.requisitos, is, true).map((m, i) => id(m, `requisitos.misiones[${i}]`, is)) },
    pasos, recompensas, repetible: o.repetible === true, ...(o.pistas === false ? { pistas: false as const } : {}), ...(evaluacion ? { evaluacion } : {}),
    ...(o.senal_inicio !== undefined ? { senalInicio: senalDe(o.senal_inicio, "senal_inicio", is) } : {}), ...(o.senal_final !== undefined ? { senalFinal: senalDe(o.senal_final, "senal_final", is) } : {}),
    ...(o.aprendizaje !== undefined ? { aprendizaje: leerAprendizaje(o.aprendizaje, "aprendizaje", is) } : {}),
    textos: { aceptada: texto(tx.aceptada, "textos.aceptada", LIM.textoMision, is, true), completada: texto(tx.completada, "textos.completada", LIM.textoMision, is, true) },
  });
}

const CONTADOR = /^[a-z][a-z0-9_]{0,31}$/;
const entero = (v: unknown, path: string, min: number, max: number, is: Issue[], def?: number): number => {
  const n = numero(v, path, min, max, is, def);
  if (!Number.isInteger(n)) { is.push({ path, message: `un número entero entre ${min} y ${max}` }); return def ?? min; }
  return n;
};
/** mision@1 `evaluacion` (P13):
 *  `{ "titulo"?, "base"?: 100, "minimo"?: 0, "resta"?: { "<contador>": peso }, "tiempo"?: { "referencia_min", "resta_por_minuto" }, "muestra"?: [...], "etiquetas"?: { "<fila>": "texto" },
 *     "fases"?: [{ "nombre": "Fase 1 · Datos preliminares", "hasta": "<id del paso que la cierra>" }] }`.
 *  Whole numbers only; a counter missing from the progress counts 0 (so a name the engine does not know yet is harmless, but it needs its label). */
function leerEvaluacion(v: unknown, is: Issue[], pasos: readonly Paso[] = [], idioma: string = IDIOMA_MISIONES): Evaluacion | undefined {
  if (v === undefined) return undefined;
  const p = "evaluacion", L = LIM_EVAL;
  if (!esObjeto(v)) { is.push({ path: p, message: 'un objeto { "base": 100, "resta": { "fotos_erroneas": 5 }, "tiempo": { "referencia_min": 20, "resta_por_minuto": 1 } }: la tarjeta que ve el jugador al terminar la misión' }); return undefined; }
  campos(v, ["titulo", "base", "minimo", "resta", "tiempo", "muestra", "etiquetas", "fases"], p, is);
  const n0 = is.length;
  const titulo = v.titulo === undefined ? (idioma === IDIOMA_MISIONES ? TITULO_EVALUACION : textoMision(idioma, "titulo_evaluacion")) : texto(v.titulo, en(p, "titulo"), L.titulo, is);
  const base = entero(v.base, en(p, "base"), 1, L.tope, is, 100), minimo = entero(v.minimo, en(p, "minimo"), 0, L.tope, is, 0);
  if (minimo > base) is.push({ path: en(p, "minimo"), message: `no puede pasar de «base» (${base}): es la nota más baja posible` });
  const resta: Record<string, number> = {};
  const ro = objeto(v.resta, en(p, "resta"), is, true) ?? {};
  const claves = Object.keys(ro);
  if (claves.length > L.contadores) is.push({ path: en(p, "resta"), message: `como mucho ${L.contadores} contadores` });
  for (const k of claves) {
    const pk = en(en(p, "resta"), k);
    if (!CONTADOR.test(k) || k === "tiempo") { is.push({ path: pk, message: k === "tiempo" ? 'el tiempo se resta con "tiempo": { "referencia_min", "resta_por_minuto" }, no aquí' : 'el nombre de un contador: minúsculas, cifras y "_", de 1 a 32 (p. ej. "fotos_erroneas")' }); continue; }
    resta[k] = entero(ro[k], pk, 1, L.tope, is);
  }
  let tiempo: Evaluacion["tiempo"];
  const to = objeto(v.tiempo, en(p, "tiempo"), is, true);
  if (to) {
    campos(to, ["referencia_min", "resta_por_minuto"], en(p, "tiempo"), is);
    tiempo = { referencia_min: entero(to.referencia_min, en(en(p, "tiempo"), "referencia_min"), 0, L.minutos, is), resta_por_minuto: entero(to.resta_por_minuto, en(en(p, "tiempo"), "resta_por_minuto"), 1, L.tope, is) };
  }
  const defecto = [...(tiempo ? ["tiempo"] : []), ...Object.keys(resta)];
  const muestra = v.muestra === undefined ? defecto : lista(v.muestra, en(p, "muestra"), 1, L.contadores + 1, is).map((c, i) => {
    const pm = en(en(p, "muestra"), i);
    if (typeof c === "string" && (c === "tiempo" || CONTADOR.test(c))) return c;
    is.push({ path: pm, message: '"tiempo" o el nombre de un contador (minúsculas, cifras y "_")' });
    return "";
  }).filter(Boolean);
  muestra.forEach((c, i) => { if (muestra.indexOf(c) < i) is.push({ path: en(en(p, "muestra"), i), message: `«${c}» ya está en la lista: cada fila, una vez` }); });
  if (v.muestra !== undefined) {
    for (const k of Object.keys(resta)) if (!muestra.includes(k)) is.push({ path: en(p, "muestra"), message: `«${k}» resta puntos y tiene que verse en la tarjeta: añádalo a la lista` });
    if (tiempo && !muestra.includes("tiempo")) is.push({ path: en(p, "muestra"), message: '"tiempo" resta puntos y tiene que verse en la tarjeta: añádalo a la lista' });
  }
  const etiquetas: Record<string, string> = {};
  const eo = objeto(v.etiquetas, en(p, "etiquetas"), is, true) ?? {};
  for (const k of Object.keys(eo)) {
    const pk = en(en(p, "etiquetas"), k);
    if (!muestra.includes(k)) { is.push({ path: pk, message: `«${k}» no está en «muestra»: no sale en la tarjeta, así que no necesita texto` }); continue; }
    etiquetas[k] = texto(eo[k], pk, L.etiqueta, is);
  }
  for (const k of muestra) if (k !== "tiempo" && !Object.hasOwn(CONTADORES_CONOCIDOS, k) && !Object.hasOwn(etiquetas, k)) is.push({ path: en(en(p, "etiquetas"), k), message: `el motor no conoce el contador «${k}»: escriba cómo se llama en la tarjeta, p. ej. "${k}": "Fotos repetidas"` });
  if (idioma !== IDIOMA_MISIONES && muestra.includes("tiempo") && !Object.hasOwn(etiquetas, "tiempo")) etiquetas.tiempo = textoMision(idioma, "etiqueta_tiempo"); // evaluacion.ts would use the Spanish default
  if (idioma !== IDIOMA_MISIONES) { // P17: the card's question line in the world's language (keys with a hyphen cannot clash with a counter)
    etiquetas["repaso-titulo"] = textoMision(idioma, "para_repasar"); etiquetas["repaso-ninguno"] = textoMision(idioma, "todas_primera");
    if (muestra.includes("tiempo")) etiquetas["fase-n"] = textoMision(idioma, "fase");
  }
  if (idioma !== IDIOMA_MISIONES) for (const k of CONTADORES_DE_PREGUNTA) if (muestra.includes(k) && !Object.hasOwn(etiquetas, k)) etiquetas[k] = textoMision(idioma, `cont_${k}`); // P17: CONTADORES_CONOCIDOS is Spanish
  const fases = leerFases(v.fases, en(p, "fases"), pasos, is);
  return is.length > n0 ? undefined : { titulo, base, minimo, resta, ...(tiempo ? { tiempo } : {}), muestra, etiquetas, ...(fases ? { fases } : {}) };
}

/** `evaluacion.fases`: 1–8 named phases, each closed by a step of the quest (`hasta`). A step in a `grupo` closes with its block, so two
 *  phases may not end in the same block, and they must follow the order of the quest. */
function leerFases(v: unknown, p: string, pasos: readonly Paso[], is: Issue[]): { nombre: string; hasta: string }[] | undefined {
  if (v === undefined) return undefined;
  const bloque = new Map<string, number>(); // step id → number of its block (consecutive steps with the same grupo are one)
  let b = -1;
  pasos.forEach((s, i) => { if (!(i > 0 && s.grupo && s.grupo === pasos[i - 1].grupo)) b++; if (s.id) bloque.set(s.id, b); });
  const out: { nombre: string; hasta: string }[] = [];
  let ultimo = -1, ultimoId = "";
  lista(v, p, 1, LIM_FASES, is).forEach((f, i) => {
    const pf = en(p, i), fo = objeto(f, pf, is);
    if (!fo) return;
    campos(fo, ["nombre", "hasta"], pf, is);
    const nombre = texto(fo.nombre, en(pf, "nombre"), LIM.nombre, is);
    const hasta = typeof fo.hasta === "string" ? fo.hasta : "";
    const k = bloque.get(hasta);
    if (k === undefined) is.push({ path: en(pf, "hasta"), message: hasta ? `«${hasta}» no es un paso de esta misión: use el id de uno de ellos (${pasos.map((s) => s.id).filter(Boolean).slice(0, 8).join(", ")}${pasos.length > 8 ? ", …" : ""})` : "el id del paso que cierra esta fase (p. ej. \"hablar-con-la-jefa\")" });
    else if (k <= ultimo) is.push({ path: en(pf, "hasta"), message: k === ultimo ? `«${hasta}» cierra el mismo bloque de pasos que «${ultimoId}»: dos fases no pueden acabar a la vez, elija un paso de un bloque posterior` : `«${hasta}» va antes que «${ultimoId}», el final de la fase anterior: ordene las fases como van los pasos de la misión` });
    else { ultimo = k; ultimoId = hasta; }
    out.push({ nombre, hasta });
  });
  return out;
}

/** N10: `{ "tipo": "objeto", "id", "nombre", "descripcion"?, "modelo"?: "<sha256 de un .glb>", "licencia"?: "CC0-1.0" }`. */
function objetoRecompensa(ro: Record<string, unknown>, p: string, is: Issue[]): Recompensa {
  campos(ro, ["tipo", "id", "nombre", "descripcion", "modelo", "licencia"], p, is);
  let modelo = "", licencia = "";
  if (ro.modelo !== undefined) { if (typeof ro.modelo === "string" && SHA.test(ro.modelo)) modelo = ro.modelo; else is.push({ path: en(p, "modelo"), message: "el sha256 (64 letras hex) del .glb del objeto (subido al mundo o de la biblioteca)" }); }
  if (ro.licencia !== undefined) { if (typeof ro.licencia === "string" && LICENCIA.test(ro.licencia)) licencia = ro.licencia; else is.push({ path: en(p, "licencia"), message: "la licencia de su arte como un id corto (\"CC0-1.0\", \"CC-BY-4.0\"): tener el objeto no da los derechos de su obra" }); }
  return { tipo: "objeto", id: id(ro.id, en(p, "id"), is), nombre: texto(ro.nombre, en(p, "nombre"), LIM.nombre, is), descripcion: texto(ro.descripcion, en(p, "descripcion"), LIM.descripcionCosa, is, true), modelo, licencia };
}
