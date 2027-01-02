// One independent sheet. Closing it only unsubscribes; only an explicit game action can end play.
import { alCambiarIdioma, tx } from "../../packages/feature/src/idioma.ts";
import { abrirLibroEn, dondeEstoy, mapaLibro } from "./libro-contexto.ts";
import { crearDialogo } from "./paneles.ts";
import { el } from "./dom.ts";
import { anadirIconos } from "./iconos.ts";
import { boton, botonera, cabeza, dosPaginas, fila, ic, ilustracion, leer, nota, parrafo, vacio, volverALista } from "./piezas.ts";
import { consultar, tiros, tituloActividades } from "./actividades-datos.ts";
import type { Juego, Juegos, Res, Tiro } from "./actividades-datos.ts";

void import("./actividades.css").catch(() => null);
anadirIconos({ "actividad-balon": '<g fill="none" stroke="currentColor" stroke-width="15"><circle cx="128" cy="128" r="108"/><path d="M20 128H236M128 20V236M52 52Q128 128 52 204M204 52Q128 128 204 204"/></g>' });

// A second release control for the same shot. Aim, strength and the actual throw belong to the HUD.
function cargarTiro(b: HTMLButtonElement, barra: HTMLProgressElement, t: Tiro, responder: (r: Res) => void): () => void {
  let cuadro = 0;
  const pintar = () => { barra.value = t.potencia(); cuadro = requestAnimationFrame(pintar); };
  const iniciar = (e: Event) => {
    if (cuadro || !t.puede()) return;
    t.cargar(e, e instanceof PointerEvent ? (e.pointerType === "touch" ? "tactil" : "raton") : "teclado");
    b.setAttribute("aria-pressed", "true"); pintar();
  };
  const parar = (e?: Event) => {
    if (!cuadro) return;
    cancelAnimationFrame(cuadro); cuadro = 0; b.setAttribute("aria-pressed", "false");
    if (e && t.puede()) { const r = t.soltar(e); if (r) responder(r); }
    else { t.cancelar(); barra.value = 0; }
  };
  const cancelar = () => parar();
  b.addEventListener("pointerdown", e => { if (!e.button) { b.setPointerCapture(e.pointerId); iniciar(e); } });
  b.addEventListener("pointerup", parar);
  for (const evento of ["blur", "pointercancel", "lostpointercapture"]) b.addEventListener(evento, cancelar);
  b.addEventListener("keydown", e => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); if (!e.repeat) iniciar(e); } });
  b.addEventListener("keyup", e => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); parar(e); } });
  b.addEventListener("click", e => { if (e.detail === 0) { if (cuadro) parar(e); else iniciar(e); } });
  return cancelar;
}

