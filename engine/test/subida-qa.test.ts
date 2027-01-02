// Who may send something to a world: the answer of every upload door for every kind of ticket, with QA mode on and off.
import { test } from "node:test";
import assert from "node:assert/strict";
import { crearQuienEnvia } from "../packages/server/src/subida-qa.ts";
import { startServer } from "../packages/server/src/server.ts";
import { signer } from "../packages/server/src/secret.ts";
import { emitir, today } from "../packages/instance/src/identidad.ts";
import { carpeta } from "./util/tmp.ts";

const SECRETO = "una-clave-de-prueba-larga";
const BILLETE = emitir(signer(SECRETO), "abcdefgh2345", today());
const WEBM = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3, 4]);
const TICKETS: [string, string | null][] = [
  ["none", null], ["made up", "Bearer no-es-un-billete"], ["another secret", `Bearer ${emitir(signer("otra-clave-distinta-y-larga"), "abcdefgh2345", today())}`],
  ["no Bearer", BILLETE], ["valid, not connected", `Bearer ${BILLETE}`],
];
const PUERTAS: [string, string, string][] = [["POST", "/qa/voz", "audio/webm"], ["POST", "/qa/clip", "video/webm"], ["POST", "/qa/terminar", "text/plain"], ["PUT", `/a/${"0".repeat(64)}.glb`, "model/gltf-binary"]];

test("each door lets in exactly the valid ticket, and the QA doors exist only in QA mode", async () => {
  for (const qa of [true, false]) {
    const srv = await startServer({ port: 0, host: "127.0.0.1", statsMs: 60_000, secret: SECRETO, qa, sesiones: carpeta("subidaqa-"), subidas: carpeta("subidaqa-a-"), log: () => {} });
    try {
      const salio: Record<string, number[]> = {};
      for (const [method, ruta, tipo] of PUERTAS) {
        salio[ruta.slice(0, 8)] = [];
        for (const [, auth] of TICKETS) {
          const r = await fetch(`http://127.0.0.1:${srv.port}${ruta}`, { method, body: Buffer.from(WEBM), headers: { "content-type": tipo, ...(auth === null ? {} : { authorization: auth }) } });
          await r.arrayBuffer();
          salio[ruta.slice(0, 8)]!.push(r.status);
        }
      }
      const qaDoor = (ok: number) => (qa ? [401, 401, 401, 401, ok] : [404, 404, 404, 404, 404]);
      // uploads: a visitor may not build in a new world (403), in both modes
      assert.deepEqual(salio, { "/qa/voz": qaDoor(201), "/qa/clip": qaDoor(201), "/qa/term": qaDoor(201), "/a/00000": [401, 401, 401, 401, 403] }, `qa=${qa}`);
    } finally { await srv.close(); }
  }
});

test("who is sending: the guest of a valid ticket, with their connection when they are inside", () => {
  const firmar = signer(SECRETO);
  const porInvitado = { invitado: "abcdefgh2345", who: { id: "nwos-1" }, entity: 3 }, porWho = { who: { id: "abcdefgh2345" }, entity: 4 };
  const otro = { invitado: "zzzzzzzz2345", who: null, entity: 5 };
  type C = { invitado?: string; who: { id: string } | null; entity: number };
  let dentro: C[] = [];
  const quien = crearQuienEnvia<C>(firmar, () => dentro);
  assert.equal(quien("no-es-un-billete"), null);
  assert.deepEqual(quien(BILLETE), { id: "abcdefgh2345", conexion: undefined });
  for (const c of [porInvitado, porWho]) { dentro = [otro, c]; assert.equal(quien(BILLETE)!.conexion, c); }
  dentro = [{ invitado: "zzzzzzzz2345", who: { id: "abcdefgh2345" }, entity: 6 }];
  assert.equal(quien(BILLETE)!.conexion, undefined, "the guest id wins over the person's");
});
