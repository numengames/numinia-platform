// Cost checks that survive a loaded machine: count the work done, or measure thread CPU in units of a loop run by this same process.
// Never compare wall-clock milliseconds with a fixed ceiling: that fails when other processes have the cores.

/** CPU time of this thread so far, in ms (time descheduled is not counted). */
export function cpuMs(): number {
  const u = process.threadCpuUsage();
  return (u.user + u.system) / 1000;
}

// The unit of work: object allocation, Map access, integer arithmetic and JSON, the kind of work a tick does. About 1-2 ms on a PC.
let sumidero = 0; // keeps the loop's result alive, so it cannot be optimised away
function vuelta(): void {
  const mapa = new Map<number, { n: number; nombre: string }>();
  for (let i = 0; i < 4000; i++) mapa.set(i, { n: i, nombre: `n${i}` });
  let h = 0;
  for (let i = 0; i < 40000; i++) h = (Math.imul(h, 31) + mapa.get(i % 4000)!.n) | 0;
  sumidero = (h + JSON.parse(JSON.stringify([...mapa.values()].slice(0, 1000))).length) | 0;
}

// The thread CPU clock advances in steps (about 1 ms on Linux, coarser elsewhere), as long as one run: timing a single run can read 0.
const MUESTRA_MS = 10, MUESTRA_VUELTAS = 1000;
/** CPU ms per run of `trabajo`: repeats it until the clock has advanced MUESTRA_MS and divides by the runs. */
export function muestra(trabajo: () => void = vuelta, reloj: () => number = cpuMs): number {
  const t0 = reloj();
  for (let n = 1; n <= MUESTRA_VUELTAS; n++) {
    trabajo();
    const ms = reloj() - t0;
    if (ms >= MUESTRA_MS) return ms / n;
  }
  throw new Error(`CPU calibration failed: the thread CPU clock advanced ${reloj() - t0} ms in ${MUESTRA_VUELTAS} runs (needs ${MUESTRA_MS}); check that process.threadCpuUsage() moves on this system`);
}

let caliente = false;
/** CPU ms that one unit costs right now on this machine (median of 5 samples). */
export function calibracion(): number {
  if (!caliente) { for (let i = 0; i < 20; i++) vuelta(); caliente = true; }
  const t: number[] = [];
  for (let i = 0; i < 5; i++) t.push(muestra());
  if (sumidero === -1) throw new Error("unreachable");
  return t.sort((a, b) => a - b)[2];
}

/** The CPU `trabajo` costs, in units. It calibrates before and after, so a machine that slows down midway counts on both sides. */
export function unidades(trabajo: () => void): number {
  const antes = calibracion(), t0 = cpuMs();
  trabajo();
  const ms = cpuMs() - t0;
  return ms / ((antes + calibracion()) / 2);
}

/** Wraps every function of `deps` to count its calls in `veces`; set a count back to 0 to start a new window. */
export function contar<T extends object>(deps: T): { deps: T; veces: Record<string, number> } {
  const veces: Record<string, number> = {}, envuelto: Record<string, unknown> = {};
  for (const [nombre, valor] of Object.entries(deps)) {
    if (typeof valor !== "function") { envuelto[nombre] = valor; continue; }
    veces[nombre] = 0;
    envuelto[nombre] = (...args: unknown[]) => { veces[nombre]++; return valor(...args); };
  }
  return { deps: envuelto as T, veces };
}
