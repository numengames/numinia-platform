// A feature may have its own key, a slot, both, or neither. Never create a second keymap:
// slots share their key across both rows, and only the server's inventory confirms a move.
import { tx } from "../../packages/feature/src/idioma.ts";
import { entradaDe, HUECOS_POR_FILA } from "../../features/inventario/barra.ts";
import type { inventarioCtl } from "../../features/inventario/client.ts";
import { el } from "./dom.ts";
import { piezaLibro, sesionLibro } from "./libro-contexto.ts";
import { cargadorDeLaBarra, huecoDeTecla, numeroDeHueco, ponerEnLaBarra } from "./libro-acciones-barra.ts";
import type { ModuloBarra } from "./libro-acciones-barra.ts";
import { type AccionLibro, idDeTecla } from "./libro-acciones-datos.ts";
import { ajuste, boton, botonera, campo, nota, pestanas, tecla } from "./piezas.ts";
import { teclas } from "./teclas.ts";

const mayus = () => tx("Shift+", "Mayús+");
const deHueco = (h: number) => `barra${numeroDeHueco(h)}`;
const deFila = (h: number, fila: number) => (fila ? mayus() : "") + teclas.etiqueta(deHueco(h));
const destino = (h: number, fila: number) => document.querySelector<HTMLElement>(`[data-barra-fila="${fila}"][data-barra-hueco="${h}"]`);
const libre = () => Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ").find((t) => !teclas.dueno(`Key${t}`));

