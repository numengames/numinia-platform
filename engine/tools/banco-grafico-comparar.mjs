// e2e-auxiliar: the pure half of tools/banco-grafico.mjs (no browser): compare a run with the saved base.
export const SCHEMA = "numinia-engine/banco-grafico@1";
/** A metric fails when it is worse than the base by more than BOTH the ratio and the absolute slack (so noise never turns it red). */
export const MARGENES = {
  llamadas: [0.10, 3], triangulos: [0.10, 2000], geometrias: [0.10, 5], texturas: [0.10, 3], memoriaBytes: [0.15, 2_000_000],
  texturasBytes: [0.15, 1_000_000], programas: [0.10, 3], bytesPrimerCuadro: [0.10, 60_000], tardiasCambios: [0, 0],
  // tardiasCarga is written in the report and not compared: whether a late asset lands before the loading screen drops
  // depends on the machine (2 and 6 on two runs of the same build).
};
/** The list of what is worse (empty = green). A scene or a metric of the base that the run lacks is a failure too. */
export function comparar(base, nuevo) {
  if (base?.schema !== SCHEMA) return [`la base no es ${SCHEMA}: guárdala de nuevo con --guardar`];
  const fallos = [];
  for (const [id, b] of Object.entries(base.escenas)) {
    const n = nuevo.escenas[id];
    if (!n) { fallos.push(`${id}: falta la escena`); continue; }
    for (const [m, [ratio, holgura]] of Object.entries(MARGENES)) {
      if (typeof b[m] !== "number") continue;
      if (typeof n[m] !== "number") fallos.push(`${id} · ${m}: sin medida`);
      else if (n[m] > b[m] + Math.max(b[m] * ratio, holgura)) fallos.push(`${id} · ${m}: ${b[m]} → ${n[m]}`);
    }
  }
  return fallos;
}

/** Draw calls no point of a dense place may exceed (A11-M1). Never raised to make a point pass. */
export const TOPE_DENSO = 80;

/** The points of the dense-place scenes (`zonas-*`) that draw more than the published ceiling. */
export function sobreTope(informe, tope) {
  return Object.entries(informe.escenas).filter(([id]) => id.startsWith("zonas-"))
    .flatMap(([id, e]) => e.puntos.filter((p) => p.llamadas > tope).map((p) => `${id} · ${p.sitio} ${p.yaw}°: ${p.llamadas} > ${tope}`));
}
