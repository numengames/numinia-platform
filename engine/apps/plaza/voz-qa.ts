// voz-qa (page side): the QA card and the tester's voice. In a QA session a card says what to test now, takes the answer (Good / Fair / Bad,
// the last two with a note) and always shows whether the voice is being recorded; the voice is kept by the server in pieces (POST /qa/voz,
// packages/server/src/voz-qa.ts). Who does what: qa-guion.ts holds the tests and the answers, qa-tarjeta.ts draws, packages/client/src/voz-qa.ts
// has the rules of the voice and of the end; this file is the browser (gestures, microphone, a MediaRecorder per piece) and the wiring.
// The voice starts with the first click / key / touch (the browser wants a gesture), and the card says so before it happens. «Do not record» and
// «Pause» hold until the tester presses «Record»: they are remembered, and coming back to the tab does not undo them.
// «Finish» (or answering the last test) shows what was marked and asks; «Yes» closes the last piece of voice and tells the world (POST /qa/terminar).
// Without a gesture: real buttons (Tab, Enter), Esc answers «No», the Keymap action `qa-terminar` (no key by default) asks and confirms, and an
// agent calls `__numinia.qa.terminar()` (asks) / `terminar(true)` (ends). A headset draws no page overlay: there the agent verb is the way.
// Nothing exists outside QA mode: with QA off the page never asks for the microphone, never sends a byte and draws nothing.
// The Graboso asks for the microphone by itself (apps/plaza/graboso.ts); two calls to getUserMedia are two independent streams, so each
// one's stop never silences the other.
import { RANGO, capa } from "./capas.ts";
import { crearFinQA, crearVozQA, elegirFormatoVoz, subirFinQA, subirVozQA, textosFin, type FaseFin, type FaseVoz, type GrabadorVoz } from "../../packages/client/src/voz-qa.ts";
import { tx, alCambiarIdioma, idiomaActivo } from "../../packages/feature/src/idioma.ts";
import { alCambiarEstadoMicrofono, estadoMicrofono, type EstadoMicrofono } from "./microfono-estado.ts";
import { CLAVE_GUION, crearGuion, leerPruebas, textoGrabacion, type Respuesta, type Veredicto } from "./qa-guion.ts";
import { observarPaso, phoneStep } from "./qa-senales.ts";
import { CSS, crearTarjeta } from "./qa-tarjeta.ts";
import { teclado } from "./teclado.ts";

/** The tester said no to being recorded; kept until they press «Record». */
const CLAVE_SIN_VOZ = "numinia.qa.sin-voz";

export type OpcionesVozQA = {
  activa(): boolean;                 // QA permitted AND on (apps/plaza/main.ts `qaAhora().activa`)
  billete(): string | null;          // the guest token the page keeps
  decir(t: string): void;            // the page's polite aria-live line
  servidor: string;                  // where the world answers (http), for GET /qa/pruebas
  /** A verdict leaves as the report `prueba`; the same test again with `nota` is the good one. */
  informar(clave: string, veredicto: Veredicto, nota?: string): void;
  /** The Keymap (teclas.ts): the action `qa-terminar` asks, and confirms when asked again. Optional (tests, a page without a keymap). */
  teclas?: { es(e: { code: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean }, id: string): boolean };
};

/** The real recorder over one microphone stream: a new MediaRecorder per piece so every file plays alone. */
export function grabadorDeVoz(flujo: MediaStream, tipo: string): GrabadorVoz | null {
  if (typeof MediaRecorder === "undefined") return null;
  let rec: MediaRecorder;
  const trozos: Blob[] = [];
  try { rec = new MediaRecorder(flujo, { ...(tipo ? { mimeType: tipo } : {}), audioBitsPerSecond: 32_000 }); } catch { return null; }
  rec.ondataavailable = (e) => { if (e.data && e.data.size > 0) trozos.push(e.data); };
  return {
    empezar() { rec.start(1000); }, // a chunk per second: when the page goes away what is already there is sent without waiting for the recorder to stop
    instantanea() { return trozos.length ? { blob: new Blob(trozos, { type: (rec.mimeType || tipo).split(";")[0] }), tipo: rec.mimeType || tipo } : null; },
    descartar() { rec.ondataavailable = null; try { if (rec.state !== "inactive") rec.stop(); } catch { /* going away */ } },
    parar() {
      return new Promise((ok) => {
        const cerrar = () => ok(trozos.length ? { blob: new Blob(trozos, { type: (rec.mimeType || tipo).split(";")[0] }), tipo: rec.mimeType || tipo } : null);
        if (rec.state === "inactive") return cerrar();
        rec.onstop = cerrar;
        try { rec.stop(); } catch { cerrar(); }
      });
    },
  };
}

