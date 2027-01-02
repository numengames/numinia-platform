import { tx } from "../../packages/feature/src/idioma.ts";
import { el } from "./dom.ts";

export function boton(textContent: string, accion: () => void) {
  const b = el("button", { type: "button", textContent });
  b.style.minHeight = "44px";
  b.onclick = accion;
  return b;
}
export function campo<T extends HTMLElement>(panel: HTMLElement, nombre: string, c: T) {
  c.style.minHeight = "44px"; c.style.maxWidth = "100%";
  panel.append(el("label", {}, nombre + " ", c));
  return c;
}
export function numero(panel: HTMLElement, nombre: string, valor: number, min: number, max: number, step = "1") {
  return campo(panel, nombre, el("input", { type: "number", min: String(min), max: String(max), step, value: String(valor) }));
}

export type DraftConfig<T> = { update: (rows?: T[]) => void; check: () => string };

// There is only one unsaved row. Import appends atomically and never replaces an open form.
export function borrador<T>(titulo: string, archivo: string, ayuda: string, error: string,
  validar: (raw: unknown, report: (message: string) => void) => T[] | undefined, resumen: (fila: T) => string,
  editar: (panel: HTMLElement, original?: T, copia?: boolean) => () => unknown,
  option?: DraftConfig<T> | ((row: T) => string)) {
  const config = typeof option === "function" ? undefined : option;
  const singleFile = typeof option === "function" ? option : undefined;
  const panel = el("details", {}, el("summary", { textContent: titulo }), el("p", { textContent: ayuda }));
  const lista = el("ol"), aviso = el("p", { role: "status" }), form = el("div");
  let filas: T[] = [];
  const nuevo = boton(tx("New", "Crear"), () => abrir());
  const importar = campo(panel, tx("Append local JSON", "Añadir JSON local"), el("input", { type: "file", accept: ".json,application/json" }));
  function download(rows: T[], filename: string) {
    const issue = config?.check();
    if (issue) { aviso.textContent = issue; return; }
    aviso.textContent = "";
    const url = URL.createObjectURL(new Blob([JSON.stringify(rows, null, 2)], { type: "application/json" }));
    el("a", { href: url, download: filename }).click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  const descargar = boton(tx("Download ", "Descargar ") + archivo, () => download(filas, archivo));
  function cerrar(mensaje: string) {
    config?.update(filas);
    form.replaceChildren(); lista.hidden = false; nuevo.disabled = importar.disabled = false;
    descargar.disabled = !filas.length; aviso.textContent = mensaje;
    lista.replaceChildren();
    filas.forEach((f, i) => {
      const quitar = boton(tx("Remove", "Quitar"), () => { filas.splice(i, 1); cerrar(tx("Removed from draft.", "Se quitó del borrador.")); });
      const row = el("li", {}, resumen(f) + " ", boton(tx("Edit", "Editar"), () => abrir(i)),
        boton(tx("Copy", "Copiar"), () => abrir(i, true)), quitar);
      if (singleFile) {
        const name = singleFile(f);
        row.append(boton(tx("Download ", "Descargar ") + name, () => download([f], name)));
      }
      lista.append(row);
    });
  }
  function abrir(i?: number, copia = false) {
    config?.update();
    lista.hidden = nuevo.disabled = importar.disabled = descargar.disabled = true;
    aviso.textContent = "";
    const leer = editar(form, i === undefined ? undefined : structuredClone(filas[i]), copia);
    form.append(boton(tx("Save to draft", "Guardar en borrador"), () => {
      const intento: unknown[] = [...filas];
      intento[i === undefined || copia ? filas.length : i] = leer();
      let detail = error;
      const validas = validar(intento, message => { detail = message; });
      if (!validas || validas.length !== intento.length) { aviso.textContent = detail; return; }
      filas = validas; cerrar(tx("Saved locally.", "Guardado en el borrador local.")); nuevo.focus();
    }), boton(tx("Cancel", "Cancelar"), () => { cerrar(""); nuevo.focus(); }));
    form.querySelector<HTMLElement>("input,select")?.focus();
  }
  importar.onchange = async () => {
    const f = importar.files?.[0]; if (!f) return;
    importar.value = "";
    if (f.size > 8 * 1024 * 1024) { aviso.textContent = archivo + tx(": maximum 8 MiB.", ": máximo 8 MiB."); return; }
    config?.update();
    importar.disabled = nuevo.disabled = lista.hidden = descargar.disabled = true;
    let detail = archivo + tx(": expected a non-empty JSON array.", ": se requiere una lista JSON no vacía.");
    try {
      const raw: unknown = JSON.parse(await f.text());
      if (Array.isArray(raw) && raw.length) {
        detail = archivo + ": " + error;
        const validas = validar(filas.concat(raw), message => { detail = message; });
        if (validas && validas.length === filas.length + raw.length) {
          filas = validas; cerrar(tx("Added to draft: ", "Añadidos al borrador: ") + raw.length); return;
        }
      }
    } catch { /* Leave the last valid draft untouched. */ }
    cerrar(detail);
  };
  panel.append(nuevo, lista, form, aviso, descargar); cerrar("");
  return panel;
}
