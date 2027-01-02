import { once } from "node:events";
import { test } from "node:test";
import assert from "node:assert/strict";
import { WebSocket } from "ws";
import { startServer } from "../packages/server/src/server.ts";
import { presentado } from "./presentarse.ts";

test("even a visit shorter than one sample interrupts the empty interval", { timeout: 10000 }, async () => {
  const changes: number[] = [];
  const empty = Promise.withResolvers<void>();
  const server = await startServer({ port: 0, host: "127.0.0.1", cambioOcupacion(n) {
    changes.push(n); if (!n) empty.resolve();
  } });
  try {
    const socket = presentado(new WebSocket(`ws://127.0.0.1:${server.port}`));
    await once(socket, "open");
    const closed = once(socket, "close");
    socket.close();
    await closed;
    await empty.promise;
    assert.deepEqual(changes, [1, 0]);
  } finally { await server.close(); }
});
