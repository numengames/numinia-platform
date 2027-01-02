// The chat box (J3): Enter opens it, Enter sends, Escape closes; «/» opens it with the slash typed. The list
// (role=log, polite) shows the last 30 lines and is what screen readers hear; the zone's history arrives without being
// read line by line. A «Chat» button on touch screens. What people write goes in with textContent only, never HTML.
// main.ts passes the chat of features/chat/client.ts (only composition roots import features/).
import { RANGO, capa } from "./capas.ts";
import { escribiendo } from "./escribiendo.ts";
import { teclaDeBoton } from "./interruptor-ui.ts";
import { esTactil, perfil } from "./perfil-aparato.ts";
import { esMovil } from "../../packages/client/src/movil.ts";
import { el } from "./dom.ts";
import { boton, botonera, pestanas, vacio } from "./piezas.ts";
import { botonCerrar } from "./cerrar.ts";
import { vestirMarco } from "./marco-casa.ts";
import { anunciar } from "./paneles.ts"; // F1: an answer only for you («te han silenciado») also reaches the status region when the chat is closed
import { tx, ligar, alCambiarIdioma } from "../../packages/feature/src/idioma.ts";
import { teclado, MUNDO } from "./teclado.ts";
import { teclas } from "./teclas.ts";

type Linea = { tipo: "cerca" | "zona" | "antes" | "aviso"; quien: number; nombre: string; texto: string; tuyo: boolean };
type Res = { ok: true } | { ok: false; why: string };
type Chat = { lineas: readonly Linea[]; alLlegar(fn: (l: Linea) => void): void; decir(texto: string, canal?: "cerca" | "zona"): Res };
export const LISTA_MAX = 30;
export function montarChat(chat: Chat, raiz: HTMLElement, burbuja?: () => Res | undefined) {
  const $ = <T extends HTMLElement>(sel: string) => raiz.querySelector(sel) as T;
  const lista = $<HTMLOListElement>("#chat-lista"), form = $<HTMLFormElement>("#chat-form"), input = $<HTMLInputElement>("#chat-texto");
  const estado = $<HTMLElement>("#chat-estado"), pastilla = $<HTMLButtonElement>("#chat-boton");
  const tactil = esTactil(), movil = esMovil(perfil().clase);
  let canal: "cerca" | "zona" = "cerca";
  let origen: HTMLElement | null = null;
  let silencio: ReturnType<typeof setTimeout> | undefined;
  const marco = el("div", { className: "comunicacion" }), cuerpo = el("div", { className: "cuerpo" });
  const acceso = boton("", { icono: "chat-text", alPulsar: () => {
    const frases = document.querySelector<HTMLButtonElement>("#frases[open] .cerrar");
    if (frases) { frases.click(); abrir(); }
    else if (form.hidden) abrir(); else cerrar();
  } });
  const canales = el("div", { className: "chat-canales" });
  lista.before(canales);
  if (!movil) {
    const cierre = botonCerrar();
    cierre.addEventListener("click", () => cerrar());
    marco.append(el("header", {}, el("h2", { textContent: "Chat" }), cierre), cuerpo);
    vestirMarco(marco, { marco: "otro" });
    cuerpo.append(canales, lista, form, estado);
    acceso.id = "chat-acceso"; acceso.setAttribute("aria-label", "Chat"); acceso.setAttribute("aria-controls", form.id);
    acceso.setAttribute("aria-expanded", "false"); acceso.title = "Chat";
    raiz.prepend(marco, acceso);
    form.classList.add("lb-botonera");
    alCambiarIdioma(() => {
      const frases = boton(tx("Phrases", "Frases"), { alPulsar: () => {
        const puerta = document.getElementById("frases-abrir");
        if (!puerta) { estado.textContent = tx("Phrases are not available yet.", "Las frases aún no están disponibles."); return; }
        input.focus(); puerta.click();
      } });
      const ia = boton(tx("AI bubble", "Burbuja de IA"), { alPulsar: () => {
        const r = burbuja?.();
        if (r?.ok) cerrar(false);
        else estado.textContent = r?.why ?? tx("Step into an AI’s bubble to talk to it.", "Entra en la burbuja de una IA para hablar con ella.");
      } });
      cuerpo.querySelector("div.lb-botonera")?.remove();
      form.querySelector("button")?.remove();
      form.append(boton(tx("Send", "Enviar"), { alPulsar: () => enviar() }));
      form.after(botonera(frases, ia));
    });
  }
  alCambiarIdioma(() => {
    raiz.querySelector(".lb-vacio")?.remove();
    form.before(vacio("chat-text", tx("No messages yet.", "Aún no hay mensajes.")));
    const grupo = pestanas<"cerca" | "zona">({ rotulo: tx("Who can read you", "Quién te lee"), elegida: canal,
      opciones: [{ id: "cerca", texto: tx("Near", "Cerca") }, { id: "zona", texto: tx("Area", "Zona") }],
      alElegir: (c) => { canal = c; input.focus(); } });
    const [cerca, zona] = grupo.el.querySelectorAll("button");
    cerca.title = tx("People within 20 m can read you.", "Te leen quienes están a menos de 20 m.");
    zona.id = "chat-canal"; zona.title = tx("The entire area can read you. One message every 5 seconds.", "Te lee toda la zona. Un mensaje cada 5 segundos.");
    canales.replaceChildren(grupo.el);
  });
  const pintar = (l: Linea) => {
    const li = document.createElement("li");
    li.className = l.tipo;
    if (l.tipo === "aviso") { li.textContent = l.texto; if (form.hidden) anunciar(l.texto); }
    else {
      const quien = document.createElement("b");
      quien.textContent = (l.tuyo ? tx("You", "Tú") : l.nombre) + (l.tipo === "zona" ? tx(" (to the area)", " (a la zona)") : l.tipo === "antes" ? tx(" (earlier)", " (antes)") : "");
      li.append(quien, document.createTextNode(`: ${l.texto}`));
    }
    if (l.tipo === "antes") { // the zone's history: shown, not read aloud line by line
      lista.setAttribute("aria-live", "off");
      clearTimeout(silencio);
      silencio = setTimeout(() => lista.setAttribute("aria-live", "polite"), 400);
    }
    // Stay on the line being read or copied. Only follow new messages from the bottom.
    const seguir = form.hidden || lista.scrollHeight - lista.scrollTop - lista.clientHeight < 2;
    lista.append(li);
    while (lista.childElementCount > LISTA_MAX) lista.firstElementChild!.remove();
    if (seguir) lista.scrollTop = lista.scrollHeight;
  };
  const abrir = (con = "") => {
    if (form.hidden) origen = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // On phones the pill owns the sheet, including the keyboard inset and unread count.
    if (movil && raiz.dataset.estado !== "completo") raiz.querySelector<HTMLButtonElement>("#chat-pill")?.click();
    form.hidden = false;
    if (!movil) marco.classList.add("panel-j5");
    for (const b of [pastilla, acceso]) b.setAttribute("aria-expanded", "true");
    if (con) input.value = con;
    lista.scrollTop = lista.scrollHeight;
    input.focus();
  };
  const cerrar = (descartar = true) => {
    const devolver = raiz.contains(document.activeElement);
    form.hidden = true; marco.classList.remove("panel-j5");
    for (const b of [pastilla, acceso]) b.setAttribute("aria-expanded", "false");
    if (descartar) input.value = "";
    estado.textContent = "";
    input.blur();
    if (devolver) origen?.focus({ preventScroll: true });
    origen = null;
  };
  const enviar = () => {
    if (!input.value.trim()) { estado.textContent = tx("Write a message first.", "Escribe un mensaje antes de enviarlo."); input.focus(); return; }
    const r = chat.decir(input.value, canal);
    if (!r.ok) { estado.textContent = r.why; input.focus(); return; } // the text stays, so it can be fixed
    input.value = ""; estado.textContent = "";
    if (!tactil) cerrar(); // on desktop, back to walking; on a phone the keyboard stays for the next line
  };

  // The two conversation cards share a rank: Escape closes the newer one, not an older chat draft.
  capa({ id: "chat", rango: RANGO.modo + 1, abierta: () => !form.hidden, cerrar, el: () => movil ? form : marco });
  for (const l of chat.lineas) pintar(l);
  chat.alLlegar(pintar);
  form.addEventListener("submit", (e) => { e.preventDefault(); enviar(); });
  input.addEventListener("keydown", (e) => {
    if (e.isComposing) return;
    if (e.key === "Enter") { e.preventDefault(); if (!input.value.trim()) cerrar(); else enviar(); }
  });
  input.addEventListener("input", () => { const n = new TextEncoder().encode(input.value).length; estado.textContent = n > 160 ? tx(`${n} of 200 bytes`, `${n} de 200 bytes`) : ""; });
  // Use the configured chat key, plus the slash shortcut. Enter still activates a focused button.
  teclado.escuchar({ id: "chat-abrir", capa: MUNDO, propio: true, enCampo: true, pulsar: (e) => {
    if (escribiendo(e) || e.isComposing || e.repeat || (!teclas.es(e, "chat") && e.key !== "/")) return;
    const t = e.target as Element | null;
    if (e.key === "Enter" && t?.closest?.("button, a, summary, [role=button]")) return;
    if (document.querySelector(movil ? "dialog[open]" : "dialog:modal")) return; // Floating desktop windows leave chat available.
    e.preventDefault();
    abrir(e.key === "/" ? "/" : "");
  } });
  if (tactil) { pastilla.hidden = false; ligar(input, "placeholder", "Type here…", "Escribe aquí…"); }
  pastilla.addEventListener("click", () => (form.hidden ? abrir() : cerrar()));
  raiz.addEventListener("keydown", (e) => { if (teclaDeBoton(e)) e.stopPropagation(); });
  for (const tipo of ["pointerdown", "wheel"]) raiz.addEventListener(tipo, (e) => e.stopPropagation());
  return { abrir, cerrar, get abierto() { return !form.hidden; } };
}
