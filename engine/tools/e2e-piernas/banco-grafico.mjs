// e2e-lenta
// e2e-tiempo: 1800
// e2e leg: the graphics cost bench (tools/banco-grafico.mjs) over its eight scenes, against the saved base. Builds the page
// and starts its own servers on one port (E2E_BANCO_PORT, default 9870), one after another.
process.env.BANCO_PORT ??= process.env.E2E_BANCO_PORT ?? "9870";
await import("../banco-grafico.mjs");
