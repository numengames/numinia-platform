// The bell keeps the session's notices. Only the newest one is shown over the world;
// the live regions and the director's actual reply buttons still belong to their senders.
import { SEGUNDOS_AL_CAMBIAR } from "../../packages/client/src/densidad.ts";
import { tx, alCambiarIdioma } from "../../packages/feature/src/idioma.ts";
import { el } from "./dom.ts";
import { abrirEntrada, disponible, ENTRADAS } from "./indice-juego.ts";
import { rotularBoton } from "./menu-secciones-ui.ts";
import { teclaDeBoton } from "./interruptor-ui.ts";
import { alAnunciar, crearDialogo } from "./paneles.ts";
import { boton as accion, cabeza, dosPaginas, fila, leer, nota, parrafo, pestanas, vacio, volverALista } from "./piezas.ts";
import { teclas } from "./teclas.ts";
import { observarAvisos } from "./zona-avisos.ts";

let retirar: ((texto: string) => void) | null = null;
/** Retracting a stale message never erases it from history or interrupts speech. */
export function retirarAviso(texto: string): void { retirar?.(texto.trim()); }

export function montarAvisos(): void {
  const caja = document.getElementById("avisos-pila");
  if (!caja) return;
  const centro = montarCentro();
  let fin = 0;
  retirar = (texto) => {
    if (caja.textContent === texto) { clearTimeout(fin); caja.replaceChildren(); }
  };
  alAnunciar((t) => {
    const texto = t.trim();
    if (!texto) return;
    centro.guardar({ texto, tipo: tipoDeAviso(texto) });
    clearTimeout(fin);
    const dialogo = document.getElementById("dialogo");
    if (dialogo && !dialogo.hidden && dialogo.innerText.includes(texto)) { caja.replaceChildren(); return; }
    if (caja.textContent !== texto) caja.replaceChildren(el("p", { textContent: texto, title: texto }));
    fin = window.setTimeout(() => caja.replaceChildren(), SEGUNDOS_AL_CAMBIAR * 1000);
  });
  observarAvisos((texto, mision) => {
    // A sequence also calls anunciar. Its note wins, even after its shorter timer expires.
    retirarAviso(texto);
    centro.guardar({ texto, tipo: mision ? "mision" : "sistema" });
  }, centro.convocatorias);
}

type Tipo = "mision" | "gente" | "combate" | "sistema" | "novedades";
const tipos = () => ({ mision: tx("Adventures", "Aventuras"), gente: tx("People", "Gente"), combate: tx("Combat", "Combate"), sistema: tx("System", "Sistema"), novedades: tx("News", "Novedades") });
const categoria = (tipo: Tipo) => tipo === "novedades" ? "sistema" : tipo;
type Entrada = { texto: string; tipo: Tipo; ts: number; leido: boolean; titulo?: string; lineas?: string[]; alLeer?: () => void };

// News goes straight to the history without covering the world, even before the bell mounts.
export type AvisoFijo = { titulo: string; lineas: string[]; texto: string; tipo?: Tipo; alLeer?: () => void };
let meterFijo: ((a: AvisoFijo) => void) | null = null;
const fijosEnEspera: AvisoFijo[] = [];
export function avisoFijo(a: AvisoFijo): void { if (meterFijo) meterFijo(a); else fijosEnEspera.push(a); }
/** Kind of a notice, from its words (the announcements are plain text; there is no kind in them yet). */
export function tipoDeAviso(t: string): Tipo {
  if (/aventura|misi[oó]n|insignia|objetivo|recompensa|adventure|quest|badge|reward/i.test(t)) return "mision";
  if (/golpe|da[ñn]o|estado|derrot|criatura|combate|aturdi|confundi|colaps|\bhit\b|creature|critical|you are down|you fall|recover/i.test(t)) return "combate";
  if (/ha llegado|se ha ido|se une|conectad|grupo|saluda|gente|silenci|has arrived|joined|waves|someone|people/i.test(t)) return "gente";
  return "sistema";
}

function resumen(h: Entrada) {
  const hora = `${new Date(h.ts).toISOString().slice(11, 16)} UTC`;
  // The version may have arrived before the page knew the player's language.
  const version = h.tipo === "novedades" && h.titulo?.match(/\bv(\d[^ ]*)$/)?.[1];
  const aventura = h.tipo === "mision" && h.texto.match(/^([^:]{1,48}): (.+)$/);
  const titulo = version ? tx(`What's new in v${version}`, `Novedades en v${version}`) : h.titulo || (aventura ? aventura[2] : h.texto);
  const nombre = aventura ? aventura[1] : tipos()[h.tipo];
  return { titulo, nombre, hora };
}

