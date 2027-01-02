// qa-tarjeta: what the QA card looks like. Only the drawing, with the page's common pieces (piezas.ts): what happens on each press is voz-qa.ts,
// which test is on is qa-guion.ts. Its head is always there and always says whether the voice is being recorded; under it, one test at a time.
// On a computer it hangs under the compass, a column no conversation, chat or bar uses. Folded, or while a window is open over that column, only
// its head is left, between the action bar and the bag.
import { tx } from "../../packages/feature/src/idioma.ts";
import { el } from "./dom.ts";
import { boton, botonera, campo, datos, etiqueta, ic, nota, parrafo, tecla } from "./piezas.ts";
import { NOTA_MAX, RESPUESTAS, nombreVeredicto, trozos, type Respuesta, type crearGuion } from "./qa-guion.ts";

const PC = `html:not([data-aparato^="movil"])`, MOVIL = `html[data-aparato^="movil"]`;

export const CSS = `/* i18n-ok: stylesheet, no words */
#voz-qa { --qa-y: var(--qa-top, calc(107px + 18px * var(--escala-texto, 1))); /* under the compass, which grows with the text (mapa.css) */
  position: fixed; z-index: 61; top: var(--qa-y); right: 16px; display: none; flex-direction: column; box-sizing: border-box; width: clamp(300px, calc(300px * var(--escala-texto, 1)), 32vw); max-height: calc(100vh - var(--qa-y) - 88px); padding: 0 12px;
  border: 1px solid var(--n-linea); border-radius: var(--n-r-marco); background: var(--n-sup); color: var(--n-texto); overflow-wrap: anywhere; font: 400 calc(14px * var(--escala-texto, 1))/1.4 var(--n-sans); }
#voz-qa.visible { display: flex; }
#voz-qa [hidden] { display: none; }
#voz-qa .qa-cabeza { display: flex; flex: none; align-items: center; gap: 8px; min-height: 46px; }
#voz-qa #voz-qa-plegar { display: flex; flex: 1; align-items: center; gap: 8px; min-width: 0; min-height: 46px; margin: 0; padding: var(--n-e3) 0; border: 0; border-radius: 8px; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
#voz-qa #voz-qa-plegar:focus-visible { outline: 2px solid var(--n-accion); outline-offset: -2px; }
#voz-qa .qa-punto { flex: none; width: 10px; height: 10px; box-sizing: border-box; border: 2px solid var(--n-texto2); border-radius: 50%; }
#voz-qa[data-fase="grabando"] .qa-punto { border-color: var(--n-grana); background: var(--n-grana); }
#voz-qa .qa-rotulos { display: flex; flex: 1; flex-direction: column; min-width: 0; }
#voz-qa .qa-cuenta { font-weight: 600; }
#voz-qa .qa-graba { overflow: hidden; color: var(--n-texto2); font-size: calc(12px * var(--escala-texto, 1)); line-height: 1.3; }
#voz-qa[data-fase="grabando"] .qa-graba { color: var(--n-grana); font-weight: 600; }
#voz-qa #voz-qa-plegar[aria-expanded="false"] .qa-flecha { transform: rotate(180deg); }
#voz-qa .qa-cuerpo { min-height: 0; padding: var(--n-e3) 4px 4px; margin-inline: -4px; border-top: 1px solid var(--n-linea); overflow-y: auto; overscroll-behavior: contain; }
/* Room for two lines to do and three to look at: the answers stay in place from one test to the next, so a double press never lands on «Previous». */
#voz-qa .qa-paso { min-height: 12em; }
#voz-qa .qa-nombre { margin: 2px 0 8px; color: var(--n-texto); font: 600 calc(16px * var(--escala-texto, 1))/1.3 var(--n-sans); }
#voz-qa .lb-p { margin: 0; line-height: 1.6; }
#voz-qa .lb-campo { box-sizing: border-box; width: 100%; margin-top: 8px; }
#voz-qa .qa-pie { margin-top: 10px; padding-top: 1px; border-top: 1px solid var(--n-linea); }
#voz-qa #voz-qa-pregunta { margin: 12px 0 9px; }
#voz-qa .lb-datos { margin-bottom: 8px; }
#voz-qa .lb-datos > div { padding: 5px 0; }
:root[data-qa-abierta] #seguimiento { --seg-top: var(--qa-pie) !important; }
:root[data-qa-abierta] body:has(#voz-qa.visible) #editar-barra { --ed-derecha: calc(clamp(300px, calc(300px * var(--escala-texto, 1)), 32vw) + var(--n-e6)); }
@media (min-width: 1200px) {
${PC} #voz-qa.plegada { top: auto; bottom: 44px; transform: translateY(50%); right: calc(30px + 2 * var(--n-casilla)); width: min(300px, calc(50vw - 424px)); padding-inline: var(--n-e2); }
${PC} #voz-qa.plegada :is(.qa-cuenta,.qa-graba) { font-size: calc(12px * var(--escala-texto, 1)); line-height: 1.1; }
${PC} #voz-qa.plegada .qa-cuenta { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
}
#voz-qa.plegada #voz-qa-plegar { padding-block: 0; }
#voz-qa .qa-senal { color: var(--n-hecho); }
#voz-qa .lb-botonera { margin: 8px 0; gap: 8px; }
#voz-qa.plegada :is(.qa-cuerpo, #voz-qa-voz) { display: none; }
${MOVIL} #voz-qa { --qa-inicio: calc(var(--st) + 8px); top: max(var(--qa-inicio), var(--qa-micro, 0px)); right: auto; left: 50%; transform: translateX(-50%); width: min(340px, calc(100vw - 16px)); max-height: calc(100dvh - max(var(--qa-inicio), var(--qa-micro, 0px)) - var(--sb) - var(--qa-abajo, 8px)); }
${MOVIL} #voz-qa.plegada { width: max-content; max-width: calc(100vw - 144px); }
${MOVIL}.qa-ventana body { --qa-edge: var(--st); }
${MOVIL}.qa-ventana body:has(:is(#dialogo,#rueda,#foto,#fallo-grafico,#lectura,#cerradura-teclado):not([hidden])) { --qa-edge: calc(var(--st) + 74px); }
${MOVIL}.qa-ventana body > :is(#libro, dialog.marco-casa[open], #dialogo, #rueda, #lectura, #cerradura-teclado) { --st: var(--qa-hueco, 56px); }
${MOVIL}.qa-ventana #microfono-aviso { --sitio-hud-minimapa: var(--st); }
${MOVIL}.qa-ventana #voz-qa { z-index: 71; --qa-inicio: calc(var(--qa-edge) + 4px); --qa-abajo: 54dvh; }
${MOVIL}.qa-ventana body.modo-foto:has(#foto) > #voz-qa.visible { visibility: visible !important; } /* foto.css hides all other overlays */
@media (orientation: portrait) {
html[data-aparato^="movil"] #voz-qa { --qa-inicio: calc(var(--st) + 74px); --qa-abajo: min(292px, 35dvh); }
html[data-aparato^="movil"] #voz-qa.plegada #voz-qa-plegar { padding-block: 4px; }
html.qa-tira body #avisos-pila { margin-top: calc(48px + var(--sitio-hud-microfono-aviso, 0px)); } /* the short notices start under the folded head; zona-avisos.ts measures them there */
}
html.ui-oculta #voz-qa { display: none; }
`;

