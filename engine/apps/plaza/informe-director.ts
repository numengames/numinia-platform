// The director's results panel: asks the server for everybody's results, shows them inside the page and offers the file.
// Loaded on demand. The server decides who gets them; this only draws what arrives. The charted overview is in English; in
// Spanish a plain one takes its place, and the view by adventure follows the page's language.
import { htmlDirector } from "./informe-html.ts";
import { descargaResumen, resumen } from "./informe-director-resumen.ts";
import { el } from "./dom.ts";
import { boton, botonera, nota } from "./piezas.ts";
import { arbol, CSS, htmlAventuras, separarComprobaciones } from "./informe-director-aventuras.ts";
import type { Datos as Resultados, Nodo } from "./informe-director-aventuras.ts";
import { alCambiarIdioma, idiomaActivo, ligar, tx } from "../../packages/client/src/idioma.ts";

/** `pedido`: the number of the request an answer belongs to (a server from before it sends none). */
type Fuente = { pedir(pedido: number): { ok: boolean; why?: string }; alLlegar(fn: (d: { generado: string; jugadores: unknown[]; pedido?: number }) => void): () => void };

/** How long the panel waits for the results: a lost piece or a refusal never arrives here. */
const PLAZO_MS = 20_000;

/** The report's tree as elements: every text goes in as a string child, never as markup. */
const pintar = (x: Nodo | string): Node | string => (typeof x === "string" ? x : el(x.tag, {}, ...x.hijos.map(pintar)));

