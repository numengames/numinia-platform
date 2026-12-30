/**
 * The transition times that scripts need, in milliseconds; CSS takes its own from the `--tx-*`
 * tokens of styles/tx-controles.css. Both are checked against the catalogue (tx-tiempos.test.ts).
 */
export const TIEMPOS = {
  espera: { umbral: 300, minimo: 500, aviso: 3000 },
  lista: { marca: 600 },
} as const;
