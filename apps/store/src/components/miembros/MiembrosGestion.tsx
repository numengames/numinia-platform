/**
 * The door to what a member may do on the members list. It draws nothing on the server and brings the
 * management (MiembrosMesa.tsx) only once the page has woken it up, so a visitor never downloads it.
 */
import { lazy, Suspense, useEffect, useState } from 'react';
import type { MiembrosMesaProps } from './MiembrosMesa';

const MiembrosMesa = lazy(() =>
  import('./MiembrosMesa').then((m) => ({ default: m.MiembrosMesa })),
);

export function MiembrosGestion(props: MiembrosMesaProps) {
  const [awake, setAwake] = useState(false);
  useEffect(() => setAwake(true), []);
  if (!awake) return <span aria-hidden="true" />;
  return (
    <Suspense fallback={<p role="status">{props.ui.loading}</p>}>
      <MiembrosMesa {...props} />
    </Suspense>
  );
}
