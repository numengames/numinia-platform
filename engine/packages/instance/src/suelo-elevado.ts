// A02-M8: a world whose floor is a raised model says so with `aparicion.y`; the engine cannot know which surface is that
// floor (ground, roof, underside), so it never proposes one. It tells the creator what it sees and what to decide, and moves
// nobody. Run once per mesh build, never on a join or a tick.
import { FX_ONE, fx, fxToFloat } from "../../core/src/index.ts";
import { MAX_SLOPE_COS, STEP_UP } from "../../sim/src/index.ts";
import type { Bvh, SpawnArea } from "../../sim/src/index.ts";
import { rayBvh } from "../../sim/src/bvh.ts";

/** Heights (dm, rounded up) of the level model surfaces at one point, from the top down to just under the ground. */
function alturas(m: Bvh, x: number, z: number): number[] {
  const hs: number[] = [];
  for (let desde = fx(2000), i = 0; i < 8; i++) {
    const h = rayBvh(m, fx(x), desde, fx(z), 0, -FX_ONE, 0, desde + FX_ONE);
    if (!h) break;
    if (Math.abs(h.ny) >= MAX_SLOPE_COS) hs.push(Math.ceil(fxToFloat(h.y) * 10 - 0.25)); // either winding: it is not reliable
    desde = h.y - fx(0.05);
  }
  return hs;
}

export function avisoSueloElevado(m: Bvh, a: SpawnArea | null): string | null {
  const y = a?.y;
  if (y !== undefined && y <= fxToFloat(STEP_UP)) return null;
  const { x, z, radio } = a ?? { x: 0, z: 0, radio: 20 }; // none declared: the house square
  const mira = (r: number) => [-r, 0, r].flatMap((dx) => [-r, 0, r].map((dz) => alturas(m, x + dx, z + dz)));
  const elevada = (h: number) => h > fxToFloat(STEP_UP) * 10; // only a surface above a step is a reason to warn
  const haySuelo = (hs: number[]) => hs.some((h) => elevada(h) && (y === undefined || h <= y * 10 + 0.5));
  const centro = mira(radio * 0.35); // the middle of the square: ±7 m in the house one
  if (centro.filter(haySuelo).length < 5) return null;
  const area = `x ${x}, z ${z}, radio ${radio}`;
  if (y !== undefined) return mira(radio * 0.98).every(haySuelo) ? null : `[aparicion] con aparicion.y = ${y}, hay partes del área de aparición (${area}) sin suelo de modelo debajo de esa altura, aunque en el centro sí lo hay: quien aparezca ahí cae fuera de ese suelo. Si no es lo que quieres, cambia \`x\`, \`z\` y \`radio\` dentro de \`aparicion\` (entorno/entorno.json) para que quepan enteros sobre él, reinicia y comprueba entrando.`;
  // what is seen, as a few bands: heights half a metre or less apart are one (an uneven floor)
  const bandas: { de: number; a: number; veces: number }[] = [];
  for (const h of centro.flat().sort((p, q) => p - q)) {
    const b = bandas.at(-1);
    if (b && h - b.a <= 5) { b.a = h; b.veces++; } else bandas.push({ de: h, a: h, veces: 1 });
  }
  const vistas = bandas.sort((p, q) => q.veces - p.veces).slice(0, 5).sort((p, q) => p.de - q.de).map((b) => (b.de === b.a ? `${b.de / 10}` : `${b.de / 10} a ${b.a / 10}`));
  return `[aparicion] no se declara la altura de aparición (aparicion.y) y sobre el área de aparición (${area}) hay superficies de modelo a estas alturas (m): ${vistas.join(", ")}; pueden ser suelos, techos o muebles, y el motor no sabe por cuál se camina. Si no se declara, quien entra aparece a la altura 0: puede quedar debajo del suelo o dentro de un sólido. Decide en entorno/entorno.json, dentro de \`aparicion\` (créalo si no está): añade \`y\` con la altura del suelo por el que se camina, un poco por encima si es irregular (si se camina a la altura 0, pon 0 y este aviso calla), y pon unos \`x\`, \`z\` y \`radio\` que quepan enteros sobre ese suelo. Reinicia y comprueba entrando: apareces sobre ese suelo y sigues en él al andar.`;
}
