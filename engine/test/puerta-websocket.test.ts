// Who the WebSocket end lets in, on a real server: every mix of embed mode, mirror, listening address, Origin and Host at the
// upgrade, and which refusal comes first at the door (full world, then the per-address cap). Pins the permissions while the
// code moves.
import { test } from "node:test";
import assert from "node:assert/strict";
import { WebSocket } from "ws";
import { startServer } from "../packages/server/src/server.ts";
import type { ServerOptions } from "../packages/server/src/server.ts";
import { CIERRE_LLENO, CIERRE_TOPE_IP } from "../packages/net/src/index.ts";

const mundo = (o: Partial<ServerOptions>) => startServer({ port: 0, host: "127.0.0.1", statsMs: 60000, log: () => {}, version: "prueba", aventura: null, ...o });

/** "." = the socket opens; "N" = 403 «origen no admitido»; "A" = 403 with the mirror's reason. */
function subir(port: number, headers: Record<string, string>): Promise<string> {
  return new Promise((ok, ko) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, { headers });
    ws.on("open", () => { ws.close(); ok("."); });
    ws.on("error", ko);
    ws.on("unexpected-response", (req, res) => {
      let cuerpo = "";
      res.on("data", (d) => { cuerpo += String(d); });
      res.on("end", () => { req.destroy(); ok(res.statusCode !== 403 ? String(res.statusCode) : cuerpo === "origen no admitido" ? "N" : "A"); });
    });
  });
}

test("upgrade: embed × mirror × listening address, then Origin (absent, null, own, foreign) × Host (own, foreign)", async () => {
  const atender = () => false;
  const embeds = { "no-embed": undefined, "embed-off": { atender, activo: () => false }, "embed-on": { atender, activo: () => true } };
  const espejos = { "no-mirror": undefined, "mirror-null": () => null, mirror: () => ({ zones: [] }) };
  const visto: Record<string, string> = {};
  for (const [ne, embed] of Object.entries(embeds)) {
    for (const [nm, espejo] of Object.entries(espejos)) {
      for (const host of ["127.0.0.1", "0.0.0.0"]) {
        const srv = await mundo({ embed, espejo, host });
        try {
          let fila = "";
          for (const origen of [undefined, "null", "own", "https://evil.example"]) {
            for (const anfitrion of [`127.0.0.1:${srv.port}`, "evil.example"]) {
              const origin = origen === "own" ? `http://${anfitrion}` : origen;
              fila += await subir(srv.port, { host: anfitrion, ...(origin ? { origin } : {}) });
            }
          }
          visto[`${ne} ${nm} ${host}`] = fila;
        } finally { await srv.close(); }
      }
    }
  }
  // One row per server; its eight letters: Origin absent, "null", own, foreign, each with Host own then foreign.
  const libre = "........", espejado = ".A.A.ANA", empotrado = "......NN"; // no check · mirror on this machine only · embed mode on
  const esperado: Record<string, string> = {};
  for (const ne of Object.keys(embeds)) {
    for (const nm of Object.keys(espejos)) {
      for (const host of ["127.0.0.1", "0.0.0.0"]) esperado[`${ne} ${nm} ${host}`] = nm === "mirror" && host === "127.0.0.1" ? espejado : ne === "embed-on" ? empotrado : libre;
    }
  }
  assert.deepEqual(visto, esperado);
});

/** The close code of a connection the door refuses, or "dentro" when it is still open a moment later. */
function entrar(port: number, ip: string, abiertos: WebSocket[]): Promise<number | string> {
  return new Promise((ok, ko) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, { headers: { "x-forwarded-for": ip } });
    abiertos.push(ws);
    ws.on("error", ko);
    ws.on("close", (code) => ok(code));
    ws.on("open", () => setTimeout(() => ok("dentro"), 200));
  });
}

test("door: a full world is refused before the address cap; under capacity the address cap decides", async () => {
  for (const [maxPlayers, mismaIp, otraIp] of [[1, CIERRE_LLENO, CIERRE_LLENO], [5, CIERRE_TOPE_IP, "dentro"]] as const) {
    const srv = await mundo({ maxPlayers, maxConexionesIp: 1 });
    const abiertos: WebSocket[] = [];
    try {
      assert.equal(await entrar(srv.port, "203.0.113.7", abiertos), "dentro", `capacity ${maxPlayers}: first`);
      assert.equal(await entrar(srv.port, "203.0.113.7", abiertos), mismaIp, `capacity ${maxPlayers}: same address`);
      assert.equal(await entrar(srv.port, "203.0.113.8", abiertos), otraIp, `capacity ${maxPlayers}: other address`);
    } finally {
      for (const ws of abiertos) ws.terminate();
      await srv.close();
    }
  }
});
