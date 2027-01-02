// e2e leg GES2 (the hand-made gestures, in a real tab): the clap and the floor sit.
// One person. The camera goes round to the front of the avatar (view.cam.mirarHacia), then:
//  1. «Aplaudir» (the wheel's door, gestos.hacer): the avatar plays the clip `aplaudir` — the real loader reading the meshopt-packed file, retargeted on the
//     real avatar — the move reads `aplaudir` while it plays and ends by itself; the two hands are read from the skeleton at every drawn frame and must
//     come together (within a quarter of the body's scale, the hips' height over the feet), after having parted (by two fifths of it), three to five times;
//  2. «Sentarse» is the floor sit: the lead-in `sentarse-suelo`, then the loop `sentado-suelo`, held while nobody moves; «parar» stands up.
// (The seat of a world keeps its own chair clips: test/asiento.test.ts holds that, no page needed.)
// SHOTS=<folder> saves pictures: the clap (a burst of six while it lasts), the floor sit from the front and from the side.
// Usage: BASE=http://127.0.0.1:5174/?webgl2&server=ws://127.0.0.1:8792 [SHOTS=<folder>] node tools/e2e-piernas/gestos-a-mano.mjs
import { createRequire } from "node:module";
import { resolveChrome } from "../e2e-chrome.mjs";
import { existsSync, readFileSync } from "node:fs";

const PW = process.env.PW_CORE ?? new URL("../../node_modules/playwright-core", import.meta.url).pathname;
const CHROME = resolveChrome();
const BASE = process.env.BASE ?? "http://127.0.0.1:5173/?webgl2";
const SHOTS = process.env.SHOTS ?? "";
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
const { chromium } = createRequire(import.meta.url)(PW);
const VERSION = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")).version;
const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [];
const checks = {};
const T0 = Date.now();
const ok = (k, v, data = {}) => { checks[k] = { ok: !!v, ...data }; console.error(`[t+${Math.round((Date.now() - T0) / 100) / 10}s] ${k} ${v ? "ok" : "FAIL"} ${JSON.stringify(data)}`); };

