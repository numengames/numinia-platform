// pesca on the page (v2, loaded lazily by main.ts with the first fishing spot or float): a HUD that appears only while
// you fish — what is happening («Esperando…», «¡Pica!», the fish's name), a tension bar (red past 80 %), a progress bar,
// a BIG touch button «Recoger» (hold = reel, let go = rest; a tap hooks at the bite) and a small «Soltar». Keyboard: hold
// the main action to reel, the opposite action or Escape to let go. It vibrates at the bite, before a surge and at the catch. When
// the fight ends the HUD stays a few seconds with a clear result: «¡Pescado!» (name, size, rarity, «En tu cesta: N»,
// a short chime, a long buzz) or «Se ha escapado» (why, a low tone). The 3D (pond, rod, line, float, the fish in the
// hand) is view.pesca (packages/render/src/piezas/pesca/pesca.ts). Everything asked goes through the controller
// (features/pesca/client.ts): the server decides. No key fires while typing (teclado.ts).
import { leerPads } from "../../packages/render/src/mandos-leer.ts";
import { teclas } from "./teclas.ts";
import { boton, botonera, nota as ayuda } from "./piezas.ts";
import { accesoActividad, enActividades } from "./actividades-datos.ts";
import { teclado } from "./teclado.ts";
import { capa, RANGO } from "./capas.ts";
import { teclaDeBoton } from "./interruptor-ui.ts";
import { montarPescaManos } from "./pesca-vr.ts"; // N4: the rod in your hand in VR, and a gamepad
import { consejo } from "../../features/pesca/client.ts";
import { esTactil } from "./perfil-aparato.ts"; // U25: touch controls or not, one answer for the whole page
import { avisarRecibido } from "./inventario-resumen.ts"; // v3: the Bolsa button pulses when my fish has gone into the Inventario
import { tx, ligar, alCambiarIdioma } from "../../packages/feature/src/idioma.ts";
import { sonarFase } from "./pesca-sonido.ts"; // the nibble and the bite sound through the page's single door (sonar.ts bridge), once

type Res = { ok: true } | { ok: false; why: string };
type Estado = { fase: "nada" | "espera" | "mordisqueo" | "picada" | "pelea"; sitio: string; desde: number; ventana: number; pez: string; tension: number; progreso: number; arrancada: "no" | "aviso" | "si"; recogiendo: boolean; aviso: string; ultimo: { pez: string; cm: number; rareza: string; total: number; guardado: boolean; color?: string } | null; cesta: { peces: number; mejor: string; mejorCm: number } };
type Sitio = { id: string; nombre: string; x: number; y: number; z: number; radio: number; ocupado: boolean };
type Flotador = { quien: number; x: number; y: number; z: number };
type Captura = { quien: number; pez: string; cm: number; rareza: string; desde: number; guardado: boolean; color?: string };
type Que = "estado" | "flotadores" | "sitios" | "capturas";
type Pesca = { ar(): { disponible: boolean; activo: boolean; sitio: string; radio: number }; estanqueAR(activo: boolean): Res; estado(): Readonly<Estado>; sitios(): Sitio[]; flotadores(): Flotador[]; capturas(): Captura[]; lanzar(sitio?: string): Res; recoger(activo: boolean): Res; pulsar(): Res; soltar(): Res; alCambiar(fn: (que: Que) => void): () => void };
type Manos = Parameters<typeof montarPescaManos>[0];
type Vista = Manos["view"] & { pesca: Manos["view"]["pesca"] & { sitios(l: Sitio[]): void; flotadores(l: Flotador[], yo: number): void; capturas(l: Captura[], yo: number): void; alGuardar(fn: (c: { pez: string; rareza: string; vr: boolean }) => void): () => void; estado(e: { fase: Estado["fase"]; desde: number; tension: number; progreso: number; arrancada: Estado["arrancada"]; texto?: string }): void } };
type Sesion = { entity: number } & Manos["session"];

/** What fishing reads of the Inventario. */
type Bolsa = { estado?: { llena?: boolean }; bolsa?: () => { ocupados: number; huecos: number }; lista?: () => { tipo: string; nombre: string; n: number }[] };

