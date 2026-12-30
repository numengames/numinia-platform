/**
 * Loading moon (§10.1-06, carga): the full eight-phase cycle — quarters
 * included — at 900ms per phase, one lap ≈ 7.2s in harmony with the sweep.
 * Decorative (aria-hidden): the textual status beside it stays the
 * accessible truth. Reduced motion shows a still full moon.
 */

import { useEffect, useState } from 'react';

import {
  LUNA_CX as CX,
  LUNA_R as R,
  LUNA_FULL,
  LUNA_PHASE_MS,
  lunaPhase,
} from '../../lib/luna-espera';

export function LunaEspera() {
  const [phase, setPhase] = useState(LUNA_FULL);

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setPhase(0);
    const timer = setInterval(() => setPhase((current) => current + 1), LUNA_PHASE_MS);
    return () => clearInterval(timer);
  }, []);

  const current = lunaPhase(phase);
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true" className="luna-espera">
      <circle cx={CX} cy={CX} r={R} fill="none" stroke="currentColor" strokeOpacity="0.35" />
      {current.d && (
        <path d={current.d} fill="currentColor" transform={current.transform ?? undefined} />
      )}
    </svg>
  );
}
