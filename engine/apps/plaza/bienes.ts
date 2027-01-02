// A loose sheet reached from the character's Reserve. Only owned goods with a local model can be
// worn or previewed. Foreign receipts that this world does not accept stay in this browser only.
import { anunciar, crearDialogo } from "./paneles.ts";
import { capa, RANGO } from "./capas.ts";
import { ventanas } from "./ventanas.ts";
import { alCambiarIdioma, idiomaActivo, tx } from "../../packages/feature/src/idioma.ts";
import { el } from "./dom.ts";
import { ajuste, boton, botonera, cabeza, datos, fila, grupo, ic, ilustracion, leer, nota, parrafo, selector, titulo, vacio, volverALista } from "./piezas.ts";
import { hoja } from "./bolsa-hoja.ts";
import { teclas, teclaLibre } from "./teclas.ts";
import type { BienVista, DeOtroMundo, bienes, comprobar } from "../../features/bienes/client.ts";
import type { montarFicha } from "./ficha.ts";

void import("./bolsa-estilo.ts").catch(() => null);
type Ficha = Pick<ReturnType<typeof montarFicha>, "seccion" | "abrir" | "cerrar" | "abierto">;
type Vista3D = (canvas: HTMLCanvasElement, model: string) => { cerrar(): void };
type Seccion = "bienes" | "recibos";
const nombre = () => tx("Goods and receipts", "Bienes y recibos");

