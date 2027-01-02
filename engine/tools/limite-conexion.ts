// limite-conexion: how long 500 headless bots take to connect to a fresh server over real WebSockets.
// Measures the limits.json row `bots_connect_500` and saves a JSON report (machine, commit, load).
//   node tools/limite-conexion.ts [--n 500] [--port 8791] [--rondas 3] [--salida informes] [--cpus-servidor 6] [--cpus-bots 3,4]
// Each round: a new server process on a new empty data folder, one bot process connecting `n` bots (batches of 25,
// the bots.ts default); the figure is the wall time bots.ts prints («N conectados … en X ms»). The worst round is the
// figure to quote. The command exits 1 if any bot failed to connect.
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir, cpus, loadavg } from "node:os";
import { join } from "node:path";

const arg = (k: string, d: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const n = Number(arg("n", "500")), port = Number(arg("port", "8791")), rondas = Number(arg("rondas", "3"));
const salida = arg("salida", "informes"), cpusServidor = arg("cpus-servidor", ""), cpusBots = arg("cpus-bots", "");

const pinned = (cpuList: string, cmd: string[]): [string, string[]] =>
  cpuList ? ["taskset", ["-c", cpuList, "nice", "-n", "10", ...cmd]] : [cmd[0], cmd.slice(1)];

async function waitReady(): Promise<void> {
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`http://127.0.0.1:${port}/metrics`, { signal: AbortSignal.timeout(500) })).ok) return; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("server did not answer /metrics in 10 s");
}

async function ronda(): Promise<{ ms: number; conectados: number; fallaron: number }> {
  const datos = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "limite-conexion-"));
  const [sc, sa] = pinned(cpusServidor, ["node", "packages/server/src/main.ts"]);
  const server = spawn(sc, sa, { env: { ...process.env, PORT: String(port), DATOS_DIR: datos }, stdio: "ignore" });
  try {
    await waitReady();
    const [bc, ba] = pinned(cpusBots, ["node", "packages/server/src/bots.ts", "--n", String(n), "--url", `ws://127.0.0.1:${port}`]);
    const bots = spawn(bc, ba, { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    bots.stdout.on("data", (d) => { out += d; });
    bots.stderr.on("data", (d) => { out += d; });
    const hit = new Promise<RegExpMatchArray>((ok, no) => {
      const t = setTimeout(() => no(new Error("bots did not finish connecting in 60 s")), 60000);
      bots.stdout.on("data", () => { const m = out.match(/\[bots\] (\d+) conectados a \S+ en (\d+) ms(?: · (\d+) fallaron)?/); if (m) { clearTimeout(t); ok(m); } });
    });
    const m = await hit;
    bots.kill("SIGTERM");
    return { ms: Number(m[2]), conectados: Number(m[1]), fallaron: Number(m[3] ?? 0) };
  } finally { server.kill("SIGTERM"); await new Promise((r) => setTimeout(r, 500)); }
}

const commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim();
const rounds = [];
for (let i = 0; i < rondas; i++) { const r = await ronda(); rounds.push({ ...r, load1: loadavg()[0] }); console.log(`[conexion] ronda ${i + 1}/${rondas}: ${r.conectados} conectados en ${r.ms} ms (${r.fallaron} fallaron)`); }
const worstMs = Math.max(...rounds.map((r) => r.ms));
const report = {
  schema: "numinia-engine/limite-conexion@1", key: "bots_connect_500", n, commit, date: new Date().toISOString().slice(0, 10),
  machine: `${cpus()[0]?.model ?? "cpu"} · ${cpus().length} threads`,
  command: `node tools/limite-conexion.ts --n ${n} --rondas ${rondas}`, rounds, worstMs, worstS: Math.round(worstMs / 10) / 100,
};
mkdirSync(salida, { recursive: true });
const file = join(salida, `limite-conexion-${commit}.json`);
writeFileSync(file, JSON.stringify(report, null, 2) + "\n");
console.log(`[conexion] peor ronda ${worstMs} ms (${report.worstS} s) · informe ${file}`);
process.exit(rounds.some((r) => r.fallaron > 0 || r.conectados < n) ? 1 : 0);