export function crearInformeDirector(o: { fuente: Fuente; mundo: () => string }): { abrir(): void; descargar(): void; cerrar(): void } {
  let pagina = "", fecha = "", bajarAlLlegar = false, resultados: Resultados | undefined, porAventuras = false;
  let espera: ReturnType<typeof setTimeout> | undefined; // set only while an answer is wanted
  let pedido = 0; // the latest request: an answer to an earlier one (before closing, or in another language) is not taken for it
  const marco = el("iframe", {});
  marco.setAttribute("sandbox", "");
  marco.style.cssText = "flex:1;min-height:0;width:100%;border:0";
  const bajar = boton("", { tipo: "primario" }), cerrarB = boton("");
  const estado = nota("");
  estado.setAttribute("role", "status");
  estado.style.cssText = "margin:0;padding:var(--n-e4)";
  const cambiar = boton(""), bajarAventuras = boton("");
  const vista = el("div", { id: "informe-director-aventuras", tabIndex: 0, hidden: true });
  const extra = el("div", { tabIndex: 0, hidden: true });
  for (const hoja of [vista, extra]) hoja.style.cssText = "flex:1;min-height:0;overflow:auto;padding:0 var(--n-e4)";
  const barra = botonera(cambiar, bajarAventuras, bajar, cerrarB);
  barra.style.cssText = "margin:0;max-height:45%;overflow:auto;padding:var(--n-e3) var(--n-e4);border-bottom:1px solid var(--n-linea)";
  const estilo = el("style", { textContent: CSS.replace(/(^|\})([^{}]+)\{/g, "$1:is(#informe-director-aventuras,#informe-director-extra) :is($2){") }); // scoped to both views
  extra.id = "informe-director-extra";
  const dlg = el("dialog", { id: "informe-director" }, estilo, barra, estado, marco, extra, vista);
  ligar(dlg, "aria-label", "Group results", "Resultados del grupo");
  ligar(bajar, "textContent", "Download report", "Descargar informe");
  ligar(cerrarB, "textContent", "Close", "Cerrar");
  dlg.style.cssText = "display:none;box-sizing:border-box;width:min(68rem,100vw);max-width:100vw;height:94dvh;max-height:100dvh;padding:0;overflow:auto;flex-direction:column;background:var(--n-sup);color:var(--n-texto);border:1px solid var(--n-contorno);border-radius:var(--n-r-marco);font:calc(15px * var(--escala-texto, 1))/1.5 var(--n-sans);overflow-wrap:anywhere";
  for (const ev of ["pointerdown", "wheel", "keydown"]) dlg.addEventListener(ev, (e) => e.stopPropagation());
  document.body.appendChild(dlg);
  const decir = (texto: string): void => { estado.textContent = texto; estado.hidden = !texto; };
  const listo = (si: boolean): void => { for (const b of [bajar, cambiar, bajarAventuras]) b.disabled = !si; };
  /** Which of the two views shows, in the language of the moment. */
  const mostrar = (): void => {
    const es = idiomaActivo() === "es";
    marco.title = tx("Group results", "Resultados del grupo");
    cambiar.textContent = porAventuras ? tx("Group overview", "Resumen del grupo") : tx("By adventure", "Por aventura");
    bajarAventuras.textContent = tx("Download by adventure", "Descargar por aventura");
    marco.hidden = porAventuras || es; vista.hidden = !porAventuras;
    const anadido = !porAventuras && resultados ? resumen(resultados) : [];
    extra.replaceChildren(...anadido.map(pintar));
    extra.hidden = !anadido.length;
    extra.style.flex = es ? "1" : "0 1 auto"; extra.style.maxHeight = es ? "none" : "35%"; extra.style.minHeight = "0";
    vista.replaceChildren(...(porAventuras && resultados ? arbol(resultados).map(pintar) : []));
  };
  cambiar.addEventListener("click", () => { porAventuras = !porAventuras; mostrar(); });
  const dejarDeEsperar = (): void => { clearTimeout(espera); espera = undefined; };
  const soltar = (): void => { dejarDeEsperar(); bajarAlLlegar = false; };
  const cerrar = () => { soltar(); dlg.close(); dlg.style.display = "none"; };
  // `close` is delivered later than close(): if the panel is open again by then, the new wait stays.
  dlg.addEventListener("close", () => { if (dlg.open) return; dlg.style.display = "none"; soltar(); });
  cerrarB.addEventListener("click", cerrar);
  const escalaTexto = (): number => Number(document.documentElement.style.getPropertyValue("--escala-texto")) || 1;
  const guardar = (contenido = resultados ? descargaResumen(resultados, pagina, escalaTexto()) : pagina, nombre = "group-report") => {
    const url = URL.createObjectURL(new Blob([contenido], { type: "text/html;charset=utf-8" }));
    const a = el("a", { href: url });
    a.download = `${nombre}-${fecha.slice(0, 19).replace(/[^\w-]/g, "")}.html`;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };
  bajar.addEventListener("click", () => guardar());
  bajarAventuras.addEventListener("click", () => { if (resultados) guardar(htmlAventuras(resultados, escalaTexto()), "adventure-report"); });
  ligar(vista, "aria-label", "Results by adventure", "Resultados por aventura");
  const pedir = (): void => {
    dejarDeEsperar();
    pedido = (pedido % 65535) + 1; // 0 is «no number»
    const r = o.fuente.pedir(pedido);
    if (!r.ok) { bajarAlLlegar = false; decir(r.why ?? tx("The results could not be loaded. Close this and try again.", "No se han podido cargar los resultados. Cierra y vuelve a intentarlo.")); return; }
    espera = setTimeout(() => {
      soltar();
      decir(tx("The results did not arrive. Close this and try again.", "Los resultados no han llegado. Cierra y vuelve a intentarlo."));
    }, PLAZO_MS);
  };
  alCambiarIdioma(() => { mostrar(); if (dlg.open) pedir(); }); // open: the results come again in the new language
  o.fuente.alLlegar((d) => {
    if (espera === undefined) return; // closed, timed out or already answered
    if (d.pedido !== undefined && d.pedido !== pedido) return; // an earlier request's answer: keep waiting for this one
    dejarDeEsperar();
    fecha = d.generado;
    resultados = { mundo: o.mundo(), fecha, jugadores: separarComprobaciones(d.jugadores as Resultados["jugadores"]) };
    // The charted report never reads the step detail, the one place where the director's record differs from the player's.
    const jugadores = resultados.jugadores.map((j) => {
      const aventuras: Omit<Resultados["jugadores"][number]["informe"]["aventuras"][number], "pasos_detalle">[] = j.informe.aventuras;
      return { nombre: j.nombre, informe: { ...j.informe, aventuras } };
    });
    pagina = htmlDirector({ mundo: o.mundo(), fecha, jugadores }, "", escalaTexto()); // the frame does not inherit «text size»
    marco.srcdoc = pagina;
    decir("");
    listo(true);
    mostrar();
    if (bajarAlLlegar) { bajarAlLlegar = false; guardar(); }
  });
  const abrir = (): void => {
    dlg.style.display = "flex";
    if (!dlg.open) dlg.showModal();
    if (espera !== undefined) return; // already asked: one request, one answer
    listo(false); marco.srcdoc = "";
    resultados = undefined; mostrar();
    decir(tx("Loading results…", "Cargando resultados…"));
    pedir();
  };
  return {
    abrir,
    /** Fresh results, saved as a file as soon as they arrive (the panel shows meanwhile, so a refusal is seen). */
    descargar(): void { bajarAlLlegar = true; abrir(); },
    cerrar,
  };
}
