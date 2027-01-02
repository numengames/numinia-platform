import type { Server } from "node:http";
import type { WebSocketServer } from "ws";

type Shutdown = {
  http: Server;
  wss: WebSocketServer;
  graceMs: number;
  stopProducers(): void;
  flush(): Promise<void>;
  confirm(): Promise<boolean>;
  stopOptimizer(): Promise<void>;
  pendingUpload(): Promise<void>;
};

/** One irreversible stop per instance. A validated upload joins the same drain as close(),
 * but must never wait for itself. Only public close joins the entire PUT (including staging
 * cleanup and renames), so its caller can release the world lease. No writes after drain.
 * A confirmed save refers to the outgoing world, not to the result of the replacement. */
export function serverLifecycle(o: Shutdown) {
  let draining: Promise<boolean> | undefined;
  let closing: Promise<void> | undefined;
  let saved = false;

  async function drain(): Promise<boolean> {
    o.stopProducers();
    for (const client of o.wss.clients) client.terminate();
    const sockets = new Promise<void>((done) => o.wss.close(() => done()));
    const requests = new Promise<void>((done) => o.http.close(() => done()));
    const deadline = setTimeout(() => o.http.closeAllConnections(), o.graceMs);
    try {
      await sockets; // Disconnect handlers write the last session events.
      await o.flush(); // A paused download cannot delay this write.
      await requests;
      await o.flush(); // Pick up changes made while HTTP was draining.
      const confirmed = await o.confirm();
      await o.stopOptimizer();
      return confirmed;
    } finally {
      clearTimeout(deadline);
      o.http.closeAllConnections();
    }
  }

  const stop = () => draining ??= drain();
  return {
    beforeSwap: async () => {
      if (!await stop()) throw new Error("Storage is not healthy");
    },
    close: () => closing ??= stop().then(async (confirmed) => {
      await o.pendingUpload();
      saved = confirmed;
    }),
    saved: () => saved,
  };
}
