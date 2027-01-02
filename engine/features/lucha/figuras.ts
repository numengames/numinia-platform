// lucha/figuras — which creatures the page draws as a standing person (a house avatar, CC0) instead of the painted block (live QA
// 2026-12-10: «que sean muñecos de verdad, vamos a quitar ya estos cuadradotes»). Presentation only: the sheet's box (hit volume), coherence
// and every rule stay as they are; the page asks `view.figura` and, until the avatar file has arrived (or when the view cannot), the block is
// drawn exactly as before. `ry` = degrees, 0 faces +z: the yards open to the north, so a dummy faces -z (180), towards whoever comes to it.
export type FiguraDeEspecie = { avatar: string; ry: number };
export const FIGURAS: Readonly<Record<string, FiguraDeEspecie>> = {
  "muneco-entrenamiento": { avatar: "skelly", ry: 180 }, // the bare dummy: the house skeleton
  "muneco-armadura": { avatar: "polybot", ry: 180 },    // the armoured one: the house robot
};
