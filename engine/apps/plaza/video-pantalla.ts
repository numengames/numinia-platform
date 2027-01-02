// The page's half of the video screens (features/video). The server answers `abierto` with the one address to use; this decides
// how it is shown on THIS device and draws the small panel:
//   textura  → the world's own file plays on the screen's plane (features/video/client.ts); here only the title bar with «Cerrar».
//   panel    → another site's player in an iframe over the page, created ONLY after the person presses «Reproducir» (no request to
//              that site before). Not inside VR (a frame is not a texture) and not on tier C/D: there, poster + «open outside».
//   fuera    → the screen's poster and a link that opens outside (a real tap on a real link).
// One video at a time; it closes with Esc, with «Cerrar», on opening another, and on walking away (beyond `alcance` + 2 m).
import { RANGO } from "./capas.ts";
import { crearVentana } from "./ventana-base.ts";
import { boton as accion, botonera, campo, parrafo, titulo as encabezado } from "./piezas.ts";
import type { Abierto, Pantalla } from "../../features/video/client.ts";
import { conPadre } from "../../features/video/proveedores/twitch.ts";
import { enlaceAbrible } from "../../packages/relieve/src/direccion.ts";
import { tx, ligar } from "../../packages/feature/src/idioma.ts";
import type { ControlVideo } from "../../packages/render/src/index.ts";

export type Plan = "textura" | "reproducir" | "cartel";
/** How an opened screen is shown here. Pure: the same answer for tests, agents and the page. */
export function planDe(a: Pick<Abierto, "modo">, d: { vr: boolean; nivelBajo: boolean }): Plan {
  if (a.modo === "textura") return d.nivelBajo ? "cartel" : "textura";
  if (a.modo === "panel") return d.vr || d.nivelBajo ? "cartel" : "reproducir";
  return "cartel";
}
/** The host a link or a player talks to, for the privacy line. */
export const anfitrionDe = (url: string): string => { try { return new URL(url, "https://x.invalid").hostname; } catch { return ""; } };
/** Is the person still near enough to keep the video open? */
export const sigueCerca = (yo: { x: number; z: number } | null, p: Pick<Pantalla, "x" | "z" | "alcance">, margen = 2): boolean => !yo || Math.hypot(yo.x - p.x, yo.z - p.z) <= p.alcance + margen;

/** A file of this world («/a/…», served by its own server): a path that cannot leave the site. */
const propia = (url: string): boolean => { try { return url.startsWith("/") && new URL(url, "https://x.invalid").host === "x.invalid"; } catch { return false; } };
/** A player may be framed: an openable address of another site (never this page's own origin, where the sandbox would not hold). */
const enmarcable = (url: string): boolean => enlaceAbrible(url) && new URL(url).origin !== (globalThis as { location?: { origin?: string } }).location?.origin;

/** At ~5 s of a local video, a still picture (data URL) for a screen that has no poster file. null = the browser could not (no request is kept). */
export function fotogramaA5s(url: string, mundo: { createElement(t: string): HTMLElement } = document): Promise<string | null> {
  return new Promise((ok) => {
    const v = mundo.createElement("video") as HTMLVideoElement;
    const fin = (r: string | null) => { v.removeAttribute("src"); v.load(); ok(r); };
    v.muted = true; v.preload = "metadata"; v.crossOrigin = "anonymous"; v.setAttribute("playsinline", "");
    v.addEventListener("error", () => fin(null), { once: true });
    v.addEventListener("loadedmetadata", () => { v.currentTime = Math.min(5, Math.max(0, (v.duration || 1) / 2)); }, { once: true });
    v.addEventListener("seeked", () => {
      try { const c = mundo.createElement("canvas") as HTMLCanvasElement, w = Math.min(640, v.videoWidth || 640); c.width = w; c.height = Math.round(w * (v.videoHeight || 360) / (v.videoWidth || 640)); c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height); fin(c.toDataURL("image/jpeg", 0.7)); } catch { fin(null); }
    }, { once: true });
    setTimeout(() => fin(null), 8000);
    v.src = url;
  });
}

