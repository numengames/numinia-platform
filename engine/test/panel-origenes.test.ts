// PANEL-ORIGEN: an installation with its own domain manages its worlds from the browser (MOTOR_PANEL_ORIGENES, panel-origenes.ts).
// Real server on a free port with a pass key, real fetch, on the four management doors.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { startServer } from "../packages/server/src/server.ts";
import type { ServerOptions } from "../packages/server/src/server.ts";
import { leerOrigenesPanel } from "../packages/server/src/panel-origenes.ts";
import { leerClave } from "../packages/server/src/pase.ts";
import { PASE_HOY } from "./pase-hoy.ts";
import { b64 } from "./util/base.ts";
import { codigo } from "./util/fuente.ts";

const par = generateKeyPairSync("ed25519");
const RAW = par.publicKey.export({ format: "jwk" }).x as string;
const KID = createHash("sha256").update(Buffer.from(RAW, "base64url")).digest("hex").slice(0, 8);
const CLAVE = (() => { const r = leerClave(RAW); assert.ok(r.ok); return r.value; })();
function pase(perm: string[]): string {
  const s = Math.floor(Date.now() / 1000);
  const carga = { v: 1, iss: "numinia.com", aud: "agora-plaza", sub: `p_${"a".repeat(32)}`, org: "org-1", perm, height: 0, roles: [], iat: s - 5, exp: s + 595 };
  const firmado = `${b64(JSON.stringify({ alg: "EdDSA", typ: "numinia-world-pass", kid: KID }))}.${b64(JSON.stringify(carga))}`;
  return `${firmado}.${b64(sign(null, Buffer.from(firmado), par.privateKey))}`;
}
const GESTOR = pase(["enter-worlds", "manage-organization"]), SIN_PERMISO = pase(["enter-worlds"]);

const PUERTAS = [["/agentes", "GET"], ["/habitantes", "GET"], ["/funciones", "GET"], ["/apps/x/main.ts", "GET"]] as const;
const PANEL = "https://panel.ejemplo.org", OTRO = "https://viejo.ejemplo.org:8443";

async function mundo(o: Partial<ServerOptions> = {}) {
  const srv = await startServer({ port: 0, host: "127.0.0.1", statsMs: 60000, log: () => {}, secret: "una-clave-de-prueba-larga", version: "prueba",
    datos: null, subidas: null, aventura: null, pase: { ...PASE_HOY, clave: CLAVE, mundo: "agora-plaza" }, ...o });
  const pedir = async (ruta: string, method: string, origen: string, token?: string) => {
    const r = await fetch(`http://127.0.0.1:${srv.port}${ruta}`, { method, headers: { origin: origen, ...(token ? { authorization: `Bearer ${token}` } : {}) } });
    await r.text();
    return { status: r.status, acao: r.headers.get("access-control-allow-origin"), vary: r.headers.get("vary") };
  };
  return { srv, pedir };
}

/** Every door answers `origen` on the preflight and on the answer (`espera` = the header both must carry). */
async function cabeceras(w: Awaited<ReturnType<typeof mundo>>, origen: string, espera: string | null) {
  for (const [ruta, metodo] of PUERTAS) {
    const previa = await w.pedir(ruta, "OPTIONS", origen), normal = await w.pedir(ruta, metodo, origen, GESTOR), sin = await w.pedir(ruta, metodo, origen);
    assert.equal(previa.status, 204);
    for (const [que, r] of [["OPTIONS", previa], [metodo, normal], ["401", sin]] as const) {
      assert.equal(r.acao, espera, `${origen} · ${que} ${ruta} (${r.status})`);
      assert.equal(r.vary, "Origin", `${que} ${ruta}`);
    }
  }
}

test("1 · unset or empty = numinia.com only, on the four doors", async () => {
  const antes = process.env.MOTOR_PANEL_ORIGENES;
  try {
    for (const v of [undefined, ""]) {
      if (v === undefined) delete process.env.MOTOR_PANEL_ORIGENES; else process.env.MOTOR_PANEL_ORIGENES = v;
      const w = await mundo();
      try { await cabeceras(w, "https://numinia.com", "https://numinia.com"); await cabeceras(w, PANEL, null); } finally { await w.srv.close(); }
    }
  } finally { if (antes === undefined) delete process.env.MOTOR_PANEL_ORIGENES; else process.env.MOTOR_PANEL_ORIGENES = antes; }
});

