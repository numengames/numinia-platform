// oido-cmd (consola, story 4, Node only — the bridge never imports this; tools/mcp-mundo.ts plugs it in): a local speech-to-text command as
// the bridge's ear, the twin of packages/agent/src/voz-cmd.ts. The command is the owner's own program (e.g. tools/oido-whisper.py). It runs
// through the shell and gets the clip on STDIN as raw PCM s16le 16 kHz mono (never in the command line, never in a file, never in a log: the audio
// lives in memory until the command has answered, then it is dropped). It writes the text on stdout (UTF-8, one or several lines). The text is
// cleaned to one plain line of at most 190 bytes (oido-ia.ts `textoDeOido`).
import { spawn } from "node:child_process";
import { OIDO_MAX_S, OIDO_HZ, OIDO_NADA, hayVoz, textoDeOido } from "../packages/agent/src/oido-ia.ts";
import type { Oido } from "../packages/agent/src/oido-ia.ts";
import { entornoLimpio } from "../packages/agent/src/proponer-mcp.ts";

/** A command that takes longer than this is killed (a few seconds of audio is a few seconds of work). */
export const OIDO_CMD_TIMEOUT_MS = 30_000;
/** Largest text read from the command (bytes): a sentence is far below; more is a runaway program. */
export const OIDO_CMD_MAX_BYTES = 64 * 1024;

/** The clean environment plus the example ear's own settings (none is a key): the bridge's keys and tokens never reach the command. */
const entornoOido = (): NodeJS.ProcessEnv => ({ ...entornoLimpio(), ...Object.fromEntries(["OIDO_MODELO", "OIDO_HILOS", "OIDO_IDIOMA", "HF_HOME"].flatMap((k) => (process.env[k] === undefined ? [] : [[k, process.env[k]]]))) });

export function oidoDeComando(cmd: string, o: { timeoutMs?: number; maxBytes?: number } = {}): Oido {
  const timeoutMs = o.timeoutMs ?? OIDO_CMD_TIMEOUT_MS, maxBytes = o.maxBytes ?? OIDO_CMD_MAX_BYTES;
  return (pcm) => new Promise((ok, mal) => {
    if (pcm.length > OIDO_MAX_S * OIDO_HZ) return mal(new Error(`el clip dura más de ${OIDO_MAX_S} s: graba una frase más corta`));
    if (!hayVoz(pcm)) return ok(OIDO_NADA); // empty or silent: the engine is not even started
    const hijo = spawn(cmd, { shell: true, stdio: ["pipe", "pipe", "pipe"], env: entornoOido() });
    const trozos: Buffer[] = []; let bytes = 0, errores = "", fin = false;
    const acabar = (f: () => void) => { if (fin) return; fin = true; clearTimeout(reloj); f(); };
    const reloj = setTimeout(() => { hijo.kill("SIGKILL"); acabar(() => mal(new Error(`el comando de oído tardó más de ${Math.round(timeoutMs / 1000)} s: usa un modelo más pequeño o un clip más corto`))); }, timeoutMs);
    hijo.stdout.on("data", (d: Buffer) => {
      bytes += d.length;
      if (bytes > maxBytes) { hijo.kill("SIGKILL"); acabar(() => mal(new Error(`el comando de oído escribió más de ${maxBytes >> 10} kB de texto: debe escribir solo lo que se dijo`))); return; }
      trozos.push(d);
    });
    hijo.stderr.on("data", (d: Buffer) => { errores = (errores + d.toString("utf8")).slice(-300); });
    hijo.on("error", (e) => acabar(() => mal(new Error(`no pude lanzar el comando de oído: ${e.message}`))));
    hijo.stdin.on("error", () => { /* the program closed its input early: its exit tells why */ });
    hijo.on("close", (code) => acabar(() => {
      if (code !== 0) return mal(new Error(`el comando de oído terminó con código ${code}${errores.trim() ? `: ${errores.trim().replace(/\s+/g, " ")}` : ""}`));
      ok(textoDeOido(Buffer.concat(trozos).toString("utf8")) || OIDO_NADA);
    }));
    const b = Buffer.alloc(pcm.length * 2); // explicit little-endian, whatever the host is
    for (let i = 0; i < pcm.length; i++) b.writeInt16LE(pcm[i], i * 2);
    hijo.stdin.end(b);
  });
}
