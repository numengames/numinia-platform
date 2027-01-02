// bots: N headless players over real WebSockets, so the plaza has life. They are ordinary clients that also
// MEASURE what a player would feel: connect time, time to the first snapshot, round-trip time (PING/PONG every
// second per bot), gap between snapshots, snapshot jitter (RFC 3550 §6.4.1 estimator) and skipped snapshots.
// Run: node packages/server/src/bots.ts --n 8 --url ws://127.0.0.1:8790   (also wss://host/ws)
// Options: --seed <first bot index, for several processes> · --stats <ms between "[bots]" lines, default 10000>
//   --calentamiento <s>   discard the first seconds from rtt/gap/jitter (the JIT and the connect burst)
//   --lote <n>            connect in parallel batches of n (default 25; a remote server is ~50 ms away)
//   --tormenta <ciclos> --retener <s>   join storm: connect everybody at once, hold, drop everybody, again
//   --mundo <folder>      spread the bots over that world's map (MUL1): each one walks to its own home point and wanders round it,
//                         instead of everybody wandering round the entry point. The folder is a world folder or a template
//                         (plantillas/qa-range). --total <n> = bots over all processes (default: --seed + --n, so several
//                         processes with --seed share one plan); --semilla-mapa <n> picks another arrangement (default 1).
//                         A folder with no map (or with no walkable ground) falls back to the old wander and says so.
//   A03-M4, all off by default (without them the bots only walk, on a perfect connection):
//   --hablan <0..1>       that part of the bots talks without pause: synthetic voice frames (random bytes, the server never
//                         decodes them), --voz-tramas <per s, default 50> of --voz-bytes <default 80> (≈ 32 kbit/s)
//   --escriben <0..1>     that part says a line to whoever is near every --chat-cada <s, default 10>
//   --ordenan <0..1>      that part sends an intent (a gesture) every --orden-cada <s, default 5>
//   --retardo <ms> --jitter <ms>   every message, both ways, waits retardo ± jitter inside the bot, in order (bots-mezcla.ts)
// Every stats period (and at SIGTERM, and at the end of a storm) it prints one `[json] {...}` line with
// the histograms; tools/swarm.sh and swarm.ts merge those lines across processes.
import { monitorEventLoopDelay, performance } from "node:perf_hooks";
import { decodeSnapshot, decodeTime, encodeIdentityRequest, encodePing, MSG, webSocketClient } from "../../net/src/index.ts";
import type { Transport } from "../../net/src/index.ts";
import { Bot } from "../../instance/src/index.ts";
import { TICK_HZ } from "../../sim/src/index.ts";
import { decodeCatalog, encodeFeatureMessage, featureIndex } from "../../feature/src/index.ts";
import type { CatalogEntry } from "../../feature/src/index.ts";
import { codificarVozSubida, VOZ_OPUS } from "../../net/src/voz.ts";
import { Hist } from "./hist.ts";
import { Enlace, tocaPapel } from "./bots-mezcla.ts";
import { hogaresDeMundo } from "./bots-mapa.ts";

