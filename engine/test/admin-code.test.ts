// Who the administration code lets in, at each of the three doors that take it (/mundo, /apps, /dueño):
// every configured code against every presented one. The brakes on wrong codes are freno-admin.test.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";
import chatServer from "../features/chat/server.ts";
import { crearCliente } from "../features/chat/client.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { crearAppsHttp } from "../packages/server/src/apps-http.ts";
import { CopiaMundo } from "../packages/server/src/mundo-zip.ts";
import { crearRoles } from "../packages/server/src/roles-mundo.ts";
import { signer } from "../packages/server/src/secret.ts";
import { TICK_HZ } from "../packages/sim/src/index.ts";
import { keeper } from "./util/base.ts";
import { carpeta } from "./util/tmp.ts";

const TWELVE = "Abcdef-12345", LONG = "Codigo-de-administracion-bastante-largo-0123456789";
// [what the server was given, does it count as a code]
const CONFIGURED: [string | undefined, boolean][] = [
  [undefined, false], ["", false], ["Abcdef-1234", false], [TWELVE, true], [LONG, true],
];
// [what somebody presents, given the configured code; is it the code]
const presented = (configured: string): [string, boolean][] => [
  [configured, true], [configured.slice(0, -1), false], [`${configured}x`, false],
  [configured.toUpperCase(), false], ["otro-codigo-cualquiera", false], ["", false],
];

type Door = (method: string, path: string, req: IncomingMessage, res: ServerResponse) => boolean;
function knock(door: Door, method: string, path: string, authorization: string | null): { req: EventEmitter; out: { status: number } } {
  const req = Object.assign(new EventEmitter(), {
    headers: authorization === null ? {} : { authorization }, socket: { remoteAddress: "198.51.100.7" }, setEncoding: () => {}, destroy: () => {},
  });
  const out = { status: 0 };
  const res = { writeHead: (s: number) => { out.status = s; }, end: () => {}, once: () => {} };
  door(method, path, req as unknown as IncomingMessage, res as unknown as ServerResponse);
  return { req, out };
}
const bearer = (code: string) => (code ? `Bearer ${code}` : null);

test("admin code at /mundo (header and form): only the exact code of 12 characters or more", () => {
  const datos = join(carpeta("admin-code-"), "datos");
  mkdirSync(datos);
  for (const [admin, counts] of CONFIGURED) {
    for (const [code, same] of presented(admin ?? TWELVE)) {
      const label = `configured ${JSON.stringify(admin)}, presented ${JSON.stringify(code)}`;
      // a new door each time, so that no brake gets in the way; a download that passed never writes (status 0)
      const door = () => {
        const c = new CopiaMundo({ datos, subidas: null, admin, version: "t", vaciar: () => new Promise<void>(() => {}), apagar: async () => {}, reiniciar: () => {} });
        assert.equal(c.activa, counts, label);
        return (...a: Parameters<Door>) => c.atender(...a);
      };
      assert.equal(knock(door(), "GET", "/mundo/estado", bearer(code)).out.status, !counts ? 403 : same ? 200 : 401, label);
      const form = knock(door(), "POST", "/mundo/zip", null);
      if (!counts) { assert.equal(form.out.status, 403, label); continue; }
      form.req.emit("data", `codigo=${encodeURIComponent(code)}`); form.req.emit("end");
      assert.equal(form.out.status, same ? 0 : 401, label);
    }
  }
});

test("admin code at /apps: only the exact code of 12 characters or more", () => {
  for (const [admin, counts] of CONFIGURED) {
    for (const [code, same] of presented(admin ?? TWELVE)) {
      const apps = crearAppsHttp({ origenesPanel: [], pase: null, admin, ejecutor: () => ({ tiene: () => false }) as never });
      // 404 = past the door (there is no such app), and also the shut door of a world with no pass and no code
      const got = knock(apps.atender, "GET", "/apps/x/main.ts", bearer(code)).out.status;
      assert.equal(got, !counts || same ? 404 : 401, `configured ${JSON.stringify(admin)}, presented ${JSON.stringify(code)}`);
    }
  }
});

test("admin code at /dueño: only the code of 12 characters or more, spaces around it forgiven", () => {
  for (const [admin, counts] of CONFIGURED) {
    const tries: [string, boolean][] = [...presented(admin ?? TWELVE), [`  ${admin ?? TWELVE}  `, true]];
    for (const [code, same] of tries) {
      const label = `configured ${JSON.stringify(admin)}, presented ${JSON.stringify(code)}`;
      const sign = signer("una-clave-de-prueba-larga"), chat = crearCliente(Date.now);
      const roles = crearRoles({ construir: false, admin, firmar: sign, cerrar: () => {} });
      const inst = new Instance({ seed: 1, capacity: 4, k: 4, snapshotEvery: 2, features: [chatServer, roles.part], identitySign: sign });
      const link = inst.join(0);
      const session = new ClientSession(link, { features: [chat.part], identity: keeper(), view: { label() {}, bounce() {} } });
      const pump = () => { for (let i = 0; i < TICK_HZ + 2; i++) { link.flush(); inst.tick(); link.flush(); } };
      pump();
      assert.deepEqual(chat.chat.decir(`/dueño ${code}`), { ok: true }, label);
      pump();
      assert.equal(roles.acceso(inst.who(session.entity)!.id).dueno, counts && same, label);
      const last = chat.chat.lineas.filter((l) => l.tipo === "aviso").at(-1)?.texto ?? "";
      assert.match(last, !counts ? /no tiene código de administración/ : same ? /Ya eres dueño/ : /no es el código/, label);
    }
  }
});
