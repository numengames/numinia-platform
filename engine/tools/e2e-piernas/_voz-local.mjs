// e2e-auxiliar: a module of other legs, not a leg (tools/piernas.mjs).
// Where the local speech tools of the `consola-ia-*-real` legs are. PIPER_BIN, PIPER_VOZ and FFMPEG_BIN win; otherwise they are
// looked for under HERMES_ROOT (default: .hermes in the account's home, which $HOME may not point at).
import { existsSync, readdirSync, statSync } from "node:fs";
import { userInfo } from "node:os";
import { join } from "node:path";

const root = (env) => env.HERMES_ROOT ?? join(userInfo().homedir, ".hermes");
const list = (dir) => { try { return readdirSync(dir).sort().map((n) => join(dir, n)); } catch { return []; } };

/** The most recently installed piper of any installation, or the one on PATH. */
export function piperBin(env = process.env) {
  if (env.PIPER_BIN) return env.PIPER_BIN;
  const found = list(join(root(env), "installs"))
    .flatMap((i) => list(join(i, "environments")))
    .map((e) => join(e, "venv/bin/piper"))
    .filter((p) => existsSync(p))
    .map((p) => [statSync(p).mtimeMs, p]);
  return found.sort((a, b) => b[0] - a[0])[0]?.[1] ?? "piper";
}

/** The Spanish voice file, from the first profile that has it downloaded. */
export function piperVoice(env = process.env) {
  if (env.PIPER_VOZ) return env.PIPER_VOZ;
  const name = "es_ES-sharvard-medium.onnx";
  return list(join(root(env), "profiles")).map((p) => join(p, "cache/piper-voices", name)).find((p) => existsSync(p)) ?? name;
}

export function ffmpegBin(env = process.env) {
  return env.FFMPEG_BIN ?? join(root(env), "tools/ffmpeg-9.0.1-linux-x64/bin/ffmpeg");
}
