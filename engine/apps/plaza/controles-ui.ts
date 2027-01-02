// The keys of the world, one row per action, built with the book's pieces: its name, its other keys, and the key in effect as a
// button (press it, press the new key). A key somebody else has says who and asks swap or cancel; «Reset keys» brings every default
// back. Saved by teclas.ts in this browser. Shown by the window of F1 (teclas-ventana.ts) and by Settings → Controls.
import { RANGO, capa } from "./capas.ts";
import { el } from "./dom.ts";
import { ajuste, boton, botonera, datos, grupo, nota, tecla } from "./piezas.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import { OTROS_MODOS, nombreDe, nombreGrupo, nombreTecla as nombreCorto, claveDeEvento, type Accion, type Teclas } from "./teclas.ts";
import { extrasVisibles } from "./teclas-extras.ts";
import { teclado } from "./teclado.ts";

/** A key name as it is read on the page: the space bar is the one name that is a word in each language. */
const rotulo = (s: string): string => s.replace(/\bSpace\b/, tx("Space", "Espacio"));
const nombreTecla = (clave: string): string => rotulo(nombreCorto(clave));
const SOLO_MODIFICADOR = /^(Control|Alt|Meta|OS)(Left|Right)$/;
function nombreEnLibro(a: Accion): string {
  switch (a.id) {
    case "ayuda": return tx("Controls and keys", "Controles y teclas");
    case "bolsa": return tx("Bag", "Mochila");
    case "director": return tx("Director (if you direct)", "Director (si diriges)");
    case "pantalla": return tx("Full screen (seated facing a playing video)", "Pantalla completa (si estás sentado frente a un vídeo en marcha)");
    default: return nombreDe(a);
  }
}