/** The raw text survives if this is not a date. */
export function cuando(instante: string, idioma = "es"): string {
  const d = new Date(instante);
  return Number.isNaN(d.getTime()) ? instante : d.toLocaleString(idioma, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function montarBienes(o: { bienes: typeof bienes; comprobar: typeof comprobar; ficha: Ficha; boton: HTMLElement; vitrina?: Vista3D }) {
  const b = o.bienes;
  let seccion: Seccion = "bienes", elegido = "", viendo = "", vitrina: ReturnType<Vista3D> | null = null;
  const cerrarModelo = () => { vitrina?.cerrar(); vitrina = null; viendo = ""; };
  const acceso = fila({ nombre: nombre(), icono: "cube", va: true, alPulsar: () => { o.ficha.cerrar(); seccion = "bienes"; } });
  acceso.id = "bienes-abrir";
  const panel = crearDialogo({ id: "bienes-recibos", titulo: nombre, tecla: "", accion: "bienes", boton: acceso, alAbrir: () => {
    raiz.classList.remove("lb-leyendo"); repintar();
  }, alCerrar: cerrarModelo });
  const regresar = (id: "personaje" | "reserva") => {
    panel.cerrar(); o.ficha.abrir(id);
    if (id === "reserva") acceso.focus();
  };
  // The door came from Reserve, which is hidden while this sheet is open.
  capa({ id: "bienes-volver", rango: RANGO.panel + 1, abierta: () => panel.abierto && ventanas.frente() === panel.dialog.id,
    cerrar: () => regresar("reserva"), el: () => panel.dialog });
  const { raiz, izq, pag, informar } = hoja(panel, "bienes", () => [tx("Character sheet", "Hoja del personaje"), teclas.etiqueta("ficha")].filter(Boolean).join(" · "), () => regresar("reserva"));
  pag.tabIndex = -1;
  panel.dialog.addEventListener("keydown", (e) => {
    if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || !teclas.es(e, "ficha") || !teclaLibre(e)) return;
    e.preventDefault(); e.stopPropagation(); regresar("personaje");
  });
  const firmas = new Map<string, string>();
  const verificar = (x: BienVista) => {
    if (firmas.has(x.recibo)) return;
    firmas.set(x.recibo, "comprobando");
    void o.comprobar(x.recibo).then((r) => r.ok ? "ok" : /no sabe comprobar|cannot check/i.test(r.motivo) ? "sin" : "mal", () => "mal").then((estado) => {
      firmas.set(x.recibo, estado);
      if (panel.abierto && seccion === "recibos") actualizarFirma(x);
    });
  };
  const actualizarFirma = (x: BienVista) => {
    const aviso = pag.querySelector<HTMLElement>(".firma");
    if (!aviso || aviso.dataset.bien !== x.id) return;
    const estado = firmas.get(x.recibo);
    aviso.className = `lb-nota firma ${estado}`;
    aviso.textContent = estado === "ok" ? (x.ajeno ? tx("Receipt signed by its world ✓ (checked on this page)", "Recibo firmado por su mundo ✓ (comprobado en esta página)") : tx("Receipt signed ✓ (checked on this page)", "Recibo firmado ✓ (comprobado en esta página)"))
      : estado === "mal" ? tx("The receipt could not be verified. Tell the person in charge of the world.", "El recibo no cuadra. Avisa a quien cuida el mundo.")
      : estado === "sin" ? tx("This browser cannot check the signature. Download the receipt to check it elsewhere.", "Este navegador no puede comprobar la firma. Descarga el recibo para comprobarlo fuera.")
      : tx("Checking the receipt…", "Comprobando el recibo…");
  };
  const descargar = (x: BienVista) => {
    const f = b.ficheroRecibo(x), url = URL.createObjectURL(new Blob([f.texto], { type: "application/json" }));
    const a = el("a", { href: url, download: f.nombre }); document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    anunciar(tx(`Receipt of «${x.nombre}» downloaded: ${f.nombre}`, `Recibo de «${x.nombre}» descargado: ${f.nombre}`));
  };
  const traer = () => {
    const texto = tx("Bring a receipt from another world or check one from this world.", "Trae un recibo de otro mundo o comprueba uno de este mundo.");
    const input = el("input", { type: "file", className: "lb-campo", name: "traer-recibo", accept: ".json,application/json,text/plain" });
    input.setAttribute("aria-label", texto);
    input.addEventListener("change", async () => {
      const f = input.files?.[0]; if (!f) return;
      try { const r = await b.traer(await f.text()); anunciar(r.motivo); }
      catch { informar(tx("Could not read the file. Try another receipt.", "No se ha podido leer el archivo. Prueba con otro recibo.")); }
      finally { input.value = ""; }
    });
    input.hidden = true;
    const buscar = boton(tx("Choose a receipt", "Elegir recibo"), { alPulsar: () => input.click() });
    buscar.classList.add("traer-recibo");
    pag.append(parrafo(texto), botonera(buscar), input);
    const juicio = b.presentado();
    if (juicio) { const veredicto = nota(juicio.motivo); veredicto.classList.add(juicio.ok ? "ok" : "mal"); pag.append(veredicto); }
  };
  const llevar = (x: BienVista) => {
    const puesto = b.puesto(), actual = puesto?.modelo === x.modelo ? puesto.donde : "";
    const control = selector<"" | "mano" | "cabeza">([
      { id: "", texto: tx("Not worn", "Quitado") }, { id: "mano", texto: tx("In hand", "En la mano") }, { id: "cabeza", texto: tx("On the head", "Sobre la cabeza") },
    ], actual, (donde) => {
      const r = donde ? b.llevar(x.id, donde) : b.quitar();
      if (!r.ok) { control.value = actual; informar(r.why); }
    });
    return ajuste({ nombre: tx("Wear", "Llevar"), control });
  };
  const mostrarBien = (x: BienVista | DeOtroMundo) => {
    const propio = "id" in x;
    const ver = propio && x.verse && o.vitrina && viendo === x.id;
    if (ver && propio) {
      const cv = el("canvas", { className: "vitrina", width: 480, height: 300, tabIndex: 0 });
      cv.setAttribute("role", "img"); cv.setAttribute("aria-label", tx(`${x.nombre} in 3D. Drag or use the arrow keys to turn it.`, `${x.nombre} en 3D. Arrastra o usa las flechas para girarlo.`));
      const arte = ilustracion(cv);
      pag.append(arte);
      requestAnimationFrame(() => {
        if (!panel.abierto || !cv.isConnected || viendo !== x.id) return;
        // The renderer reports completion on the canvas. No polling and no raw loader errors in the page.
        const observar = new MutationObserver(() => {
          observar.disconnect();
          if (cv.dataset.fallo === undefined || !cv.isConnected) return;
          vitrina?.cerrar(); vitrina = null;
          const mensaje = nota(tx("The 3D model could not load. Close the preview and try again.", "No se pudo cargar el modelo. Cierra la vista 3D y vuelve a intentarlo."));
          mensaje.setAttribute("role", "alert"); mensaje.classList.add("mal"); arte.replaceWith(mensaje);
        });
        observar.observe(cv, { attributes: true, attributeFilter: ["data-fallo", "data-listo"] });
        try { vitrina = o.vitrina!(cv, x.modelo); } catch { cv.dataset.fallo = "1"; }
      });
    } else pag.append(ilustracion(ic("cube", 72)));
    pag.append(titulo(x.nombre));
    if (x.descripcion) pag.append(parrafo(x.descripcion));
    if (!propio || x.ajeno) pag.append(nota(tx("From another world", "De otro mundo")));
    pag.append(datos([[tx("Origin", "Origen"), x.mundo], [tx("Licence", "Licencia"), x.licencia || tx("Not stated", "Sin indicar")]]));
    if (!propio) {
      pag.append(nota(tx("Only the receipt is stored in this browser. You still own the item in its original world.", "Este navegador solo guarda el recibo. El bien sigue siendo tuyo en su mundo de origen.")),
        botonera(boton(tx("Forget", "Olvidar"), { titulo: tx(`Forget the receipt of ${x.nombre} in this browser`, `Olvidar el recibo de ${x.nombre} en este navegador`), alPulsar: () => b.olvidar(x.recibo) })));
    } else if (x.verse) {
      pag.append(llevar(x));
      if (o.vitrina) pag.append(botonera(boton(ver ? tx("Close 3D", "Cerrar 3D") : tx("View in 3D", "Ver en 3D"), { alPulsar: () => { viendo = ver ? "" : x.id; repintar(); pag.querySelector<HTMLButtonElement>(".lb-botonera button")?.focus(); } })));
    } else if (x.modelo) pag.append(nota(tx("The model is not in this world. You cannot see or wear it here.", "Su modelo no está en este mundo. Aquí no se puede ver ni llevar puesto.")));
    const origen = [propio && x.mision, cuando(x.instante, idiomaActivo())].filter(Boolean).join(" · ");
    pag.append(el("details", {}, el("summary", { textContent: tx("About this item", "Sobre este bien") }), nota(origen), nota(tx("Owning the item does not grant rights to its art.", "Tener el bien no te da los derechos de su obra."))));
  };
  const enfocarFila = () => izq.querySelector<HTMLElement>('[data-item][aria-current="true"]')?.focus();
  function elegir(id: Seccion, recibo?: string) {
    cerrarModelo(); seccion = id; elegido = recibo ?? elegido; repintar(); leer(raiz); pag.scrollTop = 0;
    if (getComputedStyle(izq).display === "none") pag.focus();
    else if (recibo !== undefined) enfocarFila();
    else izq.querySelector<HTMLElement>('[aria-current="true"]')?.focus();
  }
  function repintar() {
    if (!panel.abierto) return;
    vitrina?.cerrar(); vitrina = null;
    const lista = [...b.lista(), ...b.otros()];
    const x = lista.find((v) => v.recibo === elegido) ?? lista[0]; elegido = x?.recibo ?? "";
    izq.replaceChildren(...cabeza(tx("Character sheet", "Hoja del personaje"), nombre()),
      fila({ nombre: tx("Character", "Personaje"), icono: "user", marca: teclas.etiqueta("ficha"), alPulsar: () => regresar("personaje") }),
      fila({ nombre: tx("Reserve", "Reserva"), va: true, alPulsar: () => regresar("reserva") }),
      fila({ nombre: tx("Goods", "Bienes"), va: true, actual: seccion === "bienes", alPulsar: () => elegir("bienes") }),
      fila({ nombre: tx("Receipts", "Recibos"), va: true, actual: seccion === "recibos", alPulsar: () => elegir("recibos") }));
    if (lista.length > 1) {
      izq.append(grupo(tx("Items", "Objetos")));
      for (const v of lista) izq.append(fila({ nombre: v.nombre, sub: v.mundo, datos: { item: "" }, actual: v === x, alPulsar: () => elegir(seccion, v.recibo) }));
    }
    const volver = volverALista(raiz, nombre());
    volver.addEventListener("click", () => {
      if (viendo) { cerrarModelo(); repintar(); }
      if (lista.length > 1) enfocarFila(); else izq.querySelector<HTMLElement>('[aria-current="true"]')?.focus();
    });
    pag.replaceChildren(volver);
    if (seccion === "bienes") {
      if (x) mostrarBien(x);
      else pag.append(vacio("cube", tx("You have no goods yet", "Aún no tienes bienes"), b.emisor() ? tx("Some adventures reward you with an item when you open the final chest.", "Algunas aventuras te dan un bien al abrir el cofre final.") : tx("This world does not sign receipts of ownership.", "Este mundo no firma recibos de propiedad.")));
    } else {
      pag.append(titulo(tx("Receipts", "Recibos")));
      if (x) {
        pag.append(datos([[tx("Item", "Bien"), x.nombre], [tx("World", "Mundo"), x.mundo], [tx("Date", "Fecha"), cuando(x.instante, idiomaActivo())]]));
        if ("id" in x) {
          const aviso = nota(""); aviso.classList.add("firma"); aviso.dataset.bien = x.id; aviso.setAttribute("role", "status");
          pag.append(aviso, botonera(boton(tx("Download receipt", "Descargar recibo"), { alPulsar: () => descargar(x) })));
          verificar(x); actualizarFirma(x);
        } else pag.append(nota(tx("This world does not trust the signer. The item is not yours here.", "Este mundo no confía en quien firmó el recibo. El bien no es tuyo aquí.")));
      }
      traer();
    }
  }
  function pintar(c: HTMLElement) {
    if (b.nuevo()) { elegido = b.lista().find((x) => x.nombre === b.nuevo())?.recibo ?? ""; b.visto(); o.boton.removeAttribute("data-novedad"); }
    if (!c.contains(acceso)) c.replaceChildren(acceso);
  }
  o.ficha.seccion("inventario", { get titulo() { return nombre(); }, orden: 70, vivo: true, pintar });
  b.alCambiar(() => {
    if (b.nuevo() && !o.ficha.abierto() && !panel.abierto) o.boton.setAttribute("data-novedad", "1");
    // A reply (wear, check, forget) rebuilds the sheet, including the control that asked for it.
    const activo = document.activeElement;
    const dentro = pag.contains(activo);
    const destino = activo?.matches("select") ? "select" : activo?.matches(".traer-recibo") ? ".traer-recibo" : null;
    repintar();
    if (panel.abierto && dentro) {
      const control = destino ? pag.querySelector<HTMLElement>(destino) : null;
      (control ?? pag).focus({ preventScroll: true });
    }
  });
  alCambiarIdioma(() => { const t = acceso.querySelector(".lb-fila-n"); if (t) t.textContent = nombre(); repintar(); });
  return { pintar };
}
