// pantalla-origen: the two sources of a share that only the «Screen» panel offers, so their code arrives with it and is not
// part of the first load: one tab, picture only, and a video file of this computer (played hidden and captured, never
// uploaded). What is shown, sent and stopped stays in pantalla.ts, reached through `origen`.
import { tx } from "../../packages/feature/src/idioma.ts";
import type { Destino, montarPantalla } from "./pantalla.ts";

type Compartir = Pick<ReturnType<typeof montarPantalla>, "estado" | "parar" | "origen">;
type Reproductor = HTMLVideoElement & { captureStream?(): MediaStream; mozCaptureStream?(): MediaStream };

/** True only when the browser states that every picture track is a browser tab; not saying so counts as no. */
const soloPestana = (s: MediaStream): boolean => {
  const v = s.getVideoTracks();
  try { return v.length > 0 && v.every((t) => (t.getSettings?.() as { displaySurface?: string } | undefined)?.displaySurface === "browser"); }
  catch { return false; }
};

/** One tab, picture only, on the named video screen. Call it inside the press: the browser's picker is the consent. */
export async function compartirPestana(c: Compartir, a: string): Promise<void> {
  const { estado, origen: o } = c;
  if (!estado.puede || estado.compartiendo) return;
  estado.error = "";
  if (o.falta(a)) { o.sinDestino(); return; }
  const sigue = o.turno();
  const fallo = (e: unknown) => {
    if (!sigue()) return;
    estado.error = String((e as Error)?.name ?? e);
    o.decir(estado.error === "NotAllowedError" ? tx("Nothing was shared.", "No se compartió nada.") : tx(`Could not share the tab (${estado.error}). You can use «My screen».`, `No se pudo compartir la pestaña (${estado.error}). Puede usar «Mi pantalla».`));
  };
  // hints only (a browser may ignore them): the check below is what counts
  const pide = { video: { displaySurface: "browser", frameRate: { ideal: 15, max: 30 } }, audio: false, monitorTypeSurfaces: "exclude", surfaceSwitching: "exclude" } as DisplayMediaStreamOptions;
  let p: Promise<MediaStream>;
  try { p = navigator.mediaDevices.getDisplayMedia(pide); } // synchronous: still inside the gesture
  catch (e) { fallo(e); return; }
  await p.then((s) => {
    const soltar = () => { for (const t of s.getTracks()) t.stop(); };
    if (!sigue() || estado.compartiendo) { soltar(); return; } // something else was chosen meanwhile
    if (o.falta(a)) { soltar(); o.sinDestino(); return; }
    if (!soloPestana(s)) {
      soltar();
      o.decir(tx("Nothing was shared: what you chose is not a tab, or this browser does not say what it is. To share a window or the desktop, use «My screen».", "No se compartió nada: lo elegido no es una pestaña, o este navegador no dice qué es. Para compartir una ventana o el escritorio, use «Mi pantalla»."));
      return;
    }
    for (const t of s.getAudioTracks()) { t.stop(); s.removeTrack(t); } // picture only, even if sound came unasked
    return o.mostrar(s, a, { vigilar: () => (soloPestana(s) ? "" : tx("it is no longer a tab", "ya no es una pestaña")) });
  }).catch(fallo);
}

/** A video file of this computer, through the same path as a capture. */
export async function compartirFichero(c: Compartir, file: File, a?: Destino): Promise<void> {
  const { estado, origen: o } = c;
  if (o.falta(a)) { o.sinDestino(); return; } // whatever is on show stays
  if (estado.compartiendo) c.parar();
  const sigue = o.turno();
  const v = document.createElement("video") as Reproductor;
  const capturar = v.captureStream ?? v.mozCaptureStream;
  const noSePuede = () => o.decir(tx("Your browser cannot share this video file.", "Tu navegador no puede compartir este archivo de vídeo."));
  if (!capturar) { estado.error = "sin-captura"; noSePuede(); return; }
  const url = URL.createObjectURL(file);
  const soltar = () => { v.pause(); v.removeAttribute("src"); v.load(); URL.revokeObjectURL(url); };
  // muted: its own sound must not come out of this player (the capture still has it). The prefixed capture takes the sound away by itself.
  v.playsInline = true; v.preload = "auto"; v.muted = !!v.captureStream; v.src = encodeURI(url); // a blob: address, unchanged by the encoding
  let stream: MediaStream;
  try {
    await v.play();
    stream = capturar.call(v);
    if (stream.getVideoTracks().length === 0) {
      for (const track of stream.getTracks()) track.stop();
      throw new Error("no picture");
    }
  } catch (e) { soltar(); if (sigue()) { estado.error = String((e as Error)?.name ?? e); noSePuede(); } return; }
  const descartar = () => { for (const t of stream.getTracks()) t.stop(); soltar(); };
  if (!sigue() || estado.compartiendo) { descartar(); return; } // something else was chosen meanwhile
  if (o.falta(a)) { descartar(); o.sinDestino(); return; }
  v.addEventListener("ended", () => { if (sigue()) c.parar(tx("the file ended", "el archivo terminó")); }, { once: true });
  await o.mostrar(stream, a, { soltar });
}
