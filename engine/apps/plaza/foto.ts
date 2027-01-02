// foto (N13): the photo mode — a pretty picture of the world that you can share, with a link that takes whoever opens
// it to where it was made. «Foto» (the bar's «Cámara» menu, P) hides the whole interface and frees the camera on a short leash
// (drag: frame · wheel or pinch: closer · WASD / left stick: move · Q E: down, up); 1-4 pick a filter inside the house
// palette, F a frame with the WORLD's name (never the engine's brand); Enter / Space / the round button takes the
// picture, drawn again at up to 2× and saved as PNG: «Compartir» (Web Share with the file, on phones), «Guardar»,
// «Copiar imagen», «Copiar enlace» (`#foto=…`, foto-nucleo.ts). Opening such a link marks the place as your waypoint,
// turns the camera toward it, and once there looks the way the photo looked. Where you appear is the server's (no
// client says where it stands): the waypoint leads you there, or (N16) the world puts you there if its entorno.json
// says `aparicionFoto: true` (features/teletransporte: the server finds a free spot; the light takes you). Nothing of this runs until P is pressed, and
// nothing draws while you hold still (phones stay cool). In VR (MIS-222) there is no free camera and no filters yet: the wrist
// watch's camera button takes ONE picture of the headset's view (view.fotoVR: the head's pose re-drawn into a target; the page's
// canvas gets nothing inside XR), always with the frame and the world's name, saves it, and keeps it: on leaving VR the picture
// is on screen with «Compartir» / «Guardar» / «Copiar enlace». In AR there is no photo mode yet.
// MIS-265: who may change the world's settings (its owner, the administrator) also gets «Usar de portada»: the picture,
// redrawn as a JPEG of at most PORTADA_PX, is uploaded to the world and set as the ficha's `portada` — the picture the
// world shows while it loads, its og:image (server/pagina.ts) and so its card in numinia.com's worlds room.
import { RANGO, capa } from "./capas.ts";
import { FILTROS, filtro, valoresSvg, aplicarMatriz, marco, nombreArchivo, enlaceSitio, tomarSitioDeLaDireccion, medidaPortada, PORTADA_CALIDAD, type Sitio, type Filtro } from "./foto-nucleo.ts";
import { escribiendo } from "./escribiendo.ts";
import { icono } from "./iconos.ts";
import { destellosDePantalla } from "../../packages/feature/src/destellos.ts"; // V7: the photo's white flash asks the screen's limiter (≤ 3 per second)
import { el } from "./dom.ts";
import { boton, botonera, campo, nota, parrafo } from "./piezas.ts";
import { pideFoto } from "../../features/misiones/foto.ts"; // P10: pure; it travels with this chunk
import { alCambiarIdioma, idiomaActivo, ligar, tx } from "../../packages/feature/src/idioma.ts";
import { esTactil } from "./perfil-aparato.ts"; // U25: touch controls or not, one answer for the whole page
import { poseDeCamara, escalaDeCaptura, vacia, MUEVE, rumboDeTeclas, fecha, recortar, crearGuia, type PoseDeFoto, type Camara } from "./foto-logica.ts";

type Punto = { x: number; y: number; z: number };
type Vista = {
  renderer: { domElement: HTMLCanvasElement; getPixelRatio(): number; setPixelRatio(r: number): void; setSize(w: number, h: number): void };
  draw(dt: number): void; applyPixelRatio(): void;
  vr: { active: boolean }; ar: { state: string };
  /** MIS-222: one picture of what the headset sees (packages/render/src/foto-xr.ts); rejects outside XR or when no frame comes. */
  fotoVR?: { sacar(): Promise<HTMLCanvasElement & { pose?: PoseDeFoto | null }> };
  /** P10: the engine's camera (three.js): the pose of a photo is read from its world matrix. Optional: a test's fake view has none. */
  camera?: Camara;
  /** MIS-265: runs the function with name plates and speech bubbles hidden (packages/render nombres.sinRotulos). */
  sinRotulos?<T>(f: () => T): T;
  cam: { modo(m?: "juego" | "construir" | "foto"): string; desplazar(d: number, a: number, h?: number): void; mirarHacia(yaw: number, pitch?: number): void; yaw(): number;
    estado(): { pivote: Punto; yaw: number; pitch: number; distancia: number } };
  waypoint?(x: number, z: number, text: string): number;
};
export type FotoOpts = {
  view: Vista;
  yo: () => Punto | null;                                   // where your avatar stands (null before the welcome)
  mapa?: { marcarDestino?(m: { id: string; nombre: string; x: number; z: number }): void; destino?(): { id: string } | null };
  decir: (texto: string) => void;                           // a short notice (screen readers too)
  boton: HTMLButtonElement;                                 // «Foto», an entry of the bar's «Cámara» menu (ux2-barra)
  volverA?: () => HTMLElement | null;                       // where the focus goes back on leaving (the «Cámara» button)
  ocupado?: () => boolean;                                  // something else holds the keys (a dartboard in hand)
  registrar?: (d: { detalle?: string }) => void;            // the session log: a picture was taken (`detalle`: «vr» when inside the headset)
  /** P10: the quests' client (`misiones` of features/misiones/client.ts): a picture taken (flat page and VR alike) tells its `foto` steps the camera's pose when one asks for a photo now (the server decides). */
  misiones?: { libro(): readonly { estado: string; lista: readonly { tipo: string; hecho: boolean }[] }[]; foto(pose: PoseDeFoto): unknown };
  /** N16: whether this world puts you at a photo's place (null = not known yet) and the asking (the server decides). */
  aparecer?: { puede(): boolean | null; pedir(s: Sitio): void };
  /** MIS-265: make the picture the world's cover — offered only when `puede()` (the server lets you change the settings). */
  portada?: { puede(): boolean; usar(f: File): Promise<{ ok: true } | { ok: false; why: string }> };
};

