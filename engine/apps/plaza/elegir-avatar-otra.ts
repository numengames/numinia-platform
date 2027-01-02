// ELE1: the button «Ask me to choose again when I enter» in the wardrobe panel («Tú» → «Cambiar avatar»), added late (only while the
// world's chooser switch is on). It forgets this device's memory for this world (elegir-avatar-clave.ts); the next entry asks again.
import { tx } from "../../packages/feature/src/idioma.ts";
import { boton } from "./piezas.ts";
import { olvidar, recordado } from "./elegir-avatar-clave.ts";
import type { Almacen } from "./elegir-avatar-clave.ts";

/** The device store, or null when the browser refuses even to hand it over (storage blocked): reading the global throws then. */
function almacen(): Almacen | null {
  try { return localStorage; } catch { return null; }
}

export function montarOtraVez(o: { dlg: HTMLDialogElement; cuerpo: HTMLElement; decir: (t: string, tipo?: "info" | "ok" | "error") => void; mundo: string }): void {
  const b = boton(tx("Ask me again when I enter", "Volver a preguntarme al entrar"), { tipo: "silencioso" }); b.id = "avatar-preguntar-otra-vez";
  const ver = (): void => { b.hidden = !recordado(almacen(), o.mundo); };
  b.addEventListener("click", () => {
    olvidar(almacen(), o.mundo); ver();
    if (b.hidden) o.decir(tx("Done: you will be asked next time you enter.", "Hecho: te lo preguntará la próxima vez que entres."), "ok");
    else o.decir(tx("Could not forget your choice: try again.", "No se pudo olvidar tu elección: vuelve a probar."), "error"); // the button stays
  });
  new MutationObserver(ver).observe(o.dlg, { attributes: true, attributeFilter: ["open"] }); // each time the panel opens, show it only if a choice is remembered
  ver();
  o.cuerpo.insertBefore(b, o.cuerpo.querySelector("input[type=file]"));
}
