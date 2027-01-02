// canasta — the page's part, loaded with the first hoop: the hoops in the world, the flat-screen HUD (start, aim, throw, score, time;
// the same buttons for touch) and the hoop on your wall that the AR table opens. The server decides every shot.
import type { Camera, Matrix4 } from "three/webgpu";
import { ligar, alCambiarIdioma, tx } from "../../packages/feature/src/idioma.ts";
import { capa, RANGO } from "./capas.ts";
import { teclado } from "./teclado.ts";
import { teclaDeBoton } from "./interruptor-ui.ts";
import { OLEADA_S } from "../../features/canasta/feature.ts";
import type { JuegoAR } from "../../packages/render/src/ar.ts";
import { crearCanastaAR } from "../../packages/render/src/piezas/canasta/canasta.ts";
import type { CanastaAR, crearCanastas3D } from "../../packages/render/src/piezas/canasta/canasta.ts";
import { esParedAR } from "../../packages/render/src/ar.ts";
import { potenciaDe } from "../../packages/render/src/piezas/dardos/dardos-medidas.ts";
import type { canasta as controlador, Sitio, Via } from "../../features/canasta/client.ts";
import { FUERZA_IDEAL } from "../../features/canasta/client.ts";
import { cadaVisible } from "../../packages/client/src/cada-visible.ts"; // principle 2: no repaint wake-ups while the page is hidden
import { boton, botonera, nota } from "./piezas.ts";
import { accesoActividad, enActividades } from "./actividades-datos.ts";
import { esTactil } from "./perfil-aparato.ts";

/** Sideways aim per press (features/canasta `giro`; one step moves the ball about 6 cm). */
const PASO_GIRO = 0.15;
const CSS = `#canasta-hud .barra { position: relative; height: 16px; border-radius: var(--n-r-control); background: var(--n-elev); overflow: hidden; }
#canasta-hud .lleno { width: 0; height: 100%; background: var(--n-accion); }
#canasta-hud .ideal { position: absolute; inset-block: 0; width: 3px; background: var(--n-accion-tinta); border-inline: 1px solid var(--n-contorno); }
#canasta-hud :is(.izq,.der) { flex: none; padding: 0; min-width: 44px; }`;

type Puente = { apta: () => boolean; crear: (hit: Matrix4, cam: Camera) => JuegoAR | null };
let puente: Puente | null = null;
/** For the AR table (apps/plaza/mesa-ar.ts): may it offer the hoop, and the hoop hung where its ray hit a wall. */
export const hayCanastaMesa = (): boolean => !!puente?.apta();
export const crearCanastaMesa = (hit: Matrix4, cam: Camera): JuegoAR | null => (puente?.apta() && esParedAR(hit) ? puente.crear(hit, cam) : null);

