// e2e leg (CAR1, signs readable from both sides): a picture hung in the world (a «sign» of the QA world is a PNG on a
// plane) must read the same way round from the front and from behind. Starts its OWN server and page (ports
// E2E_SERVER_PORT / E2E_VITE_PORT, default 8933 / 5333) on a throwaway world, uploads a 512 × 256 PNG whose LEFT half is
// red and RIGHT half is blue (a stand-in for text: it has a left and a right), hangs it 2.5 m ahead of the person and
// takes two pictures with the real camera: the sign facing it (ry 0) and then turned half a turn (ry 180: the camera sees its back).
// A mirrored back would show blue on the left. Checks the centre of the red pixels and of the blue pixels in each picture:
// red must sit left of blue in BOTH. Env: SHOTS=<folder> saves the pictures. Prints JSON; exit 0 only when all is right.
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { deflateSync } from "node:zlib";
import { resolveChrome, useSharedBrowsers } from "../e2e-chrome.mjs";
import { crearNota, sleep } from "./_arnes.mjs";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const CHROME = resolveChrome();
const SHOTS = process.env.SHOTS ?? "";
const SP = Number(process.env.E2E_SERVER_PORT ?? 8933), VP = Number(process.env.E2E_VITE_PORT ?? 5333);
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);

// ---- a PNG with a red left half and a blue right half (zlib + CRC32: no dependency) ----
const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b) => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function png(w, h, izq, der) {
  const fila = Buffer.alloc(1 + w * 3);
  for (let x = 0; x < w; x++) { const [r, g, b] = x < w / 2 ? izq : der; fila[1 + 3 * x] = r; fila[2 + 3 * x] = g; fila[3 + 3 * x] = b; }
  const trozo = (tipo, datos) => { const t = Buffer.from(tipo, "ascii"), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(datos.length); c.writeUInt32BE(crc32(Buffer.concat([t, datos]))); return Buffer.concat([l, t, datos, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), trozo("IHDR", ihdr), trozo("IDAT", deflateSync(Buffer.concat(Array.from({ length: h }, () => fila)))), trozo("IEND", Buffer.alloc(0))]);
}
const sha = async (b) => Buffer.from(await crypto.subtle.digest("SHA-256", b)).toString("hex");

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-cartel-dorso-"));
const entorno = join(tmp, "entorno"), datos = join(tmp, "datos");
mkdirSync(entorno); mkdirSync(datos);
writeFileSync(join(entorno, "entorno.json"), JSON.stringify({ schema: "numinia-engine/entorno@1", aparicion: { x: 0, z: 0, radio: 1 } }, null, 2));

const procs = [];
const arrancar = (cmd, args, env, nombre) => { const p = spawn(cmd, args, { cwd: REPO, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] }); let t = ""; p.stdout.on("data", (d) => { t += d; }); p.stderr.on("data", (d) => { t += d; }); p.on("exit", (c) => { if (c) console.error(`[${nombre}] exit ${c}\n${t.slice(-600)}`); }); procs.push(p); };
const parar = () => { for (const p of procs) { try { p.kill("SIGTERM"); } catch { /* gone */ } } };
process.on("exit", parar);
arrancar("node", ["packages/server/src/main.ts"], { PORT: String(SP), MOTOR_CONSTRUIR: "todos", MUNDO_DIR: entorno, DATOS_DIR: datos, SESIONES_DIR: join(tmp, "sesiones"), AVENTURA_DIR: "" }, "server");
arrancar("npx", ["vite", "--config", "apps/plaza/vite.config.mjs"], { PLAZA_PORT: String(VP) }, "vite");
for (let i = 0; i < 80; i++) { try { const r = await fetch(`http://127.0.0.1:${VP}/`); const s = await fetch(`http://127.0.0.1:${SP}/health`).catch(() => null); if (r.ok && s?.ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 500)); }
const BASE = `http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`, SERVER_HTTP = `http://127.0.0.1:${SP}`;

