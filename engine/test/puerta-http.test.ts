// The wire contract of the four management doors (/agentes, /habitantes, /funciones, /apps), pinned byte by byte: who is
// allowed or refused, exact status, headers and body, and the body caps. No server: each handler gets a fake request and response.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { PassThrough } from "node:stream";
import { crearAgentesHttp } from "../packages/server/src/agentes-http.ts";
import { crearAppsHttp } from "../packages/server/src/apps-http.ts";
import { APP_MAIN_MAX } from "../packages/server/src/apps.ts";
import { crearFuncionesHttp } from "../packages/server/src/funciones-http.ts";
import { crearHabitantesHttp } from "../packages/server/src/habitantes-http.ts";
import { leerClave } from "../packages/server/src/pase.ts";
import { PASE_HOY } from "./pase-hoy.ts";
import { b64 } from "./util/base.ts";

const par = generateKeyPairSync("ed25519");
const RAW = b64(Buffer.from(par.publicKey.export({ format: "jwk" }).x as string, "base64url"));
const KID = createHash("sha256").update(Buffer.from(RAW, "base64url")).digest("hex").slice(0, 8);
const CLAVE = (() => { const r = leerClave(RAW); assert.ok(r.ok); return r.value; })();
const PASE = { ...PASE_HOY, clave: CLAVE, mundo: "plaza" };
function pase(o: Record<string, unknown> = {}): string {
  const s = Math.floor(Date.now() / 1000);
  const carga = { v: 1, iss: "numinia.com", aud: "plaza", sub: `p_${"a".repeat(32)}`, org: "org-1", perm: ["enter-worlds"], height: 0, roles: [], iat: s - 5, exp: s + 595, ...o };
  const firmado = `${b64(JSON.stringify({ alg: "EdDSA", typ: "numinia-world-pass", kid: KID }))}.${b64(JSON.stringify(carga))}`;
  return `${firmado}.${b64(sign(null, Buffer.from(firmado), par.privateKey))}`;
}
const GESTOR = pase({ perm: ["manage-organization"] });
const DUENO = pase({ height: Number.MAX_VALUE });
const SIN_PERMISO = pase({ perm: ["enter-worlds", "build-in-worlds"] });
const IA = pase({ perm: ["manage-organization"], kind: "agent", state: "activa", sub: `a_${"ab".repeat(16)}`, height: Number.MAX_VALUE });
const CODIGO = "codigo-de-administracion";
const PANEL = "https://numinia.com";

type Res = { code: number; h: Record<string, string>; body: string | undefined; roto: boolean };
type Puerta = { atender(method: string, path: string, req: IncomingMessage, res: ServerResponse): boolean };
type Pedido = { auth?: string; origen?: string; cuerpo?: string | Buffer };

function pedir(puerta: Puerta, method: string, path: string, o: Pedido = {}): Promise<Res | null> {
  const req = new PassThrough({ autoDestroy: false }) as PassThrough & { headers: Record<string, string>; socket: { remoteAddress: string } };
  req.headers = {};
  if (o.auth !== undefined) req.headers.authorization = o.auth;
  if (o.origen !== undefined) req.headers.origin = o.origen;
  req.socket = { remoteAddress: "10.0.0.1" };
  let roto = false;
  req.destroy = () => { roto = true; return req; };
  return new Promise((ok) => {
    let code = 0, h: Record<string, string> = {}, fin = () => {};
    const res = {
      writeHead: (c: number, x: Record<string, string>) => { code = c; h = x; },
      once: (_: string, f: () => void) => { fin = f; },
      end: (body?: string) => { fin(); ok({ code, h, body, roto }); },
    };
    if (!puerta.atender(method, path, req as unknown as IncomingMessage, res as unknown as ServerResponse)) return ok(null);
    req.end(o.cuerpo ?? "");
  });
}

