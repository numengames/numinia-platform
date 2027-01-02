// e2e leg (persistencia-edicion, PER1): what a builder made stays where it was left. Chromium only, two separate guests.
//  1. A opens build mode (B), places three blocks, then: moves one, raises one 2.5 m and pins it, scales the third (page API, the server applies each).
//  2. The ground changes under them and changes back (the blank base space on, then off: the thing that sank raised things to the ground).
//  3. A leaves; a NEW guest (B, new page, new identity) joins: the three are exactly where A left them (x, y, z, scale, pinned) and so is their count.
//  4. Cleanup: B deletes the three and switches the base off again if it found it off.
// A server restart is not done here (the battery owns the server): test/persistencia-suelo.test.ts and test/objetos.test.ts cover it over a journal on disk.
// Env: BASE, SERVER_HTTP (tools/auto.sh e2e), CHROME, PW_CORE, SHOTS=<dir> screenshots.
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { resolveChrome, useSharedBrowsers } from "../e2e-chrome.mjs";
import { sleep } from "./_arnes.mjs";

const PW = process.env.PW_CORE ?? new URL("../../node_modules/playwright-core", import.meta.url).pathname;
const CHROME = process.env.CHROME ?? resolveChrome();
const BASE0 = process.env.BASE ?? "http://127.0.0.1:5173/?webgl2";
const BASE = BASE0 + (BASE0.includes("?") ? "&" : "?") + "pulso=2000";
if (!existsSync(PW) || !CHROME || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
useSharedBrowsers();
const { chromium } = createRequire(import.meta.url)(PW);
const SHOTS = process.env.SHOTS && process.env.SHOTS !== "1" ? process.env.SHOTS : "";
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const redondo = (v) => Math.round(Number(v) * 100) / 100;

async function pierna() {
  const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
  const version = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")).version;
  const errors = [], pasos = [];
  const paso = (n, ok, d) => { pasos.push({ n, ok: !!ok, d }); console.log(`${ok ? "ok  " : "FAIL"} ${n}${!ok && d !== undefined ? " " + JSON.stringify(d) : ""}`); return !!ok; };
  const abrir = async (etiqueta) => {
    const ctx = await browser.newContext({ viewport: { width: 1100, height: 700 } });
    await ctx.addInitScript((v) => { try { localStorage.setItem("numinia.novedades.version", v); } catch {} }, version);
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(`${etiqueta}: ${e}`));
    await p.goto(BASE);
    await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && globalThis.__numinia.constructor.estado.puede, null, { timeout: 60000 });
    return { ctx, p };
  };
  const lista = (p) => p.evaluate(() => [...globalThis.__numinia.session.features.stateOf("objetos")].map(([id, o]) => ({ id, nombre: o.nombre, x: o.x, y: o.y, z: o.z, sx: o.sx, f: o.fijado === true })));
  const espera = (p, f, arg, ms = 8000) => p.waitForFunction(f, arg, { timeout: ms }).then(() => true, () => false);
  let A = null, B = null, ids = [], baseAntes = null;
  try {
    A = await abrir("A");
    const a = A.p;
    await a.mouse.move(550, 150);
    await a.keyboard.press("KeyB");
    paso("A opens build mode", await espera(a, () => !document.getElementById("panel-construir").hidden && globalThis.__numinia.view.editor.estado().cargado, null, 10000));
    const n0 = (await lista(a)).length;
    for (const [i, dx] of [-6, -3, 0].entries()) {
      await a.evaluate((dx) => { const n = globalThis.__numinia, me = n.session.selfPosition(1); n.constructor.colocarEn("bloque", { x: Math.round(me.x) + dx, y: 0, z: Math.round(me.z) - 7 }); }, dx);
      await espera(a, (n) => globalThis.__numinia.session.features.stateOf("objetos").size > n, n0 + i, 5000);
      ids.push(await a.evaluate(() => globalThis.__numinia.constructor.estado.seleccionado));
    }
    paso("three blocks placed", ids.length === 3 && new Set(ids).size === 3 && ids.every(Boolean), { ids });
    const obra = (fn, id) => a.evaluate(([f, id]) => { const c = globalThis.__numinia.constructor; c.seleccionar(id); return JSON.stringify(c[f.n](...f.a)); }, [fn, id]);
    await obra({ n: "desplazar", a: [2, 1] }, ids[0]); await sleep(300);          // moved
    await obra({ n: "subir", a: [2.5] }, ids[1]); await sleep(300);                // raised ...
    await obra({ n: "fijar", a: [] }, ids[1]); await sleep(300);                   // ... and pinned
    await obra({ n: "escalar", a: [1.5] }, ids[2]); await sleep(500);              // scaled
    const dejado = (await lista(a)).filter((o) => ids.includes(o.id)).sort((p, q) => (p.id < q.id ? -1 : 1)).map((o) => ({ ...o, x: redondo(o.x), y: redondo(o.y), z: redondo(o.z), sx: redondo(o.sx) }));
    paso("A sees the three edited (moved, raised+pinned, scaled)", dejado.length === 3 && dejado.some((o) => o.f && o.y >= 2.4) && dejado.some((o) => o.sx > 1.4), { dejado });
    if (SHOTS) await a.screenshot({ path: `${SHOTS}/persistencia-edicion-1-editado.png` });

    // the ground changes under them and changes back
    baseAntes = await a.evaluate(() => globalThis.__numinia.session.features.stateOf("espacio-base")?.get("mundo")?.activa === true);
    await a.evaluate((v) => globalThis.__numinia.session.features.send("espacio-base", "encender", { activa: v }), !baseAntes); await sleep(2000);
    await a.evaluate((v) => globalThis.__numinia.session.features.send("espacio-base", "encender", { activa: v }), baseAntes); await sleep(2000);
    const trasSuelo = (await lista(a)).filter((o) => ids.includes(o.id)).sort((p, q) => (p.id < q.id ? -1 : 1)).map((o) => ({ ...o, x: redondo(o.x), y: redondo(o.y), z: redondo(o.z), sx: redondo(o.sx) }));
    paso("after the ground changed and changed back, nothing moved or sank", JSON.stringify(trasSuelo) === JSON.stringify(dejado), { dejado, trasSuelo });

    // A leaves, a new guest comes in
    await A.ctx.close(); A = null; await sleep(1500);
    B = await abrir("B");
    const b = B.p;
    await espera(b, (ks) => ks.every((k) => globalThis.__numinia.session.features.stateOf("objetos").has(k)), ids, 10000);
    const vuelto = (await lista(b)).filter((o) => ids.includes(o.id)).sort((p, q) => (p.id < q.id ? -1 : 1)).map((o) => ({ ...o, x: redondo(o.x), y: redondo(o.y), z: redondo(o.z), sx: redondo(o.sx) }));
    paso("a guest who joins later finds the three exactly as they were left", JSON.stringify(vuelto) === JSON.stringify(dejado), { dejado, vuelto });
    if (SHOTS) await b.screenshot({ path: `${SHOTS}/persistencia-edicion-2-vuelto.png` });
    paso("no page errors", errors.length === 0, errors.slice(0, 3));
  } catch (e) {
    paso("the leg ran to the end", false, String(e).slice(0, 300));
  } finally {
    try {
      const p = (B ?? A)?.p;
      if (p && ids.length) await p.evaluate((ids) => { for (const id of ids) if (id) globalThis.__numinia.session.features.send("objetos", "borrar", { id }); }, ids).catch(() => {});
      await sleep(500);
    } catch {}
    await browser.close();
  }
  const mal = pasos.filter((s) => !s.ok);
  console.log(JSON.stringify({ ok: mal.length === 0, fallos: mal.map((s) => s.n) }));
  process.exit(mal.length === 0 ? 0 : 1);
}
await pierna();
