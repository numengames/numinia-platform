// The button that leaves the world for the city is an entry in the top menu,
// no longer a corner button. The engine carries no brand: the label just says "Volver a la ciudad"; which
// city, and whether there is one at all, comes only from the world's own mundo.ajustes.json (`ciudadUrl`, read by
// ciudad-logica.ts). No world file, no URL, or a bad one: the button stays hidden, exactly as it starts in index.html.
import { cityDeparture, urlCiudad } from "./ciudad-logica.ts";
import { anunciar, decirALectores } from "./paneles.ts";
import { boton, parrafo } from "./piezas.ts";
import { RANGO, capa } from "./capas.ts";
import "./ciudad.css";
import { alCambiarIdioma, tx } from "../../packages/feature/src/idioma.ts";

export function montarCiudad(o: { mundo: unknown; boton: HTMLButtonElement; icono(nombre: string, px?: number): string }): { url: string | null } {
  const url = urlCiudad(o.mundo);
  o.boton.hidden = !url;
  if (!url) return { url };
  const rotular = (): void => { const texto = tx("Back to the city", "Volver a la ciudad"); o.boton.innerHTML = `${o.icono("globe-hemisphere-west")}<span class="solo-lector">${texto}</span>`; o.boton.title = texto; };
  alCambiarIdioma(rotular); // runs it now and on every language change
  o.boton.addEventListener("pointerdown", (e) => e.stopPropagation()); // not a joystick touch
  const notice = cityNotice(url, o.boton);
  const departure = cityDeparture({
    navigate: () => { location.href = url; },
    opening: () => { notice.close(); anunciar(tx("Opening the city…", "Abriendo la ciudad…")); },
    stillHere: () => notice.open(),
  });
  o.boton.addEventListener("click", () => departure.go());
  addEventListener("pagehide", () => { departure.cancel(); notice.close(); }); // coming back with «Back» starts clean
  return { url };
}

/** The page is still here after asking for the city: say so and offer a plain link to the same address, or stay. */
function cityNotice(url: string, opener: HTMLButtonElement): { open(): void; close(): void } {
  let box: HTMLElement | null = null;
  const close = (): void => {
    const held = box?.contains(document.activeElement);
    box?.remove(); box = null;
    if (held) (opener.getClientRects().length ? opener : document.getElementById("menu-abrir"))?.focus({ preventScroll: true });
  };
  capa({ id: "city-notice", rango: RANGO.panel + 3, abierta: () => !!box, cerrar: close, el: () => box });
  return {
    close,
    open() {
      close();
      box = document.createElement("div"); box.id = "city-notice"; box.setAttribute("role", "group");
      const mensaje = tx("The city has not opened yet. You are still in this world.", "La ciudad todavía no se ha abierto. Sigues en este mundo.");
      const text = parrafo(mensaje); text.id = "city-notice-text";
      box.setAttribute("aria-labelledby", text.id);
      const link = document.createElement("a"); link.href = url; link.textContent = tx("Open the city", "Abrir la ciudad");
      link.className = "lb-btn lb-primario";
      const stay = boton(tx("Stay here", "Seguir aquí"), { alPulsar: close });
      box.addEventListener("pointerdown", (e) => e.stopPropagation()); // not a joystick touch
      box.addEventListener("keydown", (e) => { if (e.key !== "Tab") e.stopPropagation(); }); // Enter here never walks or opens something; the router (capas.ts) hears its keys first
      box.append(text, link, stay);
      document.body.append(box);
      if (document.activeElement === document.body || document.activeElement?.id === "menu-abrir") link.focus({ preventScroll: true });
      else decirALectores(mensaje); // the visible notice already says this; do not show a second one
    },
  };
}