const agentes = () => crearAgentesHttp({ origenesPanel: [PANEL], pase: PASE, agentes: () => ({ listar: () => [], anadir: () => ({ ok: true, texto: "a" }), quitar: () => ({ ok: true, texto: "q" }) }) });
const habitantes = () => crearHabitantesHttp({ origenesPanel: [PANEL], pase: PASE, habitantes: () => ({ listar: () => [], anadir: () => ({ ok: true, texto: "a" }), quitar: () => ({ ok: true, texto: "q" }) }) as never });
const funciones = () => crearFuncionesHttp({ origenesPanel: [PANEL], pase: PASE, enlace: () => ({ estado: () => [], cambiar: () => ({ ok: true, estado: { id: "dardos", activa: true, fija: false } }) }) as never });
const apps = (actua = false) => crearAppsHttp({
  origenesPanel: [PANEL], pase: PASE, admin: CODIGO,
  ejecutor: () => ({ actua: () => actua, tiene: () => true, estadoDe: () => null, leerTexto: () => "codigo\n", recargar: async () => ({ ok: true, version: 1, sha256: "s" }), escribir: async () => ({ ok: true, version: 1, sha256: "s" }) }) as never,
});

const PUERTAS = [
  { nombre: "agentes", crear: agentes, ruta: "/agentes", metodos: "GET,POST,DELETE,OPTIONS", post: "POST", max: 4096, sinCredencial: "sin-pase" },
  { nombre: "habitantes", crear: habitantes, ruta: "/habitantes", metodos: "GET,POST,DELETE,OPTIONS", post: "POST", max: 16_384, sinCredencial: "sin-pase" },
  { nombre: "funciones", crear: funciones, ruta: "/funciones", metodos: "GET,POST,OPTIONS", post: "POST", max: 1_024, sinCredencial: "sin-pase" },
  { nombre: "apps", crear: () => apps(), ruta: "/apps/luz/main.ts", metodos: "GET,PUT,POST,OPTIONS", post: "PUT", max: APP_MAIN_MAX, sinCredencial: "sin-credencial" },
];

const BASE = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", vary: "Origin" };
const error = (r: Res) => (JSON.parse(r.body!) as { error: string }).error;

for (const p of PUERTAS) {
  test(`puerta ${p.nombre}: preflight, CORS and the shape of an answer`, async () => {
    const puerta = p.crear();
    assert.equal(await pedir(puerta, "GET", "/otra"), null);
    const pf = (await pedir(puerta, "OPTIONS", p.ruta, { origen: PANEL }))!;
    assert.deepEqual([pf.code, pf.body], [204, undefined]);
    assert.deepEqual(Object.entries(pf.h), Object.entries({ vary: "Origin", "cache-control": "no-store", "access-control-allow-origin": PANEL, "access-control-allow-methods": p.metodos, "access-control-allow-headers": "Authorization, Content-Type", "access-control-max-age": "600" }));
    for (const origen of ["https://otra.example", undefined]) {
      assert.deepEqual((await pedir(puerta, "OPTIONS", p.ruta, origen ? { origen } : {}))!.h, { vary: "Origin", "cache-control": "no-store" });
    }
    const r = (await pedir(puerta, "GET", p.ruta, { origen: PANEL }))!;
    assert.equal(r.code, 401);
    assert.deepEqual(Object.entries(r.h), Object.entries({ ...BASE, "www-authenticate": "Bearer", "access-control-allow-origin": PANEL }));
    assert.deepEqual(Object.keys(JSON.parse(r.body!)), ["error", "texto"]);
    assert.deepEqual((await pedir(puerta, "GET", p.ruta, { origen: "https://otra.example" }))!.h, { ...BASE, "www-authenticate": "Bearer" });
  });

  test(`puerta ${p.nombre}: who is allowed and who is refused`, async () => {
    const puerta = p.crear();
    const tabla: [string | undefined, number, string?][] = [
      [undefined, 401, p.sinCredencial], ["", 401, p.sinCredencial], ["Bearer ", 401, p.sinCredencial], [`Basic ${GESTOR}`, 401, p.sinCredencial],
      [`Bearer ${GESTOR} x`, 401, p.sinCredencial], [`Bearer${GESTOR}`, 401, p.sinCredencial], ["Bearer a.b.c", 401, "forma"],
      [`Bearer ${GESTOR}`, 200], [`bearer   ${GESTOR}  `, 200], [`BEARER\t${GESTOR}\u00a0`, 200], [`Bearer ${DUENO}`, 200],
      [`Bearer ${SIN_PERMISO}`, 403, "sin-permiso"], [`Bearer ${IA}`, 403, "solo-personas"],
      [`Bearer ${CODIGO}`, p.nombre === "apps" ? 200 : 401, p.nombre === "apps" ? undefined : "forma"],
    ];
    for (const [auth, code, motivo] of tabla) {
      const r = (await pedir(puerta, "GET", p.ruta, auth === undefined ? {} : { auth }))!;
      assert.equal(r.code, code, `${auth?.slice(0, 20)}: ${r.body}`);
      if (motivo) assert.equal(error(r), motivo, auth?.slice(0, 20));
      assert.equal(r.h["www-authenticate"], code === 401 ? "Bearer" : undefined);
    }
  });

  test(`puerta ${p.nombre}: the body cap`, async () => {
    const puerta = p.crear(), auth = `Bearer ${GESTOR}`;
    const justo = (await pedir(puerta, p.post, p.ruta, { auth, cuerpo: "x".repeat(p.max) }))!;
    assert.equal(justo.code, p.nombre === "apps" ? 200 : 400, justo.body);
    assert.equal(justo.roto, false);
    const r = (await pedir(puerta, p.post, p.ruta, { auth, cuerpo: "x".repeat(p.max + 1), origen: PANEL }))!;
    const hasta = p.nombre === "apps" ? " (limits.json app_main_max_kb)" : "";
    assert.deepEqual([r.code, r.body, r.roto], [413, JSON.stringify({ error: "grande", texto: `El cuerpo pasa de ${p.max} bytes${hasta}.` }), true]);
    assert.deepEqual(Object.entries(r.h), Object.entries({ ...BASE, connection: "close", "access-control-allow-origin": PANEL }));
    // the cap counts bytes, not characters
    assert.equal((await pedir(puerta, p.post, p.ruta, { auth, cuerpo: "ñ".repeat(p.max / 2 + 1) }))!.code, 413);
    // bytes that are not UTF-8: /apps counts them as received, the other doors as the text they decode to (3 bytes each)
    assert.equal((await pedir(puerta, p.post, p.ruta, { auth, cuerpo: Buffer.alloc(p.max, 0xff) }))!.code, p.nombre === "apps" ? 200 : 413);
  });
}

