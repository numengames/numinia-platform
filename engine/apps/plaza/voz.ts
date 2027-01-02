// voz (U10): the button and the voice key control proximity speech. The notice also covers AI clips and the
// independent QA recorder. Speech goes in short compressed frames to the server, which passes them to people near
// you (30 m, inside their area of interest: packages/net/src/voz.ts). Their voices come out of where they stand
// (panned left/right, quieter with distance). M17: the server sends you at most
// 8 voices at once (the nearest); a voice from the stage (/escenario) reaches everyone and plays unpanned, like a PA.
// Codec: Opus through WebCodecs where the browser has it (≈ 24 kbit/s); otherwise µ-law at 16 kHz (128 kbit/s), which
// every browser can encode. A page that cannot decode Opus (no AudioDecoder) does not hear Opus speakers: it says so.
import { CSS_MICROFONO } from "./microfono-aviso-estilo.ts";
import { estadoMicrofono, nombreEstadoMicrofono, ponerEstadoMicrofono } from "./microfono-estado.ts";
import { sitioDe, nombreSitio } from "../../packages/client/src/densidad.ts";
import { teclas } from "./teclas.ts";
import { teclaDeBoton } from "./interruptor-ui.ts";
import { VOZ_OPUS, VOZ_MULAW, aMulaw, deMulaw } from "../../packages/net/src/index.ts";
import { decaerBoca } from "../../packages/render/src/avatares-politica.ts";
import { audio } from "../../packages/render/src/audio/nucleo.ts"; // S1: the engine's one audio graph and its buses
import { icono } from "./iconos.ts";
import { vozMotorDuck } from "./voz-motor.ts";
import { tx, alCambiarIdioma } from "../../packages/feature/src/idioma.ts";
import { teclado, MUNDO } from "./teclado.ts";

type Sesion = {
  entity: number;
  sendVoice(codec: number, trama: Uint8Array): boolean;
  onVoice: ((v: { codec: number; escenario: boolean; seq: number; entidad: number; trama: Uint8Array }) => void) | null;
  selfPosition(alpha: number): { x: number; y?: number; z: number };
  remotePositions(): { id: number; x: number; y: number; z: number }[];
};
type Vista = { label(t: number | "self", text: string, ms: number, suave?: boolean): void; cam: { yaw(): number }; voz(id: number, nivel: number): void };

const TRAMA_MS = 20;
const MULAW_HZ = 16000;
const SILENCIO = 0.006;      // a frame quieter than this (RMS) is not sent: no bandwidth while you are quiet
const COLA_S = 0.08;         // jitter buffer: a voice starts this late, so late frames still fit
const LEJOS_M = 30;
const CORTE_MS = 1000;        // consola-ia story 5: after «Cut», frames of that AI that were already on the way are thrown away for this long
const OIDA_MS = 10_000;      // v10: after this long without hearing anybody, the audio graph may sleep again when the headset is taken off
/** Mouth level (U13's decaerBoca, 0–1) above which someone counts as talking: it is what triggers the ducking. */
const HABLANDO = 0.02;
/** «It hears you» holds this long after the last frame above SILENCIO, so it does not blink between words. */
const OYENDO_MS = 800;
/** How long the notice of a failure (what to do about it) and of a late permission stays. */
const FALLO_AVISO_MS = 15_000;
const PEDIDO_AVISO_MS = 350; // a permission already given answers before this: no flash of «asking»

// the worklet that hands the page 128-sample blocks of the microphone (an inline module: no extra file to serve)
const WORKLET = `registerProcessor("captura-voz", class extends AudioWorkletProcessor {
  process(ins) { const c = ins[0] && ins[0][0]; if (c) this.port.postMessage(c.slice(0)); return true; }
});`;

