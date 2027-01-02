// A private world (MOTOR_PRIVADO, privado.ts): only the people of its community enter it. The setting and the gate
// inside a headless world (the roles feature with numinia.com's pass), the same way test/pase-mundo.test.ts builds one.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { TICK_HZ } from "../packages/sim/src/index.ts";
import chatServer from "../features/chat/server.ts";
import { crearCliente } from "../features/chat/client.ts";
import { crearRoles } from "../packages/server/src/roles-mundo.ts";
import { leerClave } from "../packages/server/src/pase.ts";
import { leerPrivado, TEXTO_PRIVADO, TEXTO_PRIVADO_FIJO } from "../packages/server/src/privado.ts";
import { startServer } from "../packages/server/src/server.ts";
import { PASE_HOY } from "./pase-hoy.ts";
import { b64 } from "./util/base.ts";

const par = generateKeyPairSync("ed25519");
const RAW = b64(Buffer.from(par.publicKey.export({ format: "jwk" }).x as string, "base64url"));
const KID = createHash("sha256").update(Buffer.from(RAW, "base64url")).digest("hex").slice(0, 8);
const CLAVE = (() => { const r = leerClave(RAW); assert.ok(r.ok); return r.value; })();
const MUNDO = "bosque";
const T0 = Date.parse("2026-12-16T10:00:00Z");
const sub = (c: string): string => `p_${c.repeat(32)}`;
function pase(o: Record<string, unknown> = {}): string {
  const carga = { v: 1, iss: "numinia.com", aud: MUNDO, sub: sub("a"), org: "org-1", perm: ["enter-worlds"], height: 0, roles: [], iat: T0 / 1000 - 5, exp: T0 / 1000 + 595, ...o };
  const firmado = `${b64(JSON.stringify({ alg: "EdDSA", typ: "numinia-world-pass", kid: KID }))}.${b64(JSON.stringify(carga))}`;
  return `${firmado}.${b64(sign(null, Buffer.from(firmado), par.privateKey))}`;
}

function mundo(privado: boolean) {
  const cerradas: number[] = [];
  const firma = signer("una-clave-de-prueba-larga");
  const roles = crearRoles({ construir: false, admin: "codigo-de-administracion-largo", firmar: firma, pase: { ...PASE_HOY, clave: CLAVE, mundo: MUNDO }, privado, cerrar: (e) => { cerradas.push(e); inst.disconnect(e); }, ahora: () => T0, log: () => {} });
  const inst: Instance = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: [chatServer, roles.part], log: () => {}, identitySign: firma, puede: (w, a) => roles.puede(w, a), credencial: roles.credencial });
  const gente: { t: ReturnType<Instance["join"]>; s: ClientSession; chat: ReturnType<typeof crearCliente>["chat"] }[] = [];
  const pump = (ticks = 2) => { for (let k = 0; k < ticks; k++) { for (const c of gente) c.t.flush(); inst.tick(); for (const c of gente) c.t.flush(); } };
  const llegar = (token?: string) => {
    const t = inst.join(gente.length), c = crearCliente(() => T0);
    const s = new ClientSession(t, { features: [c.part], view: { label() {}, bounce() {} } });
    const p = { t, s, chat: c.chat }; gente.push(p);
    pump(2); inst.identificar(s.entity, "", token); pump(3);
    return p;
  };
  const fuera = (p: (typeof gente)[number]) => !inst.conns.some((c) => c.entity === p.s.entity);
  const avisos = (p: (typeof gente)[number]) => p.chat.lineas.filter((l) => l.tipo === "aviso").map((l) => l.texto);
  const decir = (p: (typeof gente)[number], texto: string) => { assert.deepEqual(p.chat.decir(texto), { ok: true }, texto); pump(TICK_HZ + 2); };
  return { roles, llegar, fuera, avisos, decir, cerradas };
}

test("privado: MOTOR_PRIVADO reads «si», «sí» and «no»; needs the passes; any other value stops the start", () => {
  assert.deepEqual(leerPrivado(undefined, false), { ok: true, privado: false });
  assert.deepEqual(leerPrivado("  ", false), { ok: true, privado: false }, "the fleet's empty template = not set");
  assert.deepEqual(leerPrivado("no", true), { ok: true, privado: false });
  assert.deepEqual(leerPrivado("si", true), { ok: true, privado: true });
  assert.deepEqual(leerPrivado(" SÍ ", true), { ok: true, privado: true });
  const sinPase = leerPrivado("si", false);
  assert.equal(sinPase.ok, false);
  assert.match(!sinPase.ok ? sinPase.error : "", /MOTOR_PASE_CLAVE/);
  const raro = leerPrivado("yes", true);
  assert.equal(raro.ok, false, "a typo never leaves a private world open");
  assert.match(!raro.ok ? raro.error : "", /«si» o «no»/);
});

test("privado: a visitor without a pass is told why and taken out; a pass with enter-worlds comes in", () => {
  const W = mundo(true);
  const visitante = W.llegar();
  assert.equal(W.fuera(visitante), true, "the visitor is out");
  assert.equal(W.avisos(visitante).at(-1), TEXTO_PRIVADO);
  const malo = W.llegar(pase({ sub: sub("e"), exp: T0 / 1000 - 1, iat: T0 / 1000 - 601 }));
  assert.equal(W.fuera(malo), true, "a refused pass is a visitor: out too");
  const sinPermiso = W.llegar(pase({ sub: sub("c"), perm: [] }));
  assert.equal(W.fuera(sinPermiso), true, "a pass without enter-worlds is not of the community");
  const dentro = W.llegar(pase({ sub: sub("b") }));
  assert.equal(W.fuera(dentro), false, "its community comes in");
  assert.equal(W.cerradas.length, 3);
  assert.equal(W.roles.privado, true);
  assert.equal(W.roles.soloMiembros, true, "a private world is members-only to everything that asks");
});

test("privado: nobody inside can open it from the chat, not even an owner; without MOTOR_PRIVADO the world is as before", () => {
  const W = mundo(true);
  const dueno = W.llegar(pase({ sub: sub("d"), height: Number.MAX_VALUE, perm: [] }));
  W.decir(dueno, "/solo-miembros no");
  assert.equal(W.avisos(dueno).at(-1), TEXTO_PRIVADO_FIJO);
  assert.equal(W.fuera(W.llegar()), true, "still private");
  const abierto = mundo(false);
  const visitante = abierto.llegar();
  assert.equal(abierto.fuera(visitante), false, "a public world lets a visitor in");
  assert.equal(abierto.roles.privado, false);
});

test("privado: the server refuses to start private without passes, or with a wrong MOTOR_PRIVADO", async () => {
  await assert.rejects(startServer({ port: 0, host: "127.0.0.1", pase: null, privado: true }), /MOTOR_PASE_CLAVE/);
  const antes = process.env.MOTOR_PRIVADO;
  process.env.MOTOR_PRIVADO = "quizá";
  try { await assert.rejects(startServer({ port: 0, host: "127.0.0.1", pase: { ...PASE_HOY, clave: CLAVE, mundo: MUNDO } }), /MOTOR_PRIVADO/); }
  finally { if (antes === undefined) delete process.env.MOTOR_PRIVADO; else process.env.MOTOR_PRIVADO = antes; }
});