try {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 640 } });
  await ctx.addInitScript((v) => { try { localStorage.setItem("numinia.novedades.version", v); } catch { /* */ } }, VERSION);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.goto(BASE);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 60000 });
  /** my avatar, as the page draws it (id «yo»): the move it plays and the clip on it */
  const yo = () => p.evaluate(() => { const a = globalThis.__numinia.view.avatares().lista.find((x) => x.id === "yo"); return a ? { movimiento: a.movimiento, clip: a.clip, estado: a.estado, modelo: a.modelo } : null; });
  const hasta = (fn, arg, ms = 20000) => p.waitForFunction(fn, arg, { timeout: ms, polling: 40 }).then(() => true).catch(() => false);
  const vestido = await hasta(() => { const a = globalThis.__numinia.view.avatares().lista.find((x) => x.id === "yo"); return !!a && a.modelo !== ""; }, null, 40000);
  ok("my avatar wears a VRM", vestido, { yo: await yo() });
  await p.evaluate(() => { const v = globalThis.__numinia.view; v.orientar("self", v.cam.yaw()); v.cam.acercar(4); }); // the body turns to face the camera (a heading held while it stands still) and the camera comes in
  await p.waitForTimeout(1800);

  // 1. the clap. The hands are read from the skeleton at every frame the page draws, so no picture has to catch them: they must come together (several times) and part again
  const S = await p.evaluate(() => {
    const v = globalThis.__numinia.view; let izq = null, der = null, cad = null, pi = null, pd = null;
    v.scene.traverse((o) => { if (!izq && /LeftHand$/.test(o.name)) izq = o; else if (!der && /RightHand$/.test(o.name)) der = o; else if (!cad && /Hips$/.test(o.name)) cad = o; else if (!pi && /LeftFoot$/.test(o.name)) pi = o; else if (!pd && /RightFoot$/.test(o.name)) pd = o; });
    if (!izq || !der || !cad || !pi || !pd) return 0;
    const punto = () => ({ x: 0, y: 0, z: 0, setFromMatrixPosition(m) { const e = m.elements; this.x = e[12]; this.y = e[13]; this.z = e[14]; return this; } });
    const a = punto(), b = punto(), c = punto(), d = punto(), e = punto(), s = globalThis.__aplauso = { serie: [], vivo: true };
    cad.getWorldPosition(c); pi.getWorldPosition(d); pd.getWorldPosition(e);
    const paso = () => { if (!s.vivo) return; izq.getWorldPosition(a); der.getWorldPosition(b); cad.getWorldPosition(c); s.serie.push([Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), (a.y + b.y) / 2 - c.y]); requestAnimationFrame(paso); };
    requestAnimationFrame(paso);
    return c.y - Math.min(d.y, e.y); // the hips' height over the feet while standing: the scale of this body (m), whatever the ground's height
  });
  const r1 = await p.evaluate(() => globalThis.__numinia.gestos.hacer("aplaudir"));
  const t1 = Date.now();
  const suena = await hasta(() => { const a = globalThis.__numinia.view.avatares().lista.find((x) => x.id === "yo"); return !!a && a.movimiento === "aplaudir" && a.clip === "aplaudir"; });
  ok("«Aplaudir» plays the clip `aplaudir` on my avatar", r1.ok && suena, { r1, antes: Date.now() - t1, yo: await yo() });
  if (SHOTS) for (let i = 1; i <= 6; i++) await p.screenshot({ path: `${SHOTS}/aplaudir-${i}.png` }); // as fast as the page allows: the clap lasts 1.6 s
  const fin = await hasta(() => !globalThis.__numinia.view.avatares().lista.some((x) => x.id === "yo" && x.movimiento), null, 6000);
  ok("the clap ends by itself and the avatar stands again", fin, { yo: await yo(), duro: Date.now() - t1 });
  const serie = await p.evaluate(() => { const s = globalThis.__aplauso; if (!s) return []; s.vivo = false; return s.serie; });
  const arriba = serie.filter(([, h]) => h > 0.2 * S).map(([g]) => g); // the frames with the hands raised (more than a fifth of the body's scale over the hips)
  // a clap = the hands within a quarter of the scale after having been parted by two fifths of it (a rest in front of the body is not one)
  let aplausos = 0, separadas = true;
  for (const g of arriba) { if (separadas && g <= 0.25 * S) { aplausos++; separadas = false; } else if (!separadas && g >= 0.4 * S) separadas = true; }
  const cm = (x) => Math.round(x * 1000) / 10;
  ok("the hands come together in front of the body four times, parting between (read from the skeleton)", S > 0 && arriba.length >= 20 && aplausos >= 3 && aplausos <= 5,
    { cuerpo_cm: cm(S), cuadros: serie.length, conLasManosArriba: arriba.length, aplausos, juntas_cm: cm(Math.min(...arriba)), entre_aplausos_cm: cm(Math.max(...arriba.slice(25, -25))) });
  await p.waitForTimeout(1200);

  // 2. the floor sit
  const r2 = await p.evaluate(() => globalThis.__numinia.gestos.hacer("sentarse"));
  const baja = await hasta(() => { const a = globalThis.__numinia.view.avatares().lista.find((x) => x.id === "yo"); return !!a && a.movimiento === "sentarse" && a.clip === "sentarse-suelo"; });
  ok("«Sentarse» starts with the way down to the floor (`sentarse-suelo`)", r2.ok && baja, { r2, yo: await yo() });
  const queda = await hasta(() => { const a = globalThis.__numinia.view.avatares().lista.find((x) => x.id === "yo"); return !!a && a.movimiento === "sentarse" && a.clip === "sentado-suelo"; }, null, 8000);
  ok("then it holds the floor sit (`sentado-suelo`)", queda, { yo: await yo() });
  await p.waitForTimeout(2200); // the body has settled on the floor
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/sentarse-suelo.png` });
  await p.evaluate(() => { const v = globalThis.__numinia.view; v.orientar("self", v.cam.yaw() + Math.PI / 2); }); // a quarter turn: the same pose from the side
  await p.waitForTimeout(1800);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/sentarse-suelo-lado.png` });
  const sigue = await yo();
  ok("nobody moved: it stays seated", sigue?.movimiento === "sentarse" && sigue?.clip === "sentado-suelo", { yo: sigue });
  await p.evaluate(() => { globalThis.__numinia.gestos.parar(); globalThis.__numinia.view.orientar("self", undefined); });
  const de_pie = await hasta(() => !globalThis.__numinia.view.avatares().lista.some((x) => x.id === "yo" && x.movimiento), null, 6000);
  ok("«parar» stands it up", de_pie, { yo: await yo() });

  ok("no page error", errors.length === 0, { errors: errors.slice(0, 3) });
} catch (e) {
  ok("the leg ran", false, { error: String(e).slice(0, 300) });
}
await browser.close();
const bad = Object.entries(checks).filter(([, v]) => !v.ok).map(([k]) => k);
console.log(JSON.stringify({ leg: "gestos-a-mano", ok: bad.length === 0, bad, checks }));
process.exit(bad.length ? 1 : 0);