const MAX_LADO = 3200;          // px: the saved picture's longest side at most (a 4K phone at 2× would be 7680)
const PASO_MS = 3, PASO_RAPIDO = 2.5; // the camera's pace with WASD (m/s), × with Shift
const PASAN = new Set(["Comma", "Period", "PageUp", "PageDown", "Home", "NumpadAdd", "NumpadSubtract", "Tab"]); // the camera's own keys, and focus
const tactil = esTactil; // U25: the page's one answer (perfil-aparato.ts)
const css = (v: string, si: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim() || si;

export function montarFoto(o: FotoOpts) {
  const { view } = o;
  const lienzo = view.renderer.domElement;
  let activo = false, filtroId = "natural", conMarco = false, hecha: { blob: Blob; url: string; nombre: string; ancho: number; alto: number; enlace: string } | null = null;
  let sinNombres: Blob | null = null; // MIS-265: the same picture drawn without name plates, kept only for who may set a cover
  let deVR = false, estabaEnVR = false; // the picture on hand was taken inside VR and has not been shown yet / VR was on a moment ago
  let mundo = () => document.title || tx("World", "Mundo");

  // ---- the filters as SVG colour matrices (the live preview: the same numbers the PNG gets) ----
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "foto-filtros-svg"); svg.setAttribute("aria-hidden", "true"); svg.setAttribute("width", "0"); svg.setAttribute("height", "0");
  svg.innerHTML = /* numbers from FILTROS (this code), nothing typed by anyone */ FILTROS.filter((f) => f.matriz).map((f) => `<filter id="foto-f-${f.id}" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${valoresSvg(f.matriz!)}"/></filter>`).join("");
  document.body.appendChild(svg);

  // Only the world's canvas goes into the picture, never the controls or the framing guide.
  const raiz = document.createElement("section");
  raiz.id = "foto"; raiz.hidden = true; ligar(raiz, "aria-label", "Photo mode", "Modo foto");
  const capaMarco = el("div", { id: "foto-marco", hidden: true }, el("span", { className: "nombre" }), el("span", { className: "fecha" }));
  const destello = el("div", { id: "foto-destello" }), ayuda = nota("");
  capaMarco.setAttribute("aria-hidden", "true"); destello.setAttribute("aria-hidden", "true");
  const guia = el("div", { className: "foto-guia" }, ligar(el("strong"), "textContent", "Framing · Photo", "Encuadre · Foto"));
  const control = (nombre: string, icono: string, texto: () => string, soloIcono = false) => {
    const b = boton("", { icono }); b.classList.add(`foto-${nombre}`);
    if (soloIcono) b.lastElementChild!.remove();
    alCambiarIdioma(() => {
      if (soloIcono) b.setAttribute("aria-label", b.title = texto());
      else b.lastElementChild!.textContent = texto();
    });
    return b;
  };
  const bMenu = control("menu", "list", () => tx("Filters and help", "Filtros y ayuda"), true);
  const bMarco = control("con-marco", "corners-out", () => tx("Frame with the world's name (F)", "Marco con el nombre del mundo (F)"), true);
  const bDisparar = control("disparar", "camera", () => tx("Take the photo (Enter)", "Hacer la foto (Intro)"), true);
  const bGrabar = control("grabar", "record", () => tx("Recording", "Grabación"), true);
  const bEmitir = control("emitir", "screencast", () => tx("Share screen", "Compartir pantalla"), true);
  const bSalir = control("salir", "x", () => tx("Leave photo mode (Esc)", "Salir del modo foto (Esc)"), true);
  const filtros = botonera(...FILTROS.map((f, i) => {
    const b = boton(f.nombre, { titulo: `${f.describe} (${i + 1})` }); b.dataset.filtro = f.id; return b;
  }));
  filtros.classList.add("foto-filtros", "lb-pestanas"); filtros.setAttribute("role", "group"); ligar(filtros, "aria-label", "Filter", "Filtro");
  const error = parrafo(""); error.hidden = true;
  const opciones = el("div", { id: "foto-opciones", hidden: true }, error, filtros, ayuda);
  const barra = botonera(bMenu, bMarco, bDisparar, bGrabar, bEmitir, bSalir);
  barra.classList.add("foto-barra"); barra.setAttribute("role", "group"); ligar(barra, "aria-label", "Photo mode", "Modo foto");
  bMenu.setAttribute("aria-controls", opciones.id); bMarco.setAttribute("aria-pressed", "false");
  function desplegar(abrir: boolean) { opciones.hidden = !abrir; bMenu.setAttribute("aria-expanded", String(abrir)); if (!abrir) error.hidden = true; }
  bMenu.onclick = () => { desplegar(!!opciones.hidden); if (!opciones.hidden) filtros.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus(); };
  const rangoFoto = tactil() ? RANGO.panel + 3 : RANGO.modo;
  capa({ id: "foto-opciones", rango: rangoFoto + 1, abierta: () => activo && panel.hidden && !opciones.hidden, cerrar: () => { desplegar(false); bMenu.focus(); }, el: () => opciones });
  const bCompartir = control("compartir", "share-network", () => tx("Share", "Compartir")), bGuardar = control("guardar", "download-simple", () => tx("Save", "Guardar"));
  bGuardar.classList.add("lb-primario");
  const bCopiarImg = control("copiar-imagen", "copy", () => tx("Copy image", "Copiar imagen")), bEnlace = control("copiar-enlace", "copy", () => tx("Copy link", "Copiar enlace"));
  const bPortada = control("portada", "image-square", () => tx("Use as cover", "Usar de portada")), otra = control("otra", "", () => tx("Another photo", "Otra foto"));
  const campoEnlace = campo(); campoEnlace.readOnly = campoEnlace.hidden = true; campoEnlace.classList.add("foto-enlace");
  const img = el("img", { alt: "" }), estado = parrafo(""); estado.classList.add("estado"); estado.setAttribute("role", "status");
  const panel = el("div", { className: "foto-hecha", hidden: true }, img, estado, botonera(bCompartir, bGuardar, bCopiarImg, bEnlace, bPortada, otra), campoEnlace);
  panel.setAttribute("role", "dialog"); ligar(panel, "aria-label", "Your photo", "Tu foto");
  ligar(bPortada, "title", "The world cover shown while loading", "Portada del mundo durante la carga");
  raiz.append(guia, capaMarco, destello, barra, opciones, panel); document.body.append(raiz);
  ligar(campoEnlace, "aria-label", "Link to this place in the world", "Enlace a este sitio del mundo");
  raiz.addEventListener("pointerdown", (e) => e.stopPropagation()); // a press on the photo bar is never the page's joystick
  raiz.addEventListener("wheel", (e) => e.stopPropagation());

  // ---- the button in the top bar (U11: an icon, the words for screen readers) ----
  o.boton.classList.add("solo-icono");
  ligar(o.boton, "title", "Photo: frame and shoot without the interface", "Foto: encuadra y dispara sin incluir la interfaz");
  o.boton.innerHTML = `${icono("camera")}<span class="solo-lector"></span>`;
  ligar(o.boton.querySelector(".solo-lector") as HTMLElement, "textContent", "Photo", "Foto");
  o.boton.addEventListener("click", () => (activo ? cerrar() : abrir()));
  setInterval(() => { // runs hidden: XR session state, it catches the way out of VR
    const vr = view.vr.active, x = vr || view.ar.state !== "off"; if (o.boton.hidden !== x) o.boton.hidden = x; // no free-camera button in XR
    if (estabaEnVR && !vr && deVR && hecha && !activo && abrir()) mostrarHecha(); // back from VR: the picture taken there, on screen
    estabaEnVR = vr;
  }, 500);

  function pintarMarco(): void {
    capaMarco.hidden = !conMarco;
    const m = marco(innerWidth, innerHeight);
    raiz.style.setProperty("--sobre-marco", conMarco ? `${m.banda}px` : "0px"); // the bar sits above the frame's band, not on the name
    if (!conMarco) return;
    capaMarco.style.setProperty("--borde", `${m.borde}px`); capaMarco.style.setProperty("--banda", `${m.banda}px`);
    capaMarco.style.setProperty("--letra", `${m.letra}px`); capaMarco.style.setProperty("--margen", `${m.margen}px`);
    const nombre = capaMarco.querySelector<HTMLElement>(".nombre")!;
    nombre.textContent = nombre.title = mundo();
    const date = capaMarco.querySelector<HTMLElement>(".fecha")!;
    date.textContent = date.title = fecha(new Date(), idiomaActivo());
  }
  function elegirFiltro(id: string): Filtro {
    const f = filtro(id); filtroId = f.id;
    for (const b of raiz.querySelectorAll<HTMLButtonElement>("[data-filtro]")) b.setAttribute("aria-pressed", String(b.dataset.filtro === f.id));
    lienzo.style.filter = activo && f.matriz ? `url(#foto-f-${f.id})` : "";
    return f;
  }
  function ponerMarco(on: boolean): void { conMarco = on; bMarco.setAttribute("aria-pressed", String(on)); pintarMarco(); }
  for (const b of raiz.querySelectorAll<HTMLButtonElement>("[data-filtro]")) b.addEventListener("click", () => { const f = elegirFiltro(b.dataset.filtro!); o.decir(tx(`Filter: ${f.nombre}.`, `Filtro: ${f.nombre}.`)); });
  bMarco.addEventListener("click", () => { ponerMarco(!conMarco); o.decir(conMarco ? tx("Frame with the world's name.", "Marco con el nombre del mundo.") : tx("No frame.", "Sin marco.")); });
  bDisparar.addEventListener("click", () => { void disparar(); });
  bSalir.onclick = cerrar;
  otra.onclick = volverAEncuadrar;
  function acceso(b: HTMLButtonElement, id: string) {
    const puerta = document.getElementById(id) as HTMLButtonElement | null;
    b.hidden = !puerta || !!puerta.hidden || puerta.disabled;
    if (!puerta || b.hidden) return;
    b.title = puerta.title;
    b.setAttribute("aria-label", puerta.title || puerta.textContent || "");
    b.setAttribute("aria-pressed", String(puerta.getAttribute("aria-pressed") === "true"));
    b.onclick = () => { if (!puerta.hidden && !puerta.disabled) { cerrar(); puerta.click(); } };
  }
  addEventListener("resize", () => { if (activo) pintarMarco(); });

  // The desktop HUD stays in the margins as a reference. It must not intercept gestures or keyboard focus.
  const margen: HTMLElement[] = [];
  let volver: HTMLElement | null = null;
  function abrir(): boolean {
    if (activo) return true;
    if (view.vr.active || view.ar.state !== "off") { o.decir(tx("There is no photo mode in VR or AR yet.", "En VR o AR no hay modo foto todavía.")); return false; }
    if (view.cam.modo() === "construir") { o.decir(tx("Leave build mode to take photos.", "Sal de construir para hacer fotos.")); return false; }
    const active = document.activeElement;
    volver = active instanceof HTMLElement && active !== document.body ? active : null;
    volver?.blur();
    activo = true;
    view.cam.modo("foto");
    const borde = tactil() ? "#hud-personaje,#minimapa,#mision-seguida,#acciones,#misiones,#inventario-abrir,#microfono,#chat-boton" : "#hud-personaje,#minimapa,#mision-seguida";
    for (const e of document.querySelectorAll<HTMLElement>(`body > :is(${borde})`)) {
      if (!e.inert) { margen.push(e); e.inert = true; e.classList.add("foto-margen"); }
    }
    document.body.classList.add("modo-foto");
    raiz.hidden = false; panel.hidden = true;
    ayuda.textContent = tactil()
      ? tx("One finger: frame · two fingers: zoom and move · tap the camera to take a photo", "Un dedo: encuadrar · dos dedos: acercar y mover · toca la cámara para hacer la foto")
      : tx("Drag: frame · wheel: zoom · WASD: move · Q E: down, up · 1-4: filter · F: frame · Enter: photo · Esc: leave", "Arrastra: encuadrar · rueda: acercar · WASD: mover · Q E: bajar, subir · 1-4: filtro · F: marco · Intro: foto · Esc: salir");
    ayuda.append(tx(". The guide does not crop the photo.", ". La guía no recorta la foto."));
    desplegar(false); acceso(bGrabar, "graboso"); acceso(bEmitir, "compartir-pantalla");
    elegirFiltro(filtroId); pintarMarco();
    bDisparar.focus({ preventScroll: true });
    o.decir(tx("Photo mode: frame and take the photo. Esc to leave.", "Modo foto: encuadra y haz la foto. Esc para salir."));
    return true;
  }
  function cerrar(): void {
    if (!activo) return;
    activo = false; sujetas.clear();
    view.cam.modo("juego");
    document.body.classList.remove("modo-foto");
    for (const e of margen.splice(0)) { e.inert = false; e.classList.remove("foto-margen"); }
    raiz.hidden = true; panel.hidden = true; raiz.classList.remove("con-foto"); lienzo.style.filter = "";
    soltarHecha();
    const opener = volver?.isConnected && volver.getClientRects().length ? volver : o.volverA?.() ?? o.boton;
    volver = null;
    opener.focus({ preventScroll: true });
    o.decir(tx("Out of photo mode.", "Fuera del modo foto."));
  }
  function volverAEncuadrar(): void { panel.hidden = true; raiz.classList.remove("con-foto"); pintarMarco(); soltarHecha(); bDisparar.focus({ preventScroll: true }); }
  function soltarHecha(): void { if (hecha) URL.revokeObjectURL(hecha.url); hecha = null; sinNombres = null; deVR = false; img.removeAttribute("src"); campoEnlace.hidden = true; }

  // ---- the picture: drawn again at up to 2× right now, read from the canvas in the same task (WebGL2 and WebGPU
  // both keep the frame until the task ends), then filtered and framed on a 2D canvas ----
  function capturar(): HTMLCanvasElement {
    const r = view.renderer, w = innerWidth, h = innerHeight;
    const pr = escalaDeCaptura(w, h, devicePixelRatio, MAX_LADO);
    try {
      r.setPixelRatio(pr); r.setSize(w, h);
      view.draw(0);
      const c = document.createElement("canvas");
      c.width = lienzo.width; c.height = lienzo.height;
      c.getContext("2d")!.drawImage(lienzo, 0, 0);
      return c;
    } finally { view.applyPixelRatio(); }
  }
  async function componer(c: HTMLCanvasElement, f: Filtro, conElMarco = conMarco): Promise<void> {
    const ctx = c.getContext("2d")!, w = c.width, h = c.height;
    const datos = ctx.getImageData(0, 0, w, h);
    if (vacia(datos.data)) throw new Error(tx("the browser did not let the world's image be read", "el navegador no dejó leer la imagen del mundo"));
    if (f.matriz) { aplicarMatriz(datos.data, f.matriz); ctx.putImageData(datos, 0, 0); }
    if (!conElMarco) return;
    const m = marco(w, h), fondo = css("--n-fondo", "Canvas");
    ctx.fillStyle = fondo;
    ctx.fillRect(0, 0, w, m.borde); ctx.fillRect(0, 0, m.borde, h); ctx.fillRect(w - m.borde, 0, m.borde, h);
    ctx.fillRect(0, h - m.banda, w, m.banda);
    const familia = css("--n-titulos", "Geist, system-ui, sans-serif"), peso = css("--n-titulos-peso", "600");
    const fuente = `${peso} ${m.letra}px ${familia}`;
    try { await document.fonts.load(fuente, mundo()); } catch { /* the system face, then */ }
    const yTexto = h - m.banda / 2;
    ctx.fillStyle = css("--n-texto", "CanvasText");
    ctx.fillRect(m.margen, yTexto - m.letra * 0.45, Math.max(3, Math.round(m.letra * 0.14)), m.letra * 0.9); // a small accent bar
    ctx.textBaseline = "middle";
    ctx.font = fuente; ctx.textAlign = "left";
    const mayus = css("--n-titulos-mayus", "none") === "uppercase";
    const x0 = m.margen + Math.round(m.letra * 0.5), anchoFecha = Math.round(m.letra * 6);
    ctx.fillText(recortar(ctx, mayus ? mundo().toUpperCase() : mundo(), w - x0 - m.margen - anchoFecha), x0, yTexto);
    ctx.font = `400 ${Math.round(m.letra * 0.62)}px "Geist Mono", ui-monospace, monospace`;
    ctx.fillStyle = css("--n-texto2", "CanvasText"); ctx.textAlign = "right";
    ctx.fillText(fecha(new Date(), idiomaActivo()), w - m.margen, yTexto);
  }
  type Resultado = { ok: boolean; ancho?: number; alto?: number; bytes?: number; nombre?: string; enlace?: string; error?: string; deVR?: boolean };
  /** Keeps a finished picture as «the last one» (blob, link, name) and offers the buttons the browser can use. */
  async function guardarHecha(c: HTMLCanvasElement, enlaceDe: string): Promise<{ blob: Blob; archivo: File }> {
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/png"));
    if (!blob) throw new Error(tx("could not save as PNG", "no se pudo guardar como PNG"));
    soltarHecha();
    hecha = { blob, url: URL.createObjectURL(blob), nombre: nombreArchivo(mundo(), new Date()), ancho: c.width, alto: c.height, enlace: enlaceDe };
    img.src = hecha.url; img.alt = tx(`Your photo of ${mundo()}`, `Tu foto de ${mundo()}`);
    const archivo = new File([blob], hecha.nombre, { type: "image/png" });
    bCompartir.hidden = !(typeof navigator.share === "function" && (navigator.canShare?.({ files: [archivo] }) ?? false));
    bCopiarImg.hidden = tactil() || typeof ClipboardItem === "undefined" || !navigator.clipboard?.write;
    estado.textContent = `${c.width} × ${c.height} px · ${Math.round(blob.size / 1024)} kB`;
    return { blob, archivo };
  }
  function mostrarHecha(): void {
    desplegar(false);
    panel.hidden = false; raiz.classList.add("con-foto");
    bPortada.hidden = !o.portada?.puede(); bPortada.disabled = false;
    (bCompartir.hidden ? bGuardar : bCompartir).focus({ preventScroll: true });
    deVR = false;
    o.decir(tx("Photo taken. You can share it, save it or copy the link to this place.", "Foto hecha. Puedes compartirla, guardarla o copiar el enlace a este sitio."));
  }
  function resultado(c: HTMLCanvasElement, extra: Partial<Resultado> = {}): Resultado {
    return { ok: true, ancho: c.width, alto: c.height, bytes: hecha!.blob.size, nombre: hecha!.nombre, enlace: hecha!.enlace, ...extra };
  }
  /** MIS-222 — inside VR: one picture of the headset's view, with the frame and the world's name (no filters, no free camera
   * yet). The PNG is kept as «the last one» and offered for download at once (best effort: a headset browser may refuse a
   * download in a session); on leaving VR it is on screen with the share / save buttons. */
  /** P10: tell the quests (only when a step of the player's asks for a photo now) from which pose a picture was just taken. */
  const alFoto = (pose: PoseDeFoto): void => { if (o.misiones && pideFoto(o.misiones.libro())) o.misiones.foto(pose); };
  async function dispararVR(): Promise<Resultado> {
    if (!view.fotoVR) return { ok: false, error: tx("this engine takes no photos inside VR", "este motor no saca fotos dentro de VR") };
    try {
      const c = await view.fotoVR.sacar();
      await componer(c, filtro("natural"), true);
      const yo = o.yo(), e = view.cam.estado(); // where you stand and the way you look: the link leads there
      await guardarHecha(c, enlaceSitio(location, { x: yo?.x ?? e.pivote.x, y: yo?.y ?? e.pivote.y, z: yo?.z ?? e.pivote.z, yaw: view.cam.yaw(), pitch: 0, dist: 0 }));
      deVR = true; o.registrar?.({ detalle: "vr" });
      if (c.pose) alFoto(c.pose); // P10
      try { const a = document.createElement("a"); a.href = hecha!.url; a.download = hecha!.nombre; document.body.appendChild(a); a.click(); a.remove(); } catch { /* the picture waits on the page */ }
      o.decir(tx("Photo taken in VR: when you leave, it is on the page to share.", "Foto hecha en VR: al salir la tienes en la página para compartirla."));
      return resultado(c, { deVR: true });
    } catch (e) {
      const t = tx(`Could not take the photo in VR: ${(e as Error)?.message ?? e}.`, `No pude hacer la foto en VR: ${(e as Error)?.message ?? e}.`);
      o.decir(t); console.warn(`[foto] ${t}`);
      return { ok: false, error: String((e as Error)?.message ?? e), deVR: true };
    }
  }
  async function disparar(): Promise<Resultado> {
    if (view.vr.active) return dispararVR(); // the headset's view is not this page's canvas
    if (!activo && !abrir()) return { ok: false, error: tx("there is no photo mode here", "no hay modo foto aquí") };
    try {
      if (!document.documentElement.classList.contains("menos-movimiento") && destellosDePantalla().pedir()) { destello.classList.remove("ya"); void destello.offsetWidth; destello.classList.add("ya"); }
      const c = capturar();
      const pose = poseDeCamara(view.camera); // P10: the camera as the picture just saw it
      await componer(c, filtro(filtroId));
      // MIS-265: a cover is public, so whoever may set one gets a second drawing of the frame with no names over the people
      let cSin: HTMLCanvasElement | null = null;
      if (o.portada?.puede() && view.sinRotulos) { cSin = view.sinRotulos(capturar); await componer(cSin, filtro(filtroId)); }
      await guardarHecha(c, enlace());
      if (cSin) sinNombres = await new Promise<Blob | null>((ok) => cSin!.toBlob(ok, "image/png"));
      mostrarHecha(); o.registrar?.({});
      if (pose) alFoto(pose); // P10
      return resultado(c);
    } catch (e) {
      const t = tx(`Could not take the photo: ${(e as Error)?.message ?? e}.`, `No pude hacer la foto: ${(e as Error)?.message ?? e}.`);
      if (activo) { error.textContent = t; error.hidden = false; desplegar(true); }
      o.decir(t); console.warn(`[foto] ${t}`);
      return { ok: false, error: String((e as Error)?.message ?? e) };
    }
  }

  // ---- what to do with it ----
  function enlace(): string {
    const e = view.cam.estado();
    return enlaceSitio(location, { x: e.pivote.x, y: e.pivote.y, z: e.pivote.z, yaw: e.yaw, pitch: e.pitch, dist: e.distancia });
  }
  bGuardar.addEventListener("click", () => {
    if (!hecha) return;
    const a = document.createElement("a");
    a.href = hecha.url; a.download = hecha.nombre; document.body.appendChild(a); a.click(); a.remove();
    estado.textContent = tx(`Saved: ${hecha.nombre}`, `Guardada: ${hecha.nombre}`);
  });
  bCompartir.addEventListener("click", async () => {
    if (!hecha) return;
    const archivo = new File([hecha.blob], hecha.nombre, { type: "image/png" });
    try {
      await navigator.share({ files: [archivo], title: mundo(), text: tx(`${mundo()} · come to this place: ${hecha.enlace}`, `${mundo()} · ven a este sitio: ${hecha.enlace}`), url: hecha.enlace });
      estado.textContent = tx("Shared.", "Compartida.");
    } catch (e) { if ((e as Error)?.name !== "AbortError") estado.textContent = tx("Could not share: save it or copy the link.", "No se pudo compartir: guárdala o copia el enlace."); }
  });
  bCopiarImg.addEventListener("click", async () => {
    if (!hecha) return;
    try { await navigator.clipboard.write([new ClipboardItem({ "image/png": hecha.blob })]); estado.textContent = tx("Image copied: paste it wherever you like.", "Imagen copiada: pégala donde quieras."); }
    catch { estado.textContent = tx("Could not copy the image: save it.", "No se pudo copiar la imagen: guárdala."); }
  });
  /** MIS-265: the picture on hand as the world's cover (a JPEG of at most PORTADA_PX); says how it went. */
  async function usarDePortada(): Promise<{ ok: true; bytes: number } | { ok: false; why: string }> {
    if (!hecha) return { ok: false, why: tx("there is no photo yet", "aún no hay foto") };
    if (!o.portada?.puede()) return { ok: false, why: tx("only whoever looks after the world can change its cover", "solo quien cuida el mundo puede cambiar su portada") };
    const bmp = await createImageBitmap(sinNombres ?? hecha.blob); // no names when the world could draw it so
    const m = medidaPortada(bmp.width, bmp.height), c = document.createElement("canvas");
    c.width = m.ancho; c.height = m.alto;
    const ctx = c.getContext("2d")!;
    ctx.imageSmoothingQuality = "high"; ctx.drawImage(bmp, 0, 0, m.ancho, m.alto); bmp.close();
    const jpg = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", PORTADA_CALIDAD));
    if (!jpg) return { ok: false, why: tx("the browser could not make the JPEG", "el navegador no pudo hacer el JPEG") };
    const r = await o.portada.usar(new File([jpg], hecha.nombre.replace(/\.png$/, "-portada.jpg"), { type: "image/jpeg" }));
    return r.ok ? { ok: true, bytes: jpg.size } : r;
  }
  bPortada.addEventListener("click", async () => {
    bPortada.disabled = true; estado.textContent = tx("Setting the cover…", "Poniendo la portada…");
    let r: Awaited<ReturnType<typeof usarDePortada>>;
    try { r = await usarDePortada(); } catch (e) { r = { ok: false, why: String((e as Error)?.message ?? e) }; }
    bPortada.disabled = false;
    estado.textContent = r.ok ? tx("It is the world's cover: you will see it while loading and on its numinia.com card.", "Es la portada del mundo: la verás al cargar y en su tarjeta de numinia.com.") : tx(`Could not set as cover: ${r.why}.`, `No se puso de portada: ${r.why}.`);
    o.decir(estado.textContent);
  });
  bEnlace.addEventListener("click", async () => {
    const t = hecha?.enlace ?? enlace();
    try { await navigator.clipboard.writeText(t); estado.textContent = tx("Link copied: whoever opens it arrives at this place.", "Enlace copiado: quien lo abra llega a este sitio."); }
    catch { campoEnlace.hidden = false; campoEnlace.value = t; campoEnlace.focus(); campoEnlace.select(); estado.textContent = tx("Copy the link from the box.", "Copia el enlace de la caja."); }
  });

  // The desktop footer and any windows it opens stay above the camera.
  capa({ id: "foto", rango: rangoFoto, abierta: () => activo, cerrar: () => cerrar(), el: () => raiz });
  capa({ id: "foto-hecha", rango: rangoFoto + 1, abierta: () => activo && !panel.hidden, cerrar: () => volverAEncuadrar(), el: () => panel });
  const sujetas = new Set<string>();
  let rapido = false, ultimoPaso = 0;
  addEventListener("keydown", (e) => {
    if (escribiendo(e) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!activo) return; // P opens the camera book outside photo mode.
    // When Tab wraps through the document it must not trigger the world's People shortcut.
    if (e.code === "Tab" && !tactil() && (e.target === document.body || e.target === document.documentElement)) { e.stopPropagation(); return; }
    if (!tactil() && e.target instanceof Element && e.target.closest("#acciones,#habilidades,#misiones,#inventario-abrir,#microfono,#chat,#voz-qa,dialog[open],.marco-casa")) return;
    if (PASAN.has(e.code) || ["+", "-", "=", "_"].includes(e.key)) return; // the camera's own keys
    e.stopImmediatePropagation();
    const enBoton = (e.target as HTMLElement | null)?.closest?.("#foto button");
    if (!panel.hidden) { // the picture is on screen: its buttons; Esc goes back to framing
      return;
    }
    if (e.code === "KeyP") { e.preventDefault(); if (!e.repeat) cerrar(); return; }
    if ((e.code === "Enter" || e.code === "Space") && !enBoton) { e.preventDefault(); if (!e.repeat) void disparar(); return; }
    if (e.code === "KeyF" && !e.repeat) { ponerMarco(!conMarco); return; }
    const n = /^(Digit|Numpad)([1-9])$/.exec(e.code);
    if (n && FILTROS[Number(n[2]) - 1]) { elegirFiltro(FILTROS[Number(n[2]) - 1].id); return; }
    if (MUEVE[e.code]) { e.preventDefault(); rapido = e.shiftKey; if (!sujetas.size) { ultimoPaso = 0; requestAnimationFrame(andar); } sujetas.add(e.code); }
  }, { capture: true });
  addEventListener("keyup", (e) => { sujetas.delete(e.code); rapido = e.shiftKey; });
  addEventListener("blur", () => sujetas.clear());
  function andar(t: number): void {
    if (!activo || !sujetas.size) return;
    const s = ultimoPaso ? Math.min(0.25, (t - ultimoPaso) / 1000) : 1 / 60; // real time (a slow phone still covers the ground)
    ultimoPaso = t;
    const { d, a, h } = rumboDeTeclas(sujetas);
    const v = PASO_MS * (rapido ? PASO_RAPIDO : 1) * s;
    if (d || a || h) view.cam.desplazar(d * v, a * v, h * v);
    requestAnimationFrame(andar);
  }

  // ---- a photo's link opened: lead to the place, then look the way the photo looked ----
  const llegada = tomarSitioDeLaDireccion(location, history);
  const guiaLugar = crearGuia(llegada, o); // foto-logica.ts
  if (llegada) { const t = setInterval(() => guiaLugar.paso(() => clearInterval(t)), 400); } // runs hidden: the arrival guide is a wait, not a repaint

  return {
    /** True while the photo mode owns the screen (the page then holds your avatar still). */
    activo: () => activo,
    abrir, cerrar, disparar, elegirFiltro: (id: string) => elegirFiltro(id).id, marco: (on: boolean) => ponerMarco(on),
    filtros: () => FILTROS.map((f) => ({ id: f.id, nombre: f.nombre })),
    enlace,
    /** The last picture (for checks and agents): size, bytes, file name, link; null until one is made. */
    portadaSinNombres: () => sinNombres !== null,
    ultima: () => (hecha ? { ancho: hecha.ancho, alto: hecha.alto, bytes: hecha.blob.size, nombre: hecha.nombre, enlace: hecha.enlace } : null),
    /** The last picture's bytes as a data URL (checks read its pixels). */
    datos: async () => (hecha ? await new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.readAsDataURL(hecha!.blob); }) : null),
    /** MIS-265: the last picture as the world's cover (checks and agents; the button does the same). */
    usarDePortada,
    /** A photo's link opened this page: where it leads and how far it got. */
    guia: () => (llegada ? { ...llegada, estado: guiaLugar.estado() } : null),
  };
}