const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [], t0 = Date.now(), out = { pasos: [], errors };
const nota = crearNota(out, t0);
let ok = false;
try {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 640 } });
  const a = await ctx.newPage();
  a.on("pageerror", (e) => errors.push(String(e)));
  await a.goto(BASE);
  await a.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && (() => { const c = document.getElementById("carga"); return !c || c.hidden; })(), null, { timeout: 60000 });
  await a.waitForFunction(() => globalThis.__numinia.constructor.estado.puede && !!localStorage.getItem("numinia.invitado"), null, { timeout: 10000 });

  // 1) the sign goes up and hangs 2.5 m ahead of the person, 2 m wide, its face towards the person
  const sena = png(512, 256, [210, 30, 30], [30, 60, 210]), hc = await sha(sena);
  const billete = await a.evaluate(() => localStorage.getItem("numinia.invitado"));
  const put = await fetch(`${SERVER_HTTP}/a/${hc}.png`, { method: "PUT", headers: { authorization: `Bearer ${billete}`, "content-type": "image/png" }, body: sena });
  if (!put.ok) throw new Error(`upload refused: ${put.status}`);
  const yo = await a.evaluate(() => globalThis.__numinia.session.selfPosition(0));
  const sitio = { x: Math.round(yo.x * 100) / 100, y: 1.6, z: Math.round((yo.z - 2.5) * 100) / 100 };
  await a.evaluate(({ hc, sitio }) => globalThis.__numinia.constructor.colocarFichero(hc, "png", "Cartel de prueba", sitio), { hc, sitio });
  await a.waitForFunction((hc) => [...globalThis.__numinia.session.features.stateOf("objetos").values()].some((v) => v.modelo === hc), hc, { timeout: 5000 });
  const id = await a.evaluate((hc) => [...globalThis.__numinia.session.features.stateOf("objetos")].find(([, v]) => v.modelo === hc)[0], hc);
  await a.evaluate((id) => globalThis.__numinia.constructor.transformar(id, { sx: 2, sy: 2, sz: 2, ry: 0 }), id);
  nota("1 cartel colgado", { id, sitio });

  // 2) look at it: photograph the page and say where the red and the blue are (an in-page canvas, no dependency)
  // The camera stays behind the person (it follows the person's heading); the SIGN turns: ry 0 faces the camera, ry 180 shows it its back.
  const mirar = async (nombre, ry) => {
    await a.evaluate(({ id, ry }) => globalThis.__numinia.constructor.transformar(id, { ry }), { id, ry });
    await a.waitForFunction(({ id, ry }) => Math.abs(Math.cos(((globalThis.__numinia.session.features.stateOf("objetos").get(id)?.ry ?? 0) - ry) * Math.PI / 180) - 1) < 1e-3 /* 180 may come back as -180 */, { id, ry }, { timeout: 5000 });
    await sleep(2000); // the picture loads, the frame draws
    const buf = await a.screenshot(); if (SHOTS) writeFileSync(`${SHOTS}/cartel-dorso-${nombre}.png`, buf);
    return a.evaluate(async (b64) => {
      const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
      const c = new OffscreenCanvas(img.width, img.height), g = c.getContext("2d"); g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, img.width, img.height).data;
      let rn = 0, rx = 0, bn = 0, bx = 0;
      for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) {
        const i = 4 * (y * img.width + x), r = d[i], gg = d[i + 1], b = d[i + 2];
        if (r > 170 && gg < 90 && b < 90) { rn++; rx += x; } else if (b > 170 && r < 90 && gg < 120) { bn++; bx += x; }
      }
      return { rojo: rn, azul: bn, xRojo: rn ? Math.round(rx / rn) : null, xAzul: bn ? Math.round(bx / bn) : null };
    }, buf.toString("base64"));
  };
  const delante = await mirar("delante", 0);
  nota("2 desde delante", delante);
  const detras = await mirar("detras", 180);
  nota("3 desde detrás", detras);
  const lee = (v) => v.rojo > 400 && v.azul > 400 && v.xRojo < v.xAzul;
  if (!lee(delante)) throw new Error(`front: red must be left of blue and both seen ${JSON.stringify(delante)}`);
  if (!lee(detras)) throw new Error(`back: red must be left of blue and both seen (a mirrored back shows blue on the left) ${JSON.stringify(detras)}`);
  await a.evaluate((id) => globalThis.__numinia.session.features.send("objetos", "borrar", { id }), id).catch(() => {});
  if (errors.length) throw new Error(`page errors: ${errors.join(" | ")}`);
  ok = true;
} catch (e) { out.error = String(e?.message ?? e); }
await browser.close().catch(() => {});
parar();
console.log(JSON.stringify(out, null, 1));
process.exit(ok ? 0 : 1);