type Ctl = { abierto(): Abierto | null; uno(id: string): Pantalla | null; cerrar(): void; estado?: { poner: boolean; ultimoRechazo: string }; poner?(id: string, enlace: string): { ok: true } | { ok: false; why: string }; alCambiar(f: (q: string, id?: string) => void): unknown };
export function montarVideoPantalla(o: { video: Ctl; /** my own controls over a video that plays on the screen itself */ controlVideo?: (id: string) => ControlVideo | null; vr: () => boolean; nivelBajo: () => boolean; yo: () => { x: number; z: number } | null; assetUrl?: (hash: string, ext: string) => string; padre?: HTMLElement; anfitrion?: () => string }) {
  const doc = document, activos = o.assetUrl ?? ((h: string, e: string) => `/a/${h}.${e}`);
  const ventana = crearVentana({ etiqueta: "section", id: "video-pantalla", modal: false, capa: { id: "video", rango: RANGO.panel }, cerrar: () => o.video.cerrar() });
  const caja = ventana.el;
  Object.assign(caja.style, { position: "fixed", left: "50%", bottom: "96px", transform: "translateX(-50%)", zIndex: "30", width: "min(94vw, 640px)", maxHeight: "calc(100dvh - 108px)", overflow: "auto", overflowWrap: "anywhere", boxSizing: "border-box", padding: "16px", borderRadius: "var(--n-r-marco)", background: "var(--n-sup)", color: "var(--n-texto)", border: "1px solid var(--n-contorno)" });
  const titulo = encabezado(""), aviso = parrafo(""), cuerpo = doc.createElement("div"), fila = botonera();
  const boton = (id: string, en: string, es: string, principal: boolean) => {
    const b = accion("", { tipo: principal ? "primario" : undefined }); b.id = id; ligar(b, "textContent", en, es); return b;
  };
  const reproducir = boton("video-reproducir", "Play", "Reproducir", true), cerrar = boton("video-cerrar", "Close", "Cerrar", false); // i18n-ok: Spanish half of the ligar() pair
  const fuera = doc.createElement("a"); fuera.id = "video-fuera"; fuera.target = "_blank"; fuera.rel = "noopener noreferrer";
  fuera.className = "lb-btn"; fuera.style.textDecoration = "none";
  // the link box: for whoever may change this screen's video, always in sight and first of all
  const pegar = doc.createElement("form"); pegar.id = "video-pegar"; pegar.noValidate = true; Object.assign(pegar.style, { margin: "0 0 10px", display: "none" });
  const rotulo = doc.createElement("label"); rotulo.htmlFor = "video-enlace"; ligar(rotulo, "textContent", "Paste the video's link", "Pega el enlace del vídeo"); Object.assign(rotulo.style, { display: "block", margin: "0 0 4px", fontWeight: "bold" });
  const enlace = campo({ tipo: "url" }); enlace.id = "video-enlace"; enlace.autocomplete = "off"; enlace.maxLength = 300; enlace.placeholder = "https://…";
  Object.assign(enlace.style, { flex: "1 1 200px", minWidth: "0", minHeight: "48px" });
  const poner = boton("video-poner", "Put it on", "Ponerlo", false); poner.type = "submit";
  const dicho = parrafo(""); dicho.setAttribute("role", "status");
  const linea = botonera(enlace, poner);
  pegar.append(rotulo, linea, dicho);
  for (const ev of ["keydown", "keyup"]) caja.addEventListener(ev, (e) => e.stopPropagation()); // typing here never moves you; Esc is this window's layer, taken by capas.ts before it gets here
  // my controls over a video that plays on the screen
  const pausar = boton("video-pausar", "Pause", "Pausar", true), silenciar = boton("video-silenciar", "Mute", "Silenciar", false);
  const volumen = doc.createElement("input"); volumen.id = "video-volumen"; volumen.type = "range"; volumen.min = "0"; volumen.max = "100"; ligar(volumen, "aria-label", "My volume for this video", "Mi volumen de este vídeo"); Object.assign(volumen.style, { width: "120px", minHeight: "44px" });
  const control = (): ControlVideo | null => (actual?.modo === "textura" ? o.controlVideo?.(actual.id) ?? null : null);
  let retryOnly = false;
  const pintarMandos = (): void => {
    const c = control();
    for (const b of [pausar, silenciar, volumen]) b.style.display = c ? "" : "none";
    if (!c) return;
    retryOnly = !!c.playbackBlocked?.();
    pausar.textContent = retryOnly ? tx("Play video", "Reproducir vídeo") : c.pausado() ? tx("Resume", "Reanudar") : tx("Pause", "Pausar");
    silenciar.textContent = c.silenciado() ? tx("Unmute", "Oír") : tx("Mute", "Silenciar");
    if (doc.activeElement !== volumen) volumen.value = String(Math.round(c.volumen() * 100));
  };
  pausar.addEventListener("click", () => { control()?.alternarPausa(retryOnly); pintarMandos(); });
  silenciar.addEventListener("click", () => { control()?.alternarSilencio(); pintarMandos(); });
  volumen.addEventListener("input", () => { control()?.fijarVolumen(Number(volumen.value) / 100); pintarMandos(); });
  fila.append(pausar, silenciar, volumen, reproducir, fuera, cerrar);
  pegar.addEventListener("submit", (e) => {
    e.preventDefault();
    const url = enlace.value.trim();
    if (!url || !actual) { enlace.focus(); return; }
    const r = o.video.poner?.(actual.id, url);
    dicho.textContent = !r || r.ok ? tx("Sending…", "Enviando…") : r.why;
  });
  caja.append(titulo, pegar, aviso, cuerpo, fila);
  o.padre?.append(caja);

  let marco: HTMLIFrameElement | null = null, vigia: ReturnType<typeof setInterval> | null = null, actual: Abierto | null = null;
  const quitarMarco = () => { if (marco) { marco.remove(); marco = null; } cuerpo.replaceChildren(); };
  const ocultar = () => { ventana.ocultar(); quitarMarco(); actual = null; if (vigia) { clearInterval(vigia); vigia = null; } };
  const imagen = (src: string) => { const i = doc.createElement("img"); i.src = src; i.alt = ""; Object.assign(i.style, { width: "100%", maxHeight: "260px", objectFit: "contain", borderRadius: "var(--n-r-control)", background: "var(--n-texto)" }); return i; };
  const posterDe = (p: Pantalla | null): string => (p?.poster ? activos(p.poster.slice(0, 64), p.poster.slice(65)) : "");

  const mostrar = (a: Abierto) => {
    actual = a; quitarMarco();
    enlace.value = ""; dicho.textContent = ""; pegar.style.display = o.video.estado?.poner ? "block" : "none"; pintarMandos();
    const p = o.video.uno(a.id), plan = planDe(a, { vr: o.vr(), nivelBajo: o.nivelBajo() }), sitio = anfitrionDe(a.modo === "textura" ? a.pagina : a.url) || anfitrionDe(a.pagina);
    titulo.textContent = a.titulo; ventana.mostrar();
    ligar(caja, "aria-label", `Video: ${a.titulo}`, `Vídeo: ${a.titulo}`);
    reproducir.hidden = plan !== "reproducir"; fuera.hidden = plan === "textura";
    // an address that may not be opened leaves no link and no «Play»
    const salida = (url: string, vale: boolean) => { if (vale) fuera.href = url; else { fuera.removeAttribute("href"); fuera.hidden = true; } };
    if (a.proveedor !== "local") salida(a.pagina, enlaceAbrible(a.pagina)); else fuera.removeAttribute("href");
    if (a.modo === "panel" && !enmarcable(a.url)) reproducir.hidden = true;
    fuera.textContent = tx(`Open outside ↗`, `Abrir fuera ↗`);
    if (a.proveedor === "local") fuera.hidden = true;
    if (plan === "textura") { aviso.textContent = tx("Playing on the screen.", "Se ve en la pantalla."); cuerpo.replaceChildren(); }
    else if (plan === "reproducir") { aviso.textContent = tx(`Pressing Play connects with ${sitio}.`, `Al reproducir se conecta con ${sitio}.`); const s = posterDe(p); if (s) cuerpo.replaceChildren(imagen(s)); reproducir.focus(); }
    else {
      aviso.textContent = o.vr() ? tx("A player cannot be shown inside VR: open it outside.", "Dentro de VR no se puede mostrar el reproductor: ábrelo fuera.") : tx("This device only shows the poster; open it outside to watch.", "Este dispositivo solo enseña el póster; ábrelo fuera para verlo.");
      const s = posterDe(p); if (s) cuerpo.replaceChildren(imagen(s));
      else if (a.proveedor === "local") void fotogramaA5s(a.url).then((f) => { if (f && actual === a) cuerpo.replaceChildren(imagen(f)); });
      if (a.proveedor === "local") { fuera.hidden = !propia(a.url); salida(a.url, propia(a.url)); }
      else fuera.focus();
    }
    if (!vigia) vigia = setInterval(() => { const q = o.video.abierto() && o.video.uno(o.video.abierto()!.id); if (q && !sigueCerca(o.yo(), q)) o.video.cerrar(); else pintarMandos(); }, 500); // runs hidden: sound plays on while hidden: walking away must still close it
  };
  reproducir.addEventListener("click", () => {
    if (!actual || actual.modo !== "panel") return;
    const url = actual.padre ? conPadre(actual.url, (o.anfitrion ?? (() => location.hostname))()) : actual.url;
    if (!url) { aviso.textContent = tx("This page's address cannot be used by that player; open it outside.", "La dirección de esta página no sirve para ese reproductor; ábrelo fuera."); reproducir.hidden = true; fuera.hidden = false; return; }
    if (!enmarcable(url)) { reproducir.hidden = true; return; }
    const f = doc.createElement("iframe");
    f.src = actual.proveedor === "youtube" ? `${url}&autoplay=1` : url; f.title = actual.titulo; f.setAttribute("allow", "autoplay; fullscreen; picture-in-picture"); f.setAttribute("allowfullscreen", ""); f.referrerPolicy = "strict-origin-when-cross-origin";
    f.setAttribute("sandbox", "allow-scripts allow-same-origin allow-presentation allow-popups");
    Object.assign(f.style, { width: "100%", aspectRatio: "16 / 9", border: "0", borderRadius: "var(--n-r-control)", background: "var(--n-texto)" });
    cuerpo.replaceChildren(f); marco = f; reproducir.hidden = true;
  });
  cerrar.addEventListener("click", () => o.video.cerrar());
  o.video.alCambiar((q) => { if (q === "abierto") { const a = o.video.abierto(); if (a) mostrar(a); } else if (q === "cerrado") ocultar(); else if (q === "rechazado" && actual) dicho.textContent = o.video.estado?.ultimoRechazo ?? ""; else if (q === "permiso") pegar.style.display = o.video.estado?.poner ? "block" : "none"; });
  return { mostrar, ocultar, abierta: () => !caja.hidden, hayMarco: () => marco !== null };
}
