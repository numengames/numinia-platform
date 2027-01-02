// medir-reparto (MUL1): how well a crowd of headless bots covers a world's map — before (every bot wanders round the entry
// point, as always) and after (every bot lives at its own home point, packages/instance/src/dispersion.ts).
//   node tools/medir-reparto.ts [--mundo plantillas/qa-range] [--n 24] [--segundos 120] [--semilla 1] [--url ws://127.0.0.1:PORT]
// Without --url it runs the bots against an in-process Instance (no network, no browser, one core, a few seconds) on open
// ground: walls are not simulated here (the home points already keep clear of them), so the numbers are the spread of the plan.
// With --url the bots connect to a REAL server running that same world (walls, blocks and the stairs are then real) and the
// numbers are what a live run gives; the server must be started by whoever runs this (it is never started here).
// Prints one JSON object: for `antes` and `despues`, nearest-neighbour distance (mean, min), zones and 20 m cells with a bot.
import { Instance, Bot } from "../packages/instance/src/index.ts";
import { TICK_HZ } from "../packages/sim/src/index.ts";
import { medirReparto } from "../packages/instance/src/dispersion.ts";
import { hogaresDeMundo } from "../packages/server/src/bots-mapa.ts";
import { encodeIdentityRequest, webSocketClient } from "../packages/net/src/index.ts";
import { resolve } from "node:path";

const arg = (k: string, d: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const mundo = resolve(arg("mundo", "plantillas/qa-range")), n = Number(arg("n", "24")), segundos = Number(arg("segundos", "120")), semilla = Number(arg("semilla", "1"));
const url = arg("url", "");
const plan = hogaresDeMundo(mundo, n, semilla);
if (!plan) { console.error(`no world found in ${mundo} (needs datos/objetos.jsonl or entorno/lucha.json)`); process.exit(2); }

function correr(conHogar: boolean) {
  const inst = new Instance({ seed: 42, capacity: n + 8, k: 50, snapshotEvery: 2, aparicion: { x: 0, z: 2, radio: 1 } });
  const bots: Bot[] = [];
  for (let i = 0; i < n; i++) bots.push(new Bot(inst.join(i), 0x5eed + i * 7919, conHogar ? plan!.puntos[i] : null));
  const muestras: ReturnType<typeof medirReparto>[] = [];
  const total = segundos * TICK_HZ;
  for (let t = 1; t <= total; t++) {
    for (const b of bots) b.think();
    inst.tick();
    if (t % (10 * TICK_HZ) === 0 && t >= total / 2) { for (const b of bots) b.t.flush?.(); muestras.push(medirReparto(plan!.mapa, bots.map((b) => ({ x: b.x / 65536, z: b.z / 65536 })))); }
  }
  return resumen(muestras);
}
function resumen(muestras: ReturnType<typeof medirReparto>[]) {
  const media = (f: (m: (typeof muestras)[number]) => number) => Math.round((muestras.reduce((s, m) => s + f(m), 0) / muestras.length) * 100) / 100;
  const ultima = muestras[muestras.length - 1];
  return { muestras: muestras.length, vecinoMedio_m: media((m) => m.vecinoMedio), vecinoMin_m: media((m) => m.vecinoMin), vecinoMinPeor_m: Math.round(Math.min(...muestras.map((m) => m.vecinoMin)) * 100) / 100, zonasConFigura: media((m) => m.zonasConFigura), zonas: ultima.zonas, celdasConFigura: media((m) => m.celdasConFigura), celdas: ultima.celdas };
}

// Real server: the bots connect over WebSockets, think every tick, and are measured from the positions the server tells them.
async function correrReal(conHogar: boolean) {
  const clientes = Array.from({ length: n }, () => webSocketClient(url));
  await Promise.all(clientes.map((c) => c.opened));
  for (const c of clientes) c.send(encodeIdentityRequest(""), true); // the server shows nothing to who does not say who it is
  const bots = clientes.map((c, i) => new Bot(c, 0x5eed + i * 7919, conHogar ? plan!.puntos[i] : null));
  const muestras: ReturnType<typeof medirReparto>[] = [];
  const t0 = Date.now(), lento = setInterval(() => { for (const b of bots) b.think(); }, 1000 / TICK_HZ);
  while (Date.now() - t0 < segundos * 1000) {
    await new Promise((r) => setTimeout(r, 10000));
    if (Date.now() - t0 >= segundos * 500) muestras.push(medirReparto(plan!.mapa, bots.map((b) => ({ x: b.x / 65536, z: b.z / 65536 }))));
  }
  clearInterval(lento);
  const quietos = bots.filter((b) => b.entity < 0).length;
  for (const c of clientes) c.close?.();
  return { ...resumen(muestras), sinEntrar: quietos };
}

const salida = { mundo, n, segundos, semilla, url: url || "in-process", espaciadoPedido_m: Math.round(plan.pedido * 100) / 100, espaciadoPlan_m: Math.round(plan.espaciado * 100) / 100 };
if (url) {
  const antes = await correrReal(false); await new Promise((r) => setTimeout(r, 3000)); const despues = await correrReal(true);
  console.log(JSON.stringify({ ...salida, antes, despues }, null, 1)); process.exit(0);
}
console.log(JSON.stringify({ ...salida, antes: correr(false), despues: correr(true) }, null, 1));
