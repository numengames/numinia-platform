// A query never mutates its source. Each opening gets its own state.
export type VistaLista = "lista" | "cuadricula";
export type EstadoLista = {
  buscar: string; tuyas: boolean; filtros: Map<number, string>;
  orden: number; inverso: boolean; vista: VistaLista;
};
export type Orden<T> = {
  nombre: string; inverso?: string; columna?: string; comparar(a: T, b: T): number;
};
export type Grupo<T> = { nombre: string; valores(t: T): string | readonly string[] };
export const opciones = <T>(g: Grupo<T>, t: T): readonly string[] => {
  const v = g.valores(t);
  return typeof v === "string" ? [v] : v;
};
export type Criterios<T> = {
  grupos?: readonly Grupo<T>[];
  tuyas?(t: T): boolean;
  resumen?(visibles: readonly T[]): string;
  texto(t: T): string;
  ordenes: readonly [Orden<T>, ...Orden<T>[]];
};
export function inicioLista(vista: VistaLista): EstadoLista {
  return { buscar: "", tuyas: false, filtros: new Map(), orden: 0, inverso: false, vista };
}
const normal = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function consultarLista<T>(datos: readonly T[], c: Criterios<T>, e: EstadoLista, idioma: "es" | "en" = "es") {
  const palabras = normal(e.buscar).split(/\s+/).filter(Boolean);
  const visibles = datos.filter(t => {
    if (e.tuyas && !c.tuyas?.(t)) return false;
    for (const [i, valor] of e.filtros) {
      const grupo = c.grupos?.[i];
      if (!grupo || !opciones(grupo, t).includes(valor)) return false;
    }
    if (!palabras.length) return true;
    const texto = normal(c.texto(t));
    return palabras.every(p => texto.includes(p));
  });
  const orden = c.ordenes[e.orden] ?? c.ordenes[0];
  visibles.sort((a, b) => orden.comparar(a, b) * (e.inverso ? -1 : 1));
  const texto = `${visibles.length} ${idioma === "es" ? "de" : "of"} ${datos.length}`;
  const extra = c.resumen?.(visibles);
  return { visibles, total: datos.length, texto: extra ? `${texto} · ${extra}` : texto };
}