const arg = (k: string, d: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const n = Number(arg("n", "8")), url = arg("url", "ws://127.0.0.1:8790"), seed0 = Number(arg("seed", "0"));
const mundoDir = arg("mundo", ""), totalBots = Number(arg("total", String(seed0 + n))), semillaMapa = Number(arg("semilla-mapa", "1"));
const hogares = mundoDir ? hogaresDeMundo(mundoDir, totalBots, semillaMapa) : null;
if (mundoDir) console.log(hogares && hogares.puntos.length ? `[bots] --mundo ${mundoDir}: ${hogares.puntos.length} home points, spacing ${hogares.espaciado.toFixed(1)} m` : `[bots] --mundo ${mundoDir}: no map there, the bots wander round the entry point`);
const BATCH = Math.max(1, Number(arg("lote", "25"))), warmS = Number(arg("calentamiento", "0"));
const storm = Number(arg("tormenta", "0")), holdS = Number(arg("retener", "10"));
const TICK_MS = 1000 / TICK_HZ, SNAP_EVERY_TICKS = 2; // the server sends a snapshot every 2nd tick (server.ts: snapshotEvery)

const parteHablan = Number(arg("hablan", "0")), parteEscriben = Number(arg("escriben", "0")), parteOrdenan = Number(arg("ordenan", "0"));
const vozTramas = Number(arg("voz-tramas", "50")), vozBytes = Number(arg("voz-bytes", "80"));
const chatCada = Number(arg("chat-cada", "10")), ordenCada = Number(arg("orden-cada", "5"));
const retardoMs = Number(arg("retardo", "0")), jitterMs = Number(arg("jitter", "0"));
const TIPOS = new Map<number, string>(Object.entries(MSG).map(([k, v]) => [v as number, k]));
const GESTOS_ROBOT = ["saludar", "bailar"];
// A03-M4: payload bytes by message type (byte 0), both ways, and what the mix did
let bajan: number[] = new Array(32).fill(0), suben: number[] = new Array(32).fill(0);
const hecho = { voz: 0, chat: 0, ordenes: 0, chatOido: 0, gestosVistos: 0 };
const enlaces: Enlace[] = [];

class Probe {
  last = 0; lastTick = -1; J = 0; openedAt = 0; gotFirst = false;
  indice = 0; catalogo: CatalogEntry[] = []; vozSeq = 0; vozDesde = 0; vozEnviadas = 0; chatA = 0; ordenA = 0;
}
const stat = { connect: new Hist(), first: new Hist(), rtt: new Hist(), gap: new Hist(), snaps: 0, skipped: 0, late: 0 };
let warm = warmS <= 0, steadyAt = performance.now();
const gen = monitorEventLoopDelay({ resolution: 10 }); gen.enable();
let cpu0 = process.cpuUsage(), cpuAt = performance.now();
let failed = 0, dropped = 0, firstError = "", closing = false;

const probes: Probe[] = [];
const clients: { send(b: Uint8Array, r: boolean): void; close(): void }[] = [];
const bots: Bot[] = [];

function onSnapshot(p: Probe, now: number, bytes: Uint8Array): void {
  const s = decodeSnapshot(bytes);
  if (!s) return;
  if (!p.gotFirst) { p.gotFirst = true; stat.first.record(now - p.openedAt); }
  if (warm && p.last) {
    const gap = now - p.last, dTick = s.tick - p.lastTick;
    stat.gap.record(gap); stat.snaps++;
    if (dTick > SNAP_EVERY_TICKS) stat.skipped++;
    if (gap > 2 * SNAP_EVERY_TICKS * TICK_MS) stat.late++;
    p.J += (Math.abs(gap - dTick * TICK_MS) - p.J) / 16; // RFC 3550: J += (|D| - J) / 16
  }
  p.last = now; p.lastTick = s.tick;
}

/** A catalog entry of this bot's server, by name (undefined before the catalog, or if the server does not run it). */
const entrada = (p: Probe, feature: string, name: string) => p.catalogo.find((e) => e.feature === feature && e.name === name);

/** The bot talks through this wrapper, which looks at the clock when a snapshot or a pong arrives, counts the bytes by
 * type and, with --retardo/--jitter, holds every message both ways. */
function tap(t: ReturnType<typeof webSocketClient>, p: Probe): Transport & { close(): void } {
  let inner: (b: Uint8Array) => void = () => {};
  const lento = retardoMs > 0 || jitterMs > 0;
  const sube = lento ? new Enlace(retardoMs, jitterMs) : null, baja = lento ? new Enlace(retardoMs, jitterMs) : null;
  if (sube && baja) enlaces.push(sube, baja);
  const send = (b: Uint8Array, r: boolean): void => {
    const sale = () => { suben[b[0]!]! += b.length; t.send(b, r); };
    if (sube) sube.meter(performance.now(), sale); else sale();
  };
  const llega = (b: Uint8Array): void => {
    const now = performance.now();
    bajan[b[0]!]! += b.length;
    if (b[0] === MSG.WELCOME) send(encodeIdentityRequest(""), true); // like a page: the server shows nothing to who does not say who it is
    if (b[0] === MSG.SNAPSHOT) onSnapshot(p, now, b);
    else if (b[0] === MSG.PONG && warm) stat.rtt.record(((Math.round(now) >>> 0) - decodeTime(b)) >>> 0);
    else if (b[0] === MSG.CATALOG && (parteEscriben > 0 || parteOrdenan > 0)) p.catalogo = decodeCatalog(b)?.features.flatMap((f) => [...f.intents, ...f.events]) ?? [];
    else if (b[0] === MSG.FEATURE && p.catalogo.length) {
      const i = featureIndex(b);
      if (i === entrada(p, "chat", "dicho")?.index) hecho.chatOido++; else if (i === entrada(p, "gestos", "hecho")?.index) hecho.gestosVistos++;
    }
    inner(b);
  };
  t.onMessage((b) => { if (baja) baja.meter(performance.now(), () => llega(b)); else llega(b); });
  return { get sentBytes() { return t.sentBytes; }, send, onMessage(f) { inner = f; }, close: () => t.close() };
}

/** A03-M4: one step of the mix (every 20 ms): voice at its frame rate, a chat line and an intent at their periods. */
function mezcla(): void {
  const now = performance.now();
  for (let i = 0; i < probes.length; i++) {
    const p = probes[i]!, c = clients[i]!;
    if (tocaPapel(p.indice, parteHablan)) {
      p.vozDesde ||= now;
      const tocan = Math.floor(((now - p.vozDesde) * vozTramas) / 1000);
      p.vozEnviadas = Math.max(p.vozEnviadas, tocan - 3); // after a stall, never a burst the server would cut
      while (p.vozEnviadas < tocan) {
        const trama = codificarVozSubida(VOZ_OPUS, (p.vozSeq = (p.vozSeq + 1) & 0xffff), ruido);
        if (trama) { c.send(trama, false); hecho.voz++; }
        p.vozEnviadas++;
      }
    }
    if (tocaPapel(p.indice, parteEscriben, 3)) {
      const e = entrada(p, "chat", "decir");
      if (e && now >= (p.chatA ||= now + ((p.indice * 137) % 1000) / 1000 * chatCada * 1000)) {
        c.send(encodeFeatureMessage(e.index, e.fields, { texto: `robot ${p.indice}: hola, ¿alguien por aquí?` }), true);
        hecho.chat++; p.chatA += chatCada * 1000;
      }
    }
    if (tocaPapel(p.indice, parteOrdenan, 7)) {
      const e = entrada(p, "gestos", "hacer");
      if (e && now >= (p.ordenA ||= now + ((p.indice * 211) % 1000) / 1000 * ordenCada * 1000)) {
        c.send(encodeFeatureMessage(e.index, e.fields, { gesto: GESTOS_ROBOT[hecho.ordenes % GESTOS_ROBOT.length]! }), true);
        hecho.ordenes++; p.ordenA += ordenCada * 1000;
      }
    }
  }
}
const ruido = new Uint8Array(Math.max(1, Math.min(700, vozBytes)));
for (let i = 0; i < ruido.length; i++) ruido[i] = (i * 151 + 31) & 0xff;

async function connectAll(count: number, offset: number): Promise<void> {
  for (let i = 0; i < count; i += BATCH) {
    await Promise.all(Array.from({ length: Math.min(BATCH, count - i) }, async (_, j) => {
      const t0 = performance.now(), t = webSocketClient(url);
      try { await t.opened; } catch (e) { failed++; firstError ||= (e as Error).message; return; }
      const p = new Probe(); p.openedAt = performance.now(); p.indice = seed0 + offset + i + j;
      stat.connect.record(p.openedAt - t0);
      const link = tap(t, p);
      probes.push(p); clients.push(link); bots.push(new Bot(link, 0x5eed + (seed0 + offset + i + j) * 7919, hogares?.puntos[seed0 + offset + i + j] ?? null));
      t.closed.then(() => { if (!closing) dropped++; });
    }));
  }
}

const porTipo = (xs: number[]) => Object.fromEntries(xs.flatMap((v, i) => (v ? [[TIPOS.get(i) ?? String(i), v]] : [])));

function emit(): void {
  const jitter = new Hist(); for (const p of probes) if (p.J > 0) jitter.record(p.J);
  const wall = performance.now() - cpuAt, c = process.cpuUsage(cpu0);
  console.log("[json] " + JSON.stringify({
    schema: "numinia-engine/bots@1", pid: process.pid, pedidos: n, conectados: bots.length, fallaron: failed, primerError: firstError, caidos: dropped,
    steadySecs: Math.round((performance.now() - steadyAt) / 100) / 10, snapshots: stat.snaps, saltados: stat.skipped, tardios: stat.late,
    h: { connect: stat.connect.toJSON(), first: stat.first.toJSON(), rtt: stat.rtt.toJSON(), gap: stat.gap.toJSON(), jitter: jitter.toJSON() },
    gen: { bucleP99Ms: Math.round(gen.percentile(99) / 1e4) / 100, bucleRealP99Ms: Math.max(0, Math.round(gen.percentile(99) / 1e4) / 100 - 10), // E4: minus the monitor's 10 ms resolution
       bucleMaxMs: Math.round(gen.max / 1e4) / 100, cpuPct: Math.round(((c.user + c.system) / 1000 / Math.max(1, wall)) * 10000) / 100 },
    bytes: { segundos: Math.round(wall) / 1000, bajan: porTipo(bajan), suben: porTipo(suben) }, mezcla: hecho,
  }));
}

if (warmS > 0) setTimeout(() => {
  warm = true; steadyAt = performance.now(); stat.rtt = new Hist(); stat.gap = new Hist(); stat.snaps = stat.skipped = stat.late = 0;
  for (const p of probes) { p.J = 0; p.last = 0; }
  bajan = new Array(32).fill(0); suben = new Array(32).fill(0); for (const k of Object.keys(hecho) as (keyof typeof hecho)[]) hecho[k] = 0;
  gen.reset(); cpu0 = process.cpuUsage(); cpuAt = performance.now();
}, warmS * 1000);

let t0 = performance.now();
let step = 0;
setInterval(() => {
  step++;
  bots.forEach((b, i) => { b.think(); if ((step + i) % TICK_HZ === 0) clients[i].send(encodePing(Math.round(performance.now()) >>> 0), true); }); // one ping per bot per second
}, TICK_MS);

if (parteHablan > 0 || parteEscriben > 0 || parteOrdenan > 0) setInterval(mezcla, 20);
if (retardoMs > 0 || jitterMs > 0) setInterval(() => { const now = performance.now(); for (const e of enlaces) e.soltar(now); }, 4);

process.on("SIGTERM", () => { emit(); process.exit(0); });
setInterval(() => {
  const seen = bots.length ? bots.reduce((s, b) => s + b.seen, 0) / bots.length : 0;
  console.log(`[bots] vivos ${bots.length - dropped} de ${n} · ven ${seen.toFixed(1)} de media`);
  emit();
}, Number(arg("stats", "10000"))).unref();

if (storm > 0) {
  for (let c = 1; c <= storm; c++) {
    t0 = performance.now();
    await connectAll(n, 0);
    console.log(`[bots] tormenta ${c}/${storm}: ${bots.length} conectados en ${Math.round(performance.now() - t0)} ms${failed ? ` · ${failed} fallaron (${firstError})` : ""}`);
    await new Promise((r) => setTimeout(r, holdS * 1000));
    if (c === storm) break;
    closing = true; for (const t of clients) t.close();
    await new Promise((r) => setTimeout(r, 1500));
    clients.length = bots.length = probes.length = enlaces.length = 0; closing = false;
  }
  emit(); process.exit(0);
} else {
  await connectAll(n, 0);
  console.log(`[bots] ${bots.length} conectados a ${url} en ${Math.round(performance.now() - t0)} ms${failed ? ` · ${failed} fallaron (${firstError})` : ""}`);
}