export function controles(pag: HTMLElement, combate: boolean) {
  const inv = piezaLibro("inventario") as Pick<typeof inventarioCtl, "barra" | "alCambiar"> | undefined;
  const aviso = nota(""); aviso.classList.add("lb-acc-aviso"); aviso.setAttribute("role", "status");
  const opciones = el("div"), mandos = el("div");
  let barra: ModuloBarra | null = null, actual: AccionLibro | undefined, firma = "", fila = 0, ayudaInicial = "";
  let pendiente: { h: number; f: number; editar: boolean; espera: ReturnType<typeof setTimeout> } | undefined;
  const enfocar = (cambiar = false) => mandos.querySelectorAll("button")[cambiar && !combate ? 1 : 0]?.focus();
  function limpiar() {
    if (pendiente) clearTimeout(pendiente.espera);
    pendiente = undefined; actual = undefined; firma = ""; fila = 0;
    ayudaInicial = ""; aviso.textContent = ""; opciones.replaceChildren();
  }
  const cantidad = () => barra?.medidasDeLaBarra?.().porFila ?? (document.documentElement.dataset.aparato?.startsWith("movil") ? 5 : HUECOS_POR_FILA);
  function posicion(id: string) {
    const guardada = inv?.barra(), n = cantidad();
    const huecos = guardada?.guardada ? guardada.huecos : barra?.inicial?.(sesionLibro()?.features.actions() ?? [], n, n < HUECOS_POR_FILA);
    const i = huecos?.indexOf(entradaDe({ tipo: "accion", id })) ?? -1;
    if (i < 0 || i % HUECOS_POR_FILA >= n) return null;
    const h = i % HUECOS_POR_FILA, segunda = i >= HUECOS_POR_FILA;
    const oculta = segunda && (guardada?.guardada ? !guardada.segunda : !!destino(h, 1)?.parentElement?.hidden);
    return { h, segunda, oculta, nombre: deFila(h, Number(segunda)) };
  }
  function decir(texto: string, ok: boolean) {
    aviso.textContent = texto; aviso.dataset.ok = String(ok);
    if (texto) aviso.scrollIntoView({ block: "nearest" });
  }
  function cerrarOpciones() {
    opciones.replaceChildren(); aviso.dataset.ok = "true"; aviso.textContent = ayudaInicial;
  }
  function instruccion(nombre: string, t: string, p: ReturnType<typeof posicion>) {
    const cerrar = combate ? tx("Close Combat", "Cierra Combate") : tx("Close the book", "Cierra el libro");
    if (p?.oculta) return tx(`${cerrar}, show row 2 with ↑ on the bar and press ${t}.`, `${cerrar}, abre la fila 2 con ↑ en la barra y pulsa ${t}.`);
    if (p && destino(p.h, Number(p.segunda))?.getAttribute("aria-disabled") === "true") {
      return tx(`${nombre} is unavailable right now. Use ${t} when it becomes available.`, `Ahora no puedes usar «${nombre}». Cuando esté disponible, pulsa ${t}.`);
    }
    return tx(`${cerrar} and press ${t} to use ${nombre}.`, `${cerrar} y pulsa ${t} para usar «${nombre}».`);
  }
  // The request being accepted is not the same as the inventory confirming it.
  async function poner(a: AccionLibro, h: number, f = fila, abrirEditor = false) {
    if (pendiente) return;
    const r = await ponerEnLaBarra(a.nombre, f, h, a.id);
    if (actual !== a) return;
    if (!r.ok) { decir(r.texto, false); return; }
    opciones.replaceChildren();
    decir(tx("Saving…", "Guardando…"), true);
    const espera = setTimeout(() => {
      pendiente = undefined;
      decir(tx("No confirmation yet. Check the bar and try again.", "No se ha confirmado el cambio. Comprueba la barra y vuelve a intentarlo."), false);
    }, 5000);
    pendiente = { h, f, editar: abrirEditor, espera };
    actualizar();
  }
  function elegir(a: AccionLibro, abrirEditor = false, arrastre = false) {
    aviso.textContent = "";
    const huecos = botonera(); huecos.classList.add("c09-huecos");
    const pintar = () => {
      huecos.replaceChildren();
      for (let h = 0; h < cantidad(); h++) {
        const n = numeroDeHueco(h), b = boton(n, { alPulsar: () => void poner(a, h, fila, abrirEditor) });
        b.classList.add("lb-acc-hueco"); b.dataset.posicion = String(h);
        b.title = destino(h, fila)?.getAttribute("aria-label") ?? n;
        b.setAttribute("aria-label", tx(`Put ${a.nombre} in slot ${n}. ${b.title}`, `Poner ${a.nombre} en el hueco ${n}. ${b.title}`));
        huecos.append(b);
      }
    };
    const filas = pestanas({ rotulo: tx("Bar row", "Fila de la barra"), elegida: String(fila),
      opciones: [{ id: "0", texto: tx("Row 1", "Fila 1") }, { id: "1", texto: tx("Row 2 · Shift", "Fila 2 · Mayús") }],
      alElegir: (id) => { fila = Number(id); pintar(); } });
    pintar();
    const ayuda = abrirEditor ? tx("First choose a slot to replace. Then enter a letter or number.", "Primero elige qué hueco sustituir. Después escribe una letra o un número.") :
      combate ? tx("Choose a slot to replace. Change its key in Spells.", "Elige qué hueco sustituir. Puedes cambiar su tecla en Conjuros.") :
      tx("Choose a number to replace that slot. For a letter, select “Change key” next.", "Elige un número para sustituir ese hueco. Para usar una letra, pulsa después «Cambiar tecla».");
    opciones.replaceChildren(nota(ayuda), filas.el, huecos);
    if (!arrastre) filas.el.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
    huecos.scrollIntoView({ block: "nearest" });
  }
  function editar(a: AccionLibro, id: string) {
    const entrada = campo();
    entrada.maxLength = 1; entrada.autocomplete = "off"; entrada.size = 3;
    const alternativa = botonera();
    const aceptar = () => {
      opciones.replaceChildren(); enfocar(true);
      const p = id.startsWith("barra") ? posicion(a.id) : null;
      const t = p?.nombre ?? teclas.etiqueta(id);
      const uso = id === "gestos" ? tx(`Close the book and hold ${t} to open the wheel.`, `Cierra el libro y mantén pulsada ${t} para abrir la rueda.`) : instruccion(a.nombre, t, p);
      const guardada = p ? tx(`Key saved for slot ${numeroDeHueco(p.h)}.`, `Tecla guardada para el hueco ${numeroDeHueco(p.h)}.`) : tx("Key saved.", "Tecla guardada.");
      decir(`${guardada} ${uso}`, true);
    };
    entrada.addEventListener("input", () => { alternativa.replaceChildren(); aviso.textContent = ""; });
    const guardar = () => {
      const valor = entrada.value.toUpperCase();
      if (!/^[A-Z0-9]$/.test(valor)) { decir(tx("Enter A–Z or 0–9.", "Escribe una letra de la A a la Z o un número del 0 al 9."), false); return; }
      const h = huecoDeTecla(valor), code = h < 0 ? `Key${valor}` : `Digit${valor}`;
      const r = teclas.asignar(id, code);
      if (!r.ok) {
        const otro = r.conflicto ? teclas.accion(r.conflicto) : undefined, anterior = teclas.etiqueta(id);
        let motivo = r.why;
        if (otro?.id.startsWith("barra")) {
          const n = otro.id.slice("barra".length), pos = huecoDeTecla(n);
          if (pos >= 0 && pos < cantidad()) {
            const contenido = destino(pos, 0)?.getAttribute("aria-label") ?? n;
            motivo = tx(`${contenido}. Replace this slot to use ${valor}.`, `${contenido}. Sustituye este hueco para usar ${valor}.`);
            alternativa.replaceChildren(boton(tx(`Put in slot ${n} · row 1`, `Poner en el hueco ${n} · fila 1`), { alPulsar: () => void poner(a, pos, 0) }));
          } else motivo = tx("That slot isn't on this device. Choose another key.", "Este dispositivo no tiene ese hueco. Elige otra tecla.");
        } else if (otro && !otro.fija && anterior && teclas.principal(otro.id) === code) {
          alternativa.replaceChildren(boton(tx(`Swap ${anterior} and ${valor}`, `Intercambiar ${anterior} y ${valor}`), { alPulsar: () => {
            if (teclas.principal(otro.id) !== code) return guardar();
            const cambio = teclas.intercambiar(id, code);
            if (cambio.ok) aceptar(); else decir(cambio.why, false);
          } }));
        }
        entrada.select(); decir(motivo, false); return;
      }
      aceptar();
    };
    entrada.addEventListener("keydown", (e) => {
      if (e.key.length === 1) e.stopPropagation();
      if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); guardar(); }
    });
    const ejemplo = libre();
    const ayuda = id.startsWith("barra") ? tx(`Changes slot ${id.slice(5)} in both rows. Hold Shift for row 2.`, `Cambia la tecla del hueco ${id.slice(5)} en ambas filas. Para la segunda, mantén Mayús.`) :
      id === "usar" ? tx("Also changes the main action key.", "También cambia la tecla de la acción principal.") :
      id === "gestos" ? tx("Tap to wave. Hold to open the wheel.", "Pulsa para saludar. Mantén para abrir la rueda.") : "";
    const pista = ejemplo ? tx(`${ejemplo} is free.`, `${ejemplo} está libre.`) : "";
    opciones.replaceChildren(ajuste({ nombre: tx("Type a letter or number", "Escribe una letra o un número"), ayuda: [pista, ayuda].filter(Boolean).join(" "), control: entrada }),
      alternativa, botonera(boton(tx("Save key", "Guardar tecla"), { tipo: "primario", alPulsar: guardar }), boton(tx("Cancel", "Cancelar"), { alPulsar: () => {
        cerrarOpciones(); enfocar(true);
      } })));
    entrada.focus(); opciones.scrollIntoView({ block: "nearest" });
  }
  function actualizar() {
    const a = actual; if (!a) return;
    const p = posicion(a.id), propia = idDeTecla(a.id);
    const directa = teclas.accion(propia), id = directa && !directa.fija ? propia : p ? deHueco(p.h) : "";
    const nombre = teclas.etiqueta(propia) || p?.nombre || a.tecla;
    const confirmado = pendiente && p && p.h === pendiente.h && Number(p.segunda) === pendiente.f ? pendiente : null;
    const nueva = JSON.stringify([p, nombre, id]); if (!confirmado && firma === nueva) return;
    firma = nueva;
    const rotulo = nombre ? tx("Change key", "Cambiar tecla") : tx("Assign key", "Asignar tecla");
    const ponerB = boton(tx("Put on the bar", "Poner en la barra"), { icono: "hand-pointing", alPulsar: () => {
      if (opciones.querySelector(".c09-huecos")) cerrarOpciones(); else elegir(a);
    } });
    if (combate) mandos.replaceChildren(ponerB);
    else {
      const cambiar = boton(rotulo, { alPulsar: () => {
        aviso.textContent = ""; if (id) editar(a, id); else elegir(a, true);
      } });
      if (nombre) cambiar.append(tecla(nombre));
      mandos.replaceChildren(botonera(ponerB, cambiar));
    }
    ayudaInicial = "";
    if (p?.oculta) {
      ayudaInicial = tx("Row 2 is hidden. Show it with ↑ or choose “Put on the bar” to pick a number in row 1.", "La fila 2 está oculta. Ábrela con ↑ o pulsa «Poner en la barra» para elegir un número en la fila 1.");
    } else if (p && (directa || combate)) {
      ayudaInicial = tx(`On the bar: ${p.nombre}.`, `En la barra: ${p.nombre}.`);
    } else if (p && teclas.suya(deHueco(p.h))) {
      ayudaInicial = tx(`Slot ${numeroDeHueco(p.h)} uses ${p.nombre}.`, `El hueco ${numeroDeHueco(p.h)} se usa con ${p.nombre}.`);
    } else if (!combate && !p) {
      ayudaInicial = tx(`For a number, choose “Put on the bar”. For a letter, choose “${rotulo}”.`, `Para un número, pulsa «Poner en la barra». Para una letra, pulsa «${rotulo}».`);
    }
    cerrarOpciones();
    if (confirmado && p) {
      clearTimeout(confirmado.espera); pendiente = undefined;
      if (confirmado.editar && id) { editar(a, id); return; }
      enfocar(true);
      const n = numeroDeHueco(p.h), uso = instruccion(a.nombre, p.nombre, p);
      decir(tx(`Set in slot ${n}. ${uso}`, `En el hueco ${n}. ${uso}`), true);
    }
  }
  const baja = inv?.alCambiar(actualizar), soltar = teclas.alCambiar(actualizar);
  void cargadorDeLaBarra().then((m) => { barra = m; actualizar(); }).catch(() => null);
  return { poner, decir, cantidad, limpiar, elegir, enfocar,
    mostrar(a: AccionLibro) { limpiar(); actual = a; pag.append(mandos, opciones, aviso); actualizar(); },
    desmontar() { limpiar(); baja?.(); soltar(); },
  };
}
