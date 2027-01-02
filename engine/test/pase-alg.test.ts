// PASE-ALG: the world pass takes ES384 besides Ed25519, a list of accepted algorithms and a configurable issuer.
// Keys are generated here; ES384 passes are signed with Web Crypto, as the platform's signPass does (raw r||s).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign, webcrypto } from "node:crypto";
import { ALGORITMOS, configPase, leerClave, verificarPase } from "../packages/server/src/pase.ts";
import type { ConfigPase } from "../packages/server/src/pase.ts";
import { PASE_MAX } from "../packages/net/src/index.ts";
import { enIngles } from "../packages/server/src/idioma-salida.ts";

const b64 = (b: Uint8Array | ArrayBuffer | string): string => Buffer.from(b as Uint8Array).toString("base64url");
const kidDe = (raw: Buffer): string => createHash("sha256").update(raw).digest("hex").slice(0, 8);
const AHORA = 1_790_000_000;

const ed = generateKeyPairSync("ed25519");
const RAW_ED = Buffer.from(ed.publicKey.export({ format: "jwk" }).x as string, "base64url");
const EC = { name: "ECDSA", namedCurve: "P-384" }, FIRMA = { name: "ECDSA", hash: "SHA-384" };
const ec = await webcrypto.subtle.generateKey(EC, true, ["sign", "verify"]);
const PUNTO = Buffer.from(await webcrypto.subtle.exportKey("raw", ec.publicKey));
const DOC = (o: Record<string, unknown> = {}) => JSON.stringify({ alg: "ES384", kid: kidDe(PUNTO), publicKey: b64(PUNTO), ...o });

const carga = (o: Record<string, unknown> = {}) => ({
  v: 1, iss: "numinia.com", aud: "agora-plaza", sub: `p_${"ab".repeat(16)}`, org: "org-1", perm: ["enter-worlds"], height: 3,
  roles: [{ name: "Guardia", color: "#aabbcc" }], name: "Lía", iat: AHORA - 5, exp: AHORA + 595, ...o,
});
const firmado = (alg: string, kid: string, c: object): string => `${b64(JSON.stringify({ alg, typ: "numinia-world-pass", kid }))}.${b64(JSON.stringify(c))}`;
const paseEd = (c: object = carga(), alg = "EdDSA", kid = kidDe(RAW_ED)): string => { const f = firmado(alg, kid, c); return `${f}.${b64(sign(null, Buffer.from(f), ed.privateKey))}`; };
async function paseEc(c: object = carga(), alg = "ES384", kid = kidDe(PUNTO)): Promise<string> {
  const f = firmado(alg, kid, c);
  return `${f}.${b64(await webcrypto.subtle.sign(FIRMA, ec.privateKey, Buffer.from(f)))}`;
}

function config(env: Record<string, string> = {}, clave = DOC()): ConfigPase {
  const r = configPase({ MOTOR_PASE_CLAVE: clave, MOTOR_PASE_MUNDO: "agora-plaza", ...env });
  assert.ok(r.ok && r.pase, r.ok ? "" : r.error);
  return r.pase;
}
const motivo = (token: string, cfg: ConfigPase): string => { const v = verificarPase(token, cfg, AHORA); return v.ok ? "ok" : v.motivo; };
const texto = (token: string, cfg: ConfigPase): string => { const v = verificarPase(token, cfg, AHORA); return v.ok ? "" : v.texto; };

test("1: an Ed25519 pass with today's configuration is accepted", () => {
  const cfg = config({}, b64(RAW_ED));
  assert.deepEqual([cfg.algoritmos, cfg.emisor, cfg.clave.alg], [ALGORITMOS, "numinia.com", "Ed25519"]);
  assert.equal(motivo(paseEd(), cfg), "ok");
  assert.equal(motivo(paseEd(), config({ MOTOR_PASE_ALGORITMOS: "", MOTOR_PASE_EMISOR: "  " }, b64(RAW_ED))), "ok", "empty variables = not set");
});

