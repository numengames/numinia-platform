// File mirrors only. The server checks availability and ownership at the time of the request.
import { idiomaActivo, tx } from "../../packages/feature/src/idioma.ts";
import { nombreDe } from "./constructor-puro.ts";
import type { Builder, Obj, Res } from "./constructor-tipos.ts";
import { el, ocultar } from "./dom.ts";
import { mandoCompartido, type Mandos } from "./constructor-video-mando.ts";

type Editor = Pick<Builder, "estado" | "lista" | "objeto" | "vincularVideo" | "salidaVideo"> & Mandos;
const archivo = (o: Obj) => o.tipo === "video" && (o.ext === "mp4" || o.ext === "webm") &&
  typeof o.modelo === "string" && /^[a-f0-9]{64}$/.test(o.modelo);
const titulo = (o: Obj) => `${nombreDe(o)} · ${o.id}`;

function compartido(o: Obj, lista: Obj[]) {
  const id = String(o.fuenteVideo || o.id);
  const origen = lista.find(f => f.id === id && !f.fuenteVideo && archivo(f));
  return origen && archivo(o) && lista.some(f => f.id !== id && f.fuenteVideo === id && archivo(f) &&
    (o.id === id || f.id === o.id)) ? origen : null;
}

export function crearEnlacesVideo(c: Editor, abierto: () => boolean, responder: (r: Res, texto: string) => void) {
  const etiqueta = el("span"), selector = el("select"), aplicar = el("button", { type: "button" });
  const soltar = el("button", { type: "button" }), estado = el("p"), ayuda = el("p");
  estado.setAttribute("role", "status");
  selector.style.maxWidth = "100%";
  const espacio = el("div"), salida = el("select"), rotuloSalida = el("span");
  const canal = el("label", {}, rotuloSalida, salida);
  salida.style.minHeight = "44px";
  salida.addEventListener("change", () => {
    const o = seleccionado();
    if (!o || o.id !== destino || !c.salidaVideo || !compartido(o, c.lista())) return;
    responder(c.salidaVideo(o.id, salida.value), tx("Output requested.", "Cambio de salida solicitado."));
    salida.value = String(o.salidaVideo ?? "auto");
  });
  const zonaReglas = el("div");
  const abrirReglas = el("button", { type: "button" });
  zonaReglas.append(abrirReglas);
  abrirReglas.onclick = async () => {
    abrirReglas.disabled = true;
    try {
      const { editorReglas } = await import("./constructor-reglas.ts");
      zonaReglas.replaceChildren(editorReglas(() => {
        const v = seleccionado(); return v && v.id === destino ? opciones(v).fuente ?? undefined : undefined;
      }, () => seleccionado() ? c.lista() : []));
      zonaReglas.querySelector("details")?.setAttribute("open", "");
    } catch { abrirReglas.disabled = false; abrirReglas.textContent = tx("Retry loading rules", "Volver a cargar reglas"); }
  };
  const caja = el("div", { hidden: true }, estado, el("label", {}, etiqueta, selector), aplicar, soltar, ayuda, canal, espacio, zonaReglas);
  let mando: ReturnType<typeof mandoCompartido> | undefined;
  let destino = "", actual = "", idioma = "", firma = "", sucio = true;
  function seleccionado() {
    const { seleccionado: id, puede, seleccionados } = c.estado;
    if (!abierto() || !puede || !c.vincularVideo || !id || seleccionados.length > 1) return null;
    const o = c.objeto(id);
    return o?.tipo === "video" ? o : null;
  }
  function opciones(o: Obj) {
    const lista = c.lista();
    const alimenta = lista.some(f => f.tipo === "video" && f.fuenteVideo === o.id);
    const fuentes = alimenta || !archivo(o) ? [] : lista.filter(f => f.id !== o.id && !f.fuenteVideo && archivo(f));
    return { alimenta, fuentes, fuente: c.mandarVideo && c.relojVideo ? compartido(o, lista) : null };
  }
  function quitarMando() {
    if (mando) espacio.replaceChildren();
    mando = undefined;
  }
  function montarMando(objeto: string, id: string) {
    const panel = mandoCompartido(c, id, (accion, ms) => {
      const o = seleccionado();
      if (panel !== mando || !o || o.id !== objeto || !c.mandarVideo || compartido(o, c.lista())?.id !== id) {
        sucio = true;
        pintar();
        return responder({ ok: false, why: tx("Selection or source changed. Check again.", "Ha cambiado la selección o el origen. Revíselo.") }, "");
      }
      responder(c.mandarVideo(id, accion, ms), tx("Request sent. Check the shared clock.", "Solicitud enviada. Consulte el reloj compartido."));
    });
    espacio.replaceChildren(panel.caja);
    return panel;
  }
  function botones() {
    aplicar.disabled = !selector.value || selector.value === actual;
    ocultar(soltar, !actual);
  }
  function pintar() {
    const o = seleccionado();
    ocultar(caja, !o);
    if (!o) { destino = ""; quitarMando(); return; }
    const fuente = String(o.fuenteVideo || "");
    const cambio = destino !== o.id || actual !== fuente;
    // The inspector already refreshes on every builder event and every visible half second.
    if (!cambio && !sucio && idioma === idiomaActivo()) return mando?.actualizar();
    sucio = false;
    idioma = idiomaActivo();
    destino = o.id;
    actual = fuente;
    const { alimenta, fuentes, fuente: compartida } = opciones(o);
    ocultar(zonaReglas, !compartida);
    abrirReglas.textContent = tx("Rules, playlists, cameras and sets", "Reglas, listas, cámaras y conjuntos");
    ocultar(canal, !compartida || !c.salidaVideo);
    if (!canal.hidden) {
      rotuloSalida.textContent = tx("This output: ", "Esta salida: ");
      salida.replaceChildren(...["auto", "imagen", "audio", "ambos"].map((value, i) => el("option", { value, textContent: tx(["Default", "Picture only", "Audio only", "Picture and audio"][i]!, ["Predeterminada", "Solo imagen", "Solo sonido", "Imagen y sonido"][i]!) })));
      salida.value = String(o.salidaVideo ?? "auto");
    }
    if (!compartida) quitarMando();
    else {
      if (cambio || mando?.id !== compartida.id) mando = montarMando(o.id, compartida.id);
      mando.traducir(titulo(compartida));
      mando.actualizar();
    }
    const origen = fuentes.find(f => f.id === actual);
    const texto = actual ? (origen ? tx(`Mirror of ${titulo(origen)}.`, `Réplica de ${titulo(origen)}.`)
      : tx(`Source unavailable: ${actual}.`, `Origen no disponible: ${actual}.`))
      : tx("Playing its own file.", "Usa su propio archivo.");
    if (estado.textContent !== texto) estado.textContent = texto;
    etiqueta.textContent = tx("Video file source ", "Origen del archivo de vídeo ");
    aplicar.textContent = tx("Apply source", "Aplicar origen");
    soltar.textContent = tx("Disconnect and use own file", "Desconectar y usar archivo propio");
    ayuda.textContent = alimenta ? tx("Disconnect this screen’s mirrors first.", "Desconecte primero las réplicas de esta pantalla.")
      : !fuentes.length ? tx("No eligible video files in this zone.", "No hay archivos de vídeo compatibles en esta zona.")
      : tx("Only the world file is mirrored, never live video. Stop streaming before changing links.", "Solo se replica el archivo del mundo, nunca el directo. Deje de emitir antes de cambiar los enlaces.");
    const nueva = JSON.stringify([idioma, fuentes.map(f => [f.id, f.nombre])]);
    if (cambio || nueva !== firma) {
      firma = nueva;
      const valor = cambio ? actual : selector.value;
      selector.replaceChildren(el("option", { value: "", textContent: tx("Choose a screen", "Elija una pantalla") }),
        ...fuentes.map(f => el("option", { value: f.id, textContent: titulo(f) })));
      selector.value = fuentes.some(f => f.id === valor) ? valor : "";
    }
    selector.disabled = !fuentes.length;
    botones();
  }
  function enviar(fuente: string) {
    // Recheck the rendered target and the graph even between a notification and the next frame.
    const o = seleccionado();
    sucio = true;
    if (!o || !c.vincularVideo || o.id !== destino || String(o.fuenteVideo || "") !== actual ||
        (fuente && !opciones(o).fuentes.some(f => f.id === fuente))) {
      pintar();
      return responder({ ok: false, why: tx("Selection or source changed. Check again.", "Ha cambiado la selección o el origen. Revíselo.") }, "");
    }
    if (fuente === actual) return;
    const r = c.vincularVideo(destino, fuente);
    selector.value = actual;
    pintar();
    responder(r, tx("Request sent. Check the current source in the inspector.", "Solicitud enviada. Consulte el origen actual en el inspector."));
  }
  selector.addEventListener("change", botones);
  aplicar.addEventListener("click", () => { if (selector.value) enviar(selector.value); });
  soltar.addEventListener("click", () => enviar(""));
  return { el: caja, pintar, invalidar() { sucio = true; } };
}