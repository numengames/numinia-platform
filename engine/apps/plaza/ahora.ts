// The «now» line of the followed adventure (A6, H3): ONE line that is cut with «…» when it is long (480 px on a computer), so the
// part a player acts on goes first: the star, then WHERE («a 17 m al este» / «Bianca, a 12 m al norte»), then the rest. Before, the
// distance was the last thing on the line and the first thing the «…» ate. Pure: misiones.ts passes the pieces, the test reads the
// text. A phone shows the same text on two lines under «AHORA»; the order helps there too.
export type PasoAhora = { titulo: string; n: number; de: number; texto: string; donde?: string };
export type GrupoAhora = { titulo: string; grupo: string; hechos: number; total: number; donde?: string };

/** «★ a 17 m al este · Primeros pasos (1/3): Visita el pilar dorado» — the distance right after the star; no «·» when there is none. */
export function lineaDePaso(p: PasoAhora): string {
  return `★ ${p.donde ? `${p.donde} · ` : ""}${p.titulo} (${p.n}/${p.de}): ${p.texto}`;
}

/** «★ Bianca, a 12 m al norte · Tejidos · Piezas reunidas 1/3» — for a quest with a group of steps. */
export function lineaDeGrupo(g: GrupoAhora): string {
  return `★ ${g.donde ? `${g.donde} · ` : ""}${g.titulo} · ${g.grupo} ${g.hechos}/${g.total}`;
}