test("2: a valid ES384 pass is accepted; the key document and its point are checked", async () => {
  assert.equal(PUNTO.length, 97);
  assert.equal(motivo(await paseEc(), config()), "ok");
  assert.equal(motivo(await paseEc(carga(), "ES384", "00000000"), config()), "clave");
  assert.equal(motivo(`${(await paseEc()).split(".").slice(0, 2).join(".")}.${b64(Buffer.alloc(96, 1))}`, config()), "firma");
  const fuera = Buffer.from(PUNTO); fuera[96] = fuera[96]! ^ 1;
  const comprimido = Buffer.from(PUNTO); comprimido[0] = 2;
  for (const [nombre, mala] of Object.entries({
    "off the curve": DOC({ publicKey: b64(fuera), kid: kidDe(fuera) }), "wrong prefix": DOC({ publicKey: b64(comprimido), kid: kidDe(comprimido) }),
    short: DOC({ publicKey: b64(PUNTO.subarray(0, 96)) }), "32 bytes": DOC({ publicKey: b64(RAW_ED), kid: kidDe(RAW_ED) }),
    "97 bytes as Ed25519": DOC({ alg: "Ed25519" }), "bare point": b64(PUNTO), "wrong kid": DOC({ kid: "deadbeef" }), "other alg": DOC({ alg: "RS256" }),
  })) {
    const r = leerClave(mala);
    assert.ok(!r.ok && r.issues[0]!.path === "MOTOR_PASE_CLAVE" && /copi|documento/.test(r.issues[0]!.message), nombre);
  }
});

test("3: ES384 with the list reduced to Ed25519 is refused with its own words; a bad list stops the start", async () => {
  const solo = configPase({ MOTOR_PASE_CLAVE: DOC(), MOTOR_PASE_MUNDO: "agora-plaza", MOTOR_PASE_ALGORITMOS: "Ed25519" });
  assert.ok(!solo.ok && /MOTOR_PASE_ALGORITMOS no admite ES384/.test(solo.error), "a list without the key's own algorithm stops the start: no pass could ever enter");
  const cfg = { ...config(), algoritmos: ["Ed25519"] as const }; // and the verifier refuses by itself
  assert.equal(motivo(await paseEc(), cfg), "algoritmo");
  assert.match(texto(await paseEc(), cfg), /no admite.*MOTOR_PASE_ALGORITMOS/);
  assert.match(enIngles(texto(await paseEc(), cfg)), /^Your numinia\.com pass uses a signature type this world does not accept\. Enter the world/);
  assert.deepEqual(config({ MOTOR_PASE_ALGORITMOS: " ES384 , Ed25519, " }).algoritmos, ALGORITMOS);
  for (const mala of [",", " , ,", "EdDSA", "Ed25519,RS256", "none", "es384"]) {
    const r = configPase({ MOTOR_PASE_CLAVE: DOC(), MOTOR_PASE_MUNDO: "agora-plaza", MOTOR_PASE_ALGORITMOS: mala });
    assert.ok(!r.ok && /^MOTOR_PASE_ALGORITMOS: .*Ed25519,ES384/.test(r.error), mala);
  }
});

