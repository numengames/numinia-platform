// One child per awake world. Only the child knows if the last visitor has really left.
import { fork } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const VACIO_MIN_PORTERO = 5;
export const ARRANQUE_MS = 30_000;
export const RESPUESTA_MS = 5_000;
/** `motor`: the root of another built engine for this world alone (its code, its page, its working directory). Unset = the gate's own. */
export type Destino = { carpeta: string; entorno?: string[]; motor?: string };
const raiz = fileURLToPath(new URL("../../../", import.meta.url));

/** Where a world's child runs: code, working directory and page always come from the same engine. */
export function lanzamiento(m: Destino, www: string) {
  const cwd = m.motor ?? raiz;
  return { programa: join(cwd, "packages/server/src/main.ts"), cwd, www: m.motor ? join(m.motor, "dist/plaza") : www };
}

export function proceso(m: Destino, cambio: (n: number) => void, www = "") {
  const { PATH, HOME, TMPDIR, MOTOR_VACIO_MIN, MOTOR_INACTIVO_MIN } = process.env;
  // No inherited credentials. The operator's per-world environment files are read by that child alone.
  const l = lanzamiento(m, www);
  const hijo = fork(l.programa, [], {
    cwd: l.cwd, execArgv: (m.entorno ?? []).map(f => `--env-file=${f}`),
    env: { PATH, HOME, TMPDIR, PORT: "0", HOST: "127.0.0.1", MOTOR_MUNDO: m.carpeta,
      WWW_DIR: l.www,
      MOTOR_INACTIVO_MIN, MOTOR_VACIO_MIN: MOTOR_VACIO_MIN || String(VACIO_MIN_PORTERO) },
    stdio: ["ignore", "ignore", "ignore", "ipc"],
  });
  const ready = Promise.withResolvers<number>(), fin = Promise.withResolvers<void>();
  let pendiente: ReturnType<typeof Promise.withResolvers<boolean>> | undefined;
  let terminado = false, deteniendo = false;
  const parar = () => {
    if (!terminado && !deteniendo) {
      deteniendo = true;
      hijo.kill("SIGTERM");
      setTimeout(() => { if (!terminado) hijo.kill("SIGKILL"); }, RESPUESTA_MS).unref();
    }
    return fin.promise;
  };
  const plazo = setTimeout(parar, ARRANQUE_MS).unref();
  const cerrar = () => {
    terminado = true;
    clearTimeout(plazo);
    ready.reject(new Error("World exited before it was ready. Check its folder and environment files."));
    fin.resolve();
    pendiente?.resolve(true);
  };
  hijo.once("close", cerrar);
  hijo.on("error", () => { if (!hijo.pid) cerrar(); else pendiente?.resolve(false); });
  hijo.on("message", (msg: { tipo?: string; ocupados?: number; puerto?: number }) => {
    if (terminado || deteniendo || !Number.isInteger(msg?.ocupados) || !(msg.ocupados! >= 0)) return;
    if (msg.tipo === "ocupacion" && Number.isInteger(msg.puerto) && msg.puerto! > 0) {
      clearTimeout(plazo);
      cambio(msg.ocupados!);
      ready.resolve(msg.puerto!);
    } else if (msg.tipo === "ocupado") {
      cambio(msg.ocupados!);
      pendiente?.resolve(false);
    }
  });
  const dormir = () => {
    if (terminado) return Promise.resolve(true);
    if (pendiente) return pendiente.promise;
    const r = pendiente = Promise.withResolvers<boolean>();
    const limite = setTimeout(() => r.resolve(false), RESPUESTA_MS).unref();
    // Never force an eviction if the world does not answer.
    if (hijo.connected) hijo.send({ tipo: "dormir" }, err => { if (err) r.resolve(false); });
    return r.promise.finally(() => { clearTimeout(limite); pendiente = undefined; });
  };
  return { listo: ready.promise, salida: fin.promise, dormir, parar };
}
