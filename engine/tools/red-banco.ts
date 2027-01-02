// red-banco: the network bench. The REAL Instance and ClientSession in one process, on a virtual clock, with a script of cuts, jitter and a
// stuck socket. No browser, no sockets, no waiting: a few seconds, and the same numbers every run (only `tiempos` moves).
//   node tools/red-banco.ts              the standard battery, as JSON
//   node tools/red-banco.ts guion.json   one script of yours (fields: type Guion below)
// What it simulates is only the LINK (delay, order, stalls, a send buffer that does not drain); queues, snapshots, interpolation and voice
// are the engine's own code. A link behaves like a WebSocket: in order, nothing lost, what is sent during a cut arrives when it ends.
import { readFileSync } from "node:fs";
import { rngNext } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { MSG, VOZ_MULAW } from "../packages/net/src/index.ts";
import type { Transport } from "../packages/net/src/index.ts";

const TICK_MS = 50, FRAME_MS = 1000 / 60, TICKS_MAX = 12_000, HABLANTES_MAX = 100;
/** Frames before this tick are not judged: the clock and the interpolation buffer are still filling. */
const CALENTAMIENTO = 60;

export type Corte = { desde: number; ticks: number; cada?: number; sentido?: "subida" | "bajada" | "ambos" };
/** One run. Times in ticks of 50 ms. The faults apply to ONE person's link (the observer); everyone else's is perfect. */
export type Guion = {
  ticks: number;           // how long
  latenciaMs?: number;     // one way, each direction (default 0)
  sube?: { desde: number; latenciaMs: number }; // from tick `desde` on the latency is this one (a sudden rise)
  pasoMs?: number;         // real time between two steps of the server (default 50 = 20 Hz; more = a server that cannot keep up)
  jitterMs?: number;       // extra delay, 0..jitterMs per message, from `semilla`
  semilla?: number;
  cortes?: Corte[];        // `cada` repeats the cut; `sentido` default "ambos"
  atasco?: number;         // from this tick on the observer's socket stops draining
  hablantes?: number;      // people next to the observer who talk all the time
  andar?: boolean;         // everyone walks east (default true); false = everyone stands in the same spot's surroundings
};
export type Medida = {
  // the observer's input queue on the server around the FIRST cut; `tras40` is null when the run ends before 40 ticks after it
  cola: { antes: number; tras40: number | null; final: number; max: number; descartadas: number };
  imagen: { fotogramas: number; congeladosPct: number; congeladosAndandoPct: number; saltoMaxM: number };
  atascado: { bytes: number; porTipo: { instantaneas: number; voz: number; otros: number }; instantaneasSaltadas: number; cortada: boolean };
};

const CAMPOS = ["ticks", "latenciaMs", "jitterMs", "semilla", "cortes", "atasco", "hablantes", "andar", "sube", "pasoMs"];
const CAMPOS_CORTE = ["desde", "ticks", "cada", "sentido"];
/** Validates a script read from a file; the error names the field to fix. */
export function leerGuion(v: unknown): { ok: true; guion: Guion } | { ok: false; error: string } {
  const no = (error: string) => ({ ok: false as const, error });
  const num = (x: unknown, min: number, max: number) => typeof x === "number" && Number.isFinite(x) && x >= min && x <= max;
  if (!v || typeof v !== "object" || Array.isArray(v)) return no("the script must be a JSON object");
  const o = v as Record<string, unknown>;
  for (const k of Object.keys(o)) if (!CAMPOS.includes(k)) return no(`${k}: unknown field (known: ${CAMPOS.join(", ")})`);
  if (!num(o.ticks, 1, TICKS_MAX)) return no(`ticks: a number from 1 to ${TICKS_MAX}`);
  for (const [k, max] of [["latenciaMs", 10_000], ["jitterMs", 10_000], ["semilla", 0xffffffff], ["atasco", TICKS_MAX], ["hablantes", HABLANTES_MAX]] as const)
    if (o[k] !== undefined && !num(o[k], 0, max)) return no(`${k}: a number from 0 to ${max}`);
  if (o.pasoMs !== undefined && !num(o.pasoMs, TICK_MS, 1000)) return no(`pasoMs: a number from ${TICK_MS} to 1000`);
  if (o.sube !== undefined) {
    const s = (o.sube ?? {}) as Record<string, unknown>;
    if (Object.keys(s).length !== 2 || !num(s.desde, 0, TICKS_MAX) || !num(s.latenciaMs, 0, 10_000)) return no("sube: { desde: a tick from 0, latenciaMs: from 0 to 10000 }");
  }
  if (o.andar !== undefined && typeof o.andar !== "boolean") return no("andar: true or false");
  if (o.cortes !== undefined && !Array.isArray(o.cortes)) return no("cortes: a list");
  for (const [i, c] of ((o.cortes ?? []) as unknown[]).entries()) {
    const d = (c ?? {}) as Record<string, unknown>;
    for (const k of Object.keys(d)) if (!CAMPOS_CORTE.includes(k)) return no(`cortes/${i}/${k}: unknown field`);
    if (!num(d.desde, 0, TICKS_MAX)) return no(`cortes/${i}/desde: a tick from 0`);
    if (!num(d.ticks, 1, TICKS_MAX)) return no(`cortes/${i}/ticks: a number of ticks from 1`);
    if (d.cada !== undefined && !num(d.cada, Number(d.ticks) + 1, TICKS_MAX)) return no(`cortes/${i}/cada: longer than the cut itself`);
    if (d.sentido !== undefined && !["subida", "bajada", "ambos"].includes(d.sentido as string)) return no(`cortes/${i}/sentido: subida, bajada or ambos`);
  }
  return { ok: true, guion: o as Guion };
}