export function montarVoz(o: { session: Sesion; view: Vista; escribiendo(e: KeyboardEvent): boolean; decir(t: string): void; ajuste?: (id: string) => unknown;
  /** v10: the headset. `activo` = inside an immersive session; `cerrada` = still behind the entry bubble (the server drops a closed person's voice); `nota` = a line in front of the eyes. */
  vr?: { activo(): boolean; cerrada(): boolean; nota(t: string): void };
  /** V13: the subtitles column. Told who is audible AND talking now; told to forget whoever stops being audible. */
  subtitulos?: { hablando(entidad: number, escenario: boolean): void; olvidar(entidad: number): void } }) {
  const estilo = document.createElement("style"); estilo.textContent = CSS_MICROFONO; document.head.appendChild(estilo);
  const boton = document.createElement("button");
  boton.type = "button"; boton.id = "microfono"; boton.className = "solo-icono"; boton.setAttribute("aria-pressed", "false");
  const texto = document.createElement("span");
  const nivel = document.createElement("span"); nivel.className = "nivel"; nivel.setAttribute("aria-hidden", "true");
  boton.append(texto, nivel);
  // keymap v1 (privacy): while the microphone is open a red notice stays on screen, whatever panel is open; it also says when it
  // is being asked for, or why it cannot open and what to do. The live region speaks only when the KIND of state changes.
  const aviso = document.createElement("div"); aviso.id = "microfono-aviso"; aviso.hidden = true;
  const punto = document.createElement("span"); punto.className = "punto"; punto.setAttribute("aria-hidden", "true");
  const palabras = document.createElement("div"), letrero = document.createElement("strong"), detalle = document.createElement("span");
  palabras.append(letrero, detalle); aviso.append(punto, palabras); document.body.appendChild(aviso);
  const lector = document.createElement("div"); lector.className = "solo-lector"; lector.setAttribute("role", "status"); document.body.appendChild(lector);
  new ResizeObserver(() => document.documentElement.style.setProperty(nombreSitio("hud.microfono.aviso"), `${sitioDe(aviso.offsetHeight, aviso.getClientRects().length > 0)}px`)).observe(aviso);
  teclas.alCambiar(() => pintar());
  queueMicrotask(() => alCambiarIdioma(() => pintar())); // the label is built here: it follows the language
  document.body.appendChild(boton);
  boton.addEventListener("pointerdown", (e) => e.stopPropagation()); // not a joystick touch
  boton.addEventListener("keydown", (e) => { if (teclaDeBoton(e)) e.stopPropagation(); });
  const estado = { encendido: false, codec: 0, enviadas: 0, recibidas: 0, sinOpus: false, error: "", repetidas: 0 };

  // ---- hearing: one chain per speaker, panned to where they stand ----
  // S1: the context and the bus are the audio core's (packages/render/src/audio/nucleo.ts) — one graph for everything.
  // The panner now ends in the «voz-gente» bus, whose VCA carries the «sonido.voz» slider: before this, it went
  // straight to ctx.destination with no GainNode at all and the voice could not be turned down (inventory § C).
  const nucleo = audio();
  const contexto = () => nucleo.ctx();
  const vozBus = () => nucleo.bus("voz-gente");
  const ajusteVoz = o.ajuste ?? (() => undefined);
  const aplicarVolumen = () => nucleo.volumen("voz-gente", Number(ajusteVoz("sonido.voz") ?? 100) / 100);
  aplicarVolumen();
  // M17: a stage voice (`escenario`, moderation's /escenario) is a sound system, not a mouth: unpanned, straight to the bus
  type Voz = { salida: AudioNode; panner: PannerNode | null; escenario: boolean; siguiente: number; dec?: AudioDecoder; marca: number; ts: number; rmsPendiente: number | null; nivelBoca: number };
  const voces = new Map<number, Voz>();
  const reproducir = (v: Voz, pcm: Float32Array<ArrayBuffer>, hz: number) => {
    const c = contexto();
    if (!c) return; // this browser gave no AudioContext: you still see them talk (the mouth moves with the RMS)
    const buf = c.createBuffer(1, pcm.length, hz); buf.copyToChannel(pcm, 0);
    const src = c.createBufferSource(); src.buffer = buf; src.connect(v.salida);
    const t = Math.max(v.siguiente, c.currentTime + COLA_S);
    src.start(t); v.siguiente = t + buf.duration;
    // U13: this listener's own decoded volume (not the sender's), for the speaker's mouth shape — a decaerBoca
    // tick (below) turns it into how open the shape should be, and closes it again once frames stop arriving
    let rms = 0; for (const s of pcm) rms += s * s; rms = Math.sqrt(rms / pcm.length);
    v.rmsPendiente = Math.max(v.rmsPendiente ?? 0, rms);
  };
  const soltar = (e: number, v: Voz, sigue = false) => { v.salida.disconnect(); v.dec?.close(); voces.delete(e); o.view.voz(e, 0); if (!sigue) o.subtitulos?.olvidar(e); };
  const vozDe = (entidad: number, escenario: boolean): Voz | null => {
    let v = voces.get(entidad);
    if (v && v.escenario !== escenario) { soltar(entidad, v, true); v = undefined; } // went on or off stage: a new chain, the same speaker
    if (v) return v;
    const c = contexto();
    if (!c) return null;
    const panner = escenario ? null : new PannerNode(c, { panningModel: "equalpower", distanceModel: "linear", refDistance: 1, maxDistance: LEJOS_M, rolloffFactor: 1 });
    const salida: AudioNode = panner ?? new GainNode(c, { gain: 1 });
    salida.connect(vozBus() ?? c.destination); // S1: the «voz-gente» bus, never the destination straight away
    v = { salida, panner, escenario, siguiente: 0, marca: 0, ts: 0, rmsPendiente: null, nivelBoca: 0 };
    if (typeof AudioDecoder === "function") {
      const vv = v;
      vv.dec = new AudioDecoder({
        output: (d) => { const pcm = new Float32Array(d.numberOfFrames); d.copyTo(pcm, { planeIndex: 0, format: "f32-planar" }); reproducir(vv, pcm, d.sampleRate); d.close(); },
        error: () => { vv.dec = undefined; },
      });
      vv.dec.configure({ codec: "opus", sampleRate: 48000, numberOfChannels: 1 });
    }
    voces.set(entidad, v);
    return v;
  };
  // ux2-gente: «Silenciar» someone (Gente, the card in the world) = their frames are dropped HERE, before any decoding:
  // only you stop hearing them, nobody is told, and the server still relays (it is the page's choice, not a ban).
  const silenciados = new Set<number>();
  let oidaHasta = 0; // v10: somebody's voice came in within this many ms: the graph is not put to sleep when the headset is taken off
  const ultimaVoz = new Map<number, number>(); // VOZ1: speaker → when a voice frame of theirs last arrived (the AIs' spoken line is not read twice)
  // consola-ia story 2: the console of an AI's bubble listens to the voices that reach you (to keep an AI's last answer) and asks to say a kept one again.
  // Muted people never reach it. It only reads; nothing is sent anywhere.
  type Trama = { entidad: number; codec: number; escenario: boolean; trama: Uint8Array };
  const oyentesTrama = new Set<(m: Trama) => void>();
  /** The answer being said again (consola-ia): one source on its own gain into the «voz-gente» bus. */
  let repeticion: { src: AudioBufferSourceNode; salida: GainNode; fin: () => void } | null = null;
  const pararRepeticion = (): void => {
    const r = repeticion; if (!r) return;
    repeticion = null;
    try { r.src.onended = null; r.src.stop(); } catch { /* already over */ }
    r.src.disconnect(); r.salida.disconnect();
    nucleo.duck(vozMotorDuck());
    r.fin();
  };
  // consola-ia story 5: «Cut» an AI: its voice chain is dropped (what was queued never sounds) and for CORTE_MS the frames still on their way are thrown away
  const cortadas = new Map<number, number>();
  o.session.onVoice = (m) => {
    estado.recibidas++;
    ultimaVoz.set(m.entidad, performance.now());
    if (silenciados.has(m.entidad)) return;
    const hasta = cortadas.get(m.entidad);
    if (hasta !== undefined) { if (performance.now() < hasta) return; cortadas.delete(m.entidad); }
    for (const f of [...oyentesTrama]) { try { f(m); } catch { /* a listener never breaks the voice */ } }
    oidaHasta = performance.now() + OIDA_MS; nucleo.despertar("voz-oida", true);
    const v = vozDe(m.entidad, m.escenario), ahora = performance.now();
    if (!v) return;
    if (ahora - v.marca > 700) { v.marca = ahora; o.view.label(m.entidad, m.escenario ? tx("speaking on stage", "habla en el escenario") : tx("speaking", "habla"), 800, true); }
    if (m.codec === VOZ_MULAW) {
      const pcm = new Float32Array(m.trama.length);
      for (let i = 0; i < pcm.length; i++) pcm[i] = deMulaw(m.trama[i]) / 32768;
      reproducir(v, pcm, MULAW_HZ);
    } else if (m.codec === VOZ_OPUS) {
      if (!v.dec || v.dec.state !== "configured") { if (!estado.sinOpus) { estado.sinOpus = true; o.decir(tx("Someone is speaking nearby, but this browser cannot play their voice (it lacks Opus).", "Alguien habla cerca, pero este navegador no puede oír su voz (le falta Opus).")); } return; }
      v.dec.decode(new EncodedAudioChunk({ type: "key", timestamp: (v.ts += TRAMA_MS * 1000), data: m.trama }));
    }
  };
  // S5: the listener is NOT set here any more. One place in the engine moves the AudioListener —
  // packages/render/src/audio/oyente.ts, called from the draw loop — and it follows the camera outside XR and the
  // headset's real pose (getViewerPose, centred between the eyes) inside it. This loop used to point the listener
  // with `cam.yaw()`, a flat angle that ignored looking up/down and the headset altogether, so in goggles turning
  // your head did not change how people sounded. Nothing else changes here: same relay, same codec, same 30 m,
  // same `equalpower` panner per speaker at the position the server gives.
  setInterval(() => { // runs hidden: voice, you keep hearing people
    if (estadoMicrofono() === "oyendo" && performance.now() - oidoEn >= OYENDO_MS) pintarEstado();
    if (oidaHasta && performance.now() > oidaHasta) { oidaHasta = 0; nucleo.despertar("voz-oida", false); }
    if (voces.size === 0 || o.session.entity < 0) return;
    const ctx = contexto();
    if (!ctx) return;
    aplicarVolumen(); // the «sonido.voz» slider can move at any moment: the bus's VCA follows it
    const t = ctx.currentTime;
    const donde = new Map(o.session.remotePositions().map((r) => [r.id, r]));
    let hablando = false;
    for (const [e, v] of voces) {
      v.nivelBoca = decaerBoca(v.nivelBoca, v.rmsPendiente); v.rmsPendiente = null; // U13: fades on its own between frames
      o.view.voz(e, v.nivelBoca);
      if (v.nivelBoca > HABLANDO) o.subtitulos?.hablando(e, v.escenario); // V13: exactly the voices you hear (muted and out-of-cap ones never reach `voces`)
      const r = donde.get(e);
      if (!r) { if (t > v.siguiente + (v.escenario ? 30 : 5)) soltar(e, v); continue; } // a stage voice may come from beyond your snapshot: kept while it speaks
      if (v.panner) { v.panner.positionX.setValueAtTime(r.x, t); v.panner.positionY.setValueAtTime(r.y + 1.6, t); v.panner.positionZ.setValueAtTime(r.z, t); }
      if (v.nivelBoca > HABLANDO) hablando = true;
    }
    // S1: someone is talking nearby, so music, ambience and effects step back (never the interface or the voices)
    nucleo.duck(hablando || repeticion !== null || vozMotorDuck()); // V3: the engine's own voice also holds the rest down
  }, 100);

  // ---- speaking ----
  let flujo: MediaStream | null = null, nodo: AudioWorkletNode | null = null, fuente: MediaStreamAudioSourceNode | null = null, enc: AudioEncoder | null = null;
  let acumulado = new Float32Array(0), ts = 0;
  // consola-ia story 3: a clip for an AI is taken from the same capture (one microphone, never two). Each sink gets every 20 ms frame as µ-law 16 kHz, silence included;
  // nothing leaves this page by itself: the console decides what to send, and only to the AI whose bubble you are in.
  const sumideros = new Set<(u: Uint8Array) => void>();
  const perdidas = new Set<() => void>(); // story 5: told when the microphone is lost under a conversation (permission taken away, device unplugged)
  const oyentesMic = new Set<(encendido: boolean) => void>();
  const mulaw16 = (trama: Float32Array, hz: number): Uint8Array => { const n = Math.floor((trama.length * MULAW_HZ) / hz), u = new Uint8Array(n); for (let i = 0; i < n; i++) u[i] = aMulaw(Math.round(Math.max(-1, Math.min(1, trama[Math.floor((i * hz) / MULAW_HZ)])) * 32767)); return u; };
  /** Why it could not open (kept until it opens or the permission changes); `pidiendo` = the browser has not answered yet. */
  let abiertaPorTecla = false; // push-to-talk opened it: letting go of the key closes it
  let fallo: { estado: "bloqueado" | "sin-micro"; que: () => string } | null = null, pidiendo = false, oidoEn = -OYENDO_MS;
  let avisoFalloHasta = 0, avisoPedidoDesde = 0, tarde = false, dicho = "";
  // A track can already be live while the audio graph and encoder are still starting.
  const calcular = () => sumideros.size > 0 ? "grabando" : estado.encendido ? (performance.now() - oidoEn < OYENDO_MS ? "oyendo" : "abierto")
    : flujo?.getAudioTracks().some(t => t.readyState === "live") ? "abierto" : pidiendo ? "pidiendo" : fallo ? fallo.estado : "cerrado";
  let qaRecording = false;
  const pintar = () => {
    for (const f of [...oyentesMic]) { try { f(estado.encendido); } catch { /* a listener never breaks the others */ } }
    nucleo.despertar("microfono", estado.encendido); // v10: leaving the headset must not put the audio graph (and so the mic capture) to sleep
    pintarEstado();
  };
  const pintarEstado = () => {
    const e = calcular(), ahora = performance.now();
    ponerEstadoMicrofono(e);
    const k = teclas.etiqueta("microfono"), mant = String(o.ajuste?.("controles.microfonoModo") ?? "mantener") !== "alternar";
    const movil = document.documentElement.dataset.aparato?.startsWith("movil");
    const comoAbrir = movil || !k ? tx("Tap to talk.", "Pulsa para hablar.") : mant ? tx(`Hold ${k} to talk.`, `Mantén ${k} para hablar.`) : tx(`Press ${k} to open it.`, `Pulsa ${k} para abrirlo.`);
    const comoCerrar = abiertaPorTecla ? tx(`Release ${k} to mute.`, `Suelta ${k} para cerrar.`)
      : !mant && k && !movil ? tx(`Press ${k} to mute.`, `Pulsa ${k} para cerrar.`) : tx("Tap the mic to mute.", "Pulsa el micro para cerrar.");
    const clip = e === "grabando", recording = qaRecording || clip;
    const nombre = qaRecording ? (clip ? tx("Recording for QA and AI", "Grabando para QA e IA") : tx("Recording for QA", "Grabando para la QA"))
      : nombreEstadoMicrofono(e === "oyendo" ? "abierto" : e);
    const explica = recording ? (estado.encendido ? tx(`Nearby voice on (${LEJOS_M} m). Muting it won't stop recording.`, `Voz cercana activa (${LEJOS_M} m). Silenciarla no para la grabación.`)
      : qaRecording && !clip ? tx("Nearby voice off. Pause in QA.", "Voz cercana apagada. Se pausa en QA.") : tx("Nearby voice off.", "Voz cercana apagada."))
      : e === "pidiendo" ? tx("Answer the browser's question.", "Responde a la pregunta del navegador.")
      : e === "abierto" && !estado.encendido ? tx("Preparing audio…", "Preparando el audio…")
      : e === "abierto" ? tx(`No sound yet. ${comoCerrar}`, `Aún sin sonido. ${comoCerrar}`)
      : e === "oyendo" ? tx(`Sound detected. Range: ${LEJOS_M} m. ${comoCerrar}`, `Entra sonido. Alcance: ${LEJOS_M} m. ${comoCerrar}`)
      : e === "cerrado" ? (tarde ? tx(`Permission given. ${comoAbrir}`, `Permiso dado. ${comoAbrir}`) : comoAbrir)
      : fallo!.que();
    boton.dataset.mic = aviso.dataset.mic = recording ? "grabando" : e;
    // The toggle controls proximity only. A red microphone can still be capturing for QA or an AI.
    boton.setAttribute("aria-pressed", String(estado.encendido));
    const dibujo = recording || e === "abierto" || e === "oyendo" ? "microphone" : "microphone-slash";
    // Only the two built-in microphone icons above supply SVG, never world text.
    if (texto.dataset.dibujo !== dibujo) { texto.dataset.dibujo = dibujo; texto.innerHTML = icono(dibujo); punto.innerHTML = icono(dibujo); }
    const action = estado.encendido ? tx("Mute nearby voice", "Silenciar voz cercana") : tx("Turn on nearby voice", "Activar voz cercana");
    boton.title = recording ? `${action}. ${nombre}.` : `${nombre}. ${explica}`;
    boton.setAttribute("aria-label", boton.title);
    letrero.textContent = nombre; detalle.textContent = explica;
    aviso.hidden = !recording && (e === "cerrado" ? !tarde : e === "pidiendo" ? ahora - avisoPedidoDesde < PEDIDO_AVISO_MS : e === "bloqueado" || e === "sin-micro" ? ahora > avisoFalloHasta : false);
    const clase = aviso.hidden ? "" : recording ? `${qaRecording}:${clip}:${estado.encendido}` : e === "oyendo" ? "abierto" : e;
    if (clase !== dicho) { lector.textContent = clase ? `${nombre}. ${explica}` : e === "cerrado" && dicho ? `${nombre}.` : ""; dicho = clase; }
  };
  // QA mounts after the first frame and owns an independent recorder. Watch only its phase, not its translated
  // text or visibility. Never feed that phase back into the proximity toggle or the card's own input state.
  const watchRecorder = (): void => {
    const card = document.getElementById("voz-qa");
    if (!card) return;
    observer.disconnect();
    observer.observe(card, { attributeFilter: ["data-fase"] });
    const active = card.dataset.fase === "grabando";
    if (qaRecording !== active) { qaRecording = active; pintarEstado(); }
  };
  const observer = new MutationObserver(watchRecorder);
  observer.observe(document.body, { childList: true });
  watchRecorder();
  const fallar = (e: "bloqueado" | "sin-micro", que: () => string): string => {
    fallo = { estado: e, que }; avisoFalloHasta = performance.now() + FALLO_AVISO_MS; setTimeout(pintarEstado, FALLO_AVISO_MS + 50);
    return que();
  };
  const bloqueado = (): string => tx("Allow the microphone in site settings and try again.", "Permite el micrófono en los ajustes del sitio y vuelve a probar.");
  // a permission refused (or given back) outside the page shows on the button without pressing anything
  void navigator.permissions?.query({ name: "microphone" as PermissionName }).then((p) => {
    const mirar = () => { if (p.state === "denied") fallo = { estado: "bloqueado", que: bloqueado }; else if (fallo?.estado === "bloqueado" && p.state === "granted") fallo = null; pintarEstado(); };
    p.addEventListener("change", mirar); if (p.state === "denied") mirar();
  }, () => { /* this browser cannot be asked: the first press finds out */ });
  /** Opens the microphone and the worklet once (the proximity voice and a clip share them). null = open; else the line to tell the person. */
  let captura: { hz: number; porTrama: number } | null = null, abriendo: Promise<string | null> | null = null;
  const abrirCaptura = (): Promise<string | null> => (abriendo ??= (async (): Promise<string | null> => {
    if (captura) return null;
    if (!navigator.mediaDevices?.getUserMedia) return fallar("sin-micro", () => tx("This browser does not give the microphone here (https is needed).", "Este navegador no da el micrófono aquí (hace falta https)."));
    pidiendo = true; tarde = false; avisoPedidoDesde = performance.now(); setTimeout(pintarEstado, PEDIDO_AVISO_MS + 20); pintarEstado();
    try {
      flujo = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    } catch (e) {
      estado.error = String((e as Error)?.name ?? e); pidiendo = false;
      if (estado.error === "NotAllowedError" || estado.error === "SecurityError") return fallar("bloqueado", bloqueado);
      if (estado.error === "NotFoundError" || estado.error === "OverconstrainedError") return fallar("sin-micro", () => tx("None found. Connect one and try again.", "No encuentro ninguno. Conecta uno y prueba otra vez."));
      return fallar("sin-micro", () => tx("It could not be opened. Close whatever else is using it and try again.", "No se pudo abrir. Cierra lo que lo esté usando y prueba otra vez."));
    }
    const c = contexto();
    if (!c) { for (const t of flujo.getTracks()) t.stop(); flujo = null; pidiendo = false; return fallar("sin-micro", () => tx("This browser gives no audio here: the microphone cannot be opened.", "Este navegador no da audio aquí: no se puede abrir el micrófono.")); }
    pintarEstado(); // the track is already live, even before resume or the worklet completes
    await c.resume();
    const hz = c.sampleRate, porTrama = Math.round((hz * TRAMA_MS) / 1000);
    try {
      await c.audioWorklet.addModule(URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" })));
      fuente = c.createMediaStreamSource(flujo);
      nodo = new AudioWorkletNode(c, "captura-voz");
    } catch {
      for (const t of flujo?.getTracks() ?? []) t.stop(); flujo = null; fuente = null; pidiendo = false;
      return fallar("sin-micro", () => tx("This browser gives no audio here: the microphone cannot be opened.", "Este navegador no da audio aquí: no se puede abrir el micrófono."));
    }
    fuente.connect(nodo); // not to the speakers: you never hear yourself
    for (const pista of flujo?.getTracks() ?? []) pista.addEventListener("ended", () => {
      for (const f of [...perdidas]) { try { f(); } catch { /* a listener never breaks the others */ } }
      // unplugged or taken away: nothing may keep saying it is open
      estado.encendido = false; sumideros.clear(); perdidas.clear(); cerrarCaptura();
      fallar("sin-micro", () => tx("It was lost. Check it is still connected and try again.", "Se ha perdido. Mira que siga conectado y prueba otra vez.")); pintar();
    }, { once: true });
    nodo.port.onmessage = (ev) => {
      const b = ev.data as Float32Array, a = new Float32Array(acumulado.length + b.length);
      a.set(acumulado); a.set(b, acumulado.length); acumulado = a;
      while (acumulado.length >= porTrama) {
        const trama = acumulado.slice(0, porTrama); acumulado = acumulado.slice(porTrama);
        if (sumideros.size > 0) { const u = mulaw16(trama, hz); for (const f of [...sumideros]) { try { f(u); } catch { /* a sink never breaks the microphone */ } } }
        if (!estado.encendido) continue;
        let rms = 0; for (const s of trama) rms += s * s; rms = Math.sqrt(rms / trama.length);
        nivel.style.width = `${Math.min(32, Math.round(rms * 400))}px`;
        if (rms >= SILENCIO) { oidoEn = performance.now(); if (estadoMicrofono() === "abierto") pintarEstado(); }
        ts += TRAMA_MS * 1000;
        if (rms < SILENCIO) continue;
        if (enc && estado.codec === VOZ_OPUS) {
          enc.encode(new AudioData({ format: "f32", sampleRate: hz, numberOfFrames: trama.length, numberOfChannels: 1, timestamp: ts, data: trama }));
        } else if (estado.codec === VOZ_MULAW) {
          if (o.session.sendVoice(VOZ_MULAW, mulaw16(trama, hz))) estado.enviadas++;
        }
      }
    };
    captura = { hz, porTrama };
    fallo = null; pidiendo = false;
    return null;
  })().finally(() => { abriendo = null; pidiendo = false; pintarEstado(); }));
  const cerrarCaptura = (): void => {
    if (estado.encendido || sumideros.size > 0) return; // someone still needs it
    nodo?.disconnect(); fuente?.disconnect(); for (const t of flujo?.getTracks() ?? []) t.stop();
    try { enc?.close(); } catch { /* already closed */ }
    nodo = null; fuente = null; flujo = null; enc = null; acumulado = new Float32Array(0); captura = null; nivel.style.width = "0";
  };
  let quiero = false; // what you asked for last: closing while the browser is still asking wins over its late yes
  async function encender(): Promise<void> {
    quiero = true;
    const mal = await abrirCaptura();
    if (mal) return; // the notice says why and what to do
    if (estado.encendido) return;
    if (!quiero) { // released (or pressed again) before the permission came
      cerrarCaptura(); tarde = true; setTimeout(() => { tarde = false; pintarEstado(); }, FALLO_AVISO_MS); pintar(); return;
    }
    const hz = captura!.hz;
    // Opus where the browser can encode it at this rate; µ-law otherwise
    estado.codec = VOZ_MULAW;
    if (typeof AudioEncoder === "function") {
      const conf = { codec: "opus", sampleRate: hz, numberOfChannels: 1, bitrate: 24000, opus: { frameDuration: TRAMA_MS * 1000 } } as AudioEncoderConfig;
      const ok = await AudioEncoder.isConfigSupported(conf).then((r) => !!r.supported, () => false);
      if (ok) {
        enc = new AudioEncoder({ output: (ch) => { const b = new Uint8Array(ch.byteLength); ch.copyTo(b); if (o.session.sendVoice(VOZ_OPUS, b)) estado.enviadas++; }, error: () => { enc = null; estado.codec = VOZ_MULAW; } });
        enc.configure(conf); estado.codec = VOZ_OPUS;
      }
    }
    if (!quiero) { try { enc?.close(); } catch { /* already closed */ } enc = null; cerrarCaptura(); pintar(); return; }
    tarde = false; estado.encendido = true; pintar();
  }
  function apagar(): void {
    quiero = false; estado.encendido = false; try { enc?.close(); } catch { /* already closed */ } enc = null; cerrarCaptura();
    oidoEn = -OYENDO_MS; nivel.style.width = "0"; pintar();
  }
  const entraVR = { antes: false, pendiente: false, enCurso: false };
  const alternar = () => { entraVR.pendiente = false; if (estado.encendido) apagar(); else if (pidiendo && quiero) quiero = false; else void encender(); }; // a press of yours settles it: nothing opens by itself afterwards
  // v10: ENTERING THE HEADSET opens the microphone by itself — a headset has no Q key, the button of the page is not in front of the eyes,
  // and talking to someone is what you came for. Once, after the entry bubble is answered (before that the server drops your voice and the
  // icon would lie), and ONLY when the browser already gave the permission: a permission prompt cannot be answered from inside an immersive
  // session, so a first-time person gets a line saying where to grant it and the wrist menu's «Micrófono» keeps working as before.
  const permiso = async (): Promise<string> => { try { return (await navigator.permissions.query({ name: "microphone" as PermissionName })).state; } catch { return "desconocido"; } };
  const vigilarVR = async (): Promise<void> => {
    const vr = o.vr; if (!vr) return;
    const dentro = vr.activo();
    if (dentro && !entraVR.antes) entraVR.pendiente = true;
    entraVR.antes = dentro;
    if (!dentro) { entraVR.pendiente = false; return; }
    if (!entraVR.pendiente || entraVR.enCurso || vr.cerrada()) return;
    entraVR.enCurso = true;
    try {
      entraVR.pendiente = false;
      if (estado.encendido) return;
      const p = await permiso();
      // keymap v1 (privacy): entering the headset never opens the microphone; the wrist menu's «Micrófono» does, on purpose
      vr.nota(p === "granted" ? "Microphone off: open it from the wrist menu" : "Microphone off: give the page permission outside VR, then open it from the wrist menu");
    } finally { entraVR.enCurso = false; }
  };
  setInterval(() => { void vigilarVR(); }, 500); // runs hidden: XR session state
  boton.addEventListener("click", (e) => { alternar(); if (e.detail > 0) boton.blur(); });
  // keymap v1: V (Yours or Default) is the microphone. By default it is push-to-talk: open only while the key is held.
  // «Press to open and close» is the person's choice in Settings → Controls. Nothing here opens the microphone by itself.
  const modo = (): string => String(o.ajuste?.("controles.microfonoModo") ?? "mantener");
  const soltarTecla = (): void => { if (abiertaPorTecla) { if (estado.encendido) apagar(); else quiero = false; } abiertaPorTecla = false; };
  teclado.escuchar({ id: "microfono", capa: MUNDO, propio: true, enCampo: true, pulsar: (e) => {
    if (!teclas.es(e, "microfono") || e.ctrlKey || e.metaKey || e.altKey || o.escribiendo(e)) return;
    if (e.repeat) return;
    if (modo() === "alternar") { alternar(); return; }
    if (!estado.encendido) { abiertaPorTecla = true; void encender(); }
  }, soltar: (e) => { if (teclas.es(e, "microfono") || e.code === (teclas.efectivas("microfono")[0] ?? "")) soltarTecla(); } });
  addEventListener("blur", soltarTecla); // the page lost the focus while the key was down: close it
  document.addEventListener("visibilitychange", () => { if (document.hidden) soltarTecla(); });
  pintar();
  return {
    estado, alternar,
    /** ux2-gente: stop (or start again) hearing one person, only in this page. */
    silenciar(entidad: number, si: boolean): void {
      if (si) { silenciados.add(entidad); const v = voces.get(entidad); if (v) { v.salida.disconnect(); v.dec?.close(); voces.delete(entidad); o.view.voz(entidad, 0); } }
      else silenciados.delete(entidad);
    },
    silenciado: (entidad: number): boolean => silenciados.has(entidad),
    /** VOZ1: milliseconds since a voice frame of this speaker last reached this page, null = none yet. */
    oidaHace: (entidad: number): number | null => { const t = ultimaVoz.get(entidad); return t === undefined ? null : performance.now() - t; },
    /** consola-ia: told of every voice frame that reaches you (not the muted ones). Returns the unsubscribe. */
    alTrama(f: (m: Trama) => void): () => void { oyentesTrama.add(f); return () => oyentesTrama.delete(f); },
    /** consola-ia: say µ-law 16 kHz frames again, the same voice, unpanned, through the «voz-gente» bus (its slider and the general mute apply; the rest steps
     *  back while it sounds). Never touches the microphone and sends nothing. Replaces a repetition already sounding. `alAcabar` runs when it ends or is stopped.
     *  Returns null when there is nothing to say or this browser gives no audio. */
    repetir(tramas: readonly Uint8Array[], alAcabar: () => void): { parar(): void; ms: number } | null {
      pararRepeticion();
      const c = contexto(), bus = vozBus();
      if (!c || !bus || tramas.length === 0) return null;
      aplicarVolumen();
      void c.resume();
      let n = 0; for (const t of tramas) n += t.length;
      const pcm = new Float32Array(n); let i = 0;
      for (const t of tramas) for (const b of t) pcm[i++] = deMulaw(b) / 32768;
      const buf = c.createBuffer(1, n, MULAW_HZ); buf.copyToChannel(pcm, 0);
      const src = c.createBufferSource(); src.buffer = buf;
      const salida = new GainNode(c, { gain: 1 });
      src.connect(salida); salida.connect(bus);
      const mio = { src, salida, fin: alAcabar };
      repeticion = mio;
      src.onended = () => { if (repeticion === mio) pararRepeticion(); };
      oidaHasta = performance.now() + (n / MULAW_HZ) * 1000 + OIDA_MS; nucleo.despertar("voz-oida", true);
      nucleo.duck(true);
      src.start();
      estado.repetidas += tramas.length; // frames handed to the speakers again (the page's probe and the browser leg read it)
      return { ms: Math.round((n / MULAW_HZ) * 1000), parar: () => { if (repeticion === mio) pararRepeticion(); } };
    },
    /** consola-ia story 3: record a clip for an AI. `alTrama` gets each 20 ms frame (µ-law 16 kHz) until `parar()`. It reuses the microphone that the proximity voice has open, or opens
     *  one for the clip alone and closes it at `parar()`; the proximity voice is NOT sent meanwhile unless you had it on. Nothing is sent or kept here. `why` is a line for the person. */
    async grabarClip(alTrama: (u: Uint8Array) => void, alPerder?: () => void): Promise<{ ok: true; parar(): void } | { ok: false; why: string }> {
      const mal = await abrirCaptura();
      if (mal) return { ok: false, why: mal };
      sumideros.add(alTrama); if (alPerder) perdidas.add(alPerder); pintar();
      return { ok: true, parar: () => { if (alPerder) perdidas.delete(alPerder); if (!sumideros.delete(alTrama)) return; cerrarCaptura(); pintar(); } };
    },
    /** consola-ia story 5: «Cut» this AI here, now: stops its voice chain (what was queued is not heard), stops a repetition and drops the frames still on their way for CORTE_MS. Sends nothing. */
    cortarVoz(entidad: number): void {
      const v = voces.get(entidad); if (v) soltar(entidad, v);
      cortadas.set(entidad, performance.now() + CORTE_MS);
      pararRepeticion();
    },
    /** consola-ia story 5: told when the proximity microphone (V) turns on or off, so a conversation does not run under it. Returns the unsubscribe. */
    alMicrofono(f: (encendido: boolean) => void): () => void { oyentesMic.add(f); return () => oyentesMic.delete(f); },
    /** consola-ia: is a repetition sounding now? (for tests and the page's probe) */
    repitiendo: (): boolean => repeticion !== null,
  };
}
