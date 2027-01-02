// Camera and recording share a book. The original buttons still own the gesture, permission and capture.
import { alCambiarIdioma, tx } from "../../packages/feature/src/idioma.ts";
import { el } from "./dom.ts";
import { crearDialogo } from "./paneles.ts";
import { ponerAcceso } from "./marco-casa.ts";
import { boton, botonera, cabeza, datos, dosPaginas, fila, ilustracion, leer, nota, vacio, volverALista } from "./piezas.ts";
import { teclas } from "./teclas.ts";

export const medio = () => document.documentElement.dataset.aparato?.startsWith("movil") ? tx("Media · Mobile", "Imagen · Móvil") : tx("Media · PC", "Imagen · PC");
export const nombreCamara = () => tx("Camera", "Cámara");
export const nombreVideo = () => tx("Video screen", "Pantalla de vídeo");
export const nombreAjustes = () => tx("Screen settings", "Ajustes de pantalla");
export const compartirTexto = (b: HTMLElement) => b.textContent?.trim() || tx("Share screen", "Compartir pantalla");
export function filaVideo(abrir: () => void) {
  return fila({ nombre: nombreVideo(), icono: "desktop", marca: teclas.etiqueta("pantalla"), alPulsar: abrir });
}

export function montarCamara(o: {
  barra: HTMLElement; boton: HTMLButtonElement; foto: HTMLButtonElement; grabar: HTMLButtonElement;
  video: HTMLButtonElement; compartir: HTMLButtonElement; ajustes(): void; libre(): boolean; sinImagen(): boolean;
  view: { renderer: { domElement: HTMLCanvasElement }; draw(dt: number): void; vr: { active: boolean } };
}) {
  const menu = el("div", { id: "camara-menu", hidden: true }, o.foto, o.grabar, o.video, o.compartir);
  o.barra.append(menu); // the index and the bar look up the original doors here
  let grabacion = false, abrirEnGrabacion = false;
  const nombre = () => grabacion ? tx("Recording", "Grabación") : nombreCamara();
  const d = crearDialogo({ id: "camara-panel", titulo: nombre, boton: o.boton, tecla: "KeyP", accion: "camara",
    permitido: () => d.abierto || o.libre(), alAbrir: () => mostrar(abrirEnGrabacion) });
  const { raiz, izq, pag } = dosPaginas(d.cuerpo, "camara");
  const heading = d.dialog.querySelector("h2")!; heading.tabIndex = -1;
  const salir = (b: HTMLButtonElement) => { if (!b.hidden && !b.disabled) { d.cerrar(); b.click(); } };
  // Read just one fresh frame, before the graphics buffer is discarded. No second render loop or stream.
  function vista() {
    const source = o.view.renderer.domElement;
    if (!o.sinImagen() && !o.view.vr.active && source.width && source.height) {
      const c = el("canvas", { width: 906, height: 454 });
      c.setAttribute("role", "img"); c.setAttribute("aria-label", tx("Camera view", "Vista de la cámara"));
      try {
        o.view.draw(0);
        const scale = Math.max(c.width / source.width, c.height / source.height);
        const w = source.width * scale, h = source.height * scale;
        c.getContext("2d")!.drawImage(source, (c.width - w) / 2, (c.height - h) / 2, w, h);
        return ilustracion(c);
      } catch { /* a lost graphics context does not close the book */ }
    }
    return ilustracion(vacio("camera", tx("No preview available", "Vista previa no disponible")));
  }
  function mostrar(record: boolean) {
    grabacion = record;
    raiz.classList.remove("lb-leyendo");
    if (record) leer(raiz);
    ponerAcceso(d.dialog, record ? "ir-grabar" : "ir-camara");
    heading.textContent = heading.title = nombre();
    izq.replaceChildren(...cabeza(medio(), nombre()));
    const key = teclas.etiqueta("camara");
    if (record) izq.append(fila({ nombre: nombreCamara(), icono: "camera", marca: key, alPulsar: () => mostrar(false) }));
    if (!o.foto.hidden && !o.foto.disabled) izq.append(fila({ nombre: tx("Photo", "Foto"), icono: "camera", va: true, alPulsar: () => salir(o.foto) }));
    izq.append(fila({ nombre: tx("Recording", "Grabación"), icono: "record", va: true, actual: record, alPulsar: () => mostrar(true) }));
    const video = filaVideo(() => salir(o.video));
    if (!record) izq.append(video);
    if (!o.compartir.hidden && !o.compartir.disabled) izq.append(fila({ nombre: compartirTexto(o.compartir), icono: "screencast", va: true, alPulsar: () => salir(o.compartir) }));
    if (record) izq.append(video, fila({ nombre: nombreAjustes(), va: true, alPulsar: () => { d.cerrar(); o.ajustes(); } }));
    const active = o.grabar.getAttribute("aria-pressed") === "true";
    const status = (b: HTMLButtonElement) => b.hidden ? tx("Unavailable", "No disponible") : b.getAttribute("aria-pressed") === "true" ? tx("Active", "En curso") : tx("Stopped", "Detenida");
    const back = volverALista(raiz, nombreCamara());
    back.addEventListener("click", () => izq.querySelector<HTMLButtonElement>('[aria-current="true"], .camara-vista')?.focus());
    pag.replaceChildren(back);
    if (!record) {
      // On a single page the preview would otherwise be unreachable.
      const preview = fila({ nombre: tx("Preview", "Vista previa"), icono: "camera", va: true, alPulsar: () => { leer(raiz); pag.scrollTop = 0; back.focus(); } });
      preview.classList.add("camara-vista"); izq.append(preview);
      pag.append(...cabeza(key, nombre()), vista(), datos([[tx("Recording", "Grabación"), status(o.grabar)], [tx("Screen sharing", "Compartir pantalla"), status(o.compartir)]]));
    } else if (o.grabar.hidden || o.grabar.disabled) {
      pag.append(vacio("record", tx("Recording is unavailable here", "Aquí no puedes grabar"), tx("Check your inventory or ask the world moderator.", "Revisa tu bolsa o pregunta a quien modera el mundo.")));
    } else {
      pag.append(...cabeza("", active ? tx("Recording in progress", "Grabación en curso") : tx("Recording stopped", "Grabación detenida")), vista(),
        botonera(boton(active ? tx("Stop and save", "Parar y guardar") : tx("Record", "Grabar"), { icono: "record", tipo: "primario", alPulsar: () => salir(o.grabar) })),
        nota(tx("Record the world and, with permission, your voice.", "Graba el mundo y, si das permiso, tu voz.")));
    }
    izq.scrollTop = pag.scrollTop = 0;
    heading.focus({ preventScroll: true });
  }
  d.dialog.addEventListener("keydown", e => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
    if (teclas.es(e, "pantalla")) { e.stopPropagation(); e.preventDefault(); salir(o.video); }
    else if (grabacion && teclas.es(e, "camara")) { e.stopPropagation(); e.preventDefault(); mostrar(false); }
  });
  const refrescar = () => { if (d.abierto) mostrar(grabacion); };
  alCambiarIdioma(refrescar); teclas.alCambiar(refrescar);
  new MutationObserver(changes => {
    if (changes.some(c => (c.target as HTMLElement).getAttribute(c.attributeName!) !== c.oldValue)) refrescar();
  }).observe(menu, { subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ["hidden", "disabled", "aria-pressed", "title"] });
  function abrirGrabacion() {
    if (d.abierto) return mostrar(true);
    abrirEnGrabacion = true;
    try { d.abrir(); } finally { abrirEnGrabacion = false; }
  }
  return { ...d, abrirGrabacion, boton: o.boton, menu: d.dialog, get abierto() { return d.abierto; } };
}
