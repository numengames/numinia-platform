// e2e leg IMP1 (the dash, sim 10), chromium + firefox: T moves the avatar about 6 m at once along the ground (no hop: the feet height does not
// change), a trail is alive for a moment and then gone, the bar chip shades while it recharges and clears after ~2 s, a second press during
// the wait does nothing, and after the wait it works again. The page predicted it (corrections stay at 0-1).
// Usage (tools/auto.sh e2e runs it): BASE=http://127.0.0.1:5174/?webgl2&server=ws://127.0.0.1:8792 node tools/e2e-piernas/impulso.mjs
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { resolveChrome, useSharedBrowsers } from "../e2e-chrome.mjs";
import { anotar } from "../e2e-impulso-anota.mjs";

const PW = process.env.PW_CORE ?? new URL("../../node_modules/playwright-core", import.meta.url).pathname;
const CHROME = resolveChrome();
const BASE = process.env.BASE ?? "http://127.0.0.1:5173/?webgl2";
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium, firefox } = createRequire(import.meta.url)(PW);
const ENGINE = process.env.BROWSER ?? "chromium";
const browser = await (ENGINE === "firefox" ? firefox.launch({ firefoxUserPrefs: { "webgl.force-enabled": true } }) : chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] }));
const errors = [];
const checks = {};
const ok = (k, v, data) => { checks[k] = { ok: !!v, ...data }; };
const listo = () => globalThis.__numinia?.probe?.done && globalThis.__numinia.session.entity >= 0 && (() => { const c = document.getElementById("carga"); return !c || c.hidden; })();
const pos = (p) => p.evaluate(() => { const s = globalThis.__numinia.session.selfPosition(1); return { x: s.x, y: s.y, z: s.z }; });
const dist = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);
let page0 = null;
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage(); page0 = p;
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.goto(BASE);
  await p.waitForFunction(listo, null, { timeout: 60000 });
  await dormir(800);
  const corr0 = await p.evaluate(() => globalThis.__numinia.session.stats.corrections);
  // count the trails the page draws (the view's hook is read at call time, so wrapping it here sees every one)
  await p.evaluate(() => { const v = globalThis.__numinia.view; globalThis.__estelas = 0; const o = v.estela.bind(v); v.estela = (e) => { globalThis.__estelas++; return o(e); }; });
  // IMP2: the position the page DRAWS for itself each frame (the first argument of view.sync), with the time it was drawn
  await p.evaluate(() => { const v = globalThis.__numinia.view; globalThis.__dibujado = []; const o = v.sync.bind(v); v.sync = (yo, otros) => { if (yo) globalThis.__dibujado.push([performance.now(), yo.x, yo.z]); return o(yo, otros); }; });
  await p.evaluate(anotar);
  const movido = (desde, min, ms = 8000) => p.waitForFunction(([d, m]) => { const s = globalThis.__numinia.session.selfPosition(1); return Math.hypot(s.x - d.x, s.z - d.z) > m; }, [desde, min], { timeout: ms });
  const a = await pos(p);
  await p.evaluate(() => { globalThis.__dibujado.length = 0; });
  await p.keyboard.press("KeyT");
  await movido(a, 3);
  // After every dash the camera turns to look back along it. The spawn point is random and the plaza has walls and trees: 6 m more the same way may have no
  // room (measured: 0.7 m and 2 m of room in 2 of 8 runs); the way back is the 6 m the body just crossed, free by construction. The camera eases into the
  // turn and a dash goes where it looks NOW (measured: a press right after the turn went off at 106 and 123 degrees), so a press waits for `mirado`.
  const mediaVuelta = async () => {
    const meta = await p.evaluate(() => { const c = globalThis.__numinia.view.cam, y = c.yaw() + Math.PI; c.girar(Math.PI); return y; });
    return () => p.waitForFunction((y) => Math.cos(globalThis.__numinia.view.cam.yaw() - y) > 0.999, meta, { timeout: 8000 });
  };
  let mirado = await mediaVuelta();
  await dormir(700); // lets the glide and the last of the prediction settle
  const b = await pos(p);
  // the drawn body glides: it passes through the middle of the way over a few hundred ms instead of blinking from one end to the other
  const dib = await p.evaluate(() => globalThis.__dibujado.slice());
  const L = dist(a, b), prog = dib.map(([t, x, z]) => [t, Math.hypot(x - a.x, z - a.z) / L]);
  const ini = prog.find(([, f]) => f > 0.03), fin = prog.find(([, f]) => f > 0.97);
  const medio = prog.filter(([, f]) => f > 0.15 && f < 0.85).length;
  const durMs = ini && fin ? fin[0] - ini[0] : -1;
  // the software renderer of this machine may draw only a frame or two a second: then the time between frames says nothing about the glide.
  // Enough frames (median gap <= 80 ms) = the duration is checked; a few frames = «sinMedir» (said in the data, never a silent pass) and only
  // the ends are checked (it starts at the start and arrives at the end); the curve itself is measured in test/impulso-deslizar.test.ts.
  const huecos = dib.slice(1).map((d, i) => d[0] - dib[i][0]).sort((x, y) => x - y), mediana = huecos[Math.floor(huecos.length / 2)] ?? 1e9;
  // a single long stall inside the dash (the page starved of CPU for 0.9 s: measured, ronda 4, under 4 busy CPUs) swallows the whole glide between two
  // frames, whatever the median says; a gap as long as the shortest glide we accept (250 ms) over the dash makes the duration unmeasurable too
  const hueco = Math.max(0, ...dib.slice(1).map((d, i) => (prog[i][1] < 0.97 && prog[i + 1][1] > 0.03 ? d[0] - dib[i][0] : 0)));
  const detalle = { durMs, cuadros: dib.length, medianaCuadroMs: Math.round(mediana), mayorHuecoMs: Math.round(hueco), medio, progreso: prog.map(([t, f]) => [Math.round(t - dib[0][0]), Math.round(f * 100) / 100]) };
  if (mediana <= 80 && dib.length >= 8 && hueco < 250) ok("the drawn body glides over the dash (about a third of a second, not one frame; and seen on the way)", durMs + hueco >= 250 && durMs - hueco <= 650 && medio >= 1, detalle); // the two frames that bound the glide are up to one gap away from where it really began and ended
  else ok("the drawn body started from where it was (frames too slow here to time the glide: sinMedir)", prog.length > 0 && prog[0][1] < 0.03, { ...detalle, sinMedir: true });
  ok("the drawn body never goes backwards on the way there", prog.every(([, f], i) => i === 0 || f >= prog[i - 1][1] - 0.02), {});
  ok("T moves about 6 m at once", dist(a, b) > 4.5 && dist(a, b) < 6.5, { metros: dist(a, b) });
  ok("on the ground: the feet height does not change", Math.abs(b.y - a.y) < 0.01, { a: a.y, b: b.y });
  ok("a trail was drawn for it", (await p.evaluate(() => globalThis.__estelas)) === 1, {});
  ok("the bar chip is shaded while it recharges", await p.evaluate(() => globalThis.__anota.chipEnEspera), {});
  // «In the wait» is what the simulation says when the key arrives, not what the leg's clock says. On a starved machine the 2 s can be over by then: that
  // press is a normal dash (it counts as one, below) and the leg presses again right after it, with the whole wait ahead.
  let impulsos = 1, aqui = b, enEspera = null;
  for (let i = 0; i < 3 && !enEspera; i++) {
    await mirado();
    await p.keyboard.press("KeyT");
    const restante = await p.evaluate(() => globalThis.__anota.enfriaAlPulsar.at(-1));
    if (restante > 1) { await dormir(900); enEspera = { restante, metros: dist(aqui, await pos(p)) }; }
    else if (await movido(aqui, 3).then(() => true, () => false)) { impulsos++; mirado = await mediaVuelta(); aqui = await pos(p); } // 1 left may be over by the input that carries the key: either answer is right
  }
  ok("a second press in the wait does nothing", enEspera && enEspera.metros < 0.3, { ...enEspera, impulsosAntes: impulsos });
  await p.waitForFunction(() => ![...document.querySelectorAll("#acciones button")].some((x) => x.classList.contains("enfriando")), null, { timeout: 8000 });
  ok("after the wait the chip is clear", true, {});
  await dormir(700);
  ok("and the trail is gone", (await p.evaluate(() => globalThis.__numinia.view.estelas?.() ?? -1)) === 0, {});
  // the chip is clear and the simulation's own count is at 0: one press, one dash (the camera already looks back along the last one)
  await p.waitForFunction(() => globalThis.__numinia.session.predicho().imp === 0, null, { timeout: 8000 });
  const antes = await pos(p);
  await mirado();
  await p.keyboard.press("KeyT");
  const otra = await movido(antes, 3).then(() => true, () => false);
  if (otra) impulsos++;
  ok("and it works again", otra, { salida: a, llegada1: b, vuelta: antes, ...(otra ? {} : { ahora: await pos(p), alPulsar: await p.evaluate(() => globalThis.__anota.enfriaAlPulsar), stats: await p.evaluate(() => globalThis.__numinia.session.stats) }) });
  // the server's sound: exactly one per dash that happened. The page reads the server's messages once per frame: poll.
  await p.waitForFunction((n) => globalThis.__anota.sonidos >= n, impulsos, { timeout: 15000 }).catch(() => {});
  const nSuena = await p.evaluate(() => globalThis.__anota.sonidos);
  ok("the server's sound reached the page once per dash", nSuena === impulsos, { nSuena, impulsos });
  const corr = await p.evaluate(() => globalThis.__numinia.session.stats.corrections) - corr0;
  ok("the prediction carried it: at most 2 corrections in all the presses", corr <= 2, { corr });
  ok("no page errors", errors.length === 0, { errors: errors.slice(0, 5) });
} catch (e) {
  const estado = await Promise.race([dormir(3000).then(() => null), page0?.evaluate(() => { const n = globalThis.__numinia; return { stats: n.session.stats, chip: [...document.querySelectorAll("#acciones button")].map((b) => b.className) }; }).catch(() => null)]);
  ok("no exception", false, { excepcion: String(e).slice(0, 400), estado });
}
await browser.close();
const todo = Object.values(checks).every((x) => x.ok);
console.log(JSON.stringify({ leg: "impulso", ok: todo, checks }, null, 1));
process.exit(todo ? 0 : 1);