type Carta = { en: number; b: Uint8Array };
/** One direction of a link: messages arrive in order, after the delay, and never during a cut of this direction. */
function via(g: Guion, sentido: "subida" | "bajada", rng: Uint32Array | null) {
  const cola: Carta[] = [];
  let ultimo = 0;
  const salida = (ms: number): number => {
    let t = ms;
    for (const c of g.cortes ?? []) {
      if ((c.sentido ?? "ambos") !== "ambos" && c.sentido !== sentido) continue;
      const desde = c.desde * TICK_MS, rel = c.cada && t >= desde ? (t - desde) % (c.cada * TICK_MS) : t - desde;
      if (rel >= 0 && rel < c.ticks * TICK_MS) t += c.ticks * TICK_MS - rel;
    }
    return t;
  };
  return {
    meter(b: Uint8Array, ms: number): void {
      const jitter = rng && g.jitterMs ? (rngNext(rng) / 0x1_0000_0000) * g.jitterMs : 0;
      ultimo = Math.max(ultimo, salida(ms) + (rng ? ((g.sube && ms >= g.sube.desde * TICK_MS ? g.sube.latenciaMs : g.latenciaMs) ?? 0) + jitter : 0));
      cola.push({ en: ultimo, b: b.slice() });
    },
    entregar(ms: number, f: (b: Uint8Array, en: number) => void): void { while (cola.length && cola[0].en <= ms) { const c = cola.shift()!; f(c.b, c.en); } },
  };
}

const pct = (n: number, de: number): number => (de ? Math.round((1000 * n) / de) / 10 : 0);

