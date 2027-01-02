// ficha-mundo — the settings form of a world (H7): title, picture, everyone's default avatar and how many people fit; and (EFX1) the
// loading screen's journey: style, two colours and a phrase (a switch without code: the same form, the same save, the same file).
// It lives inside the builder's «Entorno» drawer, below the switches, and shows ONLY to who the server says may (`estado.puede`:
// the administrator or an owner). It only asks (`ajustes.guardar`); the server checks who, validates, writes aventura/ficha.json and every
// page — this one too — gets the new state, so the title in the tab changes for everybody at once (`ponerTitulo`). No Three.js here.
import type { Ajustes } from "../../features/ficha-mundo/client.ts";
import { tx, ligar, alCambiarIdioma } from "../../packages/feature/src/idioma.ts";
import { cadaVisible } from "../../packages/client/src/cada-visible.ts"; // principle 2: no repaint wake-ups while the page is hidden
import { ocultar } from "./dom.ts";

type Res = { ok: true } | { ok: false; why: string };
export type ControlAjustes = {
  estado: { puede: boolean; ultimoRechazo: string; cambios: number };
  actual(): Ajustes | null;
  guardar(c: { nombre: string; portada: string; avatar: string; aforo: number; viaje?: string; compartir?: string }): Res;
  alCambiar(fn: (a: Ajustes) => void): () => void;
};
export type OpcionesFichaMundo = {
  ajustes: ControlAjustes;
  padre: HTMLElement;
  /** The house avatars one can choose as everybody's default (id + name). */
  avatares: { id: string; nombre: string }[];
  /** The pictures this server has that can be the world's picture (sha256.ext); empty = type it. */
  imagenes?: () => string[];
};

const CSS = `/* i18n-ok: CSS, not text */
#ficha-mundo { font: calc(13px * var(--escala-texto, 1))/1.45 "Geist", system-ui, sans-serif; margin-top: 12px; }
#ficha-mundo[hidden] { display: none; }
#ficha-mundo h3 { margin: 12px 0 4px; font-size: calc(14px * var(--escala-texto, 1)); }
#ficha-mundo label { display: grid; gap: 2px; margin: 6px 0; }
#ficha-mundo input, #ficha-mundo select { padding: 6px 8px; border: 0; border-radius: 6px; background: var(--n-texto); color: var(--n-fondo); font: inherit; }
#ficha-mundo button { padding: 6px 10px; border: 0; border-radius: 6px; background: var(--n-ambar); color: var(--n-fondo); font: inherit; }
#ficha-mundo input:focus-visible, #ficha-mundo select:focus-visible, #ficha-mundo button:focus-visible { outline: 3px solid var(--n-ambar); }
#ficha-mundo .estado { color: var(--n-ambar); min-height: 1.4em; }
#ficha-mundo .pista { opacity: .8; font-size: calc(12px * var(--escala-texto, 1)); }
#ficha-mundo input[type=color] { width: 44px; height: 30px; padding: 0; }
#ficha-mundo .colores { display: flex; gap: 8px; align-items: center; }
`;

/** The name goes in the tab (and nowhere else decides it); an empty name leaves the tab as it is. */
export const tituloDe = (nombre: string, actual: string): string => (nombre.trim() ? nombre.trim() : actual);

