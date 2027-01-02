import type { Frame, PowerPolicy } from "../../packages/render/src/power.ts";

type Cuadro = Frame & { xr: boolean; congelado: boolean };

/** Page draw gate. The draw takes seconds and returns its CPU cost in milliseconds. */
export function crearRelojDibujo(inicio: number, power: PowerPolicy, dibujar: (ahora: number, segundos: number) => number, aplicarEscala: () => void) {
  let anterior: number | null = inicio;
  const parar = () => { anterior = null; };
  return {
    parar,
    cuadro(ahora: number, dt: number, f: Cuadro): number | null {
      // A pause is not a missed frame. XR owns its cadence and never seeds the flat clock.
      if (f.congelado || f.hidden) parar();
      if (f.congelado || (!f.xr && !power.shouldDraw(ahora, f))) return null;
      // Only a draw advances this clock. Skipped callbacks still count towards the next draw.
      const ms = f.xr ? dt : Math.max(0, Math.min(250, ahora - (anterior ?? ahora)));
      anterior = f.xr ? null : ahora;
      const cpuMs = dibujar(ahora, ms / 1000);
      if (power.reportCost(cpuMs, ms, f.xr)) aplicarEscala();
      return cpuMs;
    },
  };
}