/** `ver` gets, every drawn frame after the warm-up, where the observer's page puts the watched person (tools/red-andar.ts animates it). */
export function correr(g: Guion, ver?: (ahora: number, r: ReturnType<ClientSession["remotePositions"]>[number]) => void): Medida {
  let ahora = 0, cortada = false;
  const hablantes = g.hablantes ?? 0, andar = g.andar ?? true;
  const inst = new Instance({ seed: 1, capacity: hablantes + 4, k: 50, snapshotEvery: 2, reloj: () => ahora, lento: () => { cortada = true; }, aparicion: { x: 0, z: 0, radio: 2 } });
  const atascado = { bytes: 0, porTipo: { instantaneas: 0, voz: 0, otros: 0 } };
  const atascada = (): boolean => g.atasco !== undefined && ahora >= g.atasco * TICK_MS;

  // [0] is the observer (the scripted link), [1] the one it watches, the rest talk
  const gente = Array.from({ length: 2 + hablantes }, (_, i) => {
    const fallos: Guion = i === 0 ? g : { ticks: g.ticks };
    const rng = i === 0 ? new Uint32Array([(g.semilla ?? 7) >>> 0]) : null;
    const subida = via(fallos, "subida", rng), bajada = via(fallos, "bajada", rng);
    let alServidor: (b: Uint8Array) => void = () => {};
    const servidor: Transport & { sentBytes: number } = {
      sentBytes: 0,
      send(b) {
        if (i === 0 && atascada()) { atascado.bytes += b.length; atascado.porTipo[b[0] === MSG.SNAPSHOT ? "instantaneas" : b[0] === MSG.VOICE ? "voz" : "otros"] += b.length; }
        bajada.meter(b, ahora);
      },
      onMessage(f) { alServidor = f; },
      buffered: () => (i === 0 && atascada() ? 10_000_000 : 0),
    };
    const p = new ClientSession({ sentBytes: 0, send: (b) => subida.meter(b, ahora), onMessage() {} }); // the bench hands each message over itself, with the virtual time
    const e = inst.connect(servidor);
    return {
      p, e,
      recibir: (ms: number) => bajada.entregar(ms, (b, en) => p.handle(b, en)),
      llegar: () => subida.entregar(ahora, (b) => alServidor(b)),
    };
  });
  const [yo, otro] = gente, conn = inst.conns.find((c) => c.entity === yo.e)!;
  const primero = Math.min(g.ticks, ...(g.cortes ?? []).map((c) => c.desde));
  const fin = g.cortes?.length ? g.cortes[0].desde + g.cortes[0].ticks : g.ticks;
  const cola: Medida["cola"] = { antes: 0, tras40: null, final: 0, max: 0, descartadas: 0 };
  let fotograma = 0, fotogramas = 0, congelados = 0, andando = 0, salto = 0, visto: { x: number; z: number } | null = null;
  const trama = new Uint8Array(320), pasoMs = g.pasoMs ?? TICK_MS;

  for (let tick = 0; tick < g.ticks; tick++) {
    // the frames drawn since the previous tick
    for (; fotograma * FRAME_MS < tick * pasoMs; fotograma++) {
      ahora = fotograma * FRAME_MS;
      yo.recibir(ahora);
      const r = yo.p.remotePositions(ahora).find((q) => q.id === otro.e);
      if (r && visto && ahora >= CALENTAMIENTO * TICK_MS) {
        ver?.(ahora, r);
        const paso = Math.hypot(r.x - visto.x, r.z - visto.z);
        fotogramas++; salto = Math.max(salto, paso);
        if (paso < 1e-4) { congelados++; if (r.speed > 0.5) andando++; }
      }
      visto = r ? { x: r.x, z: r.z } : visto;
    }
    ahora = tick * pasoMs;
    for (const [i, x] of gente.entries()) {
      x.recibir(ahora);
      x.p.tick(andar ? 127 : 0, 0);
      if (i >= 2) for (let n = 0; n < 2 + (tick % 2); n++) x.p.sendVoice(VOZ_MULAW, trama); // 50 frames a second
    }
    for (const x of gente) x.llegar();
    inst.tick();
    const hay = conn.queue.length;
    if (tick === primero - 1) cola.antes = hay;
    if (tick === fin + 40) cola.tras40 = hay;
    if (tick >= primero) cola.max = Math.max(cola.max, hay);
    cola.final = hay;
  }
  cola.descartadas = conn.dropped;
  return {
    cola,
    imagen: { fotogramas, congeladosPct: pct(congelados, fotogramas), congeladosAndandoPct: pct(andando, fotogramas), saltoMaxM: Math.round(salto * 100) / 100 },
    atascado: { ...atascado, instantaneasSaltadas: conn.saltados, cortada },
  };
}

/** The standard battery: the cuts, the three links the picture is judged on, and the stuck socket. */
export function banco() {
  const t0 = performance.now();
  const cortes = [2, 4, 8, 20].map((ticks) => ({ ticks, cola: correr({ ticks: 400, cortes: [{ desde: 100, ticks, sentido: "subida" }] }).cola }));
  const imagen = ([
    ["estable", {}],
    ["jitter de 0 a 150 ms", { jitterMs: 150 }],
    ["parón de 300 ms cada 3 s", { cortes: [{ desde: 60, ticks: 6, cada: 60, sentido: "bajada" }] }],
  ] as [string, Partial<Guion>][]).map(([caso, g]) => ({ caso, imagen: correr({ ticks: 380, latenciaMs: 40, ...g }).imagen }));
  const atascado = correr({ ticks: 200, atasco: 100, hablantes: 20, andar: false }).atascado; // 5 s stuck: under the 10 s after which it is cut
  return { cortes, imagen, atascado, tiempos: { totalMs: Math.round(performance.now() - t0) } };
}

if (import.meta.main) {
  const fichero = process.argv[2];
  if (!fichero) console.log(JSON.stringify(banco(), null, 1));
  else {
    let dato: unknown, fallo = "";
    try { dato = JSON.parse(readFileSync(fichero, "utf8")); } catch (e) { fallo = `${fichero}: ${(e as Error).message}`; }
    const r = fallo ? { ok: false as const, error: fallo } : leerGuion(dato);
    if (r.ok) console.log(JSON.stringify(correr(r.guion), null, 1));
    else { console.error(r.error); process.exitCode = 1; }
  }
}
