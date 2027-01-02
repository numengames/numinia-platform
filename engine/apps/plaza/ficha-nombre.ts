// «Change name» on your sheet (ficha.ts): a button that opens one field. The server decides (order `/nombre`, roles-mundo.ts): it cleans the
// name, keeps it with your identity and tells your page the result; the field closes only when the new name has arrived.
import { RANGO, capa } from "./capas.ts";
import { boton, campo, nota as aviso } from "./piezas.ts";
import { tx } from "../../packages/feature/src/idioma.ts";

export const ESPERA_MS = 4000; // no new name by then = the world refused it (its reason is in the chat)
const CADA_MS = 100;
export type HostNombre = {
  /** The name shown now. */
  actual(): string;
  pedir(nombre: string): { ok: true } | { ok: false; why: string };
  /** The new name has arrived: repaint. */
  cambiado(): void;
};

export function montarCambioDeNombre(caja: HTMLElement, h: HostNombre): void {
  const abrir = boton(tx("Change name", "Cambiar nombre"), { tipo: "silencioso" }); abrir.classList.add("tu-renombrar");
  const form = document.createElement("form"), input = campo({ rotulo: tx("Your name", "Tu nombre") }), guardar = boton(tx("Save", "Guardar"), { tipo: "primario" }), dejar = boton(tx("Cancel", "Cancelar"));
  const nota = aviso(""); nota.classList.add("tu-nombre-nota"); nota.setAttribute("role", "status");
  form.className = "tu-nombre-form"; form.hidden = true; form.noValidate = true;
  input.type = "text"; input.maxLength = 48; input.autocomplete = "off"; input.spellcheck = false; input.setAttribute("aria-label", tx("Your name", "Tu nombre"));
  guardar.type = "submit";
  form.append(input, guardar, dejar); caja.append(abrir, form, nota);
  let reloj: ReturnType<typeof setInterval> | undefined;
  const parar = () => { clearInterval(reloj); reloj = undefined; guardar.disabled = false; };
  const cerrar = (texto = "") => { parar(); form.hidden = true; abrir.hidden = false; nota.textContent = texto; abrir.focus(); };
  abrir.addEventListener("click", () => { nota.textContent = ""; input.value = h.actual(); form.hidden = false; abrir.hidden = true; input.focus(); input.select(); });
  dejar.addEventListener("click", () => cerrar());
  // typing here never moves you nor closes the sheet: Escape only leaves the field
  form.addEventListener("keydown", (e) => { e.stopPropagation(); });
  capa({ id: "ficha-nombre", rango: RANGO.panel + 1, abierta: () => !form.hidden && form.isConnected, cerrar: () => cerrar(), el: () => form });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (reloj !== undefined) return;
    const nuevo = input.value.replace(/\s+/g, " ").trim(), antes = h.actual();
    if (!nuevo) { nota.textContent = tx("Write a name.", "Escribe un nombre."); input.focus(); return; }
    if (nuevo === antes) { cerrar(); return; }
    const r = h.pedir(nuevo);
    if (!r.ok) { nota.textContent = r.why; return; }
    guardar.disabled = true; nota.textContent = tx("Saving…", "Guardando…");
    let quedan = ESPERA_MS / CADA_MS;
    reloj = setInterval(() => { // runs hidden: the wait for the server's answer has a deadline
      if (h.actual() !== antes) { h.cambiado(); cerrar(tx("Name saved.", "Nombre guardado.")); }
      else if (--quedan <= 0) { parar(); nota.textContent = tx("The world did not accept that name: the chat says why.", "El mundo no ha aceptado ese nombre: el chat dice por qué."); }
    }, CADA_MS);
  });
}
