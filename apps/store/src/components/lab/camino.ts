/** The path of a mission: to do, under way, in review, done. The same drawing on its card, its row and its page. */
import type { LabMissionsWords } from '../../i18n/lab-misiones';
import { fill } from '../../i18n/communities';
import type { MissionState } from '../../lib/lab-missions';
import type { ItemPath } from '../piezas/tipos';

export const STAGES = ['todo', 'running', 'review', 'done'] as const;
const STAGE: Readonly<Record<MissionState, number>> = {
  todo: 1,
  paused: 1,
  running: 2,
  review: 3,
  waiting: 3,
  done: 4,
  closed: 0,
};

function draw(stage: number, stopped: boolean): string {
  const x = (at: number): number => 22.5 + at * 45;
  const lines = [0, 1, 2].map(
    (at) =>
      `<path d="M${x(at) + 12} 17H${x(at + 1) - 12}" ${at < stage - 1 ? 'stroke-width="3"' : 'stroke-width="1.5" stroke-dasharray="2 4"'}/>`,
  );
  const stops = STAGES.map((_, at) => {
    const past = at < stage - 1 || stage === 4;
    const here = at === stage - 1 && !past;
    const ring = `<circle cx="${x(at)}" cy="17" r="9" ${past ? 'fill="currentColor"' : ''} ${past || here ? 'stroke-width="2.5"' : 'stroke-width="1.5" stroke-dasharray="2 3"'}/>`;
    if (past)
      return `${ring}<path d="M${x(at) - 4} 17l3 3 5-6" stroke-width="2" style="stroke:var(--camino-fondo)"/>`;
    if (!here) return ring;
    return (
      ring +
      (stopped
        ? `<path d="M${x(at) - 3} 13v8M${x(at) + 3} 13v8" stroke-width="2.5"/>`
        : `<circle cx="${x(at)}" cy="17" r="4" fill="currentColor" stroke="none"/>`)
    );
  });
  return `<svg class="camino" viewBox="0 0 180 34" fill="none" stroke="currentColor" aria-hidden="true" focusable="false">${lines.join('')}${stops.join('')}</svg>`;
}

/** Undefined for what left the path without being done. */
export function pathOf(state: MissionState, w: LabMissionsWords): ItemPath | undefined {
  const stage = STAGE[state];
  const name = STAGES[stage - 1];
  if (name === undefined) return undefined;
  const stopped = state === 'paused';
  return {
    stage,
    svg: draw(stage, stopped),
    label: fill(stopped ? w.stoppedAt : w.goesBy, { stage: w.states[name], n: stage }),
  };
}

/** The book writes what it waits for in lower case. */
export const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
