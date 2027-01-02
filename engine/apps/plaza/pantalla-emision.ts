// pantalla-emision: a share on show (M18). Where it goes (the named screen, the nearest one following you, or a floating
// window), what is said, and how it ends. It arrives with the first share: pantalla.ts keeps the button, the press that
// opens the browser's picker (nothing awaited before it) and the checks on what the picker gives back.
import { icono } from "./iconos.ts";
import { tx, ligar, alCambiarIdioma } from "../../packages/feature/src/idioma.ts";
import { pantallaMasCercana, PANTALLA_CERCA_M } from "./pantalla-logica.ts";
import type { Destino, Extra, Opciones } from "./pantalla.ts";

const CSS = `
#pantalla-vista { position:fixed; right:12px; top:88px; z-index:6; width:min(240px,40vw); aspect-ratio:16/9; border-radius:var(--n-r-marco); background:var(--n-texto); box-shadow:var(--n-sombra); }
#pantalla-vista video { display:block; width:100%; height:100%; object-fit:contain; }
#pantalla-vista button { position:absolute; top:4px; right:4px; width:var(--n-control); padding:0; }
#pantalla-live:not([hidden]) { position:fixed; z-index:101; top:max(8px,env(safe-area-inset-top)); left:50%; transform:translateX(-50%); display:flex; align-items:center; gap:12px; box-sizing:border-box; width:max-content; max-width:96vw; background:var(--n-sup); color:var(--n-texto); padding:6px 6px 6px 12px; border:1px solid var(--n-contorno); border-radius:var(--n-r-marco); font:calc(14px * var(--escala-texto,1))/1.4 var(--n-sans); }
#pantalla-live span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
#pantalla-live button { flex:none; min-height:44px; }
`;

type Base = { estado: { compartiendo: boolean; pantalla: string | null; veces: number }; pintar(): void; puedeAqui(key?: string | null): boolean; falta(d: Destino): boolean; sinDestino(): void };

/** The sentence said when the share starts: on a screen of the world, or in a floating window. */
export function fraseInicio(nombre: string | null): string {
  return nombre === null ? tx("There is no screen nearby: you see it in a window (only you can see it).", "No hay ninguna pantalla cerca: la ves en una ventana (solo la ves tú).") : tx(`Sharing your screen on «${nombre}»: people nearby can see it.`, `Compartiendo tu pantalla en «${nombre}»: la ven quienes estén cerca.`);
}

