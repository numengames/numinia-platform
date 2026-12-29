/** The 3D viewer, fetched only when asked for: neither its code nor the model loads before. */
import { Suspense, lazy, useState } from 'react';
import type { ViewerMessages } from '../../i18n/viewer';

const ModelViewer = lazy(() =>
  import('../viewer/ModelViewer').then((m) => ({ default: m.ModelViewer })),
);

interface Props {
  url: string | null;
  kind: 'glb' | 'vrm';
  labels: ViewerMessages;
  bytes: number | null;
  ask: string;
}

export function ObjetoVisor({ ask, ...viewer }: Props) {
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <button
        type="button"
        className="btn btn-fantasma"
        data-metric="objeto-3d"
        onClick={() => setOpen(true)}
      >
        {ask}
      </button>
    );
  return (
    <Suspense fallback={<p role="status">{viewer.labels.loading}</p>}>
      <ModelViewer {...viewer} />
    </Suspense>
  );
}
