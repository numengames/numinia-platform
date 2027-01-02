// The traveller's book is made of sections; each one paints only the inside of the page area it is given.
export type Seccion = {
  id: "indice" | "aventuras" | "saber" | "acciones" | "conjuros" | "mapa" | "codice" | "insignias";
  titulo: () => string;   // tx("…", "…")
  icono: string;          // a name that exists in apps/plaza/iconos.ts
  /** `reabrir`: the book was asked for this section again while it was still mounted (reopening does not remount it). */
  montar(cuerpo: HTMLElement): { refrescar?(): void; reabrir?(): void; desmontar?(): void };
};
