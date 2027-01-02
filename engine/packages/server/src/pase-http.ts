// pase-http (A07-M12): the ONE place where an HTTP door asks «may whoever carries this world pass manage this world?». /funciones,
// /habitantes, /agentes and /apps all come here, so no door can forget the rule: managing a world is for people. The pass of an
// AI (kind "agent"), awake or asleep, gets 403 even if it lists `manage-organization`. test/ia-no-administra.test.ts walks every door and
// fails if a new one checks a pass by itself. (The WebSocket has its own rule: roles-mundo.ts PERMISOS_IA.)
import { verificarPase } from "./pase.ts";
import type { ConfigPase, Pase } from "./pase.ts";
import type { Permiso } from "./roles.ts";

export type VeredictoGestion = { ok: true; pase: Pase } | { ok: false; code: 401 | 403; error: string; texto: string };

/** `permiso`: the permission this door asks for (an owner always has it). `sinPermiso`: this door's own words when a person lacks it. */
export function paseDeGestion(token: string, cfg: ConfigPase, ahoraMs: number, permiso: Permiso, sinPermiso: string): VeredictoGestion {
  const v = verificarPase(token, cfg, Math.floor(ahoraMs / 1000));
  if (!v.ok) return { ok: false, code: 401, error: v.motivo, texto: v.texto };
  if (v.pase.kind === "agent") return { ok: false, code: 403, error: "solo-personas", texto: "Este pase es de una IA: administrar el mundo es solo para personas. Pídeselo a quien lo gestiona." };
  if (!v.pase.dueno && !v.pase.permisos.includes(permiso)) return { ok: false, code: 403, error: "sin-permiso", texto: sinPermiso };
  return { ok: true, pase: v.pase };
}
