// A08-M6: «what is around me» in words, without looking at the screen. Pure: the things with a card the page already lists to a screen
// reader, within what an AI's `mirar` sees, with the same names and distances, and a direction relative to where you are looking.
// It only reads what the page already has.
import type { CardView } from "../../packages/feature/src/index.ts";
import { f1 } from "../../packages/schema/src/f1.ts";
import { idiomaActivo, tx } from "../../packages/feature/src/idioma.ts";

/** How far things are listed: the reach of `mirar` (ALCANCE_M; test/cerca-mundo.test.ts keeps them equal). */
export const CERCA_VISTA_M = 40;

export type Alrededor = {
  x: number; z: number;
  /** The camera's yaw (radians): its front is (-sin, -cos). */
  yaw: number;
  cosas: readonly CardView[];
  alcanzables: readonly { feature: string; key: string; prompt: string }[];
  figuras: readonly { id: number; x: number; z: number }[];
};
export type CosaCerca = { clave: string; nombre: string; rol: string; metros: number; rumbo: string; accion: string | null };

/** What the page knows around you, or null while you see nothing of it yourself: not in yet, or still reading the rules. */
export function alrededorDe(s: {
  entity: number; selfPosition(k: number): { x: number; y: number; z: number }; remotePositions(): Alrededor["figuras"];
  features: { cards(): readonly CardView[]; reachable(x: number, z: number, y?: number): Alrededor["alcanzables"] };
}, cerrada: boolean, yaw: number): Alrededor | null {
  if (s.entity < 0 || cerrada) return null;
  const p = s.selfPosition(1);
  return { x: p.x, z: p.z, yaw, cosas: s.features.cards(), alcanzables: s.features.reachable(p.x, p.z, p.y), figuras: s.remotePositions() };
}

/** Where (x, z) is from where you stand and look, in eight directions. */
export function rumboDicho(a: Pick<Alrededor, "x" | "z" | "yaw">, x: number, z: number): string {
  const dx = x - a.x, dz = z - a.z, s = Math.sin(a.yaw), c = Math.cos(a.yaw);
  if (Math.hypot(dx, dz) < 0.05) return tx("right here", "aquí mismo");
  const i = (Math.round(Math.atan2(dx * c - dz * s, -dx * s - dz * c) / (Math.PI / 4)) + 8) % 8;
  return [tx("ahead", "delante"), tx("ahead to the right", "delante a la derecha"), tx("to the right", "a la derecha"), tx("behind to the right", "detrás a la derecha"),
    tx("behind", "detrás"), tx("behind to the left", "detrás a la izquierda"), tx("to the left", "a la izquierda"), tx("ahead to the left", "delante a la izquierda")][i]!;
}

/** The number `mirar` says (one decimal), written the reader's way. */
export const metrosDichos = (d: number): string => `${Number(f1(d)).toLocaleString(idiomaActivo())} m`;

/** Every thing with a card and a place within reach of sight, nearest first. */
export function cosasCerca(a: Alrededor): CosaCerca[] {
  const usar = new Map(a.alcanzables.map((r) => [`${r.feature}/${r.key}`, r.prompt]));
  return a.cosas.flatMap((c) => {
    if (!c.at) return [];
    const metros = Math.hypot(c.at.x - a.x, c.at.z - a.z), clave = `${c.feature}/${c.key}`;
    return metros > CERCA_VISTA_M ? [] : [{ clave, nombre: c.name, rol: c.role, metros, rumbo: rumboDicho(a, c.at.x, c.at.z), accion: usar.get(clave) ?? null }];
  }).sort((p, q) => p.metros - q.metros);
}
