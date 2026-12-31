import { useCallback, useEffect, useState } from 'react';
import { sessionChannel } from '../../lib/session-channel';
import { pageSessionClient } from '../../lib/island-session';
import type { SessionView } from '../../lib/session-client';

/** Never retain another account's controls after a chrome session change. */
export function usePageIdentity(clearWhileChecking = false) {
  const [identity, setIdentity] = useState<SessionView>({ status: 'out' });
  const refresh = useCallback(() => {
    if (clearWhileChecking) setIdentity({ status: 'out' });
    window.numiniaSession?.changed();
  }, [clearWhileChecking]);
  useEffect(() => {
    let live = true;
    let stop: (() => void) | undefined;
    void pageSessionClient(window).then((client) => {
      if (live)
        stop = client.subscribe((view) => {
          if (live) setIdentity(view);
        });
    });
    const channel = sessionChannel();
    channel?.addEventListener('message', refresh);
    const visible = () => {
      if (!document.hidden) refresh();
    };
    const restored = (event: PageTransitionEvent) => {
      if (event.persisted) refresh();
    };
    window.addEventListener('focus', visible);
    window.addEventListener('pageshow', restored);
    document.addEventListener('visibilitychange', visible);
    return () => {
      live = false;
      stop?.();
      channel?.close();
      window.removeEventListener('focus', visible);
      window.removeEventListener('pageshow', restored);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [refresh]);
  return { identity, refresh };
}
