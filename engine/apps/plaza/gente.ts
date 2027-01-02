// People is a section of the book. Its optional advanced search also finds nearby things.
// This browser keeps friends and muted voices; the server decides trips, blocks and reports.
// Message prefills a public mention, never a private chat. A world card opens the same profile.
import type { Cambio, Persona } from "../../features/teletransporte/client.ts";
import { crearDialogo, anunciar, decirALectores } from "./paneles.ts";
import { alrededorDe, metrosDichos } from "./cerca-mundo.ts";
import { teclas } from "./teclas.ts";
import { crearListaMundo } from "./lista-mundo.ts";
import { criteriosGente } from "./gente-cerca.ts";
import {
  CLAVE_AMIGOS, CLAVE_SILENCIADOS, CLAVE_BLOQUEADOS, leerAmigos, escribirAmigos, leerMarcas, escribirMarcas, anadir, quitar,
  buscar, claveDe, normal, fusionar, haceTexto, fechaTexto, type Amigo, type Conectado,
} from "./amigos.ts";
import "./gente-estilo.ts";
import * as logica from "./gente-logica.ts";
import { respuesta, type PersonaCerca } from "./gente-logica.ts";
import { montarTarjeta } from "./gente-tarjeta.ts";
import { el } from "./dom.ts";
import { crearBotonGente, luzEl, ojosEl, retrato, insigniaBaculo, insigniaBurbuja, type Res, type Mirada, type Elegido, type Acciones } from "./gente-comun.ts";
import type { IAPublica } from "../../features/ia/feature.ts";
import { fichaIA, luzEscucha, sinMarca, subIA, textos } from "./gente-ia.ts";
import { tx, alCambiarIdioma } from "../../packages/feature/src/idioma.ts";
import { ajuste, boton, botonera, cabeza, campo, dosPaginas, fila, grupo, ilustracion, interruptor, leer, nota, parrafo, pestanas, vacio, volverALista } from "./piezas.ts";
export type { Res, Mirada, Elegido, Acciones };

type Orden = (texto: string) => Res;
type Viajar = {
  estado: { gente: Persona[]; todos: number; puede: boolean; encontrable: boolean; viaje: { ok: boolean; texto: string } | null };
  activo(): boolean; foto(): boolean;
  pedirGente(): Res;
  ir(quien: number): Res;
  encontrable(si: boolean): Res;
  permitir(si: boolean): Res;
  alCambiar(f: (q: Cambio) => void): () => void;
};
export type OpcionesGente = {
  viajar: Viajar; barra: HTMLElement | null; orden?: Orden;
  /** The bar's button when the façade already made it (gente-puerta.ts); else this makes it. */
  boton?: HTMLButtonElement;
  mundo?: () => string;
  mirada?: Mirada;
  alrededor?: () => { s: Parameters<typeof alrededorDe>[0]; cerrada: boolean; yaw: number };
  ia?: { de(quien: number): IAPublica | null; alCambiar(f: () => void): () => void };
  llamar?: { puede(quien: number): boolean; hablar(quien: number): { ok: boolean; why?: string } };
  /** A beacon where this person is now, for an AI when trips are off. */
  baliza?: (quien: number, texto: string) => Res;
  idioma?: () => string;
  voz?: { silenciar(quien: number, si: boolean): void; silenciado(quien: number): boolean };
  chat?: (texto: string) => void;
  saludar?: (quien: number) => Res;
  vista?: { personaEnPantalla(id: number): { x: number; y: number; m: number } | null };
  retratos?: string;
  ahora?: () => number;
  alCambiarPresencia?: (fn: () => void) => () => void;
};

export const MOTIVO_MAX = 120;
type Vista = "gente" | "ficha" | "denuncia";
type Lista = "cerca" | "amigos" | "bloqueados";
type Entrada = { p: Elegido; clave: string; sub: string };
const gente = () => tx("People", "Gente");
const ficha = () => tx("Profile", "Ficha de persona");
const denunciar = () => tx("Report", "Denunciar");