export function montarCanasta(o: {
  canasta: typeof controlador;
  view: { canasta3D(): Promise<ReturnType<typeof crearCanastas3D>>; ar: { readonly state: string }; vr: { readonly active: boolean } };
  yo: () => { x: number; z: number } | null;
  hud: HTMLElement;
}) {
  const { canasta, view, hud } = o;
  let tres: ReturnType<typeof crearCanastas3D> | null = null, enAR: CanastaAR | null = null;
  void view.canasta3D().then((t) => { tres = t; t.sitios(canasta.sitios()); });
  const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
  ligar(hud, "aria-label", "Hoops", "Canasta");
  hud.addEventListener("pointerdown", (e) => e.stopPropagation()); // not a joystick touch, nor a camera drag
  hud.innerHTML = `<div class="cabeza"><span class="puntos"></span><span class="tiempo" role="timer"></span></div>
    <div class="barra" aria-hidden="true"><div class="lleno"></div><div class="ideal"></div></div>
    <p class="resultado" role="status" aria-live="polite"></p>`;
  const control = (clase: string, texto = "") => {
    const b = boton(texto, { tipo: clase === "tirar" || clase === "empezar" ? "primario" : undefined });
    b.classList.add(clase); return b;
  };
  const acciones = botonera(control("izq", "◀"), control("empezar"), control("tirar"), control("der", "▶"), control("salir"));
  acciones.classList.add("botones");
  const pista = nota(""), marcador = nota(""); pista.classList.add("pista"); marcador.classList.add("marcador");
  hud.append(acciones, pista, marcador);
  const $ = <T extends HTMLElement>(s: string) => hud.querySelector(s) as T;
  const bTirar = $<HTMLButtonElement>(".tirar"), bEmpezar = $<HTMLButtonElement>(".empezar"), lleno = $<HTMLDivElement>(".lleno");
  $<HTMLDivElement>(".ideal").style.left = `${FUERZA_IDEAL * 100}%`;
  const tactil = esTactil();
  hud.tabIndex = -1;
  hud.addEventListener("keydown", (e) => { if (teclaDeBoton(e)) e.stopPropagation(); });
  // The world action key may be offering another interaction beside the hoop.
  ligar(bEmpezar, "textContent", "Start", "Empezar");
  ligar($(".salir"), "textContent", tactil ? "Leave" : "Leave (Esc)", tactil ? "Salir" : "Salir (Esc)");
  ligar(bTirar, "textContent", tactil ? "Throw" : "Throw (Space)", tactil ? "Tirar" : "Tirar (Espacio)");
  ligar($(".izq"), "ariaLabel", "Aim left (left arrow)", "Apuntar a la izquierda (flecha izquierda)"); ligar($(".der"), "ariaLabel", "Aim right (right arrow)", "Apuntar a la derecha (flecha derecha)");
  ligar(pista, "textContent", "Aim with the arrows. Hold Throw and release at the mark.", "Apunta con las flechas. Mantén pulsado Tirar y suelta en la marca.");

  let giro = 0, desde = -1, via: Via = "raton", cuadro = 0, error = "", enJuego = false;
  const cerca = (): Sitio | undefined => {
    const p = o.yo();
    return p ? canasta.sitios().find((s) => Math.hypot(p.x - s.x, p.z - s.z) <= s.radio + 1.5) : undefined;
  };
  const abierto = () => !hud.hidden;
  const soltarCarga = () => { desde = -1; cancelAnimationFrame(cuadro); };
  const potencia = () => potenciaDe((performance.now() - desde) / 1000);
  const animar = () => { if (desde < 0) return; lleno.style.width = `${potencia() * 100}%`; cuadro = requestAnimationFrame(animar); };
  const cargar = (v: Via) => { if (desde >= 0 || !canasta.tirando()) return; desde = performance.now(); via = v; animar(); };
  const tirar = () => {
    if (desde < 0) return;
    const f = potencia();
    soltarCarga(); lleno.style.width = `${f * 100}%`;
    const r = canasta.lanzar(f, giro, via); responder(r); return r;
  };
  const responder = (r: ReturnType<typeof canasta.jugar>) => { error = r.ok ? "" : r.why; pintar(); };
  const apuntar = (d: number) => { giro = Math.max(-0.45, Math.min(0.45, Math.round((giro + d) * 100) / 100)); pintar(); };
  const empezar = () => { const s = cerca(); if (s && !s.ocupado) responder(canasta.jugar(s.id)); };
  const salir = () => { soltarCarga(); const r = canasta.salir(); responder(r); return r; };
  $(".cabeza").append(accesoActividad("canasta", {
    puede: canasta.tirando, cargar: (_, via) => cargar(via), soltar: tirar, cancelar: soltarCarga,
    potencia, ideal: FUERZA_IDEAL, salir, tiempo: $(".tiempo"),
  }));

  function pintar(): void {
    const e = canasta.estado(), jugando = canasta.tirando(), s = cerca();
    const entrando = hud.hidden || jugando !== enJuego;
    enJuego = jugando;
    hud.hidden = view.ar.state !== "off" || view.vr.active || (!jugando && !s);
    if (hud.hidden) { soltarCarga(); error = ""; }
    const quedan = jugando ? Math.max(0, Math.ceil((e.hasta - performance.now()) / 1000)) : OLEADA_S;
    $(".puntos").textContent = jugando ? tx(`Hoops · ${e.puntos} pts`, `Canasta · ${e.puntos} pts`) : tx("Hoops", "Canasta");
    $(".tiempo").textContent = `${quedan} s`;
    for (const c of [".tirar", ".izq", ".der", ".salir", ".barra", ".pista"]) $(c).hidden = !jugando;
    bEmpezar.hidden = jugando; bEmpezar.disabled = !!s?.ocupado;
    if (entrando && !hud.hidden && !tactil && (document.activeElement === document.body || hud.contains(document.activeElement))) {
      (jugando ? bTirar : bEmpezar.disabled ? hud : bEmpezar).focus({ preventScroll: true });
    }
    const t = e.ultimo, apunta = giro === 0 ? "" : ` · ${giro < 0 ? "◀" : "▶"} ${Math.round(Math.abs(giro) / PASO_GIRO)}`;
    const texto = error || e.aviso || (jugando
      ? (!t ? "" : !t.canasta ? tx("Miss", "Fuera") : t.limpia ? tx(`Clean! +${t.puntos}`, `¡Limpia! +${t.puntos}`) : tx(`Off the rim +${t.puntos}`, `Rebote +${t.puntos}`))
      : e.fin ? tx(`Time! ${e.fin.puntos} points${e.fin.record ? " · record" : ""}`, `¡Fin! ${e.fin.puntos} puntos${e.fin.record ? " · récord" : ""}`)
      : s?.ocupado ? tx("Wait for the other player to finish.", "Espera a que termine quien está tirando.") : tx("Score as many baskets as you can.", "Encesta tantas veces como puedas."));
    const res = $(".resultado"); if (res.textContent !== texto) res.textContent = texto;
    const inicio = !jugando && !tactil && !s?.ocupado && document.activeElement === bEmpezar ? tx(" · Enter to start", " · Intro para empezar") : "";
    marcador.textContent = tx(`Best: ${e.marcador.record}${apunta}`, `Récord: ${e.marcador.record}${apunta}`) + inicio;
    enAR?.rotulo(jugando ? `${e.puntos} · ${quedan} s` : e.fin ? tx(`End: ${e.fin.puntos}`, `Fin: ${e.fin.puntos}`) : tx("Press to play", "Pulsa para jugar"));
  }

  // hold to charge, let go to throw: pointer (mouse, pen, finger) and Space
  bTirar.addEventListener("pointerdown", (e) => { e.preventDefault(); try { bTirar.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer */ } cargar(e.pointerType === "touch" ? "tactil" : "raton"); });
  bTirar.addEventListener("pointerup", tirar);
  bTirar.addEventListener("pointercancel", soltarCarga);
  bTirar.addEventListener("click", (e) => { if (e.detail === 0) { if (desde < 0) cargar("teclado"); else tirar(); } }); // Enter or a screen reader: once to charge, again to throw
  bEmpezar.onclick = empezar;
  $(".izq").onclick = () => apuntar(-PASO_GIRO); $(".der").onclick = () => apuntar(PASO_GIRO);
  $(".salir").onclick = salir;
  const mias = (e: KeyboardEvent) => abierto() && !enActividades() && canasta.tirando() && !e.ctrlKey && !e.metaKey && !e.altKey && !(teclaDeBoton(e) && e.target !== bTirar);
  capa({ id: "canasta", rango: RANGO.modo, abierta: () => canasta.tirando(), cerrar: salir, el: () => hud, pasajera: true });
  teclado.escuchar({
    id: "canasta", capa: RANGO.modo, captura: true, tarde: true, alPerderFoco: soltarCarga,
    pulsar: (e) => {
      if (!mias(e)) return;
      if (e.code === "Space") { if (!e.repeat) cargar("teclado"); }
      else if (e.code === "ArrowLeft") apuntar(-PASO_GIRO);
      else if (e.code === "ArrowRight") apuntar(PASO_GIRO);
      else return;
      e.preventDefault(); e.stopPropagation(); // while playing these keys are the hoop's, not the walk's or the jump's
    },
    soltar: (e) => { if (!enActividades() && e.code === "Space" && desde >= 0 && via === "teclado") { e.preventDefault(); e.stopPropagation(); tirar(); } },
  });

  // ---- the hoop on your wall: the AR table hangs it where its ray hit ----
  const libreRemota = () => canasta.sitios().find((s) => s.remoto && !s.ocupado);
  puente = {
    apta: () => !canasta.tirando() && !!libreRemota(),
    crear: (hit, cam) => {
      const s = libreRemota();
      if (!s) return null;
      const j = crearCanastaAR({
        hit, cam,
        alLanzar: (f, g) => { if (canasta.tirando()) canasta.lanzar(f, g, "ar"); else canasta.jugar(s.id, "pared"); },
        alFin: () => { if (enAR === j) enAR = null; if (canasta.tirando()) canasta.salir(); },
      });
      enAR = j; canasta.jugar(s.id, "pared"); pintar();
      return j;
    },
  };

  canasta.alCambiar((que, t) => {
    if (que === "sitios") tres?.sitios(canasta.sitios());
    if (que === "tiro" && t) { tres?.bola(t); if (t.sitio === canasta.estado().sitio) enAR?.bola(t); }
    else {
      if (que === "estado") error = "";
      if (!canasta.tirando()) { giro = 0; soltarCarga(); lleno.style.width = "0"; }
      pintar();
    }
  });
  alCambiarIdioma(pintar);
  cadaVisible(pintar, 250); // where you stand, and the clock
  pintar();
}
