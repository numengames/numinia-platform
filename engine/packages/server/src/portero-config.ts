// Machine policy, not world data. The registry stays outside every world and its backups.
import { statSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { isAbsolute, join, resolve } from "node:path";
import type { Result } from "../../core/src/index.ts";
import { Activos } from "./activos.ts";
import { leerFicha } from "./aventura.ts";
import { conCara, urlAbsoluta } from "./pagina.ts";
import type { Destino } from "./portero-proceso.ts";

type Mundo = Destino & { id: string; puerto: number };
export type ConfigPortero = { maximo: number; medidas: number; archivo: string; mundos: Mundo[] };
const ruta = (s: unknown): s is string => typeof s === "string" && isAbsolute(s) && !s.includes("\0");
const puerto = (p: unknown): p is number => typeof p === "number" && Number.isInteger(p) && p > 0 && p <= 65535;
const error = (path: string, message: string): Result<never> => ({ ok: false, issues: [{ path, message }] });

export function configPortero(raw: unknown, override?: string): Result<ConfigPortero> {
  const o = raw as Partial<ConfigPortero> | null;
  if (!o || !Array.isArray(o.mundos) || !o.mundos.length) return error("mundos", "Provide a non-empty list of worlds.");
  const maximo = override === undefined ? o.maximo : /^\d+$/.test(override) ? Number(override) : 0;
  if (typeof maximo !== "number" || !Number.isSafeInteger(maximo) || maximo < 1) return error("maximo", "Set a positive integer here or in MOTOR_MAX_MUNDOS.");
  if (!puerto(o.medidas)) return error("medidas", "Set a separate loopback port for measurements.");
  if (!ruta(o.archivo)) return error("archivo", "Use an absolute path for the counters file.");
  const ids = new Set<string>(), dirs = new Set<string>(), ports = new Set([o.medidas]);
  for (const [i, m] of o.mundos.entries()) {
    const path = `mundos[${i}]`;
    if (!m || typeof m.id !== "string" || !/^[a-z0-9][a-z0-9_-]*$/.test(m.id) || ids.has(m.id)) return error(`${path}.id`, "Use a unique lowercase slug.");
    if (!puerto(m.puerto) || ports.has(m.puerto)) return error(`${path}.puerto`, "Use a distinct port from 1 to 65535.");
    if (!ruta(m.carpeta) || dirs.has(resolve(m.carpeta))) return error(`${path}.carpeta`, "Use a distinct absolute world directory.");
    if (m.entorno !== undefined && (!Array.isArray(m.entorno) || !m.entorno.every(ruta))) return error(`${path}.entorno`, "Use an array of absolute paths to per-world environment files.");
    if (m.motor !== undefined && !ruta(m.motor)) return error(`${path}.motor`, "Use the absolute path of a built engine folder, or leave it out to run the gate's own engine.");
    ids.add(m.id); ports.add(m.puerto); dirs.add(resolve(m.carpeta));
  }
  return { ok: true, value: { mundos: o.mundos, archivo: o.archivo, medidas: o.medidas, maximo } };
}

/** What a world's own engine folder lacks to be run, or null when it is complete. Checked before any port is opened. */
export function faltaEnMotor(motor: string): string | null {
  const es = (p: string, tipo: "isFile" | "isDirectory") => statSync(join(motor, p), { throwIfNoEntry: false })?.[tipo]() ?? false;
  if (!es(".", "isDirectory")) return `engine folder not found: ${motor}`;
  if (!es("packages/server/src/main.ts", "isFile")) return `no packages/server/src/main.ts in ${motor}: point \`motor\` at the engine's root folder`;
  if (!es("packages/server/src/dormir.ts", "isFile")) return `the engine in ${motor} cannot sleep (no packages/server/src/dormir.ts): use a version that has it`;
  if (!es("node_modules", "isDirectory")) return `no node_modules in ${motor}: run npm ci there`;
  if (!es("dist/plaza/index.html", "isFile")) return `no dist/plaza/index.html in ${motor}: run npm run build there`;
  return null;
}

/** A card reader needs the cover, not a running simulation. Serve just that uploaded picture. */
export function caraDormida(carpeta: string) {
  const activos = new Activos(null, join(carpeta, "datos/activos"));
  return (req: IncomingMessage, res: ServerResponse) => {
    if (req.method !== "GET" && req.method !== "HEAD") return false;
    const [path, qs] = (req.url ?? "").split("?");
    if (path !== "/" && !path.startsWith("/a/")) return false;
    const { ficha } = leerFicha(join(carpeta, "aventura"));
    if (!ficha?.portada) return false;
    const [hash, ext] = ficha.portada.split(".");
    if (!activos.buscar(hash, ext)) return false;
    const ruta = `/a/${ficha.portada}`;
    if (path === ruta) return activos.servir(path, res, req.method === "HEAD", req.headers.range, "", req.headers.accept, qs);
    const imagen = urlAbsoluta(req, ruta);
    if (path !== "/" || !imagen || req.headers["user-agent"] !== "numinia-worlds-room") return false;
    res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
    res.end(conCara("<!doctype html><head></head>", { titulo: ficha.nombre, imagen }));
    return true;
  };
}
