// musica — the page's player (PZ2). A lazy chunk: main.ts loads it only when the world tells the page about a speaker, so a world without
// music never fetches a byte of it. The server says WHAT plays and since when (features/musica); this file only streams the file:
//  - one `<audio>` per speaker, created the first time it is wanted (never decoded whole: it streams, as a long bed must), its sound
//    goes through a MediaElementAudioSourceNode into the engine's one audio graph (the `musica` bus: the person's «Music» slider
//    governs it, it ducks while people talk, and a speaker with a place has a real panner like every other source in the world: the
//    listener is the camera, or the headset's real pose in XR);
//  - it plays only while it is wanted: the world's server says it plays, this person has not muted it for themselves, and they are
//    within its radius (+3 m). Otherwise the element is paused: nothing decodes, nothing wakes. The timer is `cadaVisible`: hidden
//    tab, no timer at all (phones stay cool);
//  - the position is the server's: `posicionS` from the server's clock; more than 0.6 s off and it jumps back onto it, a loop wraps;
//  - a small panel (HTML, not drawn in VR): the speaker's name, `♪ title (credit)`, a button to play or pause for everybody (only
//    shown to whoever may) and a button to mute it for me alone. In the headset the name is over the speaker (view.tag) and the
//    start is announced (V1 avisos), so nothing here is needed there.
// What a test or an agent reads: `estado()` (also `__numinia.musica`): per speaker the element's `paused`, `currentTime`, the bus gain.
import { audio } from "../../packages/render/src/audio/nucleo.ts";
import type { Nucleo } from "../../packages/render/src/audio/nucleo.ts";
import { conectar } from "../../packages/render/src/audio/oyente.ts";
import { trasGesto } from "../../packages/render/src/gesto.ts";
import { cadaVisible } from "../../packages/client/src/cada-visible.ts";
import { tx, ligar } from "../../packages/feature/src/idioma.ts";
import { SALTO_S, enPista, posicionS, seOye } from "../../features/musica/pista.ts";
import type { Altavoz } from "../../features/musica/client.ts";
import { el } from "./dom.ts";
import { capa, RANGO } from "./capas.ts";
import { boton as crearBoton, botonera, nota } from "./piezas.ts";

/** What the player needs from the feature's page controller (features/musica/client.ts `musica`). */
export type Mando = {
  altavoces(): Altavoz[];
  silenciado(): boolean;
  silenciar(s: boolean): void;
  poner(id?: string): { ok: boolean };
  parar(id?: string): { ok: boolean };
  alCambiar(f: (q: string, id?: string) => void): () => void;
  interruptor: { estado: { puede: boolean }; activa(): boolean };
};
/** The outside world, replaceable in a test. */
export type Hechuras = {
  nucleo?: () => Nucleo;
  crearAudio?: () => HTMLAudioElement;
  gesto?: (fn: () => void) => void;
  url?: (pista: string) => string;
  ms?: number;
};
export type EstadoVoz = { id: string; pista: string; creado: boolean; pausado: boolean; segundo: number; duracion: number; enGrafo: boolean; ganancia: number; silenciado: boolean; sonando: boolean; oye: boolean; bus: number; error: string };

const MARGEN_M = 3, PASO_MS = 1000;
const oculta = (): boolean => typeof document !== "undefined" && document.hidden === true;
const ESTILO = `#musica-panel{position:fixed;left:16px;top:212px;z-index:6;width:min(260px,100vw - 32px);max-height:calc(100dvh - 320px);overflow:auto;overscroll-behavior:contain}
#musica-panel .altavoz + .altavoz{margin-top:var(--n-e2)}
html[data-aparato^="movil"] #musica-panel{top:calc(var(--st) + 80px);width:220px;max-height:40dvh}
html[data-aparato="movil-horizontal"] #musica-panel{left:calc(var(--sl) + 164px);max-height:calc(100dvh - var(--st) - 160px)}
html[data-aparato^="movil"]:has(#dardos-unirse:not([hidden])) #musica-panel{top:calc(var(--st) + 80px + 32dvh);max-height:22dvh}
html[data-aparato^="movil"]:has(#sucesos-panel:not([hidden])) #musica-panel{top:calc(var(--st,0px) + 244px)} /* under the event card and the «join darts» notice: a phone has one column there */
html[data-aparato^="movil"]:has(#musica-panel:not([hidden])):has(#sucesos-panel:not([hidden])) #pista-mirar{visibility:hidden} /* the passing hint sits in the same band */
#musica-panel .nombre{cursor:pointer;min-height:var(--n-control)}
#musica-panel .titulo{display:block;margin-bottom:var(--n-e3);font-weight:600}
#musica-panel .lb-botonera{margin:0}
#musica-panel button[aria-pressed="true"]{background:var(--n-elev);color:var(--n-texto);text-decoration:underline;text-underline-offset:3px}`;

