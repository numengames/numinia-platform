// misiones — the formats an adventure writes as text files (J5), and their checks. An adventure is a folder:
//   misiones/<id>.json   mision@1   a quest: steps with conditions, rewards, texts
//   pnj/<id>.json        pnj@1      a person of the world (PNJ) with a deterministic dialogue tree gated by quest state
//   cosas/<id>.json      cosa@1     a thing in the world you take or use (the J4 prompt «E: coger la caja»)
//   secuencias/<id>.json secuencia@1 (U14 (5)) a short scripted moment — people move, extra models show, lines appear —
//                        played only on the pages of the player whose step names it (`secuencia`); a step may also
//                        wait (`espera`, seconds) before it can be done. Run time: secuencia.ts
// Vertical worlds: a person and a thing may carry `posicion.y` (ABSOLUTE height, metres) and a `llega_a` step a `y`;
// reach then also asks for the player's height (packages/feature ALCANCE_ALTURA_M). Absent = the ground. On a world with relieve one that
// would stand below the ground (or gave no `y`) is put on the ground; one above it stays where it was written (server.ts).
// Steps in any order (U14): consecutive steps with the same `grupo` form a block done in any order; `recibe` = a person
// gives you a thing; `entrega` may name several things (`cosas`). All optional: files without them read as before.
// A person may say its trade (pnj@1 `oficio`, U14 (4)): a second, smaller line under the name.
// Inspection pieces (P3, all optional): a cosa may carry a `dialogo` (the same tree as a person's: you inspect it, it opens
// a conversation panel, an `avanzar_paso` option completes a `usa`/`coge` step); a dialogue whose LAST entrada has a `si`
// cannot be opened outside that phase; mision@1 `pistas: false` hides every pointer (marks, map, arrow, nearest target);
// any step may carry `antes` (the notice for trying it too early); a `coge` step may carry `abreLibro`.
// Evidence markers (P4, optional): a cosa may be `marcable` (its card gets «Marcar»/«Desechar» while a `marca` step is the one to do;
// a marked thing shows a numbered marker for that player only) and a step of type `marca` ({ cosas: [...] }) is done when the player has
// marked EXACTLY those things. Counters per quest (wrong marks, unmarks) are kept in the progress (maquina.ts `cuenta`).
// End evaluation (P13, optional): a mision@1 may carry `evaluacion` — the card the player gets when the quest is completed: the time of the
// whole quest and of each block, any counter by name, and a score (base minus integer weights; see evaluacion.ts for the arithmetic).
// The recipe for authors (people or LLMs) is docs/extender/misiones-y-personas-pnj.md. Every check returns Result with paths
// that say how to fix each problem; nothing here throws, touches the network or the world.
// One file per thing in formato/; this is the door everyone imports from.
export { ALTURA_MAX, ESTADOS, FORMATOS, LIM, MUNDO } from "./formato/comun.ts";
export type { Estado, Condicion, Apariencia, Fichero } from "./formato/comun.ts";
export { SENAL_RE, corta } from "./formato/comprobaciones.ts";
export { IDIOMA_MISIONES, TEXTOS_MISIONES, textoMision } from "./formato/textos.ts";
export { LIM_APRENDIZAJE } from "./formato/aprendizaje.ts";
export type { Aprendizaje } from "./formato/aprendizaje.ts";
export { ESPERA_MAX, LIM_SECUENCIA, SECUENCIA, TIPOS_PISTA, leerSecuencia } from "./formato/secuencia.ts";
export type { TipoPista, Clave, Pista, Secuencia } from "./formato/secuencia.ts";
export { ACCIONES_HACE, ACCIONES_MEDIA, ACCIONES_JUEGO, ACCIONES_MOVIMIENTO, ACCIONES_PAGINA, VECES_MAX, COLORES_SEMILLA, CONTADORES_CONOCIDOS, CONTADORES_DE_MARCA, CONTADORES_DE_PREGUNTA, ETIQUETA_REPASO, ETIQUETA_TIEMPO, ETIQUETA_TODAS_PRIMERA, LICENCIA, LIM_EVAL, LIM_FASES, TIPOS_PASO, TITULO_EVALUACION, cosasDe, leerMision, shaDeBiblioteca } from "./formato/mision.ts";
export type { AccionHace, TipoPaso, Paso, Recompensa, ColorSemilla, Mision, Evaluacion } from "./formato/mision.ts";
export { ACCIONES, LUGAR_LEJOS_M, MODOS_RONDA, RONDA, VEREDICTOS_QA, VOCES_PNJ, leerPnj, r1, r2, redondeaPunto } from "./formato/pnj.ts";
export type { VozPnj, Accion, Opcion, PruebaQA, Nodo, Dialogo, Pnj, Lugar } from "./formato/pnj.ts";
export { MARCABLE_POR_DEFECTO, leerCosa } from "./formato/cosa.ts";
export type { Marcable, Cosa } from "./formato/cosa.ts";
export { cargarAventura } from "./formato/aventura.ts";
export type { Aventura } from "./formato/aventura.ts";
