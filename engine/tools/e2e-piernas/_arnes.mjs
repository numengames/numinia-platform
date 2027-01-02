// e2e-auxiliar
// The shared harness of the browser legs: processes, report notes, page helpers and shutdown. No browser is imported here.
import { spawn } from "node:child_process";
import { join } from "node:path";

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** `arrancar(cmd, args, env, nombre)` for one leg: starts in `cwd`, keeps the output and records it in `procs`. */
export const crearArrancar = (procs, cwd) => (cmd, args, env, nombre) => { const p = spawn(cmd, args, { cwd, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] }); let t = ""; p.stdout.on("data", (d) => { t += d; }); p.stderr.on("data", (d) => { t += d; }); procs.push({ p, log: () => t, nombre }); return p; };

/** The closing: stops every process recorded by `arrancar`. */
export const cerrar = (procs) => { for (const x of procs) { try { x.p.kill("SIGTERM"); } catch { /* gone */ } } };

/** `nota(paso, extra)`: one step of the report, with the seconds since `t0`. */
export const crearNota = (out, t0) => (paso, extra = {}) => out.pasos.push({ paso, s: Math.round((Date.now() - t0) / 100) / 10, ...extra });

/** `abrir(ctx, url)`: a page of `ctx` that has entered the world; its page errors go to `errors`. */
export const crearAbrir = (errors) => async (ctx, url) => {
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.goto(url);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 40000 });
  return p;
};

export const yo = (p) => p.evaluate(() => globalThis.__numinia.session.selfPosition(1));

/** Walks with the keyboard (world axes) until `cerca` metres from (x, z); returns the distance left. */
export async function caminar(p, x, z, cerca = 1.2, maxMs = 40000) {
  await p.bringToFront();
  const t = Date.now();
  let d = Infinity;
  while (Date.now() - t < maxMs) {
    const me = await yo(p), dx = x - me.x, dz = z - me.z;
    d = Math.hypot(dx, dz);
    if (d <= cerca) break;
    const held = [];
    if (Math.abs(dx) > cerca * 0.5) held.push(dx > 0 ? "KeyD" : "KeyA");
    if (Math.abs(dz) > cerca * 0.5) held.push(dz > 0 ? "KeyS" : "KeyW");
    const corre = Math.max(Math.abs(dx), Math.abs(dz)) > 3;
    if (corre) held.unshift("Shift");
    const ms = Math.max(100, Math.min(1500, ((Math.max(Math.abs(dx), Math.abs(dz)) - cerca * 0.4) / (corre ? 4 : 1.5)) * 1000));
    for (const k of held) await p.keyboard.down(k);
    await p.waitForTimeout(ms);
    for (const k of held) await p.keyboard.up(k);
    await p.waitForTimeout(120);
  }
  return Math.round(d * 10) / 10;
}

/** `foto(page, nombre)`: saves `<dir>/<prefijo><nombre>.png`; does nothing without `dir`. */
export const crearFoto = (dir, prefijo = "") => async (p, nombre) => { if (dir) await p.screenshot({ path: join(dir, `${prefijo}${nombre}.png`) }); };