/** How long the result panel stays (ms) after a catch or an escape. */
export const RESULTADO_MS = 4000;
const RAREZA = (r: string): string => (r === "comun" ? tx("common", "común") : r === "rara" ? tx("rare", "rara") : r === "legendaria" ? tx("legendary", "legendaria") : r);
export const cmTexto = (cm: number): string => { const n = String(Math.round(cm * 10) / 10); return `${tx(n, n.replace(".", ","))} cm`; };
/** v3 — the last line of «¡Pescado!»: «rara · A tu Inventario (× 3)» when the server put the fish in the Inventario (how many of
 * that species you now have, if the page already knows), else the old basket line («común · En tu cesta: 3», a full Reserva or no inventario). */
export function notaDePescado(u: { pez: string; rareza: string; guardado: boolean }, cesta: number, cuantos = 0, llena: { ocupados: number; huecos: number } | null = null): string {
  const r = RAREZA(u.rareza);
  if (!u.guardado && llena) return tx(`${r} · Your Backpack is full (${llena.ocupados}/${llena.huecos}): it goes back in the water`, `${r} · Tu Bolsa está llena (${llena.ocupados}/${llena.huecos}): vuelve al agua`); // La Bolsa galáctica has no slot for a new species: the fish goes back, the cesta still counts it
  return u.guardado ? tx(`${r} · To your Inventory${cuantos > 1 ? ` (× ${cuantos})` : ""}`, `${r} · A tu Inventario${cuantos > 1 ? ` (× ${cuantos})` : ""}`) : tx(`${r} · In your basket: ${cesta}`, `${r} · En tu cesta: ${cesta}`);
}

const CSS = ` /* i18n-ok: CSS, no words */
#pesca-hud .que { font-weight: 600; font-size: calc(16px * var(--escala-texto, 1)); }
#pesca-hud .que.picada { text-decoration: underline; text-underline-offset: 3px; }
#pesca-hud .barras { display: grid; grid-template-columns: auto 1fr; align-items: center; gap: var(--n-e2); text-align: left; }
#pesca-hud .barra { height: 12px; border-radius: var(--n-r-control); background: var(--n-elev); overflow: hidden; }
#pesca-hud .barra > i { display: block; height: 100%; width: 0; background: var(--n-hecho); }
#pesca-hud .barra.tension > i { background: var(--n-accion); }
#pesca-hud .barra.tension.alta > i { background: var(--n-grana); }
#pesca-hud .barra.tension.arrancada { outline: 2px solid var(--n-grana); }
#pesca-recoger { flex-grow: 2; }
#pesca-recoger[aria-pressed="true"] { transform: scale(.98); text-decoration: underline; }
#pesca-hud .resultado.pescado .titulo { color: var(--n-hecho); }
#pesca-hud .resultado.escapado .titulo { color: var(--n-grana); }
#pesca-hud .resultado .pez { margin: var(--n-e1) 0; }
#pesca-hud .resultado .pez[data-color]::before { content: ""; display: inline-block; width: .75em; height: .75em; margin-right: .45em; border-radius: 50%; background: var(--pez); border: 2px solid var(--n-texto); vertical-align: -.05em; }
#pesca-hud .barras[hidden] { display: none; }`;

const TEXTO = (fase: Estado["fase"]): string => fase === "espera" ? tx("Waiting… something will bite", "Esperando… algo picará") : fase === "mordisqueo" ? tx("Something is nibbling the bait", "Algo mordisquea el cebo") : fase === "picada" ? tx("BITE! Reel in now", "¡PICA! Recoge ahora") : fase === "pelea" ? tx("Fight: {pez}", "Pelea: {pez}") : "";