export function montarVozQA(o: OpcionesVozQA) {
  const estilo = document.createElement("style"); estilo.textContent = CSS; document.head.appendChild(estilo);
  const leer = (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } };
  let guardado = true;
  const escribir = (k: string, v: string): void => { try { localStorage.setItem(k, v); } catch { guardado = false; } };
  const clave = `${CLAVE_GUION}:${o.servidor}`, resumen = `${clave}:resumen`;
  let informe = leer(resumen);
  const esMovil = (): boolean => (document.documentElement.dataset.aparato ?? "").startsWith("movil");

  const vista = crearTarjeta(), { raiz: consola, terminar, si, no, texto } = vista;
  document.body.appendChild(consola);
  let fase: FaseVoz = "espera", faseFin: FaseFin = "reposo", causa: EstadoMicrofono = "sin-micro", lista: null | false | true = null, sinVoz = leer(CLAVE_SIN_VOZ) === "1";

  // ---- the voice ----
  const formato = typeof MediaRecorder !== "undefined" ? elegirFormatoVoz((t) => MediaRecorder.isTypeSupported(t)) : "";
  const control = crearVozQA({
    activa: () => o.activa() && !sinVoz,
    pedirMicro: async () => {
      causa = "sin-micro";
      if (!navigator.mediaDevices?.getUserMedia) return null;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
        // A browser can revoke the track without hiding the page. Pause the expired recorder; do not ask for a new one here.
        for (const track of stream.getAudioTracks()) track.addEventListener("ended", () => {
          if (fase === "grabando" && stream.getAudioTracks().every(t => t.readyState === "ended")) void control.alternar();
        }, { once: true });
        return stream;
      }
      catch (e) { if ((e as Error)?.name === "NotAllowedError") causa = "bloqueado"; return null; }
    },
    soltarMicro: (m) => m.getTracks().forEach((p) => p.stop()),
    vivo: (m) => m.getAudioTracks().some((p) => p.readyState === "live"),
    grabador: (m) => grabadorDeVoz(m, formato),
    subir: (t, alIrse) => subirVozQA(t, { fetch: (u, i) => fetch(u, i), billete: o.billete(), alIrse }),
    ahora: () => Date.now(),
    cada: (ms, fn) => { const id = setInterval(fn, ms); return () => clearInterval(id); }, // runs hidden: recording and upload timing
    consola: (l) => console.warn(l), // i18n-ok: developer log
    alCambiar: (e) => {
      if (e.fase === fase) return;
      fase = e.fase; repintar();
      if (o.activa() && (fase === "grabando" || fase === "pausa" || fase === "sin-micro")) o.decir(graba());
    },
  });
  const ponerSinVoz = (v: boolean): void => { sinVoz = v; escribir(CLAVE_SIN_VOZ, v ? "1" : "0"); };
  const alternarVoz = (): void => {
    const quieta = fase === "espera" || fase === "apagada";
    ponerSinVoz(fase === "grabando" || (quieta && !sinVoz));
    void (quieta ? (sinVoz ? undefined : control.gesto()) : control.alternar());
    repintar();
  };
  const graba = (): string => textoGrabacion(fase, causa, estadoMicrofono(), !sinVoz);
  const botonVoz = (): string => {
    if (fase === "fin" || fase === "pidiendo" || faseFin === "hecho" || faseFin === "enviando") return "";
    if (fase === "grabando") return tx("Pause", "Pausar");
    return (fase === "espera" || fase === "apagada") && !sinVoz ? tx("Don't record", "No grabar") : tx("Record", "Grabar");
  };

  // ---- the end ----
  const fin = crearFinQA({
    cerrarVoz: () => control.terminar(),
    enviar: () => subirFinQA({ fetch: (u, i) => fetch(u, i), billete: o.billete() }),
    alCambiar: (f) => {
      const antes = faseFin, dentro = consola.contains(document.activeElement); faseFin = f;
      if (f === "confirmar") { guion.dejarNota(); encimaDeVentana = true; guion.plegar(false); }
      if (f === "enviando" && guion.total) { informe = guion.informe(); escribir(resumen, informe); }
      if (f === "hecho") guion.acabar(); else repintar();
      const d = textosFin(f).decir;
      if (d) o.decir(d);
      // only who came by keyboard gets the focus moved: after a mouse press the next Space is a jump, not an answer
      if (f === "confirmar" && dentro) si.focus(); else if (antes === "confirmar" && f === "reposo" && dentro) terminar.focus();
    },
  });

  // ---- the tests ----
  const guion = crearGuion({
    leer: () => leer(clave) ?? leer(CLAVE_GUION), escribir: (t) => escribir(clave, t),
    informar: o.informar, alCompletar: () => { fin.pedir(); }, alCambiar: () => repintar(),
  });
  let pidiendo = false, dicha = "";
  const cargar = async (): Promise<void> => {
    if (pidiendo) return;
    pidiendo = true; lista = guion.total ? true : null; repintar();
    const idioma = idiomaActivo();
    let pruebas: ReturnType<typeof leerPruebas> = null;
    try { const r = await fetch(`${o.servidor}/qa/pruebas?idioma=${idioma}`); if (r.ok) pruebas = leerPruebas(await r.json()); } catch { /* said on the card */ }
    pidiendo = false; lista = pruebas ? true : guion.total > 0;
    if (pruebas) guion.poner(esMovil() ? pruebas.map(step => phoneStep(step, innerWidth)) : pruebas); else repintar();
    if (idioma !== idiomaActivo()) void cargar(); // the language changed while it was coming
  };

  // ---- on screen ----
  const focusViews = "#dialogo, #lectura, #cerradura-teclado, #foto, #fallo-grafico";
  const sueltas = `#libro, #rueda, ${focusViews}`;
  const paneles = `dialog, ${sueltas}`;
  const windows = `dialog[open], :is(${sueltas}):not([hidden])`;
  const ventana = () => document.querySelector<HTMLElement>(windows);
  const abierta = (): boolean => vista.cuerpo.getClientRects().length > 0;
  /** Under the compass and the microphone notice, like the tracker, which then goes under the card. */
  const encima = ["minimapa", "microfono-aviso"].map((id) => document.getElementById(id)).filter((e) => e !== null);
  const seguida = document.getElementById("mision-seguida");
  const colocar = (): void => {
    const abre = abierta(), html = document.documentElement;
    vista.plegar.setAttribute("aria-expanded", String(abre));
    const movil = esMovil() && consola.classList.contains("visible");
    const panel = movil && !!ventana();
    html.classList.toggle("qa-tira", movil && !abre && !panel);
    html.classList.toggle("qa-ventana", panel);
    if (movil) {
      const aviso = document.getElementById("microfono-aviso")?.getBoundingClientRect();
      const mision = html.dataset.aparato === "movil-vertical" ? seguida?.getBoundingClientRect() : null;
      // A folded strip fits next to the window's small microphone icon. The expanded guide needs its own row.
      const fondo = Math.max(aviso?.height && (!panel || abre || aviso.width > 48) ? aviso.bottom : 0, !panel && mision?.height ? mision.bottom : 0);
      consola.style.setProperty("--qa-micro", `${fondo ? Math.ceil(fondo) + 8 : 0}px`);
      // Even if the tester reopens the guide, leave both graphics recovery buttons reachable.
      const warning = panel && abre ? document.getElementById("fallo-grafico")?.getBoundingClientRect() : null;
      if (warning?.height) consola.style.setProperty("--qa-abajo", `${Math.ceil(innerHeight - warning.top) + 8}px`);
      else consola.style.removeProperty("--qa-abajo");
      if (panel) html.style.setProperty("--qa-hueco", `${Math.ceil(consola.getBoundingClientRect().bottom) + 4}px`);
      html.removeAttribute("data-qa-abierta"); return;
    }
    const pie = Math.max(0, ...encima.map((e) => (e.getClientRects().length ? e.getBoundingClientRect().bottom : 0)));
    if (pie) consola.style.setProperty("--qa-top", `${Math.ceil(pie) + 6}px`); else consola.style.removeProperty("--qa-top");
    if (abre) html.style.setProperty("--qa-pie", `${Math.ceil(consola.getBoundingClientRect().bottom) + 6}px`);
    html.toggleAttribute("data-qa-abierta", abre);
  };
  if (typeof ResizeObserver !== "undefined") { const ojo = new ResizeObserver(colocar); for (const e of [consola, vista.cuerpo, seguida, ...encima]) if (e) ojo.observe(e); }
  let encimaDeVentana = false, senal = "", observada = "", parar = (): void => {};
  function repintar(): void {
    const activa = o.activa(), p = guion.actual(), mobile = esMovil();
    // A native sheet makes its siblings inert. Keep the very same card (including any draft) inside it until it closes.
    const sheet = activa && mobile ? document.querySelector("dialog.marco-casa:modal") : null;
    const host = sheet ?? document.body;
    if (consola.parentElement !== host) host.append(consola);
    const tapa = activa && [...document.querySelectorAll(windows)].some(panel => mobile || panel.matches(focusViews) ||
      panel.getBoundingClientRect().right > innerWidth - Math.max(324, Math.min(innerWidth * .32, 300 * parseFloat(getComputedStyle(consola).fontSize) / 14) + 24));
    const corta = !!guion.plegada || (!!tapa && !encimaDeVentana && faseFin === "reposo");
    consola.classList.toggle("visible", activa); consola.classList.toggle("plegada", corta);
    consola.dataset.fase = fase; consola.dataset.fin = faseFin;
    const objetivo = activa && p && faseFin === "reposo" ? `${idiomaActivo()}:${p.clave}` : "";
    if (observada !== objetivo) {
      parar(); observada = objetivo; senal = "";
      if (p && objetivo) parar = observarPaso(p, t => { senal = t; repintar(); });
    }
    if (!activa) return;
    if (lista === null && !pidiendo) { void cargar(); return; }
    vista.pintar({ guion, lista, senal, guardado, hayInforme: !!informe, grabando: fase === "grabando", fin: faseFin, textosFin: textosFin(faseFin), graba: graba(), botonVoz: botonVoz() });
    if (p && objetivo && objetivo !== dicha) {
      dicha = objetivo;
      const paso = `${p.nombre}. ${p.hacer} ${p.fijate}`;
      o.decir(tx(`QA, test ${guion.indice + 1} of ${guion.total}. ${paso}`, `QA, prueba ${guion.indice + 1} de ${guion.total}. ${paso}`));
    }
  }

  const pulsa = (b: HTMLButtonElement, f: () => void): void => b.addEventListener("click", (e) => { if (e.detail) b.blur(); f(); }); // a mouse press keeps no focus: Space jumps
  const plegar = (cerrar: boolean) => { encimaDeVentana = !cerrar; guion.plegar(cerrar); colocar(); };
  pulsa(vista.plegar, () => plegar(abierta()));
  pulsa(vista.dejar, () => {
    ponerSinVoz(true); if (fase === "grabando") void control.alternar();
    plegar(true); vista.plegar.focus({ preventScroll: true });
  });
  pulsa(vista.descargar, () => {
    const t = faseFin === "confirmar" ? guion.informe() : informe;
    if (!t) return;
    const a = document.createElement("a"); a.download = "QA.txt"; a.href = URL.createObjectURL(new Blob([t], { type: "text/plain;charset=utf-8" }));
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  if (typeof MutationObserver !== "undefined") {
    // Reading the next instruction must not leave the card over the controls of the current window.
    document.addEventListener("pointerdown", e => {
      // Phone sheets already start below the guide: folding on pointerdown would move the tapped control before click.
      if (encimaDeVentana && !esMovil() && e.target instanceof Element && e.target.closest(paneles)) {
        encimaDeVentana = false; repintar(); colocar();
      }
    }, true);
    const otra = new MutationObserver(cambios => {
      let cambio = false;
      for (const c of cambios) {
        if (c.type === "attributes") cambio = true;
        for (const n of c.addedNodes) if (n instanceof HTMLElement && n.matches(paneles)) { mirar(n); cambio = true; }
        for (const n of c.removedNodes) if (n instanceof HTMLElement && n.matches(paneles)) cambio = true;
      }
      if (cambio && o.activa()) { encimaDeVentana = false; repintar(); colocar(); }
    });
    const mirar = (e: Element) => otra.observe(e, { attributeFilter: ["hidden", "open", "data-acceso"] });
    document.querySelectorAll(paneles).forEach(mirar);
    otra.observe(document.body, { childList: true });
  }
  addEventListener("resize", () => { if (o.activa()) repintar(); });
  pulsa(vista.voz, alternarVoz);
  texto.addEventListener("input", () => guion.escribirNota(texto.value));
  for (const b of vista.veredictos) pulsa(b, () => { guion.marcar(b.dataset.veredicto as Respuesta); if (guion.notando && fase !== "grabando") texto.focus(); });
  const anotar = () => {
    const teclado = consola.contains(document.activeElement);
    guion.anotar(texto.value);
    if (teclado && faseFin === "reposo") vista.plegar.focus({ preventScroll: true });
  };
  pulsa(vista.seguir, anotar);
  pulsa(vista.anterior, () => guion.anterior());
  pulsa(vista.saltar, () => guion.saltar());
  pulsa(vista.otraVez, () => { void cargar(); });
  terminar.addEventListener("click", (e) => { if (e.detail) terminar.blur(); fin.pedir(); });
  pulsa(si, () => { fin.pedir(); void fin.confirmar(); }); // after an error «Try again» asks and confirms in one press
  pulsa(no, () => { fin.cancelar(); guion.seguir(); });
  for (const t of ["pointerdown", "wheel"]) consola.addEventListener(t, (e) => e.stopPropagation()); // not a joystick or camera touch
  consola.addEventListener("keydown", (e) => {
    if (e.target === texto) { e.stopPropagation(); if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); anotar(); } }
    else if (e.key === "Enter" || e.key === " ") e.stopPropagation(); // it presses the button; every other key is the game's
  });
  capa({ id: "voz-qa-nota", rango: RANGO.escribir, el: () => texto, abierta: () => document.activeElement === texto, cerrar: () => { vista.veredictos.find(b => b.getAttribute("aria-pressed") === "true")?.focus(); } });
  capa({ id: "voz-qa-tarjeta", rango: RANGO.escribir - 1, el: () => consola,
    abierta: () => abierta() && consola.contains(document.activeElement) && faseFin !== "confirmar" && faseFin !== "error",
    cerrar: () => { plegar(true); vista.plegar.focus({ preventScroll: true }); } });
  capa({ id: "voz-qa-fin", rango: RANGO.tecla - 3, contiene: () => true, abierta: () => faseFin === "confirmar" || faseFin === "error", cerrar: () => { fin.cancelar(); guion.seguir(); } });
  // the Keymap action asks, and confirms when asked again (no key by default: pick one in Settings → Controls)
  teclado.escuchar({ id: "qa-terminar", capa: RANGO.tecla - 3, captura: true, propio: true, enCampo: true, pulsar: (e) => {
    if (!o.activa() || e.repeat || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    // Tab alone opens People in the world. Shift+Tab reaches the card without taking that shortcut away.
    if (e.code === "Tab" && e.shiftKey && e.target === document.body && !ventana()) {
      e.preventDefault(); e.stopImmediatePropagation(); vista.plegar.focus({ preventScroll: true }); return;
    }
    if (!o.teclas?.es(e, "qa-terminar")) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (!fin.pedir()) void fin.confirmar();
  } });
  // the first gesture of the tester starts the voice (the browser wants one); the voice button decides for itself
  const gesto = (e: Event) => {
    if (sinVoz || (e instanceof KeyboardEvent && ["Tab", "Shift"].includes(e.key))) return;
    if (e.target instanceof Node && (vista.voz.contains(e.target) || vista.dejar.contains(e.target))) return;
    void control.gesto();
  };
  for (const t of ["pointerdown", "keydown", "touchend"]) addEventListener(t, gesto, { capture: true, passive: true });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") void control.ocultar(false); else if (!sinVoz) void control.volver(); });
  addEventListener("pagehide", () => { void control.ocultar(true); });
  alCambiarIdioma(() => { if (o.activa()) void cargar(); });
  alCambiarEstadoMicrofono(() => repintar());
  repintar();

  /** The agent / test verb: `terminar()` asks (the question shows); `terminar(true)` asks if needed and ends. Resolves with the phase it reached. */
  const terminarQA = async (confirmar = false): Promise<{ ok: boolean; fase: FaseFin }> => {
    if (!o.activa()) return { ok: false, fase: fin.fase };
    fin.pedir();
    if (confirmar) await fin.confirmar();
    return { ok: fin.fase === "confirmar" || fin.fase === "hecho", fase: fin.fase };
  };
  return { control, consola, fin, guion, terminar: terminarQA,
    /** The setting or the server's answer changed: switched off, the voice stops at once and the card goes. */
    revisar(): void { if ((fase === "grabando" && !o.activa()) || (fase === "pausa" && o.activa() && !sinVoz)) void control.alternar(); repintar(); },
    /** A test answered to a character of the world. */
    contestada: (clave: string, v: string): void => { if (v === "pasa" || v === "en_parte" || v === "no_pasa") guion.contestada(clave, v); } };
}