export function mostrarActividades(cuerpo: HTMLElement, juegos: Juegos, cerrar: () => void, inicial?: Juego) {
  const { raiz, izq, pag } = dosPaginas(cuerpo, "actividades");
  let elegida = inicial, lista = "", detalle = "", cancelar = () => {};
  const estado = parrafo(""), cifras = nota(""), aviso = nota(""), error = nota("");
  estado.setAttribute("role", "status"); aviso.setAttribute("role", "status"); error.setAttribute("role", "alert");
  const ejecutar = (r: Res, salir = false) => { error.textContent = r.ok ? "" : r.why; if (r.ok && salir) cerrar(); };
  const filas = new Map<Juego, HTMLButtonElement>();
  function pintar() {
    const opciones = consultar(juegos, dondeEstoy());
    const actual = opciones.find(o => o.id === elegida) ?? opciones.find(o => o.jugando) ?? opciones[0];
    const clave = opciones.map(o => o.nombre).join("|");
    if (!actual) {
      cancelar(); lista = detalle = ""; elegida = undefined;
      cuerpo.replaceChildren(vacio("game-controller", tx("There are no activities here.", "Aquí no hay actividades."))); return;
    }
    if (clave !== lista) {
      cuerpo.replaceChildren(raiz); lista = clave; detalle = ""; filas.clear();
      izq.replaceChildren(...cabeza(tx("In this world", "En este mundo"), tituloActividades()));
      for (const o of opciones) {
        const f = fila({ nombre: o.nombre, va: true, datos: { juego: o.id }, alPulsar: () => {
          elegida = o.id; leer(raiz); pintar(); pag.scrollTop = 0;
          const volver = pag.querySelector<HTMLButtonElement>(".lb-volver");
          if (volver?.getClientRects?.().length) volver.focus();
        } });
        filas.set(o.id, f); izq.append(f);
      }
      if (inicial || actual.jugando) leer(raiz);
    }
    elegida = actual.id;
    const { id, nombre, icono, jugando, acciones, sitios, terminar } = actual;
    const tiro = id !== "pesca" && jugando ? tiros[id] : undefined;
    const lanzar = tiro?.puede();
    // Leave focused buttons and pointer capture intact when scores or tension change.
    const forma = JSON.stringify([nombre, jugando, lanzar, acciones.map(a => a.nombre), sitios]);
    if (forma !== detalle) {
      cancelar(); cancelar = () => {}; detalle = forma; error.textContent = "";
      for (const [j, f] of filas) f.setAttribute("aria-current", String(j === id));
      const rotulo = jugando ? tx("In progress", "En marcha") : tx("Where to play", "Dónde jugar");
      const volver = volverALista(raiz, tx("Back to the list", "Volver a la lista"));
      volver.addEventListener("click", () => filas.get(id)?.focus());
      pag.replaceChildren(volver, ...cabeza(rotulo, nombre), ilustracion(ic(icono, 76)));
      if (jugando) {
        const botones = acciones.map(a => boton(a.nombre, { alPulsar: () => ejecutar(a.hacer()) }));
        if (tiro && lanzar) {
          const b = boton(tx("Throw", "Tirar")); b.classList.add("actividades-tiro");
          const fuerza = el("progress", { max: 1, value: 0 }); fuerza.setAttribute("aria-label", tx("Power", "Fuerza"));
          const marca = el("i"); marca.style.left = `${tiro.ideal * 100}%`;
          pag.append(el("div", { className: "actividades-fuerza" }, fuerza, marca));
          const parar = cargarTiro(b, fuerza, tiro, ejecutar); botones.unshift(b);
          const origen = tiro.tiempo;
          if (origen) {
            // Mirror the HUD clock without starting another timer.
            const reloj = nota(""); reloj.setAttribute("role", "timer");
            const copiar = () => { if (reloj.textContent !== origen.textContent) reloj.textContent = origen.textContent; };
            const observador = new MutationObserver(copiar); observador.observe(origen, { childList: true });
            copiar(); pag.append(reloj); cancelar = () => { parar(); observador.disconnect(); };
          } else cancelar = parar;
        }
        if (id !== "pesca") botones.push(boton(tx("Return to game", "Volver al juego"), { alPulsar: cerrar }));
        if (botones.length) pag.append(botonera(...botones));
        pag.append(fila({ nombre: tx("Finish", "Terminar"), icono: "globe-hemisphere-west", va: true, alPulsar: () => ejecutar(terminar(), true) }));
        pag.append(estado, cifras);
      } else {
        pag.append(estado, cifras);
        for (const s of sitios) {
          const marcar = () => {
            const mapa = mapaLibro(), destino = { id: `c:${id}:${s.id}`, nombre: s.nombre, x: s.x, z: s.z };
            if (mapa && (mapa.destino()?.id === destino.id || mapa.marcarDestino(destino))) cerrar();
            else error.textContent = tx("The map is not available yet.", "El mapa aún no está disponible.");
          };
          pag.append(fila({ nombre: s.nombre, sub: s.pista, marca: ic("compass", 20), alPulsar: marcar }));
        }
      }
      pag.append(aviso, error);
    }
    if (estado.textContent !== actual.texto) estado.textContent = actual.texto;
    if (cifras.textContent !== actual.cifras) cifras.textContent = actual.cifras;
    if (aviso.textContent !== actual.aviso) aviso.textContent = actual.aviso;
  }
  pintar();
  const soltar = [juegos.pesca.alCambiar(q => { if (q === "sitios" || q === "estado") pintar(); }),
    juegos.dardos.alCambiar(q => { if (q !== "clavados") pintar(); }), juegos.canasta.alCambiar(q => { if (q !== "tiro") pintar(); })];
  return { pintar, desmontar() { cancelar(); for (const fn of soltar) fn(); } };
}

export function montarActividades(juegos: Juegos) {
  const acceso = el("button", { id: "actividades-abrir", type: "button" });
  document.body.append(el("div", { hidden: true }, acceso)); // an index door, not another item on the HUD
  let vista: ReturnType<typeof mostrarActividades> | undefined;
  const d = crearDialogo({ id: "actividades", titulo: tituloActividades, tecla: "", accion: "actividades", boton: acceso,
    alAbrir() {
      vista?.desmontar(); vista = mostrarActividades(d.cuerpo, juegos, d.cerrar, acceso.dataset.juego as Juego | undefined);
      delete acceso.dataset.juego;
    },
    alCerrar() { if (!d.abierto) { vista?.desmontar(); vista = undefined; d.cuerpo.replaceChildren(); } },
  });
  const volver = boton("", { alPulsar: () => { d.cerrar(); abrirLibroEn("indice"); } });
  volver.classList.add("mc-boton"); volver.replaceChildren(ic("arrow-u-up-left", 20));
  d.dialog.querySelector("header")!.prepend(volver);
  const pie = nota(""), esc = boton("", { alPulsar: d.cerrar }); esc.classList.add("mc-esc");
  d.dialog.append(el("footer", { className: "mc-pie" }, pie, esc));
  alCambiarIdioma(() => {
    acceso.textContent = tituloActividades(); volver.title = tx("Back to the index", "Volver al índice"); volver.setAttribute("aria-label", volver.title);
    pie.textContent = tx("Separate window", "Vista independiente"); esc.textContent = tx("Esc · Back", "Esc · Volver");
    vista?.pintar();
  });
  return d;
}