export function montarGente(o: OpcionesGente) {
  const { viajar } = o;
  const ahora = o.ahora ?? (() => Date.now());
  const base = o.retratos ?? "/retratos/";
  const mundo = () => o.mundo?.() || tx("this world", "este mundo");
  const guardado = (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } };
  const escribir = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode: only for this visit */ } };
  let amigos: Amigo[] = leerAmigos(guardado(CLAVE_AMIGOS));
  const silenciados = leerMarcas(guardado(CLAVE_SILENCIADOS)), bloqueados = leerMarcas(guardado(CLAVE_BLOQUEADOS));
  const guardarAmigos = () => escribir(CLAVE_AMIGOS, escribirAmigos(amigos));
  const guardarMarcas = () => { escribir(CLAVE_SILENCIADOS, escribirMarcas(silenciados)); escribir(CLAVE_BLOQUEADOS, escribirMarcas(bloqueados)); };
  const txIA = () => textos(o.idioma?.());
  const iaDe = (quien: number): IAPublica | null => o.ia?.de(quien) ?? null;
  const contexto: logica.ContextoGente = { gente: () => viajar.estado.gente, mirada: o.mirada, ia: iaDe, amigos: () => amigos, ahora };
  const conectados = (): Conectado[] => logica.conectados(contexto);
  const deConectado = (p: Conectado): Elegido => logica.deConectado(contexto, p);
  const porQuien = (quien: number): Elegido | null => logica.porQuien(contexto, quien);
  const claveDeElegido = (p: Elegido): string => logica.claveDeElegido(amigos, p);
  const distancia = (quien: number) => o.mirada?.distancia(quien) ?? null;
  const noEsta = logica.noEsta;
  let vista: Vista = "gente", lista: Lista = "cerca", elegido: logica.Marcado | null = null;
  let denuncia: Elegido | null = null;
  const titulo = () => vista === "gente" ? gente() : vista === "ficha" ? ficha() : denunciar();
  const estado = nota(""); estado.setAttribute("role", "status"); estado.setAttribute("aria-live", "polite");
  const decir = (t: string) => { estado.textContent = t; if (!panel.abierto) anunciar(t); };
  const pedir = () => { const r = viajar.pedirGente(); if (!r.ok && r.why) decir(r.why); };
  // Coalesce bursts. Only an actual presence event can schedule a new roster request.
  function seguirPresencia() {
    let pendiente = 0;
    const baja = o.alCambiarPresencia?.(() => {
      if (!pendiente) pendiente = window.setTimeout(() => { pendiente = 0; pedir(); }, 2000);
    });
    return () => { clearTimeout(pendiente); baja?.(); };
  }
  let dejarPresencia: (() => void) | undefined;
  const panel = crearDialogo({ id: "gente", titulo, tecla: "Tab", accion: "gente", boton: o.boton ?? crearBotonGente(o.barra),
    alAbrir() {
      cerca.cerrar(); tarjeta.cerrar(); dejarPresencia?.(); dejarPresencia = seguirPresencia();
      vista = "gente"; lista = "cerca"; elegido = denuncia = null;
      raiz.classList.remove("lb-leyendo"); izq.scrollTop = pag.scrollTop = 0; decir(""); pedir(); pintar();
    },
    alCerrar() {
      if (panel.abierto) return;
      dejarPresencia?.(); dejarPresencia = undefined; denuncia = null; motivo.value = "";
      cabecera.textContent = gente();
    },
  });
  const { raiz, izq, pag } = dosPaginas(panel.cuerpo);
  const cabecera = panel.dialog.querySelector<HTMLElement>("#gente-titulo")!;
  // Drafts stay on this page only. A recycled entity or a namesake must never inherit someone else's report.
  const borradores = new Map<string, string>();
  const destinatario = (p: Elegido) => JSON.stringify([p.quien, p.huella, p.nombre]);
  const motivo = campo({ alEscribir(texto) {
    if (!denuncia) return;
    if (texto) borradores.set(destinatario(denuncia), texto); else borradores.delete(destinatario(denuncia));
    if (motivo.hasAttribute("aria-invalid")) { motivo.removeAttribute("aria-invalid"); decir(""); }
  } });
  motivo.id = "gente-denuncia-motivo"; motivo.maxLength = MOTIVO_MAX; motivo.autocomplete = "off";
  estado.id = "gente-estado"; motivo.setAttribute("aria-describedby", `gente-destinatario gente-aviso ${estado.id}`);

  // Actions are shared by the two pages, advanced search and the small card in the world.
  const acciones: Acciones = {
    esAmigo: (p) => buscar(amigos, p),
    silenciado: (p) => silenciados.has(claveDeElegido(p)) || (p.quien !== null && !!o.voz?.silenciado(p.quien)),
    bloqueado: (p) => bloqueados.has(claveDeElegido(p)),
    ir(p) {
      if (p.quien === null) return noEsta(p);
      if (p.ia && !viajar.activo()) {
        const b = o.baliza?.(p.quien, sinMarca(p.nombre)) ?? { ok: false, why: txIA().sinPosicion };
        decir(b.ok ? `${txIA().vasConBaliza}: ${sinMarca(p.nombre)}.` : (b.why ?? txIA().sinPosicion));
        if (b.ok) { panel.cerrar(); tarjeta.cerrar(); }
        return b;
      }
      const r = viajar.ir(p.quien);
      if (!r.ok) { decir(r.why ?? tx("Could not do it.", "No se pudo.")); return r; }
      decir(tx(`Going to ${p.nombre}…`, `Vas con ${p.nombre}…`)); panel.cerrar(); tarjeta.cerrar();
      return r;
    },
    puedeHablar: (p) => p.quien !== null && !!p.ia && !!o.llamar?.puede(p.quien),
    hablar(p) {
      if (p.quien === null || !p.ia || !o.llamar) return { ok: false, why: txIA().noSePuede };
      panel.cerrar(); tarjeta.cerrar();
      return o.llamar.hablar(p.quien);
    },
    mensaje(p) {
      if (!o.chat) return { ok: false, why: tx("There is no chat on this page.", "No hay chat en esta página.") };
      panel.cerrar(); tarjeta.cerrar(); o.chat(`@${p.nombre} `);
      return { ok: true };
    },
    saludar(p) {
      if (p.quien === null || !o.saludar) return noEsta(p);
      const r = o.saludar(p.quien);
      decir(r.ok ? tx(`You wave at ${p.nombre}.`, `Saludas a ${p.nombre}.`) : (r.why ?? tx("Could not do it.", "No se pudo.")));
      return r;
    },
    anadir(p) {
      if (buscar(amigos, p)) return { ok: true };
      if (p.quien === null) return { ok: false, why: tx("You can only add someone who is online.", "Solo puedes añadir a alguien conectado.") };
      if (p.ia) return { ok: false, why: tx("An AI cannot be saved as a friend.", "Una IA no se guarda en los amigos.") };
      amigos = anadir(amigos, { quien: p.quien, nombre: p.nombre, huella: p.huella, avatar: p.avatar?.id ?? null }, ahora());
      guardarAmigos();
      decir(tx(`${p.nombre} is now in your friends (in this browser).`, `${p.nombre} está en tus amigos (en este navegador).`));
      if (elegido && elegido.quien === p.quien) elegido.clave = claveDe(p);
      pintar(); tarjeta.repintar(); return { ok: true };
    },
    quitar(p) {
      const a = buscar(amigos, p); if (!a) return { ok: true };
      amigos = quitar(amigos, a.clave); guardarAmigos();
      decir(tx(`${p.nombre} is no longer in your friends.`, `${p.nombre} ya no está en tus amigos.`));
      if (p.quien === null) elegido = null; else if (elegido) elegido.clave = claveDe(p);
      pintar(); tarjeta.repintar(); return { ok: true };
    },
    silenciar(p) {
      if (p.quien === null) return noEsta(p);
      const k = claveDeElegido(p), esta = acciones.silenciado(p);
      o.voz?.silenciar(p.quien, !esta);
      if (esta) silenciados.delete(k); else silenciados.set(k, p.nombre);
      guardarMarcas();
      decir(esta ? tx(`You hear ${p.nombre}'s voice again.`, `Vuelves a oír la voz de ${p.nombre}.`) : tx(`You no longer hear ${p.nombre}'s voice (only you; they are not told).`, `Ya no oyes la voz de ${p.nombre} (solo tú; no se le avisa).`));
      pintar(); tarjeta.repintar(); return { ok: true };
    },
    bloquear(p) {
      if (p.quien === null || !o.orden) return noEsta(p);
      const k = claveDeElegido(p), esta = bloqueados.has(k);
      const r = o.orden(`/${esta ? "desbloquear" : "bloquear"} ${p.nombre}`); // i18n-ok: chat command
      if (!r.ok) { decir(r.why ?? tx("Could not do it.", "No se pudo.")); return r; }
      if (esta) bloqueados.delete(k); else bloqueados.set(k, p.nombre);
      guardarMarcas();
      decir(esta ? tx(`You read and hear ${p.nombre} again.`, `Vuelves a leer y oír a ${p.nombre}.`) : tx(`You no longer read or hear ${p.nombre}; others still do. They are not told.`, `Ya no lees ni oyes a ${p.nombre}; los demás sí. No se le avisa.`));
      pintar(); tarjeta.repintar(); return { ok: true };
    },
    denunciar(p) { if (p.quien !== null && o.orden) irA("denuncia", p); },
    verFicha(p) { irA("ficha", p); },
  };

  function irA(destino: Vista, p?: Elegido) {
    tarjeta.cerrar(); cerca.cerrar();
    if (!panel.abierto) panel.abrir();
    if (p) elegido = { quien: p.quien, clave: claveDeElegido(p) };
    if (denuncia && p && destinatario(denuncia) !== destinatario(p)) motivo.remove();
    denuncia = destino === "denuncia" && p ? p : null;
    motivo.removeAttribute("aria-invalid");
    motivo.value = denuncia ? borradores.get(destinatario(denuncia)) ?? "" : "";
    vista = destino; decir(""); izq.scrollTop = pag.scrollTop = 0;
    if (vista === "gente") raiz.classList.remove("lb-leyendo"); else leer(raiz);
    pintar();
    if (denuncia) motivo.focus();
    else if (vista === "gente") enfocarLista();
    else cabecera.focus();
  }
  function enfocarLista() {
    const fila = [...izq.querySelectorAll<HTMLButtonElement>("[data-clave]")].find(b => b.dataset.clave === elegido?.clave);
    (fila ?? izq.querySelector<HTMLButtonElement>("[aria-pressed=true]"))?.focus();
  }
  function actualizarAmigos(gente: Conectado[]) {
    const f = fusionar(amigos, gente, ahora());
    if (f.cambio) { amigos = f.lista; guardarAmigos(); }
    return f;
  }
  const marcas = (p: Elegido) => [p.ia ? `${txIA().marca} · ${subIA(p.ia, "", o.idioma?.())}` : "",
    acciones.silenciado(p) ? tx("Muted", "Silenciado") : "", acciones.bloqueado(p) ? tx("Blocked", "Bloqueado") : ""].filter(Boolean);
  function insignias(quien: number) {
    const burbuja = o.mirada?.burbuja?.(quien);
    return [...(o.mirada?.baculo?.(quien) ? [insigniaBaculo()] : []), ...(burbuja ? [insigniaBurbuja(burbuja)] : [])];
  }
  function entradas(): Entrada[] {
    const enLinea = conectados(), f = actualizarAmigos(enLinea);
    const presente = (g: Conectado): Entrada => {
      const p = deConectado(g);
      return { p, clave: claveDe(p), sub: [tx("Online", "En línea"), ...marcas(p)].join(" · ") };
    };
    const ausente = (clave: string, nombre: string): Entrada => {
      const a = amigos.find(x => x.clave === clave);
      const p = { quien: null, nombre, huella: clave.startsWith("h:") ? clave.slice(2) : undefined, avatar: a?.avatar ? { id: a.avatar, nombre: "" } : null };
      return { p, clave, sub: [tx("Offline", "Sin conexión"), a && haceTexto(a.visto, ahora()), ...marcas(p)].filter(Boolean).join(" · ") };
    };
    if (lista === "amigos") return [...f.conectados.map(x => presente(x.persona)), ...f.desconectados.map(a => ausente(a.clave, a.nombre))];
    if (lista === "bloqueados") {
      const porClave = new Map(enLinea.map(g => [claveDe(g), g]));
      return [...bloqueados].map(([k, n]) => { const g = porClave.get(k); return g ? presente(g) : ausente(k, n); });
    }
    return enLinea.map(g => ({ g, d: distancia(g.quien) ?? Infinity })).sort((a, b) => a.d - b.d).map(x => presente(x.g));
  }
  function opciones() {
    const buscarCerca = fila({ nombre: tx("Find nearby people and things", "Buscar gente y cosas cerca"), icono: "magnifying-glass", va: true,
      alPulsar: () => { panel.cerrar(); cerca.abrir(); const t = cerca.ventana.querySelector(".lm-cuenta span")?.textContent; if (t) decirALectores(t); } });
    buscarCerca.id = "gente-buscar";
    const caja = el("div", { className: "ge-opciones" }, buscarCerca);
    const opcion = (id: string, nombre: string, valor: boolean, cambiar: (v: boolean) => Res) => {
      const control = interruptor(valor, v => { const r = cambiar(v); if (!r.ok) { control.checked = valor; decir(r.why ?? tx("Could not do it.", "No se pudo.")); } });
      control.id = id; caja.append(ajuste({ nombre, control }));
    };
    opcion("gente-encontrable", tx("Let people find me", "Dejarme encontrar"), viajar.estado.encontrable, v => viajar.encontrable(v));
    if (viajar.estado.puede) opcion("gente-permitir", tx("Allow going next to others in this world", "Permitir ir junto a otros en este mundo"), viajar.activo(), v => viajar.permitir(v));
    return caja;
  }
  function listaDeGente(): Elegido | null {
    const personas = entradas();
    // A refresh may reorder the list. Keep the preview on the same person, never switch a pending action to a neighbour.
    const seleccion = personas.find(x => x.clave === elegido?.clave) ?? (raiz.classList.contains("lb-leyendo") ? undefined : personas[0]);
    if (seleccion) elegido = { quien: seleccion.p.quien, clave: seleccion.clave };
    const tabs = pestanas<Lista>({ rotulo: gente(), elegida: lista, opciones: [
      { id: "cerca", texto: tx("Nearby", "Cerca") }, { id: "amigos", texto: tx("Friends", "Amigos") }, { id: "bloqueados", texto: tx("Blocked", "Bloqueados") },
    ], alElegir(id) {
      if (lista === id) return;
      lista = id; elegido = null; raiz.classList.remove("lb-leyendo"); decir(""); pag.scrollTop = 0; pintar();
      izq.querySelector<HTMLButtonElement>("[aria-pressed=true]")?.focus();
    } });
    const filas = personas.map(({ p, clave, sub }) => {
      const b = fila({ nombre: p.ia ? sinMarca(p.nombre) : p.nombre, icono: p.ia ? "robot" : "user", sub, va: true,
        actual: raiz.classList.contains("lb-leyendo") && elegido?.clave === clave, datos: { clave }, alPulsar: e => {
          elegido = { quien: p.quien, clave }; decir(""); leer(raiz); pag.scrollTop = 0; pintar();
          if (p.quien !== null && distancia(p.quien) !== null) o.baliza?.(p.quien, p.ia ? sinMarca(p.nombre) : p.nombre);
          const volver = pag.querySelector<HTMLButtonElement>(".lb-volver")!;
          if (volver.offsetWidth) volver.focus({ preventScroll: true });
          else if (!e.detail) pag.querySelector<HTMLButtonElement>("button:enabled:not(.lb-volver)")?.focus();
        } });
      if (p.quien !== null) { b.dataset.quien = String(p.quien); for (const insignia of insignias(p.quien)) b.lastElementChild?.before(insignia); }
      return b;
    });
    const contenido: HTMLElement[] = [...cabeza(teclas.etiqueta("gente"), gente()), tabs.el, ...filas];
    if (!personas.length) contenido.push(vacio("users", lista === "cerca" ? tx("Nobody else is nearby.", "No hay nadie más cerca.") : lista === "amigos" ? tx("No friends yet.", "Aún no tienes amigos.") : tx("You haven’t blocked anyone.", "No has bloqueado a nadie."),
      lista === "amigos" ? tx("Choose someone in Nearby and select Add friend.", "Elige a alguien en Cerca y pulsa Añadir a amigos.") : tx("Try another tab.", "Prueba otra pestaña.")));
    if (lista === "amigos" && amigos.length) contenido.push(nota(tx(`Friends: ${amigos.length}. Saved in this browser only.`, `Amigos: ${amigos.length}. Solo se guardan en este navegador.`)));
    poner(izq, ...contenido, opciones());
    return seleccion?.p ?? null;
  }
  izq.addEventListener("keydown", e => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const filas = [...izq.querySelectorAll<HTMLButtonElement>("[data-clave]")], i = filas.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    e.preventDefault(); filas[i + (e.key === "ArrowDown" ? 1 : -1)]?.focus();
  });

  function navegacion(p: Elegido | null) {
    const perfil = fila({ nombre: ficha(), va: true, actual: vista === "ficha", alPulsar: () => irA("ficha") });
    const aviso = fila({ nombre: denunciar(), va: true, actual: vista === "denuncia", alPulsar: () => { if (p) acciones.denunciar(p); } });
    aviso.disabled = !p || p.quien === null || !o.orden;
    const personas = fila({ nombre: gente(), icono: "users", marca: teclas.etiqueta("gente"), alPulsar: () => irA("gente") });
    personas.title = tx("Open People from the world with this key", "Esta tecla abre Gente desde el mundo");
    poner(izq, ...cabeza(tx("Social", "Social"), titulo()), personas, perfil, aviso);
  }
  function volverAGente() {
    const volver = volverALista(raiz, gente());
    volver.addEventListener("click", () => {
      if (vista !== "gente") irA("gente"); else enfocarLista();
    });
    return volver;
  }
  function formulario(p: Elegido) {
    const aviso = parrafo(tx("Moderators will read your report. This person won’t be notified.", "Tu denuncia va a moderación. No se avisará a esta persona."));
    aviso.title = tx("If no moderator is online, they’ll see it when they join.", "Si no hay nadie moderando, lo leerán al entrar.");
    aviso.classList.add("ge-aviso");
    const cerrar = () => { borradores.delete(destinatario(p)); irA("ficha"); };
    const error = (texto: string) => {
      decir(texto); motivo.focus(); estado.scrollIntoView({ block: "nearest" });
    };
    const enviar = boton(tx("Send", "Enviar"), { tipo: "primario", alPulsar: () => {
      const texto = motivo.value.replace(/\s+/g, " ").trim();
      if (!texto) { motivo.setAttribute("aria-invalid", "true"); error(tx("Write what happened.", "Escribe qué ha pasado.")); return; }
      const actual = p.quien === null ? null : porQuien(p.quien);
      if (!actual || actual.nombre !== p.nombre || (p.huella && actual.huella !== p.huella)) { error(noEsta(p).why!); return; }
      const r = o.orden?.(`/denunciar ${p.nombre} ${texto}`);
      if (!r?.ok) { error(r?.why ?? tx("Could not send it.", "No se pudo enviar.")); return; }
      cerrar(); decir(tx(`Report sent about ${p.nombre}.`, `Aviso enviado sobre ${p.nombre}.`));
    } });
    enviar.id = "gente-denuncia-enviar";
    const cancelar = boton(tx("Cancel", "Cancelar"), { alPulsar: cerrar }); cancelar.id = "gente-denuncia-cancelar";
    const [nombre] = cabeza("", p.nombre); nombre.id = "gente-destinatario"; aviso.id = "gente-aviso";
    pag.replaceChildren(volverAGente(), nombre, aviso,
      ajuste({ nombre: tx("Reason", "Motivo"), control: motivo }), estado, botonera(enviar, cancelar));
  }
  function detalle(p: Elegido): HTMLElement[] {
    const amigo = buscar(amigos, p), con = p.quien !== null, t = txIA(), ia = p.ia ? fichaIA(p.nombre, p.ia, o.idioma?.()) : null;
    const arte = ilustracion(retrato(base, p.avatar, "busto", 116, !con || ia?.estado === "dormida"));
    const nombre = cabeza("", ia?.nombre ?? p.nombre);
    const elementos = vista === "ficha" ? [arte, ...nombre] : [...nombre, arte];
    const accion = (id: string, texto: string, fn: () => unknown, activo = con, ayuda?: string) => {
      const b = boton(texto, { alPulsar: fn, titulo: ayuda }); b.id = `gente-${id}`; b.disabled = !activo; return b;
    };
    const s = acciones.silenciado(p), b = acciones.bloqueado(p);
    const sil = accion("silenciar", s ? tx("Hear their voice", "Oír su voz") : tx("Mute", "Silenciar"), () => acciones.silenciar(p), con && !!o.voz,
      tx("Only affects what you hear. They are not told.", "Solo cambia lo que oyes tú. No se le avisa."));
    const blo = accion("bloquear", b ? tx("Unblock", "Desbloquear") : tx("Block", "Bloquear"), () => acciones.bloquear(p), con && !!o.orden,
      tx("Only affects their chat and voice for you. They are not told.", "Solo cambia lo que lees y oyes de esa persona. No se le avisa."));
    sil.setAttribute("aria-pressed", String(s)); blo.setAttribute("aria-pressed", String(b));
    const hab = ia && acciones.puedeHablar?.(p) ? accion("hablar", t.hablar, () => acciones.hablar?.(p), true, t.hablarTitulo) : null;
    if (hab) hab.setAttribute("aria-label", `${t.hablarAria} ${ia!.nombre}`);
    if (vista === "ficha") {
      const msg = accion("mensaje", tx("Message", "Mensaje"), () => acciones.mensaje(p), con && !!o.chat,
        tx("Opens the nearby chat with their name written in", "Abre el chat que lee la gente cercana con su nombre escrito"));
      elementos.push(botonera(...(ia ? hab ? [hab] : [] : [msg]), sil, blo));
      const den = fila({ nombre: denunciar(), va: true, alPulsar: () => acciones.denunciar(p) });
      den.id = "gente-denunciar"; den.disabled = !con || !o.orden; elementos.push(den);
    } else {
      const sal = accion("saludar", tx("Wave", "Saludar"), () => acciones.saludar(p), con && !!o.saludar, tx("Turn and wave", "Te giras y saludas con la mano"));
      const ir = accion("ir", ia ? t.ir : tx("Go to them", "Ir con ella"), () => acciones.ir(p), con && (viajar.activo() || !!ia),
        !con ? tx("Not online right now", "No está conectado ahora") : ia ? (viajar.activo() ? t.irTitulo : t.irBaliza) : viajar.activo() ? tx(`Go next to ${p.nombre}`, `Ir junto a ${p.nombre}`) : tx("Travel is disabled in this world", "En este mundo no se puede ir junto a otras personas"));
      ir.setAttribute("aria-label", ia ? `${t.irAria} ${ia.nombre}` : tx(`Go next to ${p.nombre}`, `Ir junto a ${p.nombre}`));
      const amistad = amigo ? accion("quitar", tx("Remove friend", "Quitar de amigos"), () => acciones.quitar(p), true) : accion("anadir", tx("Add friend", "Añadir a amigos"), () => acciones.anadir(p));
      elementos.push(botonera(...(hab ? [hab] : []), sal, ir));
      if (con && ir.disabled) elementos.push(nota(ir.title));
      elementos.push(botonera(...(ia ? [] : [amistad]), sil, blo));
      const ver = fila({ nombre: ficha(), va: true, alPulsar: () => acciones.verFicha(p) }); ver.id = "gente-ficha"; elementos.push(ver);
    }
    const d = con ? distancia(p.quien!) : null;
    const dist = d === null ? "" : d < 2 ? tx("right next to you", "a tu lado") : tx(`${Math.round(d)} m from you`, `a ${Math.round(d)} m de ti`);
    const donde = con ? [o.mirada?.actividad(p.quien!), dist].filter(Boolean).join(" · ") || tx(`In ${mundo()}`, `En ${mundo()}`) : tx("Offline", "Sin conexión");
    elementos.push(nota([p.avatar?.nombre, donde, amigo && tx(`Your friend since ${fechaTexto(amigo.desde, ahora())}`, `En tus amigos desde el ${fechaTexto(amigo.desde, ahora())}`)].filter(Boolean).join(" · ")));
    if (ia && p.ia) elementos.push(grupo(`${ia.marca} · ${ia.estadoTexto}`), nota(`${ia.respondeEtiqueta} ${ia.respondeValor}`), nota(ia.construyeTexto), ojosEl(ia.ojos, true), luzEl(luzEscucha(p.ia, o.idioma?.())));
    return elementos;
  }

  // Leave identical rows in place across roster refreshes. Never move a field while someone types a report.
  const pintado = new WeakMap<HTMLElement, string>();
  function poner(caja: HTMLElement, ...hijos: HTMLElement[]) {
    // Identical-looking profiles can belong to different entities. Checked is a property, not markup.
    const firma = JSON.stringify([vista, elegido, viajar.estado.encontrable, viajar.activo(), hijos.map(h => h.outerHTML)]);
    if (pintado.get(caja) === firma) return;
    pintado.set(caja, firma); caja.replaceChildren(...hijos);
  }
  function pintar() {
    if (!panel.abierto) { if (cerca.abierta()) cerca.repintar(); return; }
    const foco = document.activeElement instanceof HTMLElement && raiz.contains(document.activeElement) ? document.activeElement : null;
    cabecera.textContent = titulo();
    const p = vista === "gente" ? listaDeGente() : denuncia ?? (lista === "bloqueados"
      ? entradas().find(x => x.clave === elegido?.clave)?.p ?? logica.actual(contexto, elegido)
      : logica.actual(contexto, elegido));
    if (vista !== "gente") navegacion(p);
    if (denuncia) {
      if (!pag.contains(motivo)) { pintado.delete(pag); formulario(denuncia); }
      return;
    }
    const contenido = p ? detalle(p) : [vacio("user", vista !== "gente" || raiz.classList.contains("lb-leyendo")
      ? tx("This person is no longer on the list.", "Esta persona ya no está en la lista.")
      : tx("Profiles will appear here.", "Aquí verás las fichas de las personas."))];
    poner(pag, volverAGente(), ...contenido);
    if (estado.parentElement !== pag) pag.append(estado);
    if (foco && !foco.isConnected) {
      const nuevo = foco.id ? document.getElementById(foco.id) : [...izq.querySelectorAll<HTMLElement>("[data-clave], [data-id]")].find(b =>
        foco.dataset.clave ? b.dataset.clave === foco.dataset.clave : foco.dataset.id && b.dataset.id === foco.dataset.id);
      const amistad = foco.id === "gente-anadir" || foco.id === "gente-quitar";
      const destino = nuevo ?? (amistad && p ? pag.querySelector<HTMLButtonElement>("#gente-anadir, #gente-quitar") : null);
      if (destino) destino.focus({ preventScroll: true });
      else if (!p) {
        const volver = pag.querySelector<HTMLButtonElement>(".lb-volver");
        if (volver?.offsetWidth) volver.focus(); else enfocarLista();
      }
    }
  }

  // Advanced search retains relationship/distance filters, voice input, sorting, grid and world objects.
  const cerca = crearListaMundo<PersonaCerca>({
    ...criteriosGente,
    id: "gente", titulo: () => tx("Nearby people and things", "Gente y cosas cerca"), vistaInicial: "lista", columnas: [1, 0, 2],
    elementos() {
      const gente = conectados();
      const amistades = new Set(actualizarAmigos(gente).conectados.map(x => x.persona.quien));
      const v = o.alrededor?.(), a = v ? alrededorDe(v.s, v.cerrada, v.yaw) : null;
      return logica.filasCerca(contexto, gente, amistades, a, distancia);
    },
    clave: p => p.clave,
    resumen(visibles) {
      return logica.resumenCerca(visibles, { todos: viajar.estado.todos, listados: viajar.estado.gente.length }, o.idioma?.());
    },
    tarjeta(t, vista) {
      const { persona: p, quien, nombre, metros, relacion, rumbo } = t;
      const b = el("button", { type: "button" });
      const titulo = el("span", { className: "ge-nombre" }, el("strong", { textContent: nombre }));
      const d = metros === null ? "—" : [metrosDichos(metros), rumbo].filter(Boolean).join(" · "), ver = tx("View profile", "Ver ficha");
      if (!p) {
        const alcance = t.accion ? tx(`In reach: ${t.accion}`, `A tu alcance: ${t.accion}`) : "";
        b.setAttribute("aria-label", [respuesta(t), relacion, alcance].filter(Boolean).join(", "));
      } else {
        b.dataset.quien = String(quien); titulo.append(...insignias(quien));
        const ms = marcas(p); if (ms.length) titulo.append(el("small", { textContent: ms.join(" · ") }));
        b.setAttribute("aria-label", [ver, respuesta(t), relacion, ...ms].join(", "));
      }
      b.append(titulo);
      if (vista === "lista") b.append(el("span", { textContent: d }), el("span", { textContent: p ? `${relacion}  ›` : relacion }));
      else if (p) b.append(el("span", { className: "lm-imagen" }, retrato(base, p.avatar, "busto", 88, p.ia?.estado === "dormida")), `${d} · ${relacion}`, el("span", { className: "lm-pie", textContent: ver }));
      else b.append(el("span", { textContent: `${d} · ${relacion}` }));
      return b;
    },
    elegir(t) {
      if (!t.persona) { anunciar(respuesta(t)); return; }
      acciones.verFicha(t.persona);
      if (t.metros !== null) o.baliza?.(t.quien, t.nombre);
    },
    suscribir(repintar) {
      const baja = viajar.alCambiar(q => { if (q === "gente") repintar(); });
      const presencia = seguirPresencia();
      return () => { presencia(); baja(); };
    },
  });
  const abrir = () => { cerca.cerrar(); panel.abrir(); };
  const volver = boton(gente(), { alPulsar: abrir }); volver.classList.add("ge-amigos"); cerca.ventana.append(volver);
  const tarjeta = montarTarjeta({ acciones, porQuien, vista: o.vista, base, mirada: o.mirada, idioma: o.idioma, pedir: () => viajar.pedirGente() });
  const reaplicar = () => { if (!o.voz || !silenciados.size) return; for (const p of conectados()) if (silenciados.has(claveDe(p)) || silenciados.has(`n:${normal(p.nombre)}`)) o.voz.silenciar(p.quien, true); };
  reaplicar();
  alCambiarIdioma(() => {
    volver.querySelector("span")!.textContent = gente();
    if (panel.abierto) { if (denuncia) formulario(denuncia); pintar(); }
    tarjeta.repintar();
  });
  o.ia?.alCambiar(() => { pintar(); tarjeta.repintar(); });
  viajar.alCambiar(q => {
    if (q === "viaje" && viajar.estado.viaje) { estado.textContent = viajar.estado.viaje.texto; if (!panel.abierto && !viajar.estado.viaje.ok) anunciar(viajar.estado.viaje.texto); }
    if (q === "gente") reaplicar();
    if (panel.abierto) pintar();
    tarjeta.repintar();
  });
  return {
    abrir, cerrar: () => { cerca.cerrar(); panel.cerrar(); }, get abierto() { return cerca.abierta() || panel.abierto; },
    elegir: (quien: number) => { const p = porQuien(quien); if (p) acciones.verFicha(p); },
    tarjeta: (quien: number) => tarjeta.abrir(quien),
    tarjetaAbierta: () => tarjeta.abierta(), cerrarTarjeta: () => tarjeta.cerrar(),
    amigos: () => amigos.map(a => ({ ...a })), pedir,
  };
}