export function montarMusica(o: { musica: Mando; reloj: () => number | null; yo: () => { x: number; z: number } | null; h?: Hechuras }) {
  const { musica, reloj, yo } = o, h = o.h ?? {};
  const nucleo = h.nucleo ?? (() => audio());
  const esperarGesto = h.gesto ?? trasGesto;
  const url = h.url ?? ((p: string) => `/a/${p}`); // the page passes the world server's origin (the files come from the instance, by their sha256)
  type Voz = { a: HTMLAudioElement; pista: string; g: GainNode | null; panner: PannerNode | null; conectado: boolean; error: string; pidiendo: boolean; wl: number };
  const voces = new Map<string, Voz>();

  const estilo = el("style", { textContent: ESTILO });
  const panel = el("section", { id: "musica-panel" });
  ligar(panel, "aria-label", "Music", "Música");
  panel.addEventListener("pointerdown", (e) => e.stopPropagation()); // not a joystick touch
  panel.hidden = true;
  document.head.appendChild(estilo); document.body.appendChild(panel);
  panel.onkeydown = (e) => { if (e.key === " ") e.stopPropagation(); };
  const activa = () => panel.contains(document.activeElement) ? document.activeElement?.closest("details") : null;
  capa({ id: panel.id, rango: RANGO.menu, pasajera: true,
    abierta: () => !!activa()?.open,
    cerrar: () => { const fila = activa(); if (fila) { fila.open = false; fila.querySelector("summary")?.focus(); } } });
  const filas = new Map<string, { raiz: HTMLDetailsElement; titulo: HTMLOutputElement; nombre: HTMLElement; botones: HTMLElement; aviso: HTMLElement; firma: string }>();

  /** The graph for one speaker: element → gain (its volume) → [panner at the speaker] → the `musica` bus. Built once per element (the spec lets a media element be plugged in only once). */
  function enchufar(v: Voz, a: Altavoz): void {
    if (v.conectado || v.error) return;
    const n = nucleo(), ctx = n.ctx();
    if (!ctx) { v.error = tx("no Web Audio", "sin Web Audio"); return; }
    try {
      const g = ctx.createGain(); g.gain.value = 0;
      let panner: PannerNode | null = null;
      if (!a.ambiente) {
        panner = ctx.createPanner();
        // the same falloff as the world's other positional sounds (packages/render/src/medios.ts EMISOR, a bubble of the speaker's radius); copied so this chunk does not drag that module into the first load
        panner.panningModel = "equalpower"; panner.distanceModel = "inverse"; panner.refDistance = 1; panner.maxDistance = Math.max(1, a.radio); panner.rolloffFactor = 3;
        const p = panner as PannerNode & { positionX?: AudioParam; positionY?: AudioParam; positionZ?: AudioParam };
        if (p.positionX && p.positionY && p.positionZ) { p.positionX.value = a.x; p.positionY.value = a.y + 0.8; p.positionZ.value = a.z; } else (panner as PannerNode & { setPosition?: (x: number, y: number, z: number) => void }).setPosition?.(a.x, a.y + 0.8, a.z);
      }
      const src = ctx.createMediaElementSource(v.a);
      src.connect(g);
      if (!conectar(n, g, "musica", panner)) { v.error = tx("no music bus", "sin bus de música"); return; }
      v.g = g; v.panner = panner; v.conectado = true;
    } catch (e) { v.error = `no se pudo enchufar: ${(e as Error).message}`; }
  }
  const nueva = (a: Altavoz): Voz => {
    const el0 = h.crearAudio ? h.crearAudio() : new Audio();
    el0.crossOrigin = "anonymous"; el0.preload = "auto"; el0.src = url(a.pista);
    el0.setAttribute("playsinline", "");
    const v: Voz = { a: el0, pista: a.pista, g: null, panner: null, conectado: false, error: "", pidiendo: false, wl: 0 };
    el0.addEventListener("error", () => { v.error = tx(`could not read the track (${el0.error?.code ?? "?"}: ${el0.error?.message ?? ""})`, `no se pudo leer la pista (${el0.error?.code ?? "?"}: ${el0.error?.message ?? ""})`); pintar(); });
    return v;
  };
  const poner = (a: Altavoz, v: Voz, quiere: boolean, silencio: boolean) => {
    if (v.g) { try { v.g.gain.setTargetAtTime(quiere && !silencio ? a.volumen : 0, nucleo().ctx()!.currentTime, 0.05); } catch { v.g.gain.value = quiere && !silencio ? a.volumen : 0; } }
  };

  /** One look at every speaker: start, move or stop its element. Cheap when nothing plays (no element exists, nothing is read). */
  function paso(): void {
    const lista = musica.altavoces(), silencio = musica.silenciado(), yoAhora = yo();
    for (const a of lista) {
      const quiere = a.sonando && !silencio && !oculta() && seOye(a, yoAhora, MARGEN_M);
      let v = voces.get(a.id);
      if (v && v.pista !== a.pista) { v.a.pause(); v.a.removeAttribute("src"); v.a.load(); voces.delete(a.id); v = undefined; } // the file changed: a fresh element (a connected one cannot be re-plugged)
      if (!quiere) { if (v && !v.a.paused) v.a.pause(); if (v) poner(a, v, false, silencio); continue; }
      if (!v) { v = nueva(a); voces.set(a.id, v); }
      if (v.error) continue;
      if (!v.conectado && !v.pidiendo) { v.pidiendo = true; const vv = v; esperarGesto(() => { vv.pidiendo = false; enchufar(vv, musica.altavoces().find((x) => x.id === a.id) ?? a); paso(); }); } // the audio context starts after the person's first gesture; asked once, not every look
      if (!v.conectado) continue;
      const { t, fin } = enPista(posicionS(a, reloj()), v.a.duration, a.bucle);
      v.a.loop = a.bucle;
      if (fin) { if (!v.a.paused) v.a.pause(); poner(a, v, false, silencio); continue; }
      if (Number.isFinite(v.a.duration) && v.a.duration > 0 && Math.abs(v.a.currentTime - t) > SALTO_S && Math.abs(v.a.currentTime - t) < v.a.duration - SALTO_S) { try { v.a.currentTime = t; } catch { /* not seekable yet: next look */ } }
      poner(a, v, true, silencio);
      if (v.a.paused && !v.pidiendo) { v.pidiendo = true; const vv = v; void v.a.play().then(() => { vv.pidiendo = false; }, () => { vv.pidiendo = false; esperarGesto(paso); }); }
    }
    for (const [id, v] of voces) if (!lista.some((a) => a.id === id)) { v.a.pause(); v.a.removeAttribute("src"); v.a.load(); voces.delete(id); }
  }

  const boton = (texto: string, etiqueta: string, run: () => void, pulsado?: boolean) => {
    const b = crearBoton(texto, { tipo: pulsado === undefined ? "primario" : undefined }); b.setAttribute("aria-label", etiqueta);
    if (pulsado !== undefined) b.setAttribute("aria-pressed", String(pulsado));
    b.addEventListener("click", run); return b;
  };
  /** The panel: the speakers this person is near (or ambient), each with its title and its buttons. It is not a live region (the engine announces the start). */
  function pintar(): void {
    const yoAhora = yo(), silencio = musica.silenciado(), puede = musica.interruptor.estado.puede;
    const lista = musica.altavoces().filter((a) => seOye(a, yoAhora, 12) && (a.sonando || puede)); // a paused speaker has nothing to offer someone who may not start it
    const ids = new Set(lista.map((a) => a.id));
    for (const [id, f] of filas) if (!ids.has(id)) { f.raiz.remove(); filas.delete(id); }
    panel.hidden = lista.length === 0;
    for (const a of lista) {
      let f = filas.get(a.id);
      if (!f) {
        const titulo = el("output", { className: "titulo" }); titulo.setAttribute("aria-live", "off");
        const botones = botonera(), nombre = el("summary", { className: "nombre" }), aviso = nota("");
        aviso.setAttribute("role", "status"); aviso.hidden = true;
        const raiz = el("details", { className: "altavoz", name: "musica-altavoz", open: !filas.size }, nombre, titulo, botones, aviso);
        f = { raiz, titulo, botones, nombre, aviso, firma: "" }; filas.set(a.id, f); panel.appendChild(raiz);
      }
      const texto = `${a.sonando ? "♪ " : ""}${a.titulo}${a.credito ? ` (${a.credito})` : ""}`;
      if (f.titulo.textContent !== texto) { f.titulo.textContent = texto; f.titulo.value = texto; }
      f.raiz.classList.toggle("suena", a.sonando);
      const accion = a.sonando ? tx("Pause for everyone", "Pausar para todos") : tx("Play for everyone", "Poner para todos");
      const error = !!voces.get(a.id)?.error;
      const firma = `${accion}|${puede}|${silencio}|${error}|${a.nombre}`;
      if (firma !== f.firma) {
        f.firma = firma;
        f.nombre.textContent = a.nombre || tx("Music", "Música");
        const { botones, aviso } = f;
        aviso.hidden = !error;
        aviso.textContent = error ? tx("This track could not play on your device.", "Tu dispositivo no ha podido reproducir esta pista.") : "";
        const cambiar = () => {
          const r = a.sonando ? musica.parar(a.id) : musica.poner(a.id);
          if (!r.ok) { aviso.hidden = false; aviso.textContent = tx("Playback did not change. Try again.", "No se pudo cambiar. Inténtalo de nuevo."); aviso.scrollIntoView({ block: "nearest" }); }
        };
        const local = silencio ? tx("Unmute for me", "Volver a oír la música") : tx("Mute for me", "Silenciar para mí");
        const silenciar = boton(local, local, () => musica.silenciar(!musica.silenciado()), silencio);
        const foco = botones.contains(document.activeElement), personal = document.activeElement === botones.lastChild;
        botones.replaceChildren(...puede ? [boton(accion, `${a.nombre}: ${accion}`, cambiar)] : [], silenciar);
        if (foco) (personal ? silenciar : botones.querySelector("button"))?.focus({ preventScroll: true });
      }
    }
  }
  const todo = () => { paso(); pintar(); };
  const dejar = musica.alCambiar(todo);
  const reloj1 = cadaVisible(todo, h.ms ?? PASO_MS);
  document.addEventListener("visibilitychange", todo);   // hidden tab: the elements pause at once (the timer is already off); back: they go on from the world's second
  todo();

  const estado = (): EstadoVoz[] => {
    const bus = nucleo().ganancias().volumen.musica ?? 0, yoAhora = yo(), silencio = musica.silenciado();
    return musica.altavoces().map((a) => {
      const v = voces.get(a.id), dur = v?.a.duration;
      return { id: a.id, pista: a.pista, creado: !!v, pausado: v ? v.a.paused : true, segundo: v ? v.a.currentTime : 0, duracion: dur !== undefined && Number.isFinite(dur) ? dur : 0, enGrafo: !!v?.conectado, ganancia: v?.g ? v.g.gain.value : 0, silenciado: silencio, sonando: a.sonando, oye: seOye(a, yoAhora, MARGEN_M), bus, error: v?.error ?? "" };
    });
  };
  const soltar = () => { dejar?.(); reloj1.parar(); document.removeEventListener("visibilitychange", todo); for (const v of voces.values()) { v.a.pause(); v.a.removeAttribute("src"); v.a.load(); } voces.clear(); panel.remove(); estilo.remove(); };
  return { estado, paso: todo, soltar, panel };
}