export function montarFichaMundo(o: OpcionesFichaMundo): { raiz: HTMLElement; refrescar(): void } {
  if (!document.getElementById("ficha-mundo-css")) { const st = document.createElement("style"); st.id = "ficha-mundo-css"; st.textContent = CSS; document.head.append(st); }
  const raiz = document.createElement("section");
  raiz.id = "ficha-mundo"; raiz.hidden = true; raiz.setAttribute("aria-labelledby", "ficha-mundo-h");
  const h = document.createElement("h3"); h.id = "ficha-mundo-h"; ligar(h, "textContent", "World settings", "Ajustes del mundo"); raiz.append(h);
  const campo = <T extends HTMLElement>(etiqueta: () => string, el: T, pista: (() => string) | null = null): T => {
    const l = document.createElement("label"), et = document.createTextNode(""); l.append(et, el);
    alCambiarIdioma(() => { et.textContent = etiqueta(); });
    if (pista) { const p = document.createElement("span"); p.className = "pista"; alCambiarIdioma(() => { p.textContent = pista(); }); l.append(p); }
    raiz.append(l); return el;
  };
  const nombre = campo(() => tx("Title", "Título"), Object.assign(document.createElement("input"), { type: "text", maxLength: 60, id: "ficha-nombre" }));
  const portada = campo(() => tx("World picture", "Imagen del mundo"), Object.assign(document.createElement("input"), { type: "text", id: "ficha-portada", placeholder: "<sha256>.png" }), () => tx("A picture already on this server; empty = no picture.", "Una imagen que ya está en este servidor; vacío = sin imagen."));
  const avatar = campo(() => tx("Default avatar", "Avatar por defecto"), document.createElement("select"), () => tx("Everyone who joins afterwards wears it, until each one picks their own.", "Lo llevan todos los que entran después, hasta que cada uno elija el suyo."));
  avatar.id = "ficha-avatar";
  avatar.append(ligar(Object.assign(document.createElement("option"), { value: "" }), "textContent", "The house one", "El de la casa"));
  for (const a of o.avatares) avatar.append(Object.assign(document.createElement("option"), { value: a.id, textContent: a.nombre || a.id }));
  const aforo = campo(() => tx("People limit", "Límite de personas"), Object.assign(document.createElement("input"), { type: "number", min: "0", max: "1000", step: "1", id: "ficha-aforo" }));
  const pistaAforo = aforo.parentElement!.querySelector(".pista") as HTMLElement | null ?? aforo.parentElement!.appendChild(Object.assign(document.createElement("span"), { className: "pista" }));
  // EFX1: the loading screen's journey. An empty style = the house one (the jump in amber and turquoise, saying the world's name).
  const viajeEstilo = campo(() => tx("Loading screen", "Pantalla de carga"), document.createElement("select"), () => tx("What people see while the world loads. Saved with the world; applies to the next load.", "Lo que se ve mientras carga el mundo. Se guarda con el mundo; vale desde la próxima carga."));
  viajeEstilo.id = "ficha-viaje-estilo";
  for (const [v, en, es] of [["", "The house one (jump)", "El de la casa (salto)"], ["salto", "Jump: stars stretching into lines", "Salto: estrellas que se estiran en líneas"], ["portal", "Portal: a turning spiral", "Portal: una espiral que gira"]] as const) viajeEstilo.append(ligar(Object.assign(document.createElement("option"), { value: v }), "textContent", en, es)); // i18n-ok: each [value, en, es] row goes straight into ligar()
  const color = (id: string, etiqueta: () => string) => { const i = Object.assign(document.createElement("input"), { type: "color", id }); const l = document.createElement("label"); l.className = "colores"; const t = document.createTextNode(""); alCambiarIdioma(() => { t.textContent = etiqueta(); }); l.append(t, i); raiz.append(l); return i; };
  const viajeColor1 = color("ficha-viaje-color1", () => tx("Loading colour 1", "Color de carga 1")), viajeColor2 = color("ficha-viaje-color2", () => tx("Loading colour 2", "Color de carga 2"));
  const viajeFrase = campo(() => tx("Loading phrase", "Frase de carga"), Object.assign(document.createElement("input"), { type: "text", maxLength: 40, id: "ficha-viaje-frase" }), () => tx("Up to 40 characters; empty = the world's title.", "Hasta 40 caracteres; vacío = el título del mundo."));
  const compartir = campo(() => tx("Who may share on screens", "Quién puede compartir en las pantallas"), document.createElement("select"), () => tx("Screen sharing, video files and links on a monitor. Moderators are those who direct or run the world.", "Compartir la pantalla, ficheros de vídeo y enlaces en un monitor. Moderadores: quien dirige o manda en el mundo."));
  compartir.id = "ficha-compartir";
  compartir.append(ligar(Object.assign(document.createElement("option"), { value: "moderadores" }), "textContent", "Moderators", "Moderadores"), ligar(Object.assign(document.createElement("option"), { value: "todos" }), "textContent", "Everyone", "Todos"));
  let elegido = false; // only what the person changed here is sent: the panel's quick switch is not undone by saving
  compartir.addEventListener("change", () => { elegido = true; });
  const guardar = Object.assign(document.createElement("button"), { type: "button", id: "ficha-guardar" }); ligar(guardar, "textContent", "Save settings", "Guardar ajustes");
  const estado = Object.assign(document.createElement("p"), { className: "estado", id: "ficha-estado" }); estado.setAttribute("role", "status"); estado.setAttribute("aria-live", "polite");
  raiz.append(guardar, estado); o.padre.append(raiz);
  void o.imagenes;

  let editando = false, viajeTocado = false;
  const rellenar = (a: Ajustes) => {
    if (!editando) {
      nombre.value = a.nombre; portada.value = a.portada; avatar.value = a.avatar; aforo.value = String(a.aforo);
      const [e, c1, c2, ...f] = a.viaje.split(","); // «estilo,#c1,#c2,frase»; empty = the world sets none: the house's jump
      viajeEstilo.value = e; viajeColor1.value = c1 || "#efa517"; viajeColor2.value = c2 || "#a6dad5"; viajeFrase.value = f.join(","); viajeTocado = false;
    }
    if (!elegido) compartir.value = a.compartir;
    if (aforo.max !== String(a.capacidad)) aforo.max = String(a.capacidad);
    const pista = tx(`0 = no limit of its own (this engine allows ${a.capacidad}). If more people are already inside, nobody is removed: the next one to arrive finds the door closed.${a.guardado ? "" : " This world has no folder to save in: the change lasts until a restart."}`,
      `0 = sin límite propio (este motor admite ${a.capacidad}). Si ya hay más dentro, nadie sale: el siguiente en llegar encuentra la puerta cerrada.${a.guardado ? "" : " Este mundo no tiene carpeta donde guardar: el cambio dura hasta reiniciar."}`);
    if (pistaAforo.textContent !== pista) pistaAforo.textContent = pista; // the page refreshes this once a second: write only on a change
  };
  for (const el of [nombre, portada, avatar, aforo, viajeEstilo, viajeColor1, viajeColor2, viajeFrase, compartir]) el.addEventListener("input", () => { editando = true; estado.textContent = ""; if (el === viajeEstilo || el === viajeColor1 || el === viajeColor2 || el === viajeFrase) viajeTocado = true; });
  const refrescar = () => { ocultar(raiz, !(o.ajustes.estado.puede && o.ajustes.actual())); const a = o.ajustes.actual(); if (a) rellenar(a); };
  guardar.addEventListener("click", () => {
    const r = o.ajustes.guardar({ nombre: nombre.value.trim(), portada: portada.value.trim(), avatar: avatar.value, aforo: Math.max(0, Math.floor(Number(aforo.value) || 0)), ...(viajeTocado ? { viaje: viajeEstilo.value ? [viajeEstilo.value, viajeColor1.value, viajeColor2.value, viajeFrase.value.trim()].join(",") : "" } : {}), compartir: elegido ? compartir.value : "" });
    if (!r.ok) { estado.textContent = r.why; return; }
    const antes = o.ajustes.estado.cambios;
    estado.textContent = tx("Saving…", "Guardando…");
    const t = setInterval(() => { // runs hidden: the wait for the server's answer has a deadline
      if (o.ajustes.estado.ultimoRechazo && o.ajustes.estado.cambios === antes) { estado.textContent = o.ajustes.estado.ultimoRechazo; o.ajustes.estado.ultimoRechazo = ""; clearInterval(t); }
      else if (o.ajustes.estado.cambios > antes) { estado.textContent = tx("Saved.", "Guardado."); editando = false; elegido = false; refrescar(); clearInterval(t); }
    }, 150);
    setTimeout(() => clearInterval(t), 5000);
  });
  o.ajustes.alCambiar(() => refrescar()); alCambiarIdioma(() => { const a = o.ajustes.actual(); if (a) rellenar(a); });
  cadaVisible(refrescar, 1000); // «puede» arrives as an event, not as state: re-read it while the page is open
  return { raiz, refrescar };
}
