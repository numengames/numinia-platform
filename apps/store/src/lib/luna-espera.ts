/**
 * The loading moon's phases (§10.1-06, carga), shared by the React moon
 * (LunaEspera.tsx) and the plain-script waits (the QA notice while it
 * publishes): the full eight-phase cycle — quarters included — at 900ms per
 * phase, one lap ≈ 7.2s. A 22×22 box; reduced motion rests on the full moon.
 */

export const LUNA_R = 9;
export const LUNA_CX = 11;
export const LUNA_PHASE_MS = 900;
export const LUNA_FULL = 4;

const TOP = LUNA_CX - LUNA_R;
const BOTTOM = LUNA_CX + LUNA_R;

/** Lit region for waxing fraction t∈(0..1]: fixed right limb + moving terminator. */
export function litPath(t: number): string {
  const rx = Math.max(0.4, Math.abs(LUNA_R * (1 - 2 * t)));
  const sweep = t < 0.5 ? 0 : 1;
  return `M${LUNA_CX},${TOP} A${LUNA_R},${LUNA_R} 0 1,1 ${LUNA_CX},${BOTTOM} A${rx},${LUNA_R} 0 1,${sweep} ${LUNA_CX},${TOP} Z`;
}

export interface LunaPhase {
  /** The lit path, or null for the new moon (outline only). */
  readonly d: string | null;
  /** The mirror that turns a waxing shape into its waning twin, or null. */
  readonly transform: string | null;
}

const MIRROR = `scale(-1,1) translate(${-2 * LUNA_CX},0)`;

/** Eight phases: new → waxing ×3 → full → waning ×3 (mirrored waxing). */
export const LUNA_PHASES: readonly LunaPhase[] = [
  { d: null, transform: null },
  { d: litPath(0.25), transform: null },
  { d: litPath(0.5), transform: null },
  { d: litPath(0.75), transform: null },
  { d: litPath(1), transform: null },
  { d: litPath(0.75), transform: MIRROR },
  { d: litPath(0.5), transform: MIRROR },
  { d: litPath(0.25), transform: MIRROR },
];

/** The phase at step n of the cycle (any integer, wrapping both ways). */
export function lunaPhase(n: number): LunaPhase {
  const i = ((Math.trunc(n) % LUNA_PHASES.length) + LUNA_PHASES.length) % LUNA_PHASES.length;
  return LUNA_PHASES[i] as LunaPhase;
}
