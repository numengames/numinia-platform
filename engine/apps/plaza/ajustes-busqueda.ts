// The search of the settings window: what is typed is looked for in every category, and in the key table too. The rules are
// pure (test/ajustes-busqueda.test.ts); `filtrarTeclas` only hides and shows rows that controles-ui.ts already drew.

/** Lower case and without accents, so «graficos» finds «Gráficos». */
export const normalizar = (t: string): string => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** True when every word typed is somewhere in the texts (a setting's own words, its group, its category). Nothing typed: true. */
export function coincide(busqueda: string, ...textos: readonly (string | null | undefined)[]): boolean {
  const palabras = normalizar(busqueda).split(/\s+/).filter(Boolean);
  if (!palabras.length) return true;
  const todo = normalizar(textos.filter(Boolean).join(" "));
  return palabras.every((p) => todo.includes(p));
}

/** Filters the key table: rows that do not match go, a group heading stays only above a row that matches, and what is not a
 * key (the reset, the other modes' notes) goes while searching. Returns how many keys match. */
export function filtrarTeclas(tabla: HTMLElement, busqueda: string, ...contexto: string[]): number {
  const buscando = busqueda.trim() !== "";
  let n = 0, grupo: HTMLElement | null = null, enGrupo = 0;
  const cerrarGrupo = (): void => { if (grupo) grupo.hidden = enGrupo === 0; };
  for (const r of tabla.querySelectorAll<HTMLElement>("[data-fila]")) {
    if (r.classList.contains("lb-grupo")) { cerrarGrupo(); grupo = r; enGrupo = 0; continue; }
    r.hidden = !coincide(busqueda, r.textContent, grupo?.textContent, ...contexto);
    if (!r.hidden) { n++; enGrupo++; }
  }
  cerrarGrupo();
  for (const e of tabla.querySelectorAll<HTMLElement>(".controles-reset, .controles-otros")) e.hidden = buscando;
  tabla.hidden = buscando && n === 0;
  return n;
}

/** An action row of the window (a button that opens something else, e.g. the interface editor): shown while the action is
 * available and its words or its place match. Returns true when shown. */
export function filtrarAccion(fila: { hidden: HTMLElement["hidden"]; textContent: string | null }, busqueda: string, disponible: boolean, ...contexto: string[]): boolean {
  fila.hidden = !disponible || !coincide(busqueda, fila.textContent, ...contexto);
  return !fila.hidden;
}
