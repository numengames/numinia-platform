// paridad (A08-M2): one row per action of apps/plaza/teclas.ts, one cell per way in (keyboard, touch, gamepad, headset, agent).
// A cell is either the paths that do it, each pointing at something the repo really has, or the reason there is none.
// test/paridad.test.ts fails on a missing cell or a path that does not exist, and keeps docs/PARIDAD.md equal to this table.
// Regenerate the document: `node tools/paridad.ts --escribir`. Data only; nothing here ships to the page.

import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ACCIONES, nombreTecla, type Accion } from "../apps/plaza/teclas.ts";
import type { Accion as AccionMando } from "../packages/client/src/mando.ts";

export const APARATOS = ["teclado", "tactil", "mando", "vr", "agente"] as const;
export type Aparato = (typeof APARATOS)[number];

/** A path: what the person (or agent) does, and where the repo shows it exists. At least one reference, each checked. */
export type Camino = {
  como: string;
  /** A source file and a piece of code that must still be in it. */
  en?: string;
  marca?: string;
  /** A pad action bound to a button in DISTRIBUCION (packages/client/src/mando.ts). */
  mando?: AccionMando;
  /** A row id of MANDOS_VR (packages/render/src/vr-mandos-tabla.ts). */
  vr?: string;
  /** A tool of the MCP bridge (ANOTACIONES, packages/agent/src/mcp-mundo.ts). */
  mcp?: string;
  /** A verb of an inhabitant's brain (VERBOS, packages/agent/src/verbos.ts). */
  verbo?: string;
};
export type Celda = readonly Camino[] | { falta: string };
export type Fila = Record<Aparato, Celda>;

const c = (como: string, en: string, marca: string): Camino[] => [{ como, en, marca }];
const falta = (por: string): Celda => ({ falta: por });
const plaza = (como: string, fichero: string, marca: string): Camino[] => c(como, `apps/plaza/${fichero}`, marca);
const pieza = (como: string, id: string, marca: string): Camino[] => c(como, `features/${id}/client.ts`, marca);
const pad = (como: string, mando: AccionMando): Camino[] => [{ como, mando }];
const padEn = (como: string, fichero: string, marca: string): Camino[] => plaza(como, fichero, marca);
const vr = (como: string, id: string): Camino[] => [{ como, vr: id }];
const muneca = (como: string, marca: string): Camino[] => plaza(como, "xr-menu.ts", marca);
const mcp = (tool: string, como = `herramienta «${tool}»`): Camino[] => [{ como, mcp: tool }];

/** The keyboard cell comes from the key table itself: the default keys and the line of the page that listens to the action. */
function tecla(id: string, fichero: string, marca = `"${id}"`): Celda {
  const a = ACCIONES.find((x) => x.id === id)!;
  const teclas = [...a.defecto, ...(a.extra ?? [])].map(nombreTecla);
  if (!teclas.length) return falta("sin tecla de serie (se puede elegir una en Ajustes → Controles)");
  return c(teclas.join(" / "), fichero, marca);
}
const t = (id: string, fichero: string, marca?: string): Celda => tecla(id, `apps/plaza/${fichero}`, marca);

const SIN_BOTON = "el mando no tiene botón para esto y en el mundo no alcanza los botones de la pantalla";
const SIN_VR = "no hay control en el visor";
const SIN_HERRAMIENTA = "el puente de agentes no tiene herramienta para esto";
const PANTALLA = "es un ajuste de la pantalla del aparato; un agente no tiene pantalla";
const CAMARA = "un agente no tiene cámara: «mirar» le dice su rumbo";
const CABEZA = "en el visor la vista la mueve la cabeza";