const conTeclas = (texto: string): (Node | string)[] => trozos(texto).map((t) => (t.tecla ? tecla(t.texto) : t.texto));

export type DatosTarjeta = {
  guion: ReturnType<typeof crearGuion>;
  /** null = still coming · false = the world did not answer */
  lista: null | false | true;
  grabando: boolean;
  fin: "reposo" | "confirmar" | "enviando" | "hecho" | "error";
  textosFin: { pregunta: string; si: string; no: string };
  graba: string;
  botonVoz: string;
  senal: string;
  guardado: boolean;
  hayInforme: boolean;
};

/** The card, without behaviour: its parts, and `pintar` to fill them in. */
export function crearTarjeta() {
  const con = <E extends HTMLElement>(e: E, id: string): E => { e.id = id; return e; };
  const punto = el("span", { className: "qa-punto" }), cuenta = el("span", { className: "qa-cuenta" }), graba = con(el("span", { className: "qa-graba" }), "voz-qa-estado");
  punto.setAttribute("aria-hidden", "true");
  const plegar = con(el("button", { type: "button" }, punto, el("span", { className: "qa-rotulos" }, cuenta, graba), ic("caret-down", 14, "qa-flecha")), "voz-qa-plegar");
  const voz = con(boton(""), "voz-qa-voz");

  const bloque = etiqueta(""), nombre = el("h2", { className: "qa-nombre" }), hacer = parrafo(""), fijate = nota("");
  const veredictos = RESPUESTAS.map((v) => { const b = boton(""); b.dataset.veredicto = v; return b; });
  const ayudaNota = nota(""), texto = campo(), seguir = boton("", { tipo: "primario" });
  texto.maxLength = NOTA_MAX;
  const cajaNota = el("div", {}, ayudaNota, texto, botonera(seguir));
  const senal = nota(""); senal.classList.add("qa-senal"); senal.setAttribute("role", "status");
  const prueba = el("div", {}, el("div", { className: "qa-paso" }, bloque, nombre, hacer, fijate, senal), botonera(...veredictos), cajaNota);

  const aviso = nota(""), otraVez = boton(""), sinLista = el("div", {}, aviso, botonera(otraVez));
  const resumen = el("div"), pregunta = con(parrafo(""), "voz-qa-pregunta"), si = con(boton("", { tipo: "primario" }), "voz-qa-si"), no = con(boton(""), "voz-qa-no"), siNo = botonera(si, no);
  const cierre = el("div", {}, resumen, pregunta, siNo);

  const anterior = boton(""), saltar = boton(""), terminar = con(boton(""), "voz-qa-terminar"), dejar = con(boton("", { tipo: "silencioso" }), "voz-qa-dejar");
  const pie = el("div", { className: "qa-pie" }, botonera(anterior, saltar, terminar), botonera(dejar));
  const descargar = con(boton(""), "voz-qa-descargar"), local = nota("");
  const cuerpo = con(el("div", { className: "qa-cuerpo" }, prueba, sinLista, cierre, pie, local, botonera(descargar)), "voz-qa-cuerpo");
  plegar.setAttribute("aria-controls", cuerpo.id);
  plegar.setAttribute("aria-keyshortcuts", "Shift+Tab");
  const raiz = con(el("section", {}, el("div", { className: "qa-cabeza" }, plegar, voz), cuerpo), "voz-qa");
  const poner = (b: HTMLElement, t: string): void => { const s = b.lastElementChild ?? b; if (s.textContent !== t) s.textContent = t; };
  let pintada = "", sumada = "";

  const pintarResumen = (g: DatosTarjeta["guion"]): void => {
    const r = g.resumen(), filas: [string, string][] = [...RESPUESTAS.map((v): [string, string] => [nombreVeredicto(v), String(r[v])]), [tx("Not answered", "Sin contestar"), String(r.sin)]];
    const firma = JSON.stringify([filas, r.pegas]);
    if (firma === sumada) return;
    sumada = firma;
    resumen.replaceChildren(etiqueta(tx("What you marked", "Lo que has marcado")), datos(filas),
      ...r.pegas.map((p) => nota(`${nombreVeredicto(p.marca.veredicto)} · ${p.prueba.nombre || p.prueba.hacer}${p.marca.nota ? `: ${p.marca.nota}` : ""}`)));
  };

  const pintar = (d: DatosTarjeta): void => {
    const g = d.guion, p = g.actual(), cerrando = d.fin !== "reposo";
    raiz.setAttribute("aria-label", tx("QA card", "Tarjeta de QA"));
    const corta = raiz.classList.contains("plegada");
    const paso = tx(`QA · ${g.indice + 1} of ${g.total}`, `QA · ${g.indice + 1} de ${g.total}`);
    const abrir = d.senal && !g.plegada ? tx("Rate", "Valorar") : tx("Resume", "Seguir");
    poner(cuenta, d.fin === "hecho" ? tx("QA ended", "QA terminada") : cerrando ? tx("QA · Summary", "QA · Resumen") : !g.total ? "QA" : corta ? `QA ${g.indice + 1}/${g.total} · ${abrir}` : paso);
    cuenta.title = cuenta.textContent ?? "";
    plegar.title = corta ? tx("Open QA · Shift+Tab to focus", "Abrir QA · Mayús+Tab para ir aquí") : tx("Fold QA · Shift+Tab to focus", "Plegar QA · Mayús+Tab para ir aquí");
    senal.hidden = !d.senal;
    const signal = d.senal === d.graba ? tx("Mic check attempted", "Has probado el micro") : d.senal;
    poner(senal, signal ? `✓ ${signal}` : "");
    poner(graba, d.graba); graba.title = d.graba;
    poner(voz, d.botonVoz); voz.hidden = d.botonVoz === "";

    prueba.hidden = cerrando || !p;
    if (p) {
      const firma = JSON.stringify(p);
      if (firma !== pintada) {
        pintada = firma;
        bloque.textContent = p.bloque; bloque.hidden = p.bloque === "";
        nombre.textContent = p.nombre; nombre.hidden = p.nombre === "";
        hacer.replaceChildren(...conTeclas(p.hacer));
        fijate.replaceChildren(...conTeclas(p.fijate)); fijate.hidden = p.fijate === "";
        cuerpo.scrollTop = 0;
      }
      const m = g.marca();
      for (const b of veredictos) { const v = b.dataset.veredicto as Respuesta; poner(b, nombreVeredicto(v)); b.setAttribute("aria-pressed", String(m?.veredicto === v)); }
      cajaNota.hidden = !g.notando;
      if (g.notando && texto.value !== g.borrador) texto.value = g.borrador;
      ayudaNota.textContent = d.grabando ? tx("Say what happened or write a note.", "Di qué ha pasado o escribe una nota.")
        : d.botonVoz === tx("Record", "Grabar") && d.graba === tx("Not recording", "No se graba") ? tx("Write a note or press Record to speak.", "Escribe una nota o pulsa Grabar para hablar.") : tx("What happened?", "¿Qué ha pasado?");
      texto.placeholder = tx("Your note (optional)", "Tu nota (opcional)"); texto.setAttribute("aria-label", tx("Your note", "Tu nota"));
      poner(seguir, g.indice + 1 === g.total ? tx("See summary", "Ver resumen") : tx("Next test", "Siguiente prueba"));
    }

    sinLista.hidden = cerrando || Boolean(p);
    aviso.textContent = d.lista === null ? tx("Loading the tests…", "Cargando las pruebas…") : d.lista === false ? tx("The tests did not arrive.", "No han llegado las pruebas.")
      : tx("No guided tests here. You can play freely.", "Aquí no hay pruebas guiadas. Puedes jugar por tu cuenta.");
    otraVez.hidden = d.lista === null; poner(otraVez, tx("Try again", "Probar otra vez"));

    if (cierre.hidden === cerrando) cuerpo.scrollTop = 0;
    cierre.hidden = !cerrando;
    if (cerrando) pintarResumen(g);
    resumen.hidden = g.total === 0;
    const guardado = d.guardado && g.total ? tx("Summary saved in this browser.", "Resumen guardado en este navegador.") : "";
    pregunta.textContent = d.fin === "hecho" ? guardado : d.fin === "error" ? `${guardado} ${d.textosFin.pregunta}`.trim() : d.textosFin.pregunta;
    siNo.hidden = d.textosFin.si === ""; poner(si, d.textosFin.si); poner(no, d.textosFin.no);
    local.hidden = d.guardado; local.textContent = tx("This browser cannot save your progress. Download the summary before leaving.", "Este navegador no guarda tu progreso. Descarga el resumen antes de salir.");
    descargar.hidden = cerrando ? !g.total : !(d.hayInforme && g.indice === 0);
    poner(descargar, cerrando ? tx("Download summary", "Descargar resumen") : tx("Download previous summary", "Descargar resumen anterior"));
    pie.hidden = cerrando;
    poner(anterior, tx("Previous", "Anterior")); poner(saltar, tx("Skip", "Saltar")); poner(terminar, tx("Finish", "Terminar"));
    poner(dejar, tx("Continue later", "Seguir más tarde"));
    anterior.hidden = saltar.hidden = dejar.hidden = g.total === 0; anterior.disabled = g.indice === 0;
  };
  return { raiz, plegar, voz, veredictos, texto, seguir, otraVez, si, no, anterior, saltar, terminar, dejar, descargar, cuerpo, pintar };
}
