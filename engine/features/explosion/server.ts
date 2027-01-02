// explosion — server part (EFX4). It hears the cable's `explota` (features/disparadores asks, returns false: one receiver, one owner),
// finds the place (a thing's own x y z by its id or exact name, or the point the cable gave), and tells whoever is within CERCA_M.
// Pure helper `lugarDe` is exported for the tests.
import { serverPart } from "../../packages/feature/src/index.ts";
import type { Msg, ServerApi } from "../../packages/feature/src/index.ts";
import { explosion, CERCA_M, TAMANO_MAX, TAMANO_MIN } from "./feature.ts";

type Punto = { x: number; y: number; z: number };
const num = (v: unknown, def: number): number => { const n = Number(v); return Number.isFinite(n) ? n : def; };

/** Where a receiver says it blows up: the thing named by `objeto` (its id or exact name; its own place), else the point (x, y, z).
 * null = the thing is not in this world (the cable is left unanswered and the log says so). Never throws. */
export function lugarDe(m: Msg, cosas: { keys(): string[]; get(k: string): Msg | undefined }): { punto: Punto; nombre: string } | null {
  const ref = String(m.objeto ?? "");
  if (!ref) return { punto: { x: num(m.x, 0), y: num(m.y, 0), z: num(m.z, 0) }, nombre: "" };
  const id = cosas.get(ref) ? ref : cosas.keys().find((k) => String(cosas.get(k)?.nombre ?? "") === ref);
  const o = id ? cosas.get(id) : undefined;
  if (!o) return null;
  return { punto: { x: num(o.x, 0), y: num(o.y, 0), z: num(o.z, 0) }, nombre: String(o.nombre ?? "") };
}
const sitioDe = (v: unknown): "suelo" | "aire" => (v === "aire" ? "aire" : "suelo");
const tamanoDe = (v: unknown): number => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.round(Math.max(TAMANO_MIN, Math.min(TAMANO_MAX, n)) * 10) / 10 : 1; };

export const crearExplosion = () => serverPart(explosion, (api: ServerApi) => {
  /** Tell the pages near a point that something blows up there. The one door for any piece of the server too. */
  const explota = (punto: Punto, sitio: "suelo" | "aire" = "suelo", tamano = 1, nombre = ""): number => {
    const texto = nombre ? `Una explosión en ${nombre.slice(0, 60)}` : "Una explosión";
    return api.emit("explota", { x: punto.x, y: punto.y, z: punto.z, sitio, tamano: tamanoDe(tamano), texto }, { near: { x: punto.x, z: punto.z }, radius: CERCA_M });
  };
  api.listen("disparadores", "accion", (m) => {
    if (m.accion !== "explota") return false;
    const donde = lugarDe(m, api.estadoDe("objetos"));
    if (!donde) { api.log(`[explosion] el cable pide explotar «${String(m.objeto).slice(0, 60)}» y no hay tal objeto`); return true; }
    explota(donde.punto, sitioDe(m.sitio), tamanoDe(m.tamano), donde.nombre);
    return true;
  });
});
export default crearExplosion();