test("2 and 3 · a configured list (from the environment) answers each caller with its own origin only, and nobody else; it replaces the default", async () => {
  const antes = process.env.MOTOR_PANEL_ORIGENES;
  process.env.MOTOR_PANEL_ORIGENES = ` ${PANEL}, ${OTRO} `;
  try {
    const w = await mundo();
    try {
      for (const o of [PANEL, OTRO]) await cabeceras(w, o, o);
      for (const o of ["https://numinia.com", "https://evil.example", "http://panel.ejemplo.org", "https://sub.panel.ejemplo.org", "https://panel.ejemplo.org.evil.example",
        "https://evilpanel.ejemplo.org", "https://viejo.ejemplo.org", "https://panel.ejemplo.org/", "null", `${PANEL}, ${OTRO}`]) await cabeceras(w, o, null);
    } finally { await w.srv.close(); }
  } finally { if (antes === undefined) delete process.env.MOTOR_PANEL_ORIGENES; else process.env.MOTOR_PANEL_ORIGENES = antes; }
});

test("4 · anything but an exact browser origin stops the start, saying what to write", async () => {
  const malos = ["*", "null", "https://*.ejemplo.org", `${PANEL},*`, ",", " , ", "panel.ejemplo.org", "ftp://panel.ejemplo.org", `${PANEL}/`, `${PANEL}/panel`,
    `${PANEL}?a=1`, `${PANEL}#a`, "https://Panel.ejemplo.org", `${PANEL}:443`, "https://ana:secreta@panel.ejemplo.org", "http://panel.ejemplo.org", // secretlint-disable-line -- invented credential, example domain
    "http://localhost.evil.example", "http://127.0.0.2", `blob:${PANEL}/x`, `${PANEL} ${OTRO}`];
  for (const v of malos) {
    const r = leerOrigenesPanel(v);
    assert.ok(!r.ok, `«${v}» was accepted`);
    assert.match(r.error, /MOTOR_PANEL_ORIGENES/, v);
    assert.ok(!r.error.includes("secreta"), "no password in the log");
  }
  const barra = leerOrigenesPanel(`${PANEL}/`);
  assert.ok(!barra.ok && barra.error.endsWith(`escribe ${PANEL}`));
  for (const v of ["http://localhost", "http://localhost:5173", "http://127.0.0.1:8790", OTRO]) assert.deepEqual(leerOrigenesPanel(v), { ok: true, origenes: [v] });
  // the server itself does not start, also with no pass key at all
  await assert.rejects(mundo({ panelOrigenes: "*", pase: null }), /MOTOR_PANEL_ORIGENES/);
});

test("5 · an admitted origin gives no permission: 401 without a pass, 403 without the permission", async () => {
  const w = await mundo({ panelOrigenes: PANEL });
  try {
    for (const [ruta, metodo] of PUERTAS) {
      for (const [token, code] of [[undefined, 401], [SIN_PERMISO, 403]] as const) {
        const r = await w.pedir(ruta, metodo, PANEL, token);
        assert.equal(r.status, code, `${ruta}`);
        assert.equal(r.acao, PANEL, "the panel can read why");
      }
    }
  } finally { await w.srv.close(); }
});

test("no door writes the origin by hand: only panel-origenes.ts sets a CORS origin other than `*`, or names the panel's", () => {
  const dir = new URL("../packages/server/src/", import.meta.url);
  for (const f of readdirSync(dir).filter((n) => n.endsWith(".ts") && n !== "panel-origenes.ts")) {
    const crudo = readFileSync(new URL(f, dir), "utf8");
    const escrito = /["']https:\/\/numinia\.com\/?["']/, cors = /["'`]access-control-allow-origin["'`](?!\s*:\s*"\*")/i;
    const texto = escrito.test(crudo) || cors.test(crudo) ? codigo(`packages/server/src/${f}`) : crudo;
    assert.doesNotMatch(texto, escrito, `${f}: the panel's origin lives in panel-origenes.ts`);
    assert.doesNotMatch(texto, cors, `${f}: use permitirPanel (panel-origenes.ts)`);
  }
});