export function montarEmision(o: Opciones, { estado, pintar, puedeAqui, falta, sinDestino }: Base) {
  const estilo = document.createElement("style"); estilo.textContent = CSS; document.head.appendChild(estilo);
  // the floating window, for when no screen of the world is near
  const vista = document.createElement("div"); vista.id = "pantalla-vista"; vista.hidden = true; vista.setAttribute("role", "region"); ligar(vista, "aria-label", "Your shared screen", "Tu pantalla compartida");
  const video = document.createElement("video"); video.muted = true; video.autoplay = true; video.playsInline = true; video.setAttribute("playsinline", ""); video.setAttribute("muted", "");
  const cerrar = document.createElement("button"); cerrar.type = "button"; alCambiarIdioma(() => { cerrar.innerHTML = `${icono("x", 18)}<span class="solo-lector">${tx("Stop sharing the screen", "Dejar de compartir la pantalla")}</span>`; }); ligar(cerrar, "title", "Stop sharing", "Dejar de compartir"); // i18n-ok: wrapped in tx/ligar
  vista.append(video, cerrar);
  document.body.appendChild(vista);
  for (const el of [vista, cerrar]) el.addEventListener("pointerdown", (e) => e.stopPropagation());
  cerrar.addEventListener("click", () => parar());
  const live = document.createElement("div"), target = document.createElement("span"), stop = document.createElement("button");
  live.id = "pantalla-live"; live.hidden = true; target.setAttribute("role", "status");
  cerrar.className = "lb-btn"; stop.className = "lb-btn lb-primario";
  stop.type = "button"; ligar(stop, "textContent", "Stop", "Parar");
  live.addEventListener("pointerdown", e => e.stopPropagation());
  stop.addEventListener("click", () => parar());
  live.append(target, stop); document.body.appendChild(live);
  function showTarget() {
    const key = estado.pantalla, name = key && (o.nombreDe(key) || key);
    target.textContent = target.title = name ? tx(`Sharing on «${name}»`, `Compartiendo en «${name}»`) : tx("Private preview", "Vista solo para ti");
    live.hidden = !estado.compartiendo;
  }
  alCambiarIdioma(showTarget);

  let flujo: MediaStream | null = null;
  /** What the source of the share on show adds (nothing for a plain screen capture). Lives until the share stops. */
  let extra: Extra | undefined;
  let avisadoSinSonido = false;
  /** Where the share on show was asked to go. */
  let elegida: Destino;
  /** The floating window: only the sharer is there, so a screen capture stays silent and a file is heard from it. */
  const enVentana = (stream: MediaStream) => { if (video.srcObject !== stream) video.srcObject = stream; video.muted = !extra?.soltar; vista.hidden = false; void video.play().catch(() => {}); };
  /** Put the share where it belongs now: on the nearest screen of the world (within reach) or in the floating window.
   * True when the place changed. QA Simposio 2026-11-11: the share follows you — starting it far from the stage put it in
   * the window for good; now walking up to the screen moves it there, and walking away brings the window back. */
  let vetada: { key: string; hasta: number } | null = null; // a screen the server refused: not asked again for a while
  /** This capture stays in my window until I share again: I was not allowed when it began, or the server took it down. */
  let soloYo = false;
  function colocar(stream: MediaStream): boolean {
    const yo = o.yo();
    const libres = soloYo || !puedeAqui(elegida) ? [] : vetada && vetada.hasta > Date.now() ? o.view.pantallas().filter((p) => p.key !== vetada!.key) : o.view.pantallas();
    const destino = elegida === undefined ? (yo ? pantallaMasCercana(yo, libres, PANTALLA_CERCA_M)?.key : null) ?? null : libres.find((p) => p.key === elegida)?.key ?? null;
    if (destino === estado.pantalla && (destino !== null || !vista.hidden)) return false;
    if (estado.pantalla !== null && estado.pantalla !== destino) o.view.pantallaEnVivo(estado.pantalla, null);
    if (destino !== null && o.view.pantallaEnVivo(destino, stream, !!extra?.soltar)) {
      estado.pantalla = destino; video.pause(); video.srcObject = null; vista.hidden = true;
      void o.red?.empezar(destino, stream); // everyone near that screen sees it too
    } else {
      o.red?.parar(); estado.pantalla = null; enVentana(stream);
    }
    return true;
  }
  let vigia: ReturnType<typeof setInterval> | null = null;
  /** `vigente` = nothing was stopped or chosen since it was asked for. What cannot be shown is stopped unused. */
  function mostrar(stream: MediaStream, a: Destino, vigente: boolean, x?: Extra): void {
    const ya = vigente && !estado.compartiendo && !x?.vigilar?.() && !stream.getVideoTracks().some((t) => t.readyState === "ended");
    if (!ya || falta(a)) { for (const t of stream.getTracks()) t.stop(); x?.soltar?.(); if (ya) sinDestino(); return; }
    elegida = a; flujo = stream; extra = x; estado.pantalla = null; vista.hidden = true;
    soloYo = !puedeAqui(a); // a private share never becomes public by itself
    colocar(stream);
    estado.compartiendo = true; estado.veces++; pintar(); showTarget();
    o.decir(soloYo ? tx("In this world only moderators may share on screens: only you see yours, in a window.", "En este mundo solo los moderadores pueden compartir en las pantallas: la tuya la ves solo tú, en una ventana.") : fraseInicio(estado.pantalla === null ? null : o.nombreDe(estado.pantalla) || "pantalla"));
    if (vigia) clearInterval(vigia);
    vigia = setInterval(() => { // runs hidden: others see where your share shows
      if (flujo && falta(elegida)) { parar(tx("the chosen screen is gone", "la pantalla elegida ya no está")); return; }
      const por = flujo && extra?.vigilar?.(); if (por) { parar(por); return; }
      if (!flujo || !colocar(flujo)) return;
      showTarget();
      o.decir(estado.pantalla === null ? tx("You moved away from the screen: your shared screen is back in the window.", "Te has alejado de la pantalla: tu pantalla compartida vuelve a la ventana.") : tx(`Your shared screen now shows on «${o.nombreDe(estado.pantalla) || "screen"}».`, `Tu pantalla compartida se ve ahora en «${o.nombreDe(estado.pantalla) || "pantalla"}».`));
    }, 1000);
    if (!x && !avisadoSinSonido && stream.getAudioTracks().length === 0) {
      avisadoSinSonido = true;
      o.decir(tx("Sharing without sound. To include it, share a browser tab and tick its audio.", "Compartiendo sin sonido. Para incluirlo, comparte una pestaña del navegador y marca su audio."));
    }
    for (const t of stream.getVideoTracks()) t.addEventListener("ended", () => { if (flujo === stream) parar(tx("the browser stopped sharing", "el navegador dejó de compartir")); }, { once: true });
  }
  function parar(por = ""): void {
    if (!estado.compartiendo) return;
    const s = flujo; flujo = null;
    if (vigia) { clearInterval(vigia); vigia = null; }
    if (s) for (const t of s.getTracks()) t.stop();
    o.red?.parar();
    if (estado.pantalla !== null) o.view.pantallaEnVivo(estado.pantalla, null);
    video.pause(); video.srcObject = null; vista.hidden = true;
    extra?.soltar?.(); extra = undefined;
    estado.compartiendo = false; estado.pantalla = null; pintar(); live.hidden = true;
    o.decir(por ? tx(`You stopped sharing your screen (${por}).`, `Has dejado de compartir la pantalla (${por}).`) : tx("You stopped sharing your screen.", "Has dejado de compartir la pantalla."));
  }
  /** The server ended or refused my share on `key` (busy, too far, stopped by a moderator, not allowed, gone): back to the window, and not that screen again for 30 s.
   * `definitivo` (a moderator, or no longer allowed): it stays in the window until I share again. */
  function alPararPropia(key: string, definitivo = false): void {
    if (!flujo || estado.pantalla !== key) return;
    vetada = { key, hasta: Date.now() + 30_000 };
    if (definitivo) soloYo = true;
    o.view.pantallaEnVivo(key, null); estado.pantalla = null;
    enVentana(flujo); showTarget();
  }
  return { mostrar, parar, alPararPropia };
}
