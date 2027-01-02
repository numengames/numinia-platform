// Gestures: the action bar opens the social list. Holding G, a finger or Y still selects a favourite by direction;
// the eight rows are in clockwise order. Release without aiming to use arrows, Enter, 1–8 or a tap. Tapping G waves.
// F or the pin beside a row changes the favourites saved on this device. While choosing, world keys do nothing: walking
// would end the move you are choosing. The arithmetic (slices, dead zone, favourites) is packages/client/src/rueda.ts.
// main.ts passes the gestures of features/gestos/client.ts (only composition roots import features/).
import { RANGO, capa } from "./capas.ts";
import { teclas } from "./teclas.ts";
import { alMuestrear, mandos as mandosDe } from "./dueno-mando.ts";
import { leerPads } from "../../packages/render/src/mandos-leer.ts";
import "./rueda.css";
import { ZONA_MUERTA_PALANCA, alternarFavorito, anillos, esToque, leerFavoritos, porcionDe, siguiente } from "../../packages/client/src/rueda.ts";
import { escribiendo } from "./escribiendo.ts";
import { el } from "./dom.ts";
import { boton, fila, ic, nota, pestanas, vacio } from "./piezas.ts";
import { botonCerrar } from "./cerrar.ts";
import { vestirMarco } from "./marco-casa.ts";
import { alCambiarIdioma, ligar, tx } from "../../packages/feature/src/idioma.ts";
import { esTactil } from "./perfil-aparato.ts"; // U25: the page's one answer to «touch controls or not»
import { teclado } from "./teclado.ts";
import { nombreGrupo, textoGesto } from "./rueda-textos.ts";

type Mov = { id: string; nombre: string; grupo: string; describe: string; modo: string };
type Res = { ok: true } | { ok: false; why: string };
export type Gestos = {
  lista: readonly Mov[]; grupos: readonly { id: string; nombre: string }[];
  hacer(id: string): Res; parar(): Res; abrirRueda: null | (() => void);
};
type Anillo = { id: string; nombre: string; ranuras: (Mov | null)[] };

const GUARDA = "numinia.rueda.favoritos";
const DIRECCIONES = ["↑", "↗", "→", "↘", "↓", "↙", "←", "↖"];
const BOTON_Y = 3, BOTON_A = 0, BOTON_B = 1, BOTON_LB = 4, BOTON_RB = 5, CRUZ_IZQ = 14, CRUZ_DER = 15;

