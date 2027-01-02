// Is a spot of a quest shut inside solid walls? (probar-aventura.ts). The scripted player travels by teleport, so this
// asks the simulation's own free-spot check, step by step, whether a body can get from the spot out into the open (or to where
// players appear). It is not a route finder for anyone: it only says «closed pocket», and every doubt counts as open.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fx } from "../../core/src/index.ts";
import { JUMP_HEIGHT, sitioLibre, solidsFrom, STEP_UP, trepablesFrom } from "../../sim/src/index.ts";
import type { SimState } from "../../sim/src/index.ts";
import { leerFoto, repetirDiario } from "../../server/src/datos.ts";
import type { Plegado } from "../../server/src/datos.ts";

export type Encierro = (x: number, z: number, radio: number, y?: number) => boolean;

const PASO = fx(0.125);                              // grid step (m): finer than any gap a body fits through
const SALTO = JUMP_HEIGHT + fx(0.85) + STEP_UP;      // the most a person climbs: jump, air jump and step
const MAXIMO = 200_000;                              // spots looked at; beyond it the area is taken as open
const LEJOS = fx(60);                                // with a terrain mesh, «out» also means this far from the spot
/** Things that carry a body over a wall: with any of them in the world, nothing is judged. */
const SALTAMUROS = ["jetpacks.json", "trampolines.json", "movedores.json"];

type Cosa = [string, Record<string, unknown>];

/** The things saved in a world's datos/ folder (where what was built with blocks lives). */
function guardadas(datos: string | null): Cosa[] {
  const out: Cosa[] = [];
  if (!datos || !existsSync(datos)) return out;
  for (const nombre of new Set(readdirSync(datos).flatMap((f) => /^([^.]+)\.jsonl?$/.exec(f)?.[1] ?? []))) {
    const m: Plegado = { version: 0, state: new Map(), store: new Map() };
    try { if (existsSync(join(datos, `${nombre}.json`))) leerFoto(readFileSync(join(datos, `${nombre}.json`), "utf8"), m); } catch { /* the server sets it aside too */ }
    try { if (existsSync(join(datos, `${nombre}.jsonl`))) repetirDiario(readFileSync(join(datos, `${nombre}.jsonl`), "utf8"), m); } catch { /* unreadable journal */ }
    for (const [k, e] of m.state) out.push([k, e.value]);
  }
  return out;
}

/** `sim` = the running world; `inicio` = where the player appeared (Q16.16). Returns null when nothing can be judged. */
export function crearEncierro(sim: SimState, o: { datos: string | null; entorno: string; inicio: { x: number; y: number; z: number }; vuelan: boolean }): Encierro | null {
  if (o.vuelan || SALTAMUROS.some((f) => existsSync(join(o.entorno, f)))) return null;
  const hechas = guardadas(o.datos);
  if (trepablesFrom(hechas) || sim.trepar) return null;
  // what a cable names may be moved or hidden while playing (a door): it is not counted as a wall
  const cables = [join(o.entorno, "disparadores.json"), ...(o.datos ? [join(o.datos, "disparadores.json"), join(o.datos, "disparadores.jsonl")] : [])]
    .map((f) => (existsSync(f) ? readFileSync(f, "utf8") : "")).join("\n");
  const fijas = hechas.filter(([id, v]) => ![id, v.nombre, v.grupo].some((n) => typeof n === "string" && n !== "" && n !== "auto" && cables.includes(n)));
  const muros = solidsFrom(fijas), solids = new Int32Array(sim.solids.length + muros.length);
  solids.set(sim.solids); solids.set(muros, sim.solids.length);
  if (!solids.length) return null;
  const s: SimState = { ...sim, solids };
  // outside this rectangle there is no box left to be shut in
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < solids.length; i += 6) { x0 = Math.min(x0, solids[i]); z0 = Math.min(z0, solids[i + 2]); x1 = Math.max(x1, solids[i + 3]); z1 = Math.max(z1, solids[i + 5]); }
  const margen = fx(2), suelo = (x: number, y: number, z: number) => sitioLibre(s, x, y, z, [0], 0, 600);

  return (tx, tz, radio, ty) => {
    const cx = fx(tx), cz = fx(tz), pila: { x: number; y: number; z: number }[] = [], vistos = new Set<string>();
    const meter = (p: { x: number; y: number; z: number }) => {
      const k = `${p.x},${p.z},${Math.round(p.y / fx(0.25))}`;
      if (!vistos.has(k)) { vistos.add(k); pila.push(p); }
    };
    // where a person could stand and still reach the spot; higher floors only when the lower ones have no room
    for (const alto of ty === undefined ? [0, 3, 10, 30] : [ty]) {
      for (let dx = -radio; dx <= radio; dx += 0.5) for (let dz = -radio; dz <= radio; dz += 0.5) {
        if (dx * dx + dz * dz > radio * radio) continue;
        const p = suelo(cx + fx(dx), fx(alto + 0.5), cz + fx(dz));
        if (p) meter(p);
      }
      if (pila.length) break;
    }
    const lejos = (p: { x: number; z: number }) => (p.x - cx) ** 2 + (p.z - cz) ** 2;
    for (let n = 0; pila.length; n++) {
      const p = pila.pop()!;
      if (n >= MAXIMO) return false;
      const fuera = p.x < x0 - margen || p.x > x1 + margen || p.z < z0 - margen || p.z > z1 + margen;
      if (fuera && (!s.mesh || lejos(p) > LEJOS ** 2)) return false;
      if (Math.abs(p.x - o.inicio.x) <= PASO && Math.abs(p.z - o.inicio.z) <= PASO && Math.abs(p.y - o.inicio.y) <= SALTO) return false;
      // walked backwards from the spot: `q` is a place from which a person gets to `p` (dropping any height, climbing SALTO)
      const vecinos = [[PASO, 0], [-PASO, 0], [0, PASO], [0, -PASO]].map(([dx, dz]) => ({ x: p.x + dx, z: p.z + dz })).sort((a, b) => lejos(a) - lejos(b));
      for (const v of vecinos) for (const desde of [p.y, p.y + SALTO, p.y + fx(40)]) {
        const q = suelo(v.x, desde, v.z);
        if (q && p.y - q.y <= SALTO) meter(q);
      }
    }
    return true;
  };
}