const andar: Omit<Fila, "teclado"> = {
  tactil: plaza("palanca en la mitad izquierda", "main.ts", "touch = { id: e.pointerId"),
  mando: padEn("palanca izquierda", "main.ts", `control.ejes("pad", view.cam.mando()); // N1`),
  vr: vr("palanca izquierda", "andar"),
  agente: mcp("ir_a", "«ir_a» (a un punto, persona o cosa)"),
};
const barra: Fila[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((n) => ({
  teclado: t(`barra${n}`, "barra-huecos.ts", "`barra${(n + 1) % 10}`"),
  tactil: plaza("tocar el hueco (en el teléfono se ven cinco)", "barra-huecos.ts", "usar(f, h)"),
  mando: falta(SIN_BOTON),
  vr: falta("el visor no dibuja la barra de acciones"),
  agente: falta("la barra es de la pantalla; el agente llama a cada herramienta por su nombre"),
}));
const inclinar = (id: string): Fila => ({
  teclado: t(id, "../../packages/render/src/camara.ts", id === "inclinarArriba" ? `arriba: "PageUp"` : `abajo: "PageDown"`),
  tactil: plaza("arrastrar en la mitad derecha", "../../packages/render/src/camara.ts", "dedos.set(e.pointerId"),
  mando: c("palanca derecha", "packages/render/src/camara.ts", "palanca.gy"),
  vr: falta(CABEZA),
  agente: falta(CAMARA),
});
const girar = (id: string): Fila => ({
  teclado: t(id, "../../packages/render/src/camara.ts", id === "girarIzq" ? `izquierda: "Comma"` : `derecha: "Period"`),
  tactil: c("arrastrar en la mitad derecha", "packages/render/src/camara.ts", "dedos.set(e.pointerId"),
  mando: c("palanca derecha", "packages/render/src/camara.ts", "palanca.gx"),
  vr: vr("palanca derecha a los lados (giro a saltos)", "girar"),
  agente: falta(CAMARA),
});
const zoom = (id: "acercar" | "alejar"): Fila => ({
  teclado: t(id, "../../packages/render/src/camara.ts", `T.${id} as readonly string[]`),
  tactil: c("pellizco con dos dedos", "packages/render/src/camara.ts", "pinza = dedos.size === 2"),
  mando: c(id === "acercar" ? "RB" : "LB", "packages/render/src/camara.ts", "palanca.zoom = "),
  vr: falta("en el visor siempre se ve en primera persona"),
  agente: falta(CAMARA),
});

export const PARIDAD: Readonly<Record<string, Fila>> = {
  adelante: { teclado: t("adelante", "main.ts"), ...andar },
  izquierda: { teclado: t("izquierda", "main.ts"), ...andar },
  atras: { teclado: t("atras", "main.ts"), ...andar },
  derecha: { teclado: t("derecha", "main.ts"), ...andar },
  correr: {
    teclado: t("correr", "main.ts"),
    tactil: plaza("palanca llevada al borde", "main.ts", ">= RUN_EDGE"),
    mando: c("L3 (queda puesto hasta soltar la palanca)", "packages/client/src/mando.ts", "sube(BOTON.L3)"),
    vr: vr("palanca izquierda al borde", "andar"),
    agente: falta("«ir_a» anda a un paso fijo; no hay opción de correr"),
  },
  saltar: {
    teclado: t("saltar", "main.ts"),
    tactil: plaza("botón «Saltar» (en el teléfono, el botón grande)", "main.ts", `b.id = "saltar"`),
    mando: pad("A", "saltar"),
    vr: vr("A o X", "saltar"),
    agente: c("«saltar»", "packages/agent/src/cuerpo-mcp.ts", `name: "saltar"`),
  },
  ...Object.fromEntries(barra.map((f, i) => [`barra${(i + 1) % 10}`, f])),
  usar: {
    teclado: t("usar", "interactuar.ts"),
    tactil: plaza("botón de la acción cercana", "interactuar.ts", `o.boton.addEventListener("click"`),
    mando: pad("X", "usar"),
    vr: vr("gatillo con el rayo", "usar"),
    agente: mcp("usar"),
  },
  soltar: {
    teclado: t("soltar", "tecla-q.ts"),
    tactil: pieza("«Soltar» en «…» o en la barra", "cogibles", `id: "soltar"`),
    mando: pad("B", "soltar"),
    vr: vr("clic de palanca mantenido, o Bolsa → «Soltar»", "soltar"),
    agente: c("«hacer» {cogibles.soltar}", "features/cogibles/feature.ts", "soltar"),
  },
  lanzar: {
    teclado: t("lanzar", "lanzar.ts"),
    tactil: pieza("«Tirar» en «…» o en la barra (fuerza fija)", "cogibles", `id: "lanzar"`),
    mando: falta(SIN_BOTON),
    vr: plaza("abrir el agarre al lanzar la mano", "lanzar.ts", `e.tipo !== "lanzar"`),
    agente: c("«hacer» {cogibles.lanzar} (fuerza y dirección)", "features/cogibles/feature.ts", "lanzar"),
  },
  impulso: {
    teclado: t("impulso", "main.ts", `impulso: "impulso"`),
    tactil: plaza("botón «Impulso»", "movil.ts", `id: "impulso-toque"`),
    mando: falta(SIN_BOTON),
    vr: vr("clic de palanca", "impulso"),
    agente: c("«impulsarse» (rumbo)", "packages/agent/src/cuerpo-mcp.ts", `name: "impulsarse"`),
  },
  voltereta: {
    teclado: t("voltereta", "main.ts", `voltereta: "voltereta"`),
    tactil: plaza("botón «Voltereta»", "movil.ts", `id: "voltereta-toque"`),
    mando: falta(SIN_BOTON),
    vr: falta(SIN_VR),
    agente: falta(SIN_HERRAMIENTA),
  },
  trepar: {
    teclado: t("trepar", "main.ts"),
    tactil: plaza("botón «Trepar» (mantener)", "main.ts", `b.id = "trepar"`),
    mando: falta("sin botón: andar contra una pared trepable ya trepa"),
    vr: falta("sin control: andar contra una pared trepable ya trepa"),
    agente: falta(SIN_HERRAMIENTA),
  },
  reptar: {
    teclado: t("reptar", "main.ts"),
    tactil: plaza("«Reptar» en «…» (se queda puesto)", "movil.ts", `id: "reptar"`),
    mando: falta(SIN_BOTON),
    vr: muneca("fila «Reptar» de los ajustes del menú de muñeca", `tx("Crawl", "Reptar")`),
    agente: mcp("ir_a", "«ir_a» con {reptar: true} (mientras dura el camino)"),
  },
  bailar: {
    teclado: t("bailar", "main.ts", `bailar: "bailar"`),
    tactil: pieza("«Bailar» en «…» o en la barra", "gestos", `id: "bailar"`),
    mando: padEn("Y mantenido → rueda de gestos", "rueda.ts", `abrir("mando")`),
    vr: vr("menú de la muñeca → Gestos", "gestos"),
    agente: falta("«gesto» no incluye bailar"),
  },
  gestos: {
    teclado: t("gestos", "rueda.ts"),
    tactil: plaza("botón «Movimientos»", "rueda.ts", `b.id = "rueda-boton"`),
    mando: padEn("Y mantenido", "rueda.ts", `abrir("mando")`),
    vr: vr("menú de la muñeca → Gestos", "gestos"),
    agente: mcp("gesto"),
  },
  frases: {
    teclado: t("frases", "frases.ts", `accion: "frases", boton`),
    tactil: pieza("«Frases» en «…» o en la barra", "frases", `id: "frases"`),
    mando: falta(SIN_BOTON),
    vr: muneca("menú de la muñeca → Chat → frase", "frases: FRASES.map"),
    agente: mcp("decir", "«decir» (texto libre)"),
  },
  microfono: {
    teclado: t("microfono", "voz.ts"),
    tactil: plaza("botón del micrófono", "voz.ts", `boton.id = "microfono"`),
    mando: falta(SIN_BOTON),
    vr: muneca("botón del micrófono del reloj", `b === "micro"`),
    agente: mcp("hablar"),
  },
  chat: {
    teclado: t("chat", "consola-ia.ts", `"chat"`),
    tactil: plaza("la pastilla del chat", "movil.ts", `id: "chat-pill"`),
    mando: pad("cruceta abajo (abre la caja; el mando no escribe)", "chat"),
    vr: muneca("menú de la muñeca → Chat", "function chat()"),
    agente: mcp("decir"),
  },
  "qa-terminar": {
    teclado: t("qa-terminar", "voz-qa.ts"),
    tactil: plaza("botón de terminar de la consola de QA", "voz-qa.ts", `terminar.addEventListener("click"`),
    mando: falta(SIN_BOTON),
    vr: falta(SIN_VR),
    agente: falta("la sesión de QA la termina la persona que la hace"),
  },
  "ia-escribir": {
    teclado: plaza("Intro dentro de la burbuja (sin tecla propia de serie)", "consola-ia.ts", `o.teclas.es(e, "ia-escribir")`),
    tactil: plaza("botón «Escribir» de la consola", "consola-ia.ts", `escribir.addEventListener("click"`),
    mando: falta(SIN_BOTON),
    vr: falta("sin teclado en el visor: se graba un mensaje de voz"),
    agente: mcp("decir", "«decir» dentro de su burbuja"),
  },
  ...Object.fromEntries(([["ia-escuchar", "escuchar"], ["ia-grabar", "grabar"], ["ia-conversar", "conversar"], ["ia-cortar", "cortarB"]] as const).map(([id, boton]) => [id, {
    teclado: t(id, "consola-ia.ts"),
    tactil: plaza("botón de la consola de la IA", "consola-ia.ts", `${boton}.addEventListener("click"`),
    mando: falta(SIN_BOTON),
    vr: plaza("menú de la muñeca → consola de la IA", "consola-ia-vr-logica.ts", `"${id}": "`),
    agente: falta("el agente es una IA: habla y oye con «decir», «hablar» y «oir»"),
  } satisfies Fila])),
  gente: {
    teclado: t("gente", "gente-puerta.ts"),
    tactil: plaza("«Gente» en «…» o en la barra", "movil.ts", `["gente-abrir", "gente"]`),
    mando: falta(SIN_BOTON),
    vr: muneca("menú de la muñeca → Gente", "function gente()"),
    agente: mcp("mirar"),
  },
  bolsa: {
    teclado: t("bolsa", "inventario-puerta.ts"),
    tactil: plaza("«Mochila» en «…» o en la barra", "movil.ts", `["inventario-abrir", "bolsa"]`),
    mando: [{ como: "Y (ficha) → Reserva → Mochila (A)", mando: "ficha", en: "apps/plaza/ficha.ts", marca: "panel.cerrar(); inv.abrir();" }],
    vr: muneca("menú de la muñeca → Mochila", "function bolsa()"),
    agente: [{ como: "verbo «ordenar» (habitante de escalón 2; el puente MCP no lo tiene)", verbo: "ordenar" }],
  },
  ficha: {
    teclado: t("ficha", "ficha-puerta.ts", `teclas.es(e, "ficha")`),
    tactil: plaza("«Tú» en «…» o el retrato", "movil.ts", `id: "ficha"`),
    mando: pad("Y (toque)", "ficha"),
    vr: muneca("menú de la muñeca → Tú", "function tu()"),
    agente: falta(SIN_HERRAMIENTA),
  },
  avatar: {
    teclado: plaza("sin tecla de serie; elige una en F1 → Paneles", "avatar-puerta.ts", `teclaPuerta("avatar-panel", "avatar"`),
    tactil: plaza("Tú → Personaje → Cambiar avatar", "ficha.ts", `h.cambiarAvatar!()`),
    mando: [{ como: "Y (ficha) → Personaje → Cambiar avatar (A)", mando: "ficha", en: "apps/plaza/ficha.ts", marca: `h.cambiarAvatar!()` }],
    vr: falta("el menú de la muñeca muestra tu avatar pero no abre el selector"),
    agente: falta("el puente no abre el selector de avatar del jugador"),
  },
  bienes: {
    teclado: plaza("sin tecla de serie; elige una en F1 → Paneles", "bienes.ts", `accion: "bienes"`),
    tactil: plaza("Personaje → Reserva → Bienes y recibos", "bienes.ts", `acceso.id = "bienes-abrir"`),
    mando: pad("Y → Reserva → Bienes y recibos (A)", "ficha"),
    vr: falta(SIN_VR), agente: falta(SIN_HERRAMIENTA),
  },
  combate: {
    teclado: plaza("sin tecla de serie; elige una en F1 → Paneles", "misiones.ts", `teclaPuerta("combate-panel", "combate"`),
    tactil: plaza("Libro → Conjuros → Combate", "libro-conjuros.ts", `puerta: abrirCombate`),
    mando: pad("cruceta arriba → Conjuros → Combate (A)", "misiones"),
    vr: falta(SIN_VR), agente: falta(SIN_HERRAMIENTA),
  },
  editar: {
    teclado: plaza("sin tecla de serie; elige una en F1 → Paneles (pantalla ancha)", "edicion-puerta.ts", `teclaPuerta("editar-interfaz", "editar"`),
    tactil: plaza("Índice → Editar interfaz (pantalla ancha)", "indice-juego.ts", `e("ir-editar"`),
    mando: pad("cruceta arriba → Índice → Editar interfaz (A, pantalla ancha)", "misiones"),
    vr: falta(SIN_VR), agente: falta(PANTALLA),
  },
  directos: {
    teclado: plaza("sin tecla de serie; elige una en F1 → Paneles (con peticiones)", "peticiones-directo.ts", `accion: "directos"`),
    tactil: plaza("botón de peticiones cuando las hay", "peticiones-directo.ts", `launch.id = "abrir-directos"`),
    mando: falta(SIN_BOTON), vr: falta(SIN_VR), agente: falta(SIN_HERRAMIENTA),
  },
  construir: {
    teclado: t("construir", "constructor-puerta.ts"),
    tactil: plaza("botón «Construir» (tableta; el teléfono no construye)", "main.ts", `["construir", "microfono"`),
    mando: falta(SIN_BOTON),
    vr: muneca("menú de la muñeca → Construir", "function construir()"),
    agente: [...mcp("colocar"), ...mcp("mover"), ...mcp("borrar"), ...mcp("deshacer")],
  },
  entorno: {
    teclado: t("entorno", "entorno-ventana.ts"),
    tactil: plaza("botón «Entorno» (tableta)", "entorno-ventana.ts", `"entorno-abrir"`),
    mando: falta(SIN_BOTON),
    vr: falta(SIN_VR),
    agente: falta(SIN_HERRAMIENTA),
  },
  funcionalidades: {
    teclado: t("funcionalidades", "entorno-ventana.ts"),
    tactil: plaza("botón «Funcionalidades» (tableta)", "entorno-ventana.ts", `"funcionalidades-abrir"`),
    mando: falta(SIN_BOTON),
    vr: muneca("menú de la muñeca → Ajustes → «Este mundo»", "function esteMundo()"),
    agente: falta(SIN_HERRAMIENTA),
  },
  mapa: {
    teclado: t("mapa", "mapa-puerta.ts"),
    tactil: plaza("el minimapa", "mapa.ts", `bMapa.id = "minimapa-abrir"`),
    mando: pad("View", "mapa"),
    vr: muneca("menú de la muñeca → Mapa", "function mapa()"),
    agente: mcp("mirar", "«mirar» (dónde estás y qué hay)"),
  },
  misiones: {
    teclado: t("misiones", "misiones.ts"),
    tactil: plaza("el mapa → pestaña «Aventuras»", "movil.ts", `porId("misiones")?.click()`),
    mando: pad("cruceta arriba", "misiones"),
    vr: muneca("menú de la muñeca → Aventuras", "function misiones()"),
    agente: falta("no hay herramienta que lea el libro de aventuras"),
  },
  actividades: {
    teclado: plaza("sin tecla de serie; elige una en F1 → Paneles", "actividades.ts", `accion: "actividades", boton: acceso`),
    tactil: plaza("Libro → Índice → Actividades", "indice-juego.ts", `puerta("actividades-abrir")`),
    mando: [{ como: "cruceta arriba → Índice → Actividades (A)", mando: "misiones", en: "apps/plaza/indice-juego.ts", marca: `puerta("actividades-abrir")` }],
    vr: falta("el menú de la muñeca no incluye la ventana de actividades"),
    agente: falta("el puente no abre la ventana de actividades del jugador"),
  },
  avisos: {
    teclado: t("avisos", "avisos.ts", `accion: "avisos"`),
    tactil: plaza("botón de avisos (tableta)", "avisos.ts", `boton.id = "avisos-abrir"`),
    mando: falta(SIN_BOTON),
    vr: muneca("menú de la muñeca → Avisos", "function verAvisos()"),
    agente: mcp("oir", "«oir» (canal «mundo»)"),
  },
  menu: {
    teclado: t("menu", "menu-ajustes.ts", `teclas.es(e, "menu")`),
    tactil: plaza("botón ⚙", "menu-ajustes-ui.ts", `boton.addEventListener("click"`),
    mando: pad("Menu", "ajustes"),
    vr: vr("Y (izquierda)", "menu"),
    agente: falta("los ajustes son del aparato de la persona"),
  },
  pantalla: {
    teclado: t("pantalla", "pantalla-completa.ts"),
    tactil: plaza("botón junto a la pantalla", "pantalla-completa.ts", `boton.id = "pantalla-completa-abrir"`),
    mando: falta(SIN_BOTON),
    vr: falta("en el visor se mira la pantalla del mundo"),
    agente: falta(PANTALLA),
  },
  ponerEnPantalla: {
    teclado: t("ponerEnPantalla", "pantalla-panel.ts"),
    tactil: plaza("«Pantalla» en el menú de cámara", "main.ts", `pantallaB.id = "pantalla-panel-abrir"`),
    mando: falta(SIN_BOTON),
    vr: falta("el menú de la muñeca no lo tiene: en el visor se ve lo que hay, y se pone desde el ordenador o el móvil"),
    agente: mcp("usar", "«usar» (verbo «web.poner»; solo si tiene permiso para dirigir)"),
  },
  camara: {
    teclado: t("camara", "foto-camara.ts", `tecla: "KeyP", accion: "camara"`),
    tactil: plaza("«Foto» en «…» o el menú de cámara", "movil.ts", `["foto-abrir", "foto"]`),
    mando: falta(SIN_BOTON),
    vr: muneca("botón de cámara del reloj", `b === "camara"`),
    agente: falta(CAMARA),
  },
  director: {
    teclado: t("director", "director.ts"),
    tactil: plaza("Libro → Índice → Director (con permiso para dirigir)", "indice-juego.ts", `puerta("dirigir")`),
    mando: falta(SIN_BOTON),
    vr: falta(SIN_VR),
    agente: falta(SIN_HERRAMIENTA),
  },
  grabar: {
    teclado: t("grabar", "graboso.ts"),
    tactil: plaza("menú de cámara → grabar (tableta)", "graboso.ts", `boton.addEventListener("click"`),
    mando: falta(SIN_BOTON),
    vr: muneca("botón del Graboso en el reloj", `b === "graboso"`),
    agente: falta(SIN_HERRAMIENTA),
  },
  girarIzq: girar("girarIzq"),
  girarDer: girar("girarDer"),
  inclinarArriba: inclinar("inclinarArriba"),
  inclinarAbajo: inclinar("inclinarAbajo"),
  camaraInicio: {
    teclado: t("camaraInicio", "../../packages/render/src/camara.ts", "T.reiniciar"),
    tactil: falta("sin gesto ni botón táctil"),
    mando: falta(SIN_BOTON),
    vr: falta(CABEZA),
    agente: falta(CAMARA),
  },
  acercar: zoom("acercar"),
  alejar: zoom("alejar"),
  densidad: {
    teclado: t("densidad", "densidad.ts"),
    tactil: plaza("Ajustes → densidad de la interfaz", "densidad.ts", `"interfaz.densidad"`),
    mando: plaza("Menu → Ajustes → densidad", "mando.ts", "a instanceof HTMLSelectElement"),
    vr: falta("el visor no dibuja esta interfaz"),
    agente: falta(PANTALLA),
  },
  ocultarUI: {
    teclado: t("ocultarUI", "main.ts"),
    tactil: falta("sin gesto ni botón táctil"),
    mando: falta(SIN_BOTON),
    vr: falta("el visor no dibuja esta interfaz"),
    agente: falta(PANTALLA),
  },
  nombres: {
    teclado: t("nombres", "nombres-ver.ts", "Alt"),
    tactil: plaza("«Nombres» en «…» (teléfono) o su botón", "movil.ts", `id: "nombres"`),
    mando: padEn("View mantenido", "nombres-ver.ts", "g.buttons[8]?.pressed"),
    vr: falta(SIN_VR),
    agente: mcp("mirar", "«mirar» ya trae los nombres"),
  },
  ayuda: {
    teclado: t("ayuda", "main.ts", `accion: "ayuda"`),
    tactil: plaza("menú → «Teclas y ayuda» (tableta; el teléfono no nombra teclas)", "main.ts", `ayudaB.id = "teclas-abrir"`),
    mando: plaza("Menu → «Teclas y ayuda»", "main.ts", `document.getElementById("volver-ciudad"), ayudaB, juegoB]`),
    vr: muneca("menú de la muñeca → Ajustes → «Ayuda de movimiento»", "const filaAyuda"),
    agente: falta("la ayuda del agente son las descripciones de sus herramientas"),
  },
  cerrar: {
    teclado: t("cerrar", "rueda.ts", `id: "rueda"`),
    tactil: c("botón «Cerrar» de cada panel", "apps/plaza/index.html", `id="ajustes-cerrar"`),
    mando: pad("R3 (en un panel, también B)", "atras"),
    vr: vr("B (derecha)", "atras"),
    agente: falta("un agente no abre paneles"),
  },
};

const NOMBRE: Record<Aparato, string> = { teclado: "Teclado", tactil: "Táctil", mando: "Mando", vr: "VR", agente: "Agente" };
const texto = (x: Celda | undefined): string => (!x ? "?" : "falta" in x ? `— ${x.falta}` : x.map((k) => k.como).join(" · ")).replaceAll("|", "\\|");

/** docs/PARIDAD.md, whole. */
export function documento(acciones: readonly Accion[] = ACCIONES): string {
  const filas = acciones.map((a) => `| \`${a.id}\` ${a.es} | ${APARATOS.map((p) => texto(PARIDAD[a.id]?.[p])).join(" | ")} |`);
  return `# Paridad de acciones por aparato

Generado de \`tools/paridad.ts\` (no editar a mano: \`node tools/paridad.ts --escribir\`). Una fila por acción de
\`apps/plaza/teclas.ts\`; «—» dice por qué ese aparato no puede hacerlo. Las teclas son las de serie. Los botones del mando
se nombran como en un mando Xbox. Los caminos dicen que el control existe en el código, no que el mundo lo tenga activado.

| Acción | ${APARATOS.map((p) => NOMBRE[p]).join(" | ")} |
|---|${APARATOS.map(() => "---").join("|")}|
${filas.join("\n")}
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv.includes("--escribir")) {
  writeFileSync(new URL("../docs/PARIDAD.md", import.meta.url), documento());
}
