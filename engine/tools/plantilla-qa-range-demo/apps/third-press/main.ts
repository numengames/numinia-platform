// The QA Range's scripted app: it remembers how many times «Script counter» was pressed, which no cable rule can do alone.
declare const app: {
  on(evento: string, manejador: (datos: any) => unknown): void;
  log(...partes: unknown[]): void;
  emit(evento: string, datos?: unknown): void;
  hacer(verbo: string, datos: Record<string, unknown>): void;
};
let presses = 0;

app.on("alPulsar", () => {
  presses += 1;
  app.log("press", presses);
  if (presses < 3) return;
  presses = 0;
  app.emit("third", {});
  app.hacer("explota", { x: 13, y: 2.5, z: 15, sitio: "aire", tamano: 1.5 });
});
