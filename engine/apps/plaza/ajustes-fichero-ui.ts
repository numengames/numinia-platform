// ajustes-fichero-ui (U16B): the «Settings file» section of the settings window. A fieldset with real labelled controls:
// one checkbox per part and «Export» (downloads a .json), a file picker and «Load» (shows which parts the file holds,
// applies only the ticked ones). Results go to the window's polite status line. The logic is in ajustes-fichero-glue.ts.
import { tx, ligar } from "../../packages/feature/src/idioma.ts";
import { PARTES_PAGINA, nombreParte, exportarElegidas, prepararCarga, aplicarElegidas } from "./ajustes-fichero-glue.ts";
import type { PuertosFichero, Preparado } from "./ajustes-fichero-glue.ts";
import { el } from "./dom.ts";
import { ajuste, boton as botonCasa, botonera, etiqueta, interruptor, nota } from "./piezas.ts";

export type ContextoFichero = { puertos: PuertosFichero; anunciar: (texto: string) => void };

export function fieldsetFichero(c: ContextoFichero): HTMLFieldSetElement {
  const rotulo = etiqueta(""); ligar(rotulo, "textContent", "Settings file", "Fichero de ajustes");
  const fs = el("fieldset", { id: "ajustes-fichero" }, el("legend", { className: "lb-grupo" }, rotulo),
    nota(tx("Keep your settings in a file you own, or load them from one. You choose the parts. The file never holds passwords or tokens.", "Guarda tus ajustes en un fichero tuyo, o cárgalos desde uno. Tú eliges las partes. El fichero nunca lleva contraseñas ni claves.")));
  fs.dataset.grupo = "fichero";
  const marcar = (r: HTMLElement, id: string): HTMLElement => { r.classList.add("ajuste", "fichero"); r.dataset.id = `fichero.${id}`; return r; };
  const casilla = (prefijo: string, parte: string): { fila: HTMLElement; caja: HTMLInputElement } => {
    const caja = interruptor(false, () => {}); caja.id = `ajuste-fichero-${prefijo}-${parte}`; caja.value = parte;
    return { caja, fila: marcar(ajuste({ nombre: nombreParte(parte), ayuda: prefijo === "exp" ? tx("Include this part in the file.", "Incluir esta parte en el fichero.") : tx("Load this part from the file.", "Cargar esta parte desde el fichero."), control: caja }), `${prefijo}.${parte}`) };
  };
  const boton = (id: string, texto: string, desc: string): { fila: HTMLElement; b: HTMLButtonElement } => {
    const b = botonCasa(texto), p = nota(desc); b.id = `ajuste-fichero-${id}`; p.id = `${b.id}-d`; b.setAttribute("aria-describedby", p.id);
    return { fila: marcar(el("div", {}, p, botonera(b)), id), b };
  };

  // ---- export ----
  const exp = PARTES_PAGINA.map((p) => casilla("exp", p));
  for (const x of exp) { x.caja.checked = true; fs.append(x.fila); }
  const bExp = boton("exportar", tx("Export", "Exportar"), tx("Downloads a .json file with the ticked parts.", "Descarga un fichero .json con las partes marcadas."));
  bExp.b.addEventListener("click", () => {
    const r = exportarElegidas(exp.filter((x) => x.caja.checked).map((x) => x.caja.value), c.puertos);
    if (r.texto) {
      const url = URL.createObjectURL(new Blob([r.texto], { type: "application/json" }));
      const a = document.createElement("a"); a.href = url; a.download = r.nombre; a.rel = "noopener"; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    }
    c.anunciar(r.mensaje);
  });
  fs.append(bExp.fila);

  // ---- load ----
  const pick = el("input", { type: "file", id: "ajuste-fichero-cargar-archivo", accept: "application/json,.json", className: "lb-campo" });
  fs.append(marcar(ajuste({ nombre: tx("Settings file to load", "Fichero de ajustes a cargar"), ayuda: tx("Choose a .json settings file. Nothing changes until you press «Load».", "Elige un fichero de ajustes .json. No cambia nada hasta que pulses «Cargar»."), control: pick }), "fichero"));
  const car = PARTES_PAGINA.map((p) => casilla("car", p));
  for (const x of car) { x.caja.disabled = true; fs.append(x.fila); }
  const bCar = boton("cargar", tx("Load", "Cargar"), tx("Applies the ticked parts of the chosen file.", "Aplica las partes marcadas del fichero elegido."));
  bCar.b.disabled = true; fs.append(bCar.fila);
  let prep: Preparado | null = null;
  const limpiarCarga = (): void => { prep = null; bCar.b.disabled = true; for (const x of car) { x.caja.disabled = true; x.caja.checked = false; } };
  pick.addEventListener("change", async () => {
    limpiarCarga();
    const f = pick.files?.[0];
    pick.title = f?.name ?? "";
    if (!f) return;
    let texto = "";
    try { texto = await f.text(); } catch {
      if (pick.files?.[0] === f) c.anunciar(tx("The file could not be read. Nothing was changed.", "No se pudo leer el fichero. No se cambió nada."));
      return;
    }
    if (pick.files?.[0] !== f) return; // A later selection supersedes this read.
    prep = prepararCarga(texto);
    if (prep.ok) { for (const x of car) { const hay = prep.disponibles.includes(x.caja.value); x.caja.disabled = !hay; x.caja.checked = hay; } bCar.b.disabled = false; }
    c.anunciar(prep.mensaje);
  });
  bCar.b.addEventListener("click", () => {
    if (!prep) { c.anunciar(tx("Nothing loaded: choose a file first.", "No se cargó nada: elige primero un fichero.")); return; }
    const r = aplicarElegidas(prep, car.filter((x) => x.caja.checked).map((x) => x.caja.value), c.puertos);
    c.anunciar(r.mensaje);
    if (r.aplicadas.length) { pick.value = ""; pick.title = ""; limpiarCarga(); }
  });
  return fs;
}