test("puerta habitantes: an inhabitant that builds asks the pass for the right to build", async () => {
  const vistos: boolean[] = [];
  const puerta = crearHabitantesHttp({ origenesPanel: [PANEL], pase: PASE, habitantes: () => ({ anadir: (_: unknown, o: { puedeConstruir: boolean }) => { vistos.push(o.puedeConstruir); return { ok: true, texto: "a" }; } }) as never });
  for (const t of [GESTOR, pase({ perm: ["manage-organization", "build-in-worlds"] }), DUENO]) await pedir(puerta, "POST", "/habitantes", { auth: `Bearer ${t}`, cuerpo: "{}" });
  assert.deepEqual(vistos, [false, true, true]);
});

test("puerta apps: text answers, a script that acts, the code and its brake", async () => {
  const texto = (await pedir(apps(), "GET", "/apps/luz/main.ts", { auth: `Bearer ${CODIGO}` }))!;
  assert.deepEqual([texto.code, texto.body, texto.h], [200, "codigo\n", { ...BASE, "content-type": "text/plain; charset=utf-8" }]);
  const actua = apps(true);
  for (const [t, code] of [[GESTOR, 403], [pase({ perm: ["manage-organization", "build-in-worlds"] }), 200], [DUENO, 200], [CODIGO, 200]] as const) {
    assert.equal((await pedir(actua, "PUT", "/apps/luz/main.ts", { auth: `Bearer ${t}`, cuerpo: "x" }))!.code, code);
  }
  const frenada = apps();
  for (let i = 0; i < 3; i++) assert.equal((await pedir(frenada, "GET", "/apps/luz/main.ts", { auth: "Bearer mal" }))!.code, 401);
  const r = (await pedir(frenada, "GET", "/apps/luz/main.ts", { auth: `Bearer ${CODIGO}` }))!;
  assert.deepEqual([r.code, error(r), r.h["retry-after"]], [429, "demasiados-intentos", "600"]);
});
