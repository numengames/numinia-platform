// Navigation lives on the left. The right page keeps its fields, even when a permission or a destination changes.
import { idiomaActivo, tx } from "../../packages/feature/src/idioma.ts";
import { topeBytes } from "../../packages/net/src/ficheros.ts";
import { cabeza, fila } from "./piezas.ts";
import { teclas } from "./teclas.ts";
import { medio, nombreCamara, nombreVideo, nombreAjustes, filaVideo } from "./foto-camara.ts";

export type Step = "choose" | "link" | "capture" | "file" | "settings";
export type Ajustes = "view" | "surface" | "browse" | "permissions";
const shareTitle = () => tx("Share screen", "Compartir pantalla");
export const titleFor = (step: Step) => step === "settings" ? nombreAjustes() : step === "capture" ? shareTitle() : nombreVideo();
export const secciones = () => ({
  view: tx("My view", "Mi vista"), surface: tx("Surface", "Superficie"),
  browse: tx("Browsing", "Navegación"), permissions: tx("Permissions", "Permisos"),
});
export function navegacion(izq: HTMLElement, go: (step: Step, seccion?: Ajustes) => void, cerrar: () => void, grabacion: () => void, peticiones: () => void) {
  let firma = "";
  return (step: Step, seccion: Ajustes) => {
    const key = teclas.etiqueta("camara"), actual = [idiomaActivo(), medio(), key, teclas.etiqueta("pantalla"), step, seccion].join("/");
    if (firma === actual) return;
    firma = actual;
    izq.replaceChildren(...cabeza(medio(), titleFor(step)));
    const camara = fila({ nombre: nombreCamara(), icono: "camera", marca: key, alPulsar: () => { cerrar(); document.getElementById("camara-abrir")?.click(); } });
    const share = fila({ nombre: shareTitle(), icono: "screencast", va: true, actual: step === "capture", alPulsar: () => go("capture") });
    const settings = fila({ nombre: nombreAjustes(), va: true, alPulsar: () => go("settings") });
    if (step === "capture") {
      izq.append(camara);
      const photo = document.querySelector<HTMLButtonElement>("#foto-abrir");
      if (photo && !photo.hidden && !photo.disabled) izq.append(fila({ nombre: tx("Photo", "Foto"), icono: "camera", va: true, alPulsar: () => { cerrar(); photo.click(); } }));
      izq.append(fila({ nombre: tx("Recording", "Grabación"), icono: "record", va: true, alPulsar: () => { cerrar(); grabacion(); } }),
        share, filaVideo(() => go("link")), settings, fila({ nombre: tx("Live requests", "Peticiones de directo"), va: true, alPulsar: peticiones }));
    } else if (step === "settings") {
      izq.append(filaVideo(() => go("link")), share, camara);
      const names = secciones();
      for (const id of Object.keys(names) as Ajustes[]) izq.append(fila({ nombre: names[id], va: true, actual: seccion === id, alPulsar: () => go("settings", id) }));
    } else {
      izq.append(camara, share, settings,
        fila({ nombre: tx("Link", "Enlace"), va: true, actual: step === "link", alPulsar: () => go("link") }),
        fila({ nombre: tx("My own video", "Mi propio vídeo"), va: true, actual: step === "file", alPulsar: () => go("file") }),
        fila({ nombre: tx("Watch live", "Ver el directo"), va: true, actual: step === "choose", alPulsar: () => go("choose") }));
    }
  };
}

export function uploadable(file: Pick<File, "name" | "size">) {
  const ext = file.name.split(".").pop()?.toLowerCase();
  return (ext === "mp4" || ext === "webm") && file.size > 0 && file.size <= topeBytes(ext);
}

export function liveOptions(o: { busy: boolean; allowed: boolean; destination: string | null | undefined; display: boolean; codecs: boolean; file: boolean; build: boolean }) {
  const reason = !o.allowed ? tx("Only moderators may share here.", "Aquí solo pueden compartir los moderadores.")
    : o.busy ? tx("Stop sharing first.", "Para primero el directo.")
    : o.destination === undefined ? tx("Choose a video screen first.", "Elige antes una pantalla de vídeo.")
    : o.destination !== null && !o.codecs ? tx("This device cannot broadcast live video.", "Este dispositivo no puede emitir en directo.") : "";
  const capture = reason || (!o.display ? tx("Screen capture is unavailable here. Try a computer over HTTPS.", "No hay captura de pantalla. Prueba en un ordenador con HTTPS.") : "");
  const temporary = reason || (!o.file ? tx("This browser cannot capture a video file.", "Este navegador no puede capturar un archivo de vídeo.") : "");
  return { capture, temporary, file: o.build ? "" : temporary };
}
