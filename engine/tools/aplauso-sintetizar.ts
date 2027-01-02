// PAL1 · Makes the house clap sound, our own work (CC0 1.0), so nothing is taken from outside.
//   node tools/aplauso-sintetizar.ts [--salida <dir>] [--solo-wav]
// Writes `aplauso-01..03` as .opus (40 kbps mono 48 kHz) and .m4a (AAC 48 kbps, the Safari backup) into
// `activos/sonidos/aplauso/` (or <dir>), the same formats as the rest of the house sounds. Each file is four claps about
// 0.3 s apart (the «Aplaudir» gesture claps four times); the three files differ a little (the pitch of the hands, the
// spacing, who hits harder) so the server's seed picks a different round of applause each time.
//
// A clap: a burst of noise through a band-pass around 1–2.5 kHz with a fast attack and an ~80 ms decay, preceded by two
// very short bursts a few ms apart (the fingers landing first, as in a real clap). No random source but a fixed-seed
// generator: the same script writes the same samples. The encoder step needs ffmpeg (`--solo-wav` stops at the WAV).
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const SR = 48000;
/** Per variant: where the hands ring (Hz), the seed of its noise, the gap between claps (s) and how hard each one is hit. */
export const VARIANTES: { f: number; semilla: number; hueco: number[]; fuerza: number[] }[] = [
  { f: 1500, semilla: 0x1a2b3c, hueco: [0.30, 0.31, 0.29], fuerza: [1.0, 0.9, 0.95, 0.85] },
  { f: 1900, semilla: 0x4d5e6f, hueco: [0.29, 0.30, 0.32], fuerza: [0.9, 1.0, 0.85, 0.95] },
  { f: 2300, semilla: 0x778899, hueco: [0.31, 0.29, 0.30], fuerza: [0.95, 0.85, 1.0, 0.9] },
];

const xorshift = (s: number) => () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296 * 2 - 1; };

/** A band-pass biquad (RBJ cookbook), constant 0 dB peak gain. */
function pasaBanda(f0: number, q: number) {
  const w = 2 * Math.PI * f0 / SR, al = Math.sin(w) / (2 * q), a0 = 1 + al;
  const b0 = al / a0, b2 = -al / a0, a1 = -2 * Math.cos(w) / a0, a2 = (1 - al) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return (x: number) => { const y = b0 * x + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; };
}

/** One clap into `buf` starting at `t0` seconds. */
function palmada(buf: Float32Array, t0: number, f: number, fuerza: number, azar: () => number) {
  const filtro = pasaBanda(f, 1.3);
  // the burst: ~3 ms attack, exponential decay (tau 22 ms → ~80 ms audible), plus two tiny pre-bursts 7 ms and 3 ms before
  const preludios = [{ dt: -0.007, v: 0.35, tau: 0.004 }, { dt: -0.003, v: 0.5, tau: 0.005 }, { dt: 0, v: 1, tau: 0.022 }];
  for (const p of preludios) {
    const i0 = Math.max(0, Math.round((t0 + p.dt) * SR)), n = Math.round(p.tau * 6 * SR);
    for (let i = 0; i < n && i0 + i < buf.length; i++) {
      const t = i / SR, ataque = Math.min(1, t / 0.003);
      buf[i0 + i] += filtro(azar()) * p.v * fuerza * ataque * Math.exp(-t / p.tau);
    }
  }
}

/** The four claps of variant `v`, peak-normalised to −2 dBFS, with a 20 ms silent lead-in and a short tail. */
export function generar(v: { f: number; semilla: number; hueco: number[]; fuerza: number[] }): Float32Array {
  const azar = xorshift(v.semilla);
  const total = 0.02 + v.hueco.reduce((a, b) => a + b, 0) + 0.25;
  const buf = new Float32Array(Math.round(total * SR));
  let t = 0.03;
  for (let k = 0; k < 4; k++) { palmada(buf, t, v.f * (1 + (k % 2 ? 0.04 : -0.03)), v.fuerza[k], azar); t += v.hueco[k] ?? 0.3; }
  let pico = 0;
  for (const x of buf) pico = Math.max(pico, Math.abs(x));
  const g = pico > 0 ? Math.pow(10, -2 / 20) / pico : 1;
  for (let i = 0; i < buf.length; i++) buf[i] *= g;
  return buf;
}

export function aWav(datos: Float32Array): Buffer {
  const b = Buffer.alloc(44 + datos.length * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + datos.length * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write("data", 36); b.writeUInt32LE(datos.length * 2, 40);
  for (let i = 0; i < datos.length; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, datos[i])) * 32767), 44 + i * 2);
  return b;
}

function main() {
  const args = process.argv.slice(2);
  const i = args.indexOf("--salida");
  const salida = i >= 0 ? args[i + 1] : fileURLToPath(new URL("../activos/sonidos/aplauso/", import.meta.url));
  mkdirSync(salida, { recursive: true });
  VARIANTES.forEach((v, k) => {
    const nombre = `aplauso-0${k + 1}`, wav = join(salida, `${nombre}.wav`);
    writeFileSync(wav, aWav(generar(v)));
    if (args.includes("--solo-wav")) return;
    const comun = ["-y", "-loglevel", "error", "-i", wav, "-ac", "1", "-ar", "48000", "-map_metadata", "-1", "-fflags", "+bitexact", "-flags:a", "+bitexact"];
    for (const [ext, codec] of [["opus", ["-c:a", "libopus", "-b:a", "40k", "-vbr", "on"]], ["m4a", ["-c:a", "aac", "-b:a", "48k"]]] as const) {
      const r = spawnSync("ffmpeg", [...comun, ...codec, join(salida, `${nombre}.${ext}`)], { encoding: "utf8" });
      if (r.status !== 0) { console.error(`ffmpeg ${nombre}.${ext}: ${r.stderr || r.error}`); process.exit(1); }
    }
    rmSync(wav);
  });
  console.log(`[aplauso] ${VARIANTES.length} variantes en ${salida}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