export function montarPesca(o: { pesca: Pesca; view: Vista; session: Sesion; hud: HTMLElement; interaccion?: () => Manos["interaccion"]; inventario: () => Bolsa | undefined }) {
  const estilo = document.createElement("style"); estilo.textContent = CSS; document.head.appendChild(estilo);
  const tactil = esTactil();
  const hud = o.hud; hud.tabIndex = -1;
  ligar(hud, "aria-label", "Fishing", "Pesca");
  hud.innerHTML = `<div class="que" role="status"></div>
<div class="resultado" role="status" hidden><div class="titulo"></div><div class="pez lb-p"></div><div class="nota lb-nota"></div></div>
<div class="barras" hidden>
  <div class="barra tension" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i></div>
  <div class="barra progreso" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i></div>
</div>`;
  const recoger = boton("", { tipo: "primario" }), soltar = boton("");
  recoger.id = "pesca-recoger"; soltar.id = "pesca-soltar";
  const fila = botonera(recoger, soltar, accesoActividad("pesca")), pista = ayuda("");
  fila.classList.add("fila"); pista.classList.add("pista"); hud.append(fila, pista);
  const que = hud.querySelector(".que") as HTMLElement, barras = hud.querySelector(".barras") as HTMLElement;
  const resultado = hud.querySelector(".resultado") as HTMLElement, titulo = resultado.querySelector(".titulo") as HTMLElement, pezEl = resultado.querySelector(".pez") as HTMLElement, nota = resultado.querySelector(".nota") as HTMLElement;
  const tension = hud.querySelector(".barra.tension") as HTMLElement, progreso = hud.querySelector(".barra.progreso") as HTMLElement;
  const sedal = ayuda(""), avance = ayuda("");
  tension.before(sedal); progreso.before(avance);
  ligar(sedal, "textContent", "Tension", "Tensión"); ligar(avance, "textContent", "Progress", "Progreso");
  hud.addEventListener("keydown", (e) => { if (teclaDeBoton(e)) e.stopPropagation(); });
  const controles = () => {
    const usar = teclas.etiqueta("usar"), salir = teclas.etiqueta("soltar");
    recoger.textContent = tx("Reel in", "Recoger") + (!tactil && usar ? ` (${usar})` : "");
    soltar.textContent = tx("Leave", "Salir") + (!tactil ? ` (${salir || "Esc"})` : "");
  };
  teclas.alCambiar(controles); alCambiarIdioma(controles);
  ligar(tension, "aria-label", "Line tension", "Tensión del sedal"); ligar(progreso, "aria-label", "Fish brought in", "Pez acercado");
  // how many of this species the Inventario holds now (read loosely, like the sheet does: the page may have no inventario)
  /** The server said «Tu Bolsa está llena» for the last refusal: how full it is, else null (no inventario, or the fish was kept). */
  const bolsaLlena = (): { ocupados: number; huecos: number } | null => { try { const inv = o.inventario(); return inv?.estado?.llena ? inv.bolsa?.() ?? null : null; } catch { return null; } };
  const enLaBolsa = (pez: string): number => { try { const inv = o.inventario(); return (inv?.lista?.() ?? []).filter((x) => x.tipo === "captura" && x.nombre === pez).reduce((s, x) => s + x.n, 0); } catch { return 0; } };
  const vibrar = (p: number | number[]) => { try { (navigator as Navigator & { vibrate?: (p: number | number[]) => boolean }).vibrate?.(p); } catch { /* not every browser lets a page vibrate */ } };
  const barra = (el: HTMLElement, v: number) => { (el.firstElementChild as HTMLElement).style.width = `${Math.max(0, Math.min(100, v))}%`; el.setAttribute("aria-valuenow", String(Math.round(v))); };

  // N4 on a phone: the HUD leaves the right column free (the action buttons: «Saltar», the touch bar's «Recoger»…)
  const hacerSitio = () => {
    const a = document.getElementById("acciones")?.getBoundingClientRect();
    const libre = a && a.width > 0 ? Math.max(0, innerWidth - a.left) + 8 : 0;
    if (!libre || innerWidth - libre < 240) { hud.style.left = hud.style.right = hud.style.width = hud.style.transform = ""; return; }
    Object.assign(hud.style, { left: "8px", right: `${Math.round(libre)}px`, width: "auto", transform: "none" });
  };
  addEventListener("resize", () => { if (tactil && !hud.hidden) hacerSitio(); });
  const pistaDe = (e: Estado) => {
    if (!tactil && leerPads().some((g) => !!g?.connected)) return tx("A or RT to reel in · B to leave", "A o RT para recoger · B para salir");
    if (e.fase === "pelea") return e.tension >= 80 || e.arrancada !== "no"
      ? tx("Release the button until the tension drops.", "Suelta el botón hasta que baje la tensión.")
      : tx("Hold to reel in. Release to ease the tension.", "Mantén pulsado para recoger. Suelta para aflojar.");
    return e.fase === "picada" ? tx("Press once to hook the fish.", "Pulsa una vez para enganchar el pez.") : tx("Press Reel in when the fish bites.", "Pulsa Recoger cuando pique.");
  };
  addEventListener("gamepadconnected", () => pintar()); addEventListener("gamepaddisconnected", () => pintar());
  let fase: Estado["fase"] = "nada", arrancada: Estado["arrancada"] = "no", manteniendo = false, resultadoHasta = 0, temporizador: ReturnType<typeof setTimeout> | null = null;
  const mostrarResultado = (clase: "pescado" | "escapado", t: string, p: string, n: string, guardado = false, color = "") => {
    resultado.className = `resultado ${clase}${guardado ? " guardado" : ""}`; titulo.textContent = t; pezEl.textContent = p; nota.textContent = n;
    // a world's own fish shows its colour next to its name (a dot with a white rim: a dark brand colour still reads on the dark panel)
    if (/^#[0-9a-fA-F]{6}$/.test(color)) { pezEl.dataset.color = color; pezEl.style.setProperty("--pez", color); } else { delete pezEl.dataset.color; pezEl.style.removeProperty("--pez"); }
    resultadoHasta = performance.now() + RESULTADO_MS;
    if (temporizador) clearTimeout(temporizador);
    temporizador = setTimeout(() => { temporizador = null; pintar(); }, RESULTADO_MS + 20);
  };
  // every sound that plays is also written to hud.dataset.sonidos (last 8, comma separated): the e2e reads it, there is no mic in a test
  const registro: string[] = [];
  const anotar = (que: string) => { registro.push(que); if (registro.length > 8) registro.shift(); hud.dataset.sonidos = registro.join(","); };
  const pintar = () => {
    const e = o.pesca.estado();
    if (e.fase !== fase) {
      const suena = sonarFase(fase, e.fase); // the nibble ticks and the bite knocks, at the server's moment, in VR and on a flat screen
      if (suena) anotar(suena);
      if (e.fase === "picada") vibrar(80);
      if (e.fase === "pelea") vibrar([40, 30, 40]);
      if (fase === "nada") { resultadoHasta = 0; controles(); }
      if (e.fase === "nada" && fase !== "nada") { // the fight just ended: say clearly how
        manteniendo = false;
        if (e.ultimo && /^(Has pescado|You caught:)/.test(e.aviso)) {
          mostrarResultado("pescado", tx("Caught!", "¡Pescado!"), `🐟 ${e.ultimo.pez} · ${cmTexto(e.ultimo.cm)}`, notaDePescado(e.ultimo, e.cesta.peces, enLaBolsa(e.ultimo.pez), bolsaLlena()), e.ultimo.guardado, e.ultimo.color ?? "");
          vibrar([60, 40, 60, 40, 220]); // the catch sounds from the SERVER (pesca-cobrar), for everyone nearby, me too
        } else if (e.aviso && !/^(Has recogido|You reeled in)/.test(e.aviso)) {
          mostrarResultado("escapado", tx("It got away", "Se ha escapado"), e.aviso.replace(/\.$/, ""), tx("Cast the rod again", "Vuelve a lanzar la caña"));
          vibrar(120); // an escape is silent: the slack line and the panel say it
        }
      }
      fase = e.fase;
    }
    const pescando = e.fase !== "nada", conResultado = !pescando && performance.now() < resultadoHasta;
    hud.hidden = !pescando && !conResultado;
    if (tactil && !hud.hidden) hacerSitio();
    resultado.hidden = !conResultado;
    const inicio = fila.hidden || !que.textContent;
    que.hidden = !pescando; fila.hidden = !pescando; pista.hidden = !pescando;
    recoger.disabled = fase === "espera" || fase === "mordisqueo";
    if (!tactil && pescando && (inicio || fase === "picada") && (document.activeElement === document.body || document.activeElement === hud)) {
      (recoger.disabled ? hud : recoger).focus({ preventScroll: true });
    }
    if (e.arrancada === "aviso" && arrancada !== "aviso") vibrar(30);
    arrancada = e.arrancada;
    const texto = consejo(e); // N4: what to do now, not just the phase («¡Afloja, que se rompe el sedal!»)
    const estado = texto || TEXTO(e.fase).replace("{pez}", e.pez);
    if (que.textContent !== estado) que.textContent = estado;
    const consejoActual = e.aviso || pistaDe(e);
    if (pista.textContent !== consejoActual) pista.textContent = consejoActual;
    que.classList.toggle("picada", e.fase === "picada");
    barras.hidden = e.fase !== "pelea";
    barra(tension, e.tension); barra(progreso, e.progreso);
    tension.classList.toggle("alta", e.tension >= 80);
    tension.classList.toggle("arrancada", e.arrancada !== "no");
    recoger.setAttribute("aria-pressed", String(e.recogiendo));
    o.view.pesca.estado({ fase: e.fase, desde: e.desde, tension: e.tension, progreso: e.progreso, arrancada: e.arrancada, texto });
  };
  const yo = () => o.session.entity;
  o.pesca.alCambiar((que) => {
    if (que === "estado") pintar();
    else if (que === "flotadores") o.view.pesca.flotadores(o.pesca.flotadores(), yo());
    else if (que === "capturas") o.view.pesca.capturas(o.pesca.capturas(), yo());
    else o.view.pesca.sitios(o.pesca.sitios());
  });
  // v3: my fish (after it flew to the camera, or popped at the hand in VR) is in the Inventario: the Bolsa button pulses with a «+1»;
  // in VR the page's own note says it too (view.vr.nota is the existing wrist/VR note path; nothing new is built there)
  o.view.pesca.alGuardar((c) => { avisarRecibido("+1"); if (c.vr) o.view.vr.nota?.(tx(`${c.pez} → to your Inventory`, `${c.pez} → a tu Inventario`)); hud.dataset.guardados = String(Number(hud.dataset.guardados ?? 0) + 1); });
  o.view.pesca.sitios(o.pesca.sitios()); o.view.pesca.flotadores(o.pesca.flotadores(), yo()); o.view.pesca.capturas(o.pesca.capturas(), yo()); pintar();

  // the big button: hold = reel, let go = rest (pointer capture so a finger that slides off still lets go)
  const responder = (r: Res) => { if (!r.ok) pista.textContent = r.why; };
  const tirar = () => {
    if (recoger.disabled || manteniendo) return;
    const r = o.pesca.recoger(true); manteniendo = r.ok; responder(r);
  };
  const soltarMantenido = () => {
    if (!manteniendo) return;
    manteniendo = false;
    if (fase !== "nada") responder(o.pesca.recoger(false));
  };
  const salir = () => {
    if (fase === "nada") { resultadoHasta = 0; pintar(); return; }
    soltarMantenido(); responder(o.pesca.soltar());
  };
  capa({ id: "pesca", rango: RANGO.modo, abierta: () => !hud.hidden, cerrar: salir, el: () => hud, pasajera: true });
  recoger.addEventListener("pointerdown", ev => { ev.preventDefault(); ev.stopPropagation(); recoger.setPointerCapture(ev.pointerId); tirar(); });
  for (const evento of ["pointerup", "pointercancel", "lostpointercapture", "blur"]) recoger.addEventListener(evento, soltarMantenido);
  recoger.addEventListener("keydown", e => { if (teclaDeBoton(e)) { e.preventDefault(); if (!e.repeat) tirar(); } });
  recoger.addEventListener("keyup", e => { if (teclaDeBoton(e)) soltarMantenido(); });
  recoger.addEventListener("click", e => { if (e.detail === 0) responder(o.pesca.pulsar()); });
  soltar.addEventListener("pointerdown", ev => ev.stopPropagation());
  soltar.addEventListener("click", salir);
  teclado.escuchar({
    id: "pesca", capa: RANGO.modo, tarde: true, captura: true,
    pulsar: (e) => {
      if (fase === "nada" || enActividades() || e.ctrlKey || e.metaKey || e.altKey || teclaDeBoton(e)) return;
      const usar = teclas.es(e, "usar");
      if (!usar && !teclas.es(e, "soltar")) return;
      e.preventDefault();
      if (!e.repeat) { if (usar) tirar(); else salir(); }
      return true;
    },
    alPerderFoco: soltarMantenido,
  });
  teclado.escuchar({ id: "pesca:usar", capa: RANGO.modo, tarde: true, accion: "usar", soltar: soltarMantenido });
  const manos = montarPescaManos({ pesca: o.pesca, view: o.view, session: o.session, get interaccion() { return o.interaccion?.(); } });
  return { pintar, manos };
}