export function montarRueda(o: { gestos: Gestos; favoritosIniciales: readonly string[]; haciendo: () => string | null; aviso: (t: string) => void; puede: () => boolean;
  /** t_3f0e5846: the move the person is pointing at (id), so the page fetches its files while they decide and the first time it
   *  plays it does not wait; only that one (the ring's eight would be ~1 MB nobody asked for). Called on every redraw with a move marked. */
  alVer?: (id: string) => void;
  /** The touch button the façade (rueda-puerta.ts) already put in the bar; this piece adopts it. */
  boton?: HTMLButtonElement;
  /** What the person is still holding as this piece lands: G (since when, where the mouse was) and the pad's Y. */
  pulsado?: { g?: { desde: number; x?: number; y?: number }; y: number; botonY: boolean } }) {
  const g = o.gestos;
  const porId = new Map(g.lista.map((m) => [m.id, m]));
  const conocidos = g.lista.map((m) => m.id);
  let favs = leerFavoritos(guardado(), conocidos, o.favoritosIniciales);
  const grupos: Anillo[] = g.grupos.flatMap((gr) => anillos(g.lista.filter((m) => m.grupo === gr.id)).map((ranuras, k, todos) => ({ id: `${gr.id}${k ? `-${k + 1}` : ""}`, get nombre() { return nombreGrupo(gr.id, gr.nombre) + (todos.length > 1 ? ` ${k + 1}` : ""); }, ranuras })));
  const anillo = (k: number): Anillo => (k === 0 ? { id: "favoritos", nombre: tx("Favourites", "Favoritos"), ranuras: favs.map((id) => (id ? porId.get(id) ?? null : null)) } : grupos[k - 1]);
  const nAnillos = grupos.length + 1;

  const tactil = esTactil();
  const raiz = el("div", { id: "rueda", className: "panel-j5 comunicacion", hidden: true });
  raiz.setAttribute("role", "dialog"); raiz.setAttribute("aria-labelledby", "rueda-titulo"); raiz.setAttribute("aria-describedby", "rueda-ayuda");
  const titulo = ligar(el("h2", { id: "rueda-titulo", tabIndex: -1 }), "textContent", "Gestures", "Gestos");
  const cierre = botonCerrar(), parar = boton(""), favoritos = boton("", { icono: "push-pin", alPulsar: () => irA(actual ? 0 : 1) });
  cierre.addEventListener("click", cerrar);
  favoritos.classList.add("mc-boton");
  ligar(favoritos, "aria-label", "Favourites", "Favoritos"); ligar(favoritos, "title", "Favourites", "Favoritos");
  ligar(parar, "textContent", "Stop", "Parar");
  const ayuda = ligar(el("p", { id: "rueda-ayuda", className: "solo-lector" }), "textContent",
    "Left and right: choose. Up and down: group. Enter or 1 to 8: perform. F: favourite. 0: stop. Escape: close.",
    "Izquierda y derecha: elegir. Arriba y abajo: grupo. Intro o del 1 al 8: hacer. F: favorito. 0: parar. Escape: cerrar.");
  const estado = nota(""); estado.classList.add("estado"); estado.setAttribute("role", "status");
  const categorias = el("div"), ranuras = el("div", { className: "disco" }); ranuras.setAttribute("role", "group");
  const cuerpo = el("div", { className: "cuerpo" }, categorias, ranuras, estado, ayuda);
  raiz.append(el("header", {}, titulo, parar, favoritos, cierre), cuerpo);
  vestirMarco(raiz, { marco: "otro" });
  document.body.appendChild(raiz);
  const botones: HTMLButtonElement[] = [];

  // ---- state ----
  let abierta = false, actual = 0, marcada = -1;
  let sujeta: null | { por: "tecla" | "dedo" | "mando"; x0: number; y0: number; desde: number; movido: boolean; id?: number } = null;
  let antesFoco: Element | null = null;
  capa({ id: "rueda", rango: RANGO.tecla - 1, abierta: () => abierta, cerrar: () => cerrar(), el: () => raiz });
  alCambiarIdioma(() => { if (abierta) { pintar(); marcar(marcada); } });

  function guardado(): string | null { try { return localStorage.getItem(GUARDA); } catch { return null; } }
  function guardar(): void { try { localStorage.setItem(GUARDA, JSON.stringify(favs)); } catch { /* private mode: they last this visit */ } }
  const decir = (t: string) => { estado.textContent = t; }; // role=status announces feedback inside the panel

  function pintar(): void {
    const a = anillo(actual), ahora = o.haciendo();
    const grupo = pestanas({ rotulo: tx("Gesture groups", "Grupos de gestos"), elegida: String(actual),
      opciones: grupos.map((gr, i) => ({ id: String(i + 1), texto: gr.nombre })), alElegir: (k) => irA(Number(k)) });
    categorias.replaceChildren(grupo.el);
    favoritos.setAttribute("aria-pressed", String(!actual));
    favoritos.replaceChildren(ic(actual ? "push-pin" : "push-pin-slash", 18));
    parar.hidden = !ahora;
    ranuras.setAttribute("aria-label", a.nombre);
    botones.length = 0;
    ranuras.replaceChildren();
    a.ranuras.forEach((mov, i) => {
      if (!mov) return;
      const m = textoGesto(mov), fav = favs.includes(mov.id);
      const b = fila({ icono: "hand-waving", nombre: m.nombre, va: true, datos: { id: mov.id }, alPulsar: () => hacer(i),
        marca: !actual || sujeta ? `${i + 1} ${DIRECCIONES[i]}` : undefined,
        sub: ahora === mov.id ? tx("In progress. Walking also stops it.", "En curso. Andar también lo para.") : undefined });
      b.title = `${m.describe} · ${i + 1}`;
      b.setAttribute("aria-keyshortcuts", `${i + 1} F`);
      b.setAttribute("aria-label", `${m.nombre}. ${m.describe}${fav ? tx(". In favourites", ". En favoritos") : ""}${ahora === mov.id ? tx(". You are doing it", ". Lo estás haciendo") : ""}`);
      b.addEventListener("focus", () => { if (marcada !== i) marcar(i, false); });
      b.addEventListener("pointerenter", () => { if (!sujeta) o.alVer?.(mov.id); });
      botones[i] = b;
      const pin = boton("", { icono: fav ? "push-pin-slash" : "push-pin", alPulsar: () => { marcada = i; alternar(); } });
      pin.title = fav ? tx(`Remove ${m.nombre} from favourites (F)`, `Quitar ${m.nombre} de favoritos (F)`) : tx(`Pin ${m.nombre} (F)`, `Fijar ${m.nombre} en favoritos (F)`);
      pin.setAttribute("aria-label", pin.title);
      ranuras.append(el("div", { className: "rueda-fila" }, b, pin));
    });
    if (!botones.length) ranuras.append(vacio("push-pin", tx("No favourites yet.", "Aún no tienes favoritos."), tx("Choose a group and pin a gesture.", "Elige un grupo y fija un gesto con la chincheta.")));
  }
  function marcar(i: number, foco = true): void {
    marcada = i;
    const m = anillo(actual).ranuras[i];
    if (m) o.alVer?.(m.id);
    // Each row and its pin are real buttons. Tab visits them in reading order; arrows remain shortcuts.
    botones.forEach((b, k) => b.setAttribute("aria-current", String(!!sujeta && k === i)));
    if (foco && !sujeta) (botones[i] ?? favoritos).focus();
  }
  const ocupada = (i: number) => !!anillo(actual).ranuras[i];
  const primera = () => siguiente(-1, 1, ocupada);
  function irA(k: number): void {
    actual = ((k % nAnillos) + nAnillos) % nAnillos;
    marcada = sujeta ? -1 : primera();
    estado.textContent = "";
    pintar(); cuerpo.scrollTop = 0; marcar(marcada, !sujeta);
  }

  function abrir(por: "tecla" | "dedo" | "mando" | "clic" | "barra", x = innerWidth / 2, y = innerHeight / 2, id?: number): void {
    if (abierta || !o.puede()) return;
    abierta = true; antesFoco = document.activeElement;
    sujeta = por === "clic" || por === "barra" ? null : { por, x0: x, y0: y, desde: performance.now(), movido: false, id };
    raiz.hidden = false; raiz.classList.toggle("sujeta", !!sujeta); document.body.classList.add("rueda-abierta");
    irA(por === "barra" ? 1 : 0);
    if (por === "barra") titulo.focus({ preventScroll: true });
  }
  function cerrar(): void {
    if (!abierta) return;
    abierta = false; sujeta = null; marcada = -1;
    raiz.hidden = true; document.body.classList.remove("rueda-abierta");
    if (antesFoco instanceof HTMLElement && raiz.contains(document.activeElement)) antesFoco.focus({ preventScroll: true });
    else if (raiz.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
  }
  function hacer(i: number): void {
    if (!abierta || !o.puede()) return;
    const m = anillo(actual).ranuras[i];
    if (!m) return;
    const r = g.hacer(m.id);
    if (!r.ok) { decir(r.why); marcar(i); return; } // stays open: the person sees why
    cerrar();
    o.aviso(tx(`Doing: ${textoGesto(m).nombre}`, `Haces: ${m.nombre}`));
  }
  function alternar(): void {
    const m = marcada >= 0 ? anillo(actual).ranuras[marcada] : null;
    if (!m) return;
    const r = alternarFavorito(favs, m.id);
    if (r.lleno) { decir(tx("Favourites full: remove one first (go to Favourites and press F on it).", "Favoritos llenos: quita uno antes (ve a Favoritos y pulsa F sobre él).")); return; }
    favs = r.favs; guardar();
    const { nombre } = textoGesto(m);
    decir(r.puesto ? tx(`${nombre}: in favourites`, `${nombre}: en favoritos`) : tx(`${nombre}: out of favourites`, `${nombre}: fuera de favoritos`));
    if (actual === 0 && !r.puesto) marcada = siguiente(marcada, 1, ocupada);
    pintar(); marcar(marcada);
  }
  parar.addEventListener("click", () => { if (!o.puede()) return; const r = g.parar(); if (!r.ok) decir(r.why); else { cerrar(); o.aviso(tx("You stop", "Paras")); } });
  g.abrirRueda = () => abrir("barra");

  // Direction is always relative to where the hold started, not the position of the list.
  function apuntar(dx: number, dy: number, zona?: number): void {
    const i = porcionDe(dx, dy, zona);
    if (sujeta && i >= 0) sujeta.movido = true;
    const j = i >= 0 && ocupada(i) ? i : -1;
    if (j !== marcada) marcar(j, false);
  }
  addEventListener("pointermove", (e) => {
    if (!abierta) return;
    if (sujeta && sujeta.por !== "mando" && (sujeta.id === undefined || sujeta.id === e.pointerId)) return apuntar(e.clientX - sujeta.x0, e.clientY - sujeta.y0);
  });
  const soltar = (): void => {
    if (!sujeta) return;
    const elegida = sujeta.movido && marcada >= 0;
    sujeta = null; raiz.classList.remove("sujeta");
    if (elegida) hacer(marcada);
    else { marcada = primera(); marcar(marcada); } // let go without pointing: it stays open for keys, clicks and taps
  };
  addEventListener("pointerup", (e) => { if (sujeta && sujeta.por === "dedo" && sujeta.id === e.pointerId) soltar(); });
  addEventListener("pointercancel", (e) => { if (sujeta && sujeta.por === "dedo" && sujeta.id === e.pointerId) { sujeta = null; cerrar(); } });
  addEventListener("blur", () => { if (sujeta) { sujeta = null; raiz.classList.remove("sujeta"); } });
  // outside the wheel, a click closes it (the world under it is still there)
  addEventListener("pointerdown", (e) => { if (abierta && !sujeta && !raiz.contains(e.target as Node) && (e.target as Element)?.id !== "rueda-boton") cerrar(); }, true);

  // ---- keys: G held opens, G tapped waves; while open the wheel owns the keyboard (capture: before the world) ----
  let gAbajo = -1, gTemporizador: ReturnType<typeof setTimeout> | undefined;
  teclado.escuchar({ id: "rueda", capa: RANGO.tecla - 1, captura: true, propio: true, enCampo: true, pulsar: (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey || !o.puede()) return;
    if (!abierta) {
      if (!teclas.es(e, "gestos") || escribiendo(e) || document.body.classList.contains("construyendo")) return; // building: G moves things
      if (e.repeat) return;
      gAbajo = performance.now();
      clearTimeout(gTemporizador);
      gTemporizador = setTimeout(abrirSujeta, 220);
      return;
    }
    if (escribiendo(e)) return;
    const k = e.code;
    let usada = true;
    if (k === "ArrowRight") marcar(siguiente(marcada, 1, ocupada));
    else if (k === "ArrowLeft") marcar(siguiente(marcada, -1, ocupada));
    else if (k === "ArrowDown" || k === "PageDown") irA(actual + 1);
    else if (k === "ArrowUp" || k === "PageUp") irA(actual - 1);
    else if (/^(Digit|Numpad)[1-8]$/.test(k)) hacer(Number(k.slice(-1)) - 1);
    else if (k === "Digit0" || k === "Numpad0") parar.click();
    else if ((k === "Enter" || k === "Space" || k === "NumpadEnter") && !e.repeat) {
      const t = document.activeElement;
      if (t instanceof HTMLButtonElement && raiz.contains(t) && !botones.includes(t)) t.click(); // a tab, the pin, «Parar»
      else if (marcada >= 0) hacer(marcada);
    } else if (k === "KeyF" && !e.repeat) alternar();
    else if (k === "Tab") { atrapar(e); usada = false; }
    else if (teclas.es(e, "gestos")) { /* the held key itself */ }
    else usada = false;
    if (usada) e.preventDefault();
    e.stopImmediatePropagation(); // no world key while choosing (walking would end the move)
  }, soltar: (e) => {
    if (!teclas.es(e, "gestos") || gAbajo < 0) return;
    const abajo = gAbajo; gAbajo = -1; clearTimeout(gTemporizador);
    if (!o.puede()) return cerrar();
    if (abierta && sujeta?.por === "tecla") { e.stopImmediatePropagation(); soltar(); return; }
    if (!abierta && esToque(abajo, performance.now()) && !escribiendo(e)) { const r = g.hacer("saludar"); if (!r.ok) o.aviso(r.why); }
  } });
  let ultimoX = innerWidth / 2, ultimoY = innerHeight / 2;
  function abrirSujeta(): void { if (gAbajo >= 0) abrir("tecla", ultimoX, ultimoY); }
  const heredada = o.pulsado?.g;
  if (heredada) {
    gAbajo = heredada.desde; ultimoX = heredada.x ?? ultimoX; ultimoY = heredada.y ?? ultimoY;
    gTemporizador = setTimeout(abrirSujeta, Math.max(0, 220 - (performance.now() - gAbajo)));
  }
  addEventListener("pointermove", (e) => { if (!abierta) { ultimoX = e.clientX; ultimoY = e.clientY; } }, { passive: true });
  function atrapar(e: KeyboardEvent): void { // Tab stays inside the wheel while it is open
    const f = [...raiz.querySelectorAll<HTMLButtonElement>("button")].filter((b) => !b.hidden && !b.disabled && b.offsetParent !== null && (b.tabIndex >= 0));
    if (!f.length) return;
    const i = f.indexOf(document.activeElement as HTMLButtonElement);
    const j = e.shiftKey ? (i <= 0 ? f.length - 1 : i - 1) : (i < 0 || i === f.length - 1 ? 0 : i + 1);
    e.preventDefault(); f[j].focus();
  }

  // ---- touch: a «Movimientos» button; a tap opens it, a finger dragged from it picks and lets go to make the move ----
  if (tactil) {
    const b = o.boton ?? document.createElement("button");
    b.type = "button"; b.id = "rueda-boton"; ligar(b, "textContent", "Gestures", "Gestos"); ligar(b, "title", "Gestures: tap, or slide and let go", "Gestos: toca, o desliza y suelta");
    b.setAttribute("aria-haspopup", "dialog");
    b.addEventListener("pointerdown", (e) => { e.stopPropagation(); e.preventDefault(); if (abierta) return cerrar(); abrir("dedo", e.clientX, e.clientY, e.pointerId); }); // not a joystick touch
    b.addEventListener("click", (e) => { if (e.detail === 0) abrir("clic"); }); // screen readers click
    if (!o.boton) document.getElementById("acciones")?.prepend(b);
  }
  raiz.addEventListener("pointerdown", (e) => e.stopPropagation()); // a finger on the wheel is not the joystick nor the camera

  // ---- gamepad: hold Y, push the left stick, let go; A makes the marked one, B closes, LB/RB change ring ----
  // Y held opens the wheel; a tap is the card (mando.ts). A Y already down when this piece lands is not a new press.
  let antes: boolean[] = [], yDesde = o.pulsado?.y ?? 0;
  antes[BOTON_Y] = !!o.pulsado?.botonY;
  const leer = () => { for (const p of mandosDe("rueda")) if (p?.connected) return p; return null; };
  alMuestrear(() => {
    const p = leer();
    if (!p) return;
    const ya = p.buttons.map((b) => b.pressed), pulsado = (i: number) => ya[i] && !antes[i], suelto = (i: number) => !ya[i] && antes[i];
    if (!abierta) {
      if (!ya[BOTON_Y]) yDesde = 0;
      else if (pulsado(BOTON_Y)) yDesde = performance.now();
      else if (yDesde && !esToque(yDesde, performance.now())) { yDesde = 0; abrir("mando"); }
    } else if (abierta) {
      if (sujeta?.por === "mando") apuntar(p.axes[0] ?? 0, p.axes[1] ?? 0, ZONA_MUERTA_PALANCA);
      if (suelto(BOTON_Y) && sujeta?.por === "mando") soltar();
      else if (pulsado(BOTON_A) && marcada >= 0) hacer(marcada);
      else if (pulsado(BOTON_B)) cerrar();
      else if (pulsado(BOTON_RB)) irA(actual + 1);
      else if (pulsado(BOTON_LB)) irA(actual - 1);
      else if (pulsado(CRUZ_DER)) marcar(siguiente(marcada, 1, ocupada));
      else if (pulsado(CRUZ_IZQ)) marcar(siguiente(marcada, -1, ocupada));
    }
    antes = ya;
  });

  return {
    /** While open the page reads no movement (keys, stick) and no jump: choosing must not walk. */
    abierta: () => abierta,
    abrir: (origen: "clic" | "barra" = "clic") => abrir(origen),
    cerrar,
    // Both gate edges cancel a pending tap/hold. Sample Y here too: it may have gone down since the last poll.
    descartar() {
      clearTimeout(gTemporizador); gAbajo = -1; cerrar();
      antes = leerPads().find((g) => g?.connected)?.buttons.map((b) => b.pressed) ?? [];
    },
    /** For checks and agents: rings, the marked slice, the favourites. */
    estado: () => ({ abierta, anillo: anillo(actual).id, marcada, favoritos: [...favs], anillos: Array.from({ length: nAnillos }, (_, k) => ({ id: anillo(k).id, nombre: anillo(k).nombre, ranuras: anillo(k).ranuras.map((m) => m?.id ?? null) })) }),
    irA, marcar: (i: number) => marcar(i), alternarFavorito: alternar,
  };
}