test("4: a header of one algorithm with a key of the other is refused before the signature is looked at", async () => {
  const ecCfg = config(), edCfg = config({}, b64(RAW_ED));
  const roto = (t: string): string => `${t.split(".").slice(0, 2).join(".")}.AAAA`;
  for (const [token, cfg] of [[paseEd(carga(), "EdDSA", ecCfg.clave.kid), ecCfg], [await paseEc(carga(), "ES384", edCfg.clave.kid), edCfg]] as const) {
    assert.equal(motivo(token, cfg), "algoritmo-clave");
    assert.equal(motivo(roto(token), cfg), "algoritmo-clave", "not «firma»: the signature was never checked");
    assert.match(enIngles(texto(token, cfg)), /signature type other than that of this world's key/);
  }
  for (const alg of ["none", "HS256", "ES256", "Ed25519", "constructor"]) assert.equal(motivo(await paseEc(carga(), alg), ecCfg), "cabecera", alg);
});

test("5: another issuer is refused; the expected one is compared exactly; a broken one stops the start", async () => {
  const cfg = config({ MOTOR_PASE_EMISOR: "city.example" });
  assert.equal(motivo(await paseEc(carga({ iss: "city.example" })), cfg), "ok");
  for (const iss of ["numinia.com", "City.example", "city.example ", "city.example.evil"]) assert.equal(motivo(await paseEc(carga({ iss })), cfg), "contenido", iss);
  assert.equal(motivo(await paseEc(carga({ iss: "city.example" })), config()), "contenido");
  assert.match(texto(await paseEc(), cfg), /no lo ha emitido city\.example.*MOTOR_PASE_EMISOR/);
  assert.match(enIngles(texto(await paseEc(), cfg)), /^Your pass was not issued by city\.example/);
  for (const mala of ["city example", "a\tb", "a\u200bb", "x".repeat(129)]) {
    const r = configPase({ MOTOR_PASE_CLAVE: DOC(), MOTOR_PASE_MUNDO: "agora-plaza", MOTOR_PASE_EMISOR: mala });
    assert.ok(!r.ok && /MOTOR_PASE_EMISOR/.test(r.error), JSON.stringify(mala));
  }
});

test("6: an ES384 signature in DER is refused; only raw r||s of 96 bytes", async () => {
  const par = generateKeyPairSync("ec", { namedCurve: "P-384" }), jwk = par.publicKey.export({ format: "jwk" });
  const punto = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x!, "base64url"), Buffer.from(jwk.y!, "base64url")]);
  const cfg = config({}, DOC({ publicKey: b64(punto), kid: kidDe(punto) }));
  const f = firmado("ES384", cfg.clave.kid, carga());
  const crudo = sign("sha384", Buffer.from(f), { key: par.privateKey, dsaEncoding: "ieee-p1363" });
  const der = sign("sha384", Buffer.from(f), { key: par.privateKey, dsaEncoding: "der" });
  assert.equal(crudo.length, 96);
  assert.equal(motivo(`${f}.${b64(crudo)}`, cfg), "ok");
  assert.equal(motivo(`${f}.${b64(der)}`, cfg), "firma");
});

test("7: what the person reads names the configured issuer, never a fixed platform, in Spanish and English", async () => {
  const cfg = config({ MOTOR_PASE_EMISOR: "city.example", MOTOR_PASE_ORG: "org-1" });
  const bueno = carga({ iss: "city.example" });
  const malos = ["x", await paseEc(bueno, "none"), await paseEc(bueno, "ES384", "00000000"), paseEd(bueno), `${firmado("ES384", cfg.clave.kid, bueno)}.AAAA`,
    await paseEc({ ...bueno, extra: 1 }), await paseEc({ ...bueno, exp: AHORA - 1 }), await paseEc({ ...bueno, iat: AHORA + 100 }),
    await paseEc({ ...bueno, aud: "otro" }), await paseEc({ ...bueno, org: "org-2" }), await paseEc({ ...bueno, ia: {} }), await paseEc()];
  for (const t of malos) {
    const es = texto(t, cfg), en = enIngles(es);
    assert.ok(es.includes("city.example") && !es.includes("numinia"), es);
    assert.ok(en !== es && en.includes("city.example") && !en.includes("numinia") && !en.includes("Entra al mundo"), en);
  }
});

test("size: a full ES384 pass of a person and of an AI fits on the wire", async () => {
  const roles = Array.from({ length: 5 }, (_, i) => ({ name: `Guardia de la torre ${i}`, color: "#aabbcc" }));
  const perm = ["enter-worlds", "build-in-worlds", "mute-members", "remove-members", "ban-members", "manage-roles", "manage-organization", "download-world"];
  const persona = await paseEc(carga({ org: "o".repeat(36), perm, roles, name: "Nombre de una persona larga", acepto: { casa: "terms@1.0.1+privacy@2.1.0" } }));
  const ia = await paseEc(carga({ org: "o".repeat(36), sub: `a_${"c".repeat(32)}`, kind: "agent", state: "activa", name: "Ada", roles: roles.slice(0, 2),
    ia: { cuerpo: { tipo: "casa", modelo: 3 }, burbuja: { forma: "cupula", radio: 4, visible: "al-acercarte" }, llamada: { nombre: true, barra: true, frase: "oye Ada", boton: true, solo_dentro: false },
      responde: { comunidad: "Comunidad de la plaza", nombre: "Persona responsable", cartera: `0x${"a".repeat(40)}` }, quedarse_h: 24 } }));
  for (const t of [persona, ia]) { assert.ok(t.length <= PASE_MAX, `${t.length}`); assert.equal(motivo(t, config()), "ok"); }
});
