/**
 * The section heads' holograms (chrome/HoloComunidad.astro). Every place with a
 * hologram (the registry's ids, holo-secciones.ts) has its own figure; ALL of them
 * are drawn by ONE renderer (scripts/holo-render.ts), the same as Communities':
 *
 *  · communities — three people side by side (this file).
 *  · encounters  — a calendar pad with one date raised (holo-encuentros.ts).
 *  · worlds      — a planet of meridians turning on its axis (holo-mundos.ts).
 *  · house rooms — holo-casa.ts; menu places — holo-lugares.ts; members' busts share holo-persona.ts.
 *  · game places — holo-juegos.ts: a controller, an open guide with a question mark, a twenty-sided die.
 *
 * Every figure is scaled once so that it shows as large as the planet whatever its
 * proportions (holo-forma.ts `equalSize`): no CSS scaling.
 * `mountHoloSeccion(host, id)` builds a figure only when its host is on screen
 * (a head holds one per section, but only the one shown is built and drawn).
 */
import {
  buildArchivador,
  buildBalanza,
  buildBustos,
  buildChip,
  buildCoche,
  buildLlaves,
  buildPata,
  buildPergamino,
  buildPlanes,
  buildPortal,
  buildRobot,
  buildTablero,
  buildVentanas,
} from './holo-lugares';
import {
  buildCuboDespiezado,
  buildEngranaje,
  buildFichas,
  buildMatraz,
  buildMonedas,
  buildRack,
} from './holo-casa';
import { buildCalendar } from './holo-encuentros';
import { buildD20, buildGuia, buildMando } from './holo-juegos';
import { equalSize } from './holo-forma';
import { buildPlanet } from './holo-mundos';
import { buildPerson, personPart, type Person } from './holo-persona';
import { mountHolo, type Figure } from './holo-render';
import { HOLO_SECCIONES, isHoloSeccion, type HoloSeccion } from './holo-secciones';

export { buildPerson, personPart, type Person };

/** The group: the middle person a step forward and taller, two at the sides. */
export function buildPeople(): Person[] {
  return [buildPerson(-0.6, -0.16, 0.86), buildPerson(0.6, -0.16, 0.86), buildPerson(0, 0.2, 1)];
}

export function buildCommunity(): Figure {
  return { parts: buildPeople().map(personPart) };
}

/** Each place's figure, as built (unscaled): a record over the registry's ids. */
const FIGURAS: Readonly<Record<HoloSeccion, () => Figure>> = {
  communities: buildCommunity,
  encounters: buildCalendar,
  worlds: buildPlanet,
  'house-lab': buildMatraz,
  'house-bazaar': buildCuboDespiezado,
  'house-prices': buildMonedas,
  'house-servers': buildRack,
  'house-census': buildFichas,
  'house-settings': buildEngranaje,
  cover: buildPortal,
  members: buildBustos,
  agents: buildRobot,
  settings: buildEngranaje,
  software: buildVentanas,
  hardware: buildChip,
  keys: buildLlaves,
  plans: buildPlanes,
  pets: buildPata,
  vehicles: buildCoche,
  archive: buildArchivador,
  terms: buildPergamino,
  summary: buildTablero,
  balance: buildBalanza,
  videogame: buildMando,
  how: buildGuia,
  codex: buildD20,
};

/** The figure of place `id`, scaled to the planet's apparent size. */
export function buildFigura(id: HoloSeccion): Figure {
  return equalSize(FIGURAS[id](), buildPlanet());
}

/** All the figures by id (built on demand, scaled). */
export const HOLO_FIGURAS: Readonly<Record<HoloSeccion, () => Figure>> = Object.fromEntries(
  HOLO_SECCIONES.map((id) => [id, () => buildFigura(id)]),
) as Record<HoloSeccion, () => Figure>;

/**
 * Mount the hologram of place `id` on `host`; an unknown id falls back to communities.
 * The figure is built when the host first has a box on screen (a hidden section's host does not), then the
 * renderer pauses it whenever it is out of sight.
 */
export function mountHoloSeccion(host: HTMLElement, seccion: string | undefined): void {
  if (host.dataset['holoListo'] !== undefined || host.dataset['holoDiferido'] !== undefined) return;
  host.dataset['holoDiferido'] = '';
  const build = (): void =>
    mountHolo(host, HOLO_FIGURAS[isHoloSeccion(seccion) ? seccion : 'communities']());
  if (typeof IntersectionObserver === 'undefined') return build();
  const seen = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    seen.disconnect();
    build();
  });
  seen.observe(host);
}

export function mountHoloComunidad(host: HTMLElement): void {
  mountHoloSeccion(host, 'communities');
}