/** `mandos`: where the status line and «Reset keys» go; without it they open the list. */
export function tablaControles(t: Teclas, o: { mandos?: HTMLElement } = {}): HTMLElement {
  const raiz = el("div", { className: "controles-tabla" }), cuerpo = el("div");
  const aviso = el("p", { className: "lb-nota controles-aviso" }); aviso.setAttribute("role", "status"); aviso.setAttribute("aria-live", "polite");
  const enfocar = (id: string): void => { cuerpo.querySelector<HTMLElement>(`[data-accion="${id}"] .suya-boton`)?.focus(); };
  const decir = (m: string): void => { aviso.textContent = m; };
  function ofrecerCambio(a: Accion, otro: Accion, clave: string): void {
    const mia = t.principal(a.id);
    const conflicto = tx(`${nombreTecla(clave)} already does «${nombreEnLibro(otro)}».`, `${nombreTecla(clave)} ya hace «${nombreEnLibro(otro)}».`);
    if (!mia || otro.fija || otro.extra?.includes(clave)) {
      decir(`${conflicto} ${tx("Choose another key.", "Elige otra tecla.")}`);
      return;
    }
    const cancelar = () => { decir(tx("Cancelled.", "Cancelado.")); enfocar(a.id); };
    const no = boton(tx("Cancel", "Cancelar"), { alPulsar: cancelar });
    const si = boton(tx("Swap", "Intercambiar"), { tipo: "primario", alPulsar: () => {
      const s = t.intercambiar(a.id, clave);
      decir(s.ok ? `${nombreEnLibro(a)}: ${nombreTecla(clave)} · ${nombreEnLibro(otro)}: ${nombreTecla(mia)}.` : s.why);
      enfocar(a.id);
    } });
    decir(`${conflicto} ${tx(`Swap with ${nombreTecla(mia)}?`, `¿La intercambias por ${nombreTecla(mia)}?`)}`);
    const opciones = botonera(no, si);
    opciones.addEventListener("focusout", (e) => { if (!opciones.contains(e.relatedTarget as Node | null)) decir(""); });
    aviso.append(opciones);
    capa({ id: "tecla-cambio", rango: RANGO.tecla, abierta: () => opciones.contains(document.activeElement), cerrar: cancelar });
    no.focus(); aviso.scrollIntoView({ block: "nearest" });
  }
  const filaDe = (a: Accion): HTMLElement => {
    const nombre = nombreEnLibro(a);
    const suya = t.suya(a.id), ayuda = [suya ? tx(`Default: ${a.defecto.map(nombreTecla).join(" / ") || "none"}`, `De serie: ${a.defecto.map(nombreTecla).join(" / ") || "ninguna"}`) : "", ...extrasVisibles(a).map(nombreTecla), a.fija ? tx("Cannot be changed", "No se puede cambiar") : ""].filter(Boolean).join(" · ");
    let control: HTMLElement;
    if (a.fija) control = tecla(rotulo(t.etiqueta(a.id)) || "—");
    else {
      const b: HTMLButtonElement = boton(rotulo(t.etiqueta(a.id)) || "—", { alPulsar: () => empezar(a.id, b) }); b.className += " suya-boton";
      b.setAttribute("aria-label", tx(`${nombre}: ${suya ? `yours is ${nombreTecla(suya)}` : `${rotulo(t.etiqueta(a.id)) || "no key"}, the default`}. Press to choose a key`, `${nombre}: ${suya ? `la tuya es ${nombreTecla(suya)}` : `${rotulo(t.etiqueta(a.id)) || "sin tecla"}, la de serie`}. Pulsa para elegir una tecla`));
      control = el("span", { className: "controles-mandos" });
      control.append(b); // ajuste() binds the label to the first button, never to the reset
      if (suya) {
        const x = boton("×", { tipo: "silencioso", titulo: tx("Use the default again", "Volver a la de serie"), alPulsar: () => {
          const original = a.defecto[0], otro = original && t.dueno(original, a.id);
          if (otro) return ofrecerCambio(a, otro, original);
          t.limpiar(a.id);
          decir(tx(`${nombre}: back to ${rotulo(t.etiqueta(a.id)) || "no key"}.`, `${nombre}: vuelve a ${rotulo(t.etiqueta(a.id)) || "no tener tecla"}.`));
        } });
        x.className += " suya-borrar"; x.setAttribute("aria-label", tx(`${nombre}: use the default again`, `${nombre}: volver a la de serie`));
        control.append(x);
      }
    }
    const r = ajuste({ nombre, ...(ayuda ? { ayuda } : {}), control });
    r.dataset.accion = a.id; r.dataset.fila = "";
    return r;
  };
  const pintar = (): void => {
    const activo = document.activeElement;
    const enUso = activo && cuerpo.contains(activo) ? activo.closest<HTMLElement>("[data-accion]")?.dataset.accion : undefined;
    const filas: HTMLElement[] = [];
    let actual = "";
    for (const a of t.acciones) {
      if (a.grupo !== actual) {
        actual = a.grupo;
        const g = grupo(nombreGrupo(a.grupo)); g.dataset.fila = "";
        if (o.mandos && !filas.length) g.className = "lb-grupo solo-lector";
        filas.push(g);
      }
      filas.push(filaDe(a));
    }
    cuerpo.replaceChildren(...filas);
    if (enUso) enfocar(enUso);
  };
  function empezar(id: string, b: HTMLButtonElement): void {
    if (b.classList.contains("escuchando")) return;
    const a = t.accion(id)!;
    b.focus();
    b.textContent = tx("Press a key…", "Pulsa una tecla…"); b.classList.add("escuchando");
    decir(tx(`${nombreEnLibro(a)}: press the key you want (Esc cancels).`, `${nombreEnLibro(a)}: pulsa la tecla que quieras (Esc cancela).`));
    const fin = (): void => {
      dejar(); b.removeEventListener("blur", fin); b.classList.remove("escuchando");
      b.textContent = rotulo(t.etiqueta(id)) || "—"; decir("");
    };
    const alTeclear = (e: KeyboardEvent): void => {
      if (document.activeElement !== b) { fin(); return; }
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.repeat || SOLO_MODIFICADOR.test(e.code)) return;
      const clave = claveDeEvento(e);
      fin();
      const r = t.asignar(id, clave);
      if (r.ok) decir(`${nombreEnLibro(a)}: ${nombreTecla(clave)}.`);
      else if (r.conflicto) ofrecerCambio(a, t.accion(r.conflicto)!, clave);
      else decir(r.why);
    };
    // Capture after Escape but before world shortcuts (including O). Never keep a listener on a dismissed window.
    capa({ id: "tecla-nueva", rango: RANGO.tecla, abierta: () => b.classList.contains("escuchando") && document.activeElement === b, cerrar: fin });
    const dejar = teclado.escuchar({ id: "tecla-nueva", capa: RANGO.tecla, captura: true, enCampo: true, pulsar: alTeclear });
    b.addEventListener("blur", fin);
  }

  const restablecer = boton(tx("Reset keys", "Restablecer teclas"), { titulo: tx("Every key goes back to its default", "Cada tecla vuelve a la de serie"), alPulsar: () => { t.restablecer(); decir(tx("All keys are back to the default.", "Todas las teclas vuelven a las de serie.")); } });
  restablecer.className += " controles-reset";
  const otros = el("div", { className: "controles-otros" }, grupo(tx("Other modes", "Otros modos")), nota(tx("While these are open they keep their own keys:", "Mientras estén abiertos usan sus propias teclas:")),
    datos(OTROS_MODOS.map((m) => [tx(m.modo, m.es), tx(m.teclas, m.teclasEs)] as const)));
  let puesta = false; // a list its window replaced (another language, a rebuild) stops listening
  const dejar = t.alCambiar(() => { if (raiz.isConnected) puesta = true; else if (puesta) { dejar(); return; } pintar(); });
  pintar();
  if (o.mandos) o.mandos.append(aviso, el("div", { className: "controles-reset-caja" }, restablecer)); else raiz.append(el("div", { className: "controles-reset-caja" }, restablecer), aviso);
  raiz.append(cuerpo, otros);
  return raiz;
}