function montarCentro() {
  const boton = el("button", { type: "button", className: "solo-icono" }); boton.id = "avisos-abrir";
  rotularBoton(boton, "avisos", { extra: `<span class="insignia-n" hidden></span>` });
  (document.getElementById("barra-arriba") ?? document.body).appendChild(boton);
  const hist: Entrada[] = [];
  let filtro: ReturnType<typeof categoria> | "todo" = "todo";
  let elegida: Entrada | HTMLElement | undefined;
  let tarjetas: HTMLElement | undefined;
  const nombre = () => tx("Notices", "Avisos");
  const panel = crearDialogo({ id: "avisos-centro", titulo: nombre, tecla: "KeyN", accion: "avisos", boton,
    alAbrir() {
      filtro = "todo"; elegida = undefined; raiz.classList.remove("lb-leyendo");
      izq.scrollTop = pag.scrollTop = 0; pintar();
    },
    alCerrar() {
      if (!panel.abierto && tarjetas) { tarjetas.hidden = false; document.body.append(tarjetas); }
    },
  });
  const pulsar = (ev: KeyboardEvent) => { if (teclaDeBoton(ev)) ev.stopPropagation(); };
  boton.addEventListener("keydown", pulsar);
  const { raiz, izq, pag } = dosPaginas(panel.cuerpo);
  const cab = panel.dialog.querySelector<HTMLElement>(".mc-cab h2")!;
  function marcar(h: Entrada): void {
    if (h.leido) return;
    h.leido = true;
    try { h.alLeer?.(); } catch { /* a reader never breaks the bell */ }
  }
  function elegir(h: Entrada | HTMLElement): void {
    elegida = h; leer(raiz); pintar(); pag.scrollTop = 0;
    const volver = pag.querySelector<HTMLButtonElement>(".lb-volver");
    if (volver?.getClientRects().length) volver.focus({ preventScroll: true });
    else izq.querySelector<HTMLButtonElement>("[aria-current=true]")?.focus({ preventScroll: true });
  }
  function detalle(h: Entrada): void {
    const { titulo, hora } = resumen(h);
    pag.append(...cabeza("", titulo));
    for (const l of h.lineas ?? []) pag.append(parrafo(l));
    const id = h.tipo === "mision" ? "ir-aventuras" : h.tipo === "gente" ? "ir-gente" : "";
    const puerta = ENTRADAS.find((x) => x.id === id && disponible(x));
    if (puerta) {
      // Tab navigates the open dialog; it only opens People in the world.
      const marca = puerta.tecla && teclas.principal(puerta.tecla) !== "Tab" ? teclas.etiqueta(puerta.tecla) : undefined;
      pag.append(fila({ icono: puerta.icono, nombre: puerta.nombre(), marca, va: !marca, alPulsar: () => { panel.cerrar(); abrirEntrada(puerta); } }));
    }
    if (!h.leido) pag.append(accion(tx("Mark as read", "Marcar como leído"), { alPulsar: () => {
      marcar(h); pintar(); pag.querySelector<HTMLElement>(".lb-nota")?.focus({ preventScroll: true });
    } }));
    const estado = nota(h.leido ? tx(`Read · ${hora}`, `Leído · ${hora}`) : hora);
    estado.tabIndex = -1; pag.append(estado);
  }
  // A new announcement can arrive while a different notice or its action has focus.
  const filas = new Map<Entrada | HTMLElement, HTMLButtonElement>();
  function actualizar(): void {
    const foco = document.activeElement;
    if (!panel.abierto || !(foco instanceof HTMLElement) || !raiz.contains(foco)) return pintar();
    const entrada = [...filas].find(([, b]) => b === foco)?.[0];
    const anterior = elegida;
    const clase = ["lb-volver", "lb-fila", "lb-btn", "lb-nota"].find((c) => foco.classList.contains(c));
    pintar();
    // Never switch a pending reply to a different invitation when the previous one expires.
    let destino: HTMLElement | null | undefined;
    if (entrada) destino = filas.get(entrada);
    else if (foco.dataset.id) destino = izq.querySelector(`[data-id="${foco.dataset.id}"]`);
    else if (foco.classList.contains("lb-silencioso")) destino = izq.querySelector(".lb-silencioso");
    else if (anterior === elegida && clase) destino = foco.isConnected ? foco : pag.querySelector(`.${clase}`);
    (destino ?? izq.querySelector<HTMLElement>("[aria-current=true]"))?.focus();
    if (!raiz.contains(document.activeElement)) cab.focus();
  }
  function pintar(): void {
    const pendientes = hist.filter((h) => !h.leido);
    const invitaciones = Array.from(tarjetas?.children ?? []) as HTMLElement[];
    const sin = pendientes.length + invitaciones.length;
    const insignia = boton.querySelector<HTMLElement>(".insignia-n")!; // the language switch rebuilds the button
    insignia.hidden = !sin; insignia.textContent = String(Math.min(sin, 99));
    boton.setAttribute("aria-label", sin ? tx(`Notices, ${sin} pending`, `Avisos, ${sin} pendientes`) : nombre());
    if (!panel.abierto) return;
    filas.clear();
    const categorias = new Set(hist.map((h) => categoria(h.tipo)));
    if (categorias.size < 2 || (filtro !== "todo" && !categorias.has(filtro))) filtro = "todo";
    const lista = hist.filter((h) => filtro === "todo" || categoria(h.tipo) === filtro).reverse();
    const todas = [...invitaciones.reverse(), ...lista];
    if (!elegida || !todas.includes(elegida)) elegida = todas[0];
    const invitacion = elegida instanceof HTMLElement;
    const titulo = invitacion ? tx("Invitation", "Convocatoria") : nombre();
    if (cab.textContent !== titulo) cab.textContent = titulo;
    izq.replaceChildren(...cabeza(invitacion ? tx("Notices", "Propuesta") : teclas.etiqueta("avisos"), titulo));
    const volver = volverALista(raiz, nombre());
    volver.addEventListener("click", () => izq.querySelector<HTMLButtonElement>("[aria-current=true]")?.focus());
    pag.replaceChildren(volver);
    // Move the director's real cards, never copy a message or recreate a reply or beacon.
    if (tarjetas) {
      tarjetas.hidden = !invitacion;
      if (elegida instanceof HTMLElement) {
        // The director supplies a complete sentence; keep the sender, not a second invitation.
        const de = elegida.querySelector(".de")?.textContent ?? "";
        const sufijo = tx(" summons you", " te convoca");
        const quien = de.endsWith(sufijo) ? de.slice(0, -sufijo.length) : de;
        pag.append(...cabeza(quien ? tx(`From: ${quien}`, `De: ${quien}`) : tx("World notice", "Aviso del mundo"), tx("You're invited", "Te convocan")));
      }
      pag.append(tarjetas);
    }
    for (const t of invitaciones) {
      t.classList.toggle("elegida", t === elegida);
      const sub = invitaciones.length > 1 ? t.querySelector(".de")?.textContent ?? "" : "";
      const b = fila({ icono: "globe-hemisphere-west", nombre: tx("Game", "Juego"), sub, actual: t === elegida, va: true, alPulsar: () => elegir(t) });
      if (sub) b.title = sub;
      filas.set(t, b); izq.append(b);
    }
    if (categorias.size > 1) {
      const opciones = { todo: tx("All", "Todo"), ...tipos() };
      izq.append(pestanas({ rotulo: tx("Filter notices", "Filtrar avisos"), elegida: filtro,
        opciones: (["todo", ...categorias] as (typeof filtro)[]).map((id) => ({ id, texto: opciones[id] })),
        alElegir: (id) => { filtro = id; elegida = hist.findLast((h) => id === "todo" || categoria(h.tipo) === id); pintar(); pag.scrollTop = 0; izq.querySelector<HTMLButtonElement>("[aria-pressed=true]")?.focus(); },
      }).el);
    }
    for (const h of lista) {
      const { titulo, nombre, hora } = resumen(h);
      const b = fila({ icono: "bell", nombre, sub: titulo, va: true, actual: h === elegida, alPulsar: () => elegir(h) });
      b.title = `${titulo} · ${hora}`;
      if (h.leido) b.querySelector(".lb-fila-n")!.append(tx(" · Read", " · Leído"));
      filas.set(h, b); izq.append(b);
    }
    if (pendientes.length > 1) izq.append(accion(tx("Mark all as read", "Marcar todos como leídos"), { tipo: "silencioso", alPulsar: () => {
      pendientes.forEach(marcar); pintar(); if (elegida) filas.get(elegida)?.focus();
    } }));
    if (elegida && !(elegida instanceof HTMLElement)) detalle(elegida);
    if (!elegida) {
      izq.append(nota(tx("No notices this session.", "No hay avisos en esta sesión.")));
      pag.append(vacio("bell", tx("You're up to date.", "Estás al día."), tx("When a notice arrives, choose it to read it here.", "Cuando recibas un aviso, elígelo para leerlo aquí.")));
    }
  }
  function guardar(a: Omit<Entrada, "ts" | "leido">): void {
    const ts = Date.now(), ultimo = hist.findLast((h) => h.texto === a.texto && ts - h.ts < SEGUNDOS_AL_CAMBIAR * 1000);
    if (ultimo) {
      ultimo.ts = ts;
      if (a.tipo === "mision") ultimo.tipo = a.tipo;
    } else {
      hist.push({ ...a, ts, leido: false }); if (hist.length > 100) hist.shift();
    }
    actualizar();
  }
  meterFijo = (f) => guardar({ ...f, tipo: f.tipo ?? tipoDeAviso(f.texto) });
  for (const f of fijosEnEspera.splice(0)) meterFijo(f);
  alCambiarIdioma(actualizar);
  return { guardar, convocatorias(caja: HTMLElement) {
    tarjetas = caja;
    caja.addEventListener("keydown", pulsar);
    caja.addEventListener("click", (e) => { if (panel.abierto && e.target instanceof Element && e.target.closest("button")) panel.cerrar(); });
    new MutationObserver(actualizar).observe(caja, { childList: true });
    actualizar();
  } };
}
