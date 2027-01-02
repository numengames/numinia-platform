// bucle-mundo: the running world's clock: the fixed-rate tick loop (paced by bucle.ts), what it measures, and the periodic
// jobs beside it (sampling and saving, the console summary, the sweep of unplaced strokes).
import { FASES_TICK } from "../../instance/src/index.ts";
import type { Instance } from "../../instance/src/index.ts";
import { TICK_HZ } from "../../sim/src/index.ts";
import { Ritmo } from "./bucle.ts";
import type { FileStorage } from "./datos.ts";
import { ByteWindow, CosteTick, TasaWindow, TickWindow } from "./metrics.ts";
import type { Metrics } from "./metrics.ts";
import type { Runtime } from "./runtime.ts";
import type { ServerOptions } from "./server.ts";
import type { Sesiones } from "./sesiones.ts";
import { crearAvisoSolidos } from "./solidos-aviso.ts";
import { BARRIDO_TRAZOS_MS } from "./subidas.ts";
import type { Subidas } from "./subidas.ts";
import { bytesEnviados } from "./websocket.ts";

export type ContextoBucle = {
  o: ServerOptions;
  log: (line: string) => void;
  inst: Instance;
  runtime: Runtime;
  sesiones: Sesiones;
  datos: FileStorage | null;
  subidas: Subidas;
  ocupacion: () => void; // tell the host how many are inside, if it changed
};

export function crearBucleMundo({ o, log, inst, runtime, sesiones, datos, subidas, ocupacion }: ContextoBucle) {
  const ticks = new TickWindow(200), lags = new TickWindow(200), responses = new TickWindow(200), bytes = new ByteWindow(11), descartes = new TasaWindow(11);
  const coste = new CosteTick(FASES_TICK, 200); // B2: where each tick's time goes (phases, features)
  const tickMs = 1000 / TICK_HZ;
  let ritmo = new Ritmo(tickMs, performance.now()), lagMs = 0, stopped = false, tickSumMs = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let sampler: ReturnType<typeof setInterval> | undefined, stats: ReturnType<typeof setInterval> | undefined, barrido: ReturnType<typeof setInterval> | undefined;
  const avisoSolidos = crearAvisoSolidos(log); // SOL1

  // fixed-rate loop with a bounded catch-up (bucle.ts)
  const loop = () => {
    if (stopped) return;
    const a = performance.now();
    lagMs = ritmo.retraso(a);
    inst.tick();
    const took = performance.now() - a;
    avisoSolidos(inst.solidosPerdidos); // SOL1: one log line when the solids beyond the simulation's cap change (after `took`: never counted in the tick)
    ticks.record(took); lags.record(Math.max(0, lagMs)); responses.record(Math.max(0, lagMs) + took); tickSumMs += took;
    coste.record(took, inst.fasesMs, inst.features.costes);
    const antes = ritmo.descartados, espera = ritmo.despues(performance.now());
    if (ritmo.descartados > antes) inst.trasParon(); // A02-M3B: the queued inputs of the dropped time are cut down
    timer = setTimeout(loop, espera);
  };

  return {
    coste,
    /** The loop's part of what /metrics says. */
    medidas: () => ({ ticks, bytes, lagMs, lags, responses, tickSumMs, coste, entradasPorSegundo: descartes.perSecond(), dilatacion: ritmo.factor(), ticksDescartados: ritmo.descartados }),
    /** Start the periodic jobs (before the loop: they run while the world waits to listen). */
    periodicos: (muestraMs: number, metrics: () => Metrics): void => {
      // An inhabitant identifies itself after the socket opens. Reconcile without waiting for another visit.
      sampler = setInterval(() => { ocupacion(); bytes.sample(performance.now(), bytesEnviados(), inst.conns.length); descartes.sample(performance.now(), inst.entradasDescartadas); runtime.sample(); void sesiones.vaciar(); void datos?.flush(); void datos?.sondear(); void subidas.forzar(); void o.libro?.forzar?.(); }, muestraMs);
      sampler.unref();
      stats = setInterval(() => {
        const m = metrics();
        log(`[instancia] tick ${m.tick} · conectados ${m.conectados} · tick p99 ${m.tickMs.p99.toFixed(2)} ms (peor ${m.tickMs.peor.toFixed(2)}) · ${m.kbitPorPersona.toFixed(1)} kbit/s por persona`);
      }, o.statsMs ?? 30000);
      stats.unref();
      // J18b: stroke files that were uploaded and never placed (the world refused the stroke, or the page left) are removed after a few minutes
      barrido = setInterval(() => {
        if (!subidas.trazosPendientes) return;
        const puestos = new Set<string>();
        for (const [k, v] of inst.features.allState()) if (k.startsWith("objetos:") && (v as { tipo?: string })?.tipo === "trazo") puestos.add(String((v as { modelo?: unknown }).modelo));
        subidas.barrerTrazos(puestos, o.subir?.trazoSinColocarMs);
      }, o.subir?.barridoTrazosMs ?? BARRIDO_TRAZOS_MS);
      barrido.unref();
    },
    /** Take the first byte sample and run the first tick now. */
    arrancar: (): void => {
      bytes.sample(performance.now(), bytesEnviados(), 0); descartes.sample(performance.now(), inst.entradasDescartadas);
      ritmo = new Ritmo(tickMs, performance.now());
      loop();
    },
    /** No more ticks and no more periodic jobs. */
    parar: (): void => { stopped = true; clearTimeout(timer); clearInterval(sampler); clearInterval(stats); clearInterval(barrido); },
  };
}
