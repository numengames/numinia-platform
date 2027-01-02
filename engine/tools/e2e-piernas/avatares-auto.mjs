// e2e leg ANI1, part 2 (automatic clips in a real page): a fall, a landing, a flight and a lying pose, read from `__numinia.view.avatares()` — the clip each frame.
// Starts its OWN servers (two throwaway worlds) and a page on each, so nothing of the house's worlds is touched. In the first world (everybody may fly):
//  1) standing on the ground nothing of the new clips is fetched (only what walking and standing need);
//  2) an ordinary jump (Space): no fall loop, no hard landing, and still no file of them fetched;
//  3) /volar: the floating loop («flotar») while the simulation says you fly; hold Space to climb about 8 m; one picture of the flight;
//  4) /aterrizar high up: the simulation drops you (gravity); the fall loop («caer») starts only after a moment of falling (not at the first
//     centimetre), then ONE hard landing («aterrizar»), then the idle again; the floating loop is gone the frame the flight ends.
// In the second world (the piece «derribado» on, 8 s down, and a guardian standing six metres from where people appear):
//  5) the lying pose, for real: the guardian walks up and strikes on its own until the person's life is 0, the server puts the card `d:<entity>` up
//     and the page lies the avatar down (move «derribado», clip «caer-muerto»); it is held while the card lasts, one picture, and the server brings
//     the person back on its own: the avatar stands up.
// Every frame of the page is recorded from inside it (requestAnimationFrame): [ms, clip, move, height, flying], and the checks read that list.
// Env: CHROME, E2E_SERVER_PORT (8953; the second world takes that + 2), E2E_VITE_PORT (5353), SHOTS=<folder> saves the pictures. Prints JSON; exit 0 only when all is right.
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { resolveChrome } from "../e2e-chrome.mjs";

const REPO = new URL("../../", import.meta.url).pathname.replace(/\/$/, "");
const PW = process.env.PW_CORE ?? REPO + "/node_modules/playwright-core";
const CHROME = resolveChrome();
const { chromium } = createRequire(import.meta.url)(PW);
const SP = Number(process.env.E2E_SERVER_PORT ?? 8953), VP = Number(process.env.E2E_VITE_PORT ?? 5353), SHOTS = process.env.SHOTS ?? "";
const DIR = `${process.env.TMPDIR ?? tmpdir()}/avatares-auto-${process.pid}`;
rmSync(DIR, { recursive: true, force: true }); mkdirSync(DIR + "/entorno", { recursive: true }); mkdirSync(DIR + "/datos", { recursive: true });
writeFileSync(DIR + "/entorno/entorno.json", JSON.stringify({ schema: "numinia-engine/entorno@1", aparicion: { x: 0, z: 0, radio: 1 }, vuelo: "todos" }));
const run = (cmd, args, env) => spawn(cmd, args, { cwd: REPO, env: { ...process.env, ...env }, stdio: "ignore", detached: true });
const srv = run("node", ["packages/server/src/main.ts"], { PORT: String(SP), MUNDO_DIR: DIR + "/entorno", DATOS_DIR: DIR + "/datos", SESIONES_DIR: DIR + "/sesiones", AVENTURA_DIR: "" });
const vite = run("npx", ["vite", "--config", "apps/plaza/vite.config.mjs"], { PLAZA_PORT: String(VP) });
const extra = []; // the second world's server, once step 5 starts it
const kill = () => { for (const p of [srv, vite, ...extra]) try { process.kill(-p.pid); } catch { /* gone */ } rmSync(DIR, { recursive: true, force: true }); };
for (let i = 0; i < 120; i++) { try { if ((await fetch(`http://127.0.0.1:${SP}/status`)).ok && (await fetch(`http://127.0.0.1:${VP}/`)).ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 500)); }

const out = {}, fallos = [], R = (v, n = 2) => Math.round(v * 10 ** n) / 10 ** n;
// the recorder: one row per drawn frame of a page, [ms, clip, move, height, flying]
const grabar = (pg) => pg.evaluate(() => {
  const n = globalThis.__numinia, t0 = performance.now(), m = globalThis.__muestras = [];
  const paso = () => { const l = n.view.avatares().lista.find((x) => x.id === "yo"); m.push([Math.round(performance.now() - t0), l?.clip ?? null, l?.movimiento ?? null, Math.round(n.session.selfPosition(1).y * 100) / 100, n.session.volando() ? 1 : 0]); requestAnimationFrame(paso); };
  requestAnimationFrame(paso);
});
const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
try {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 600 } });
  const p = await ctx.newPage();
  const errs = []; p.on("pageerror", (e) => errs.push(String(e)));
  await p.goto(`http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && (() => { const c = document.getElementById("carga"); return !c || c.hidden; })(), null, { timeout: 90000 });
  await grabar(p);
  const muestras = () => p.evaluate(() => globalThis.__muestras);
  const cargadas = () => p.evaluate(() => globalThis.__numinia.view.avatares().animaciones);
  const volando = () => p.evaluate(() => globalThis.__numinia.session.volando());
  const decir = (t) => p.evaluate((x) => globalThis.__numinia.chat.decir(x), t).then(() => p.waitForTimeout(300)).then(() => p.evaluate(() => document.activeElement?.blur?.()));
  const foto = async (pg, n) => { if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await pg.screenshot({ path: `${SHOTS}/${n}.png` }); (out.fotos ??= {})[n] = `${SHOTS}/${n}.png`; } };
  const clipsDesde = async (i) => { const s = []; for (const f of (await muestras()).slice(i)) if (s.at(-1) !== f[1]) s.push(f[1]); return s; };
  const NUEVOS = ["caer", "aterrizar", "flotar", "caer-muerto", "coger"];

  // 1) the ground
  await p.waitForFunction(() => globalThis.__numinia.view.avatares().lista.find((x) => x.id === "yo")?.clip === "quieto", null, { timeout: 60000 });
  await p.waitForTimeout(2500);
  out.alEntrar = (await cargadas()).slice().sort();
  for (const c of NUEVOS) if (out.alEntrar.includes(c)) fallos.push(`«${c}» was fetched before it was needed`);

  // 2) an ordinary jump
  let i0 = (await muestras()).length;
  await p.keyboard.down("Space"); await p.waitForTimeout(120); await p.keyboard.up("Space");
  await p.waitForTimeout(2500);
  out.salto = { clips: await clipsDesde(i0), cargadas: (await cargadas()).filter((c) => NUEVOS.includes(c)) };
  if (out.salto.clips.includes("caer") || out.salto.clips.includes("aterrizar")) fallos.push("an ordinary jump showed the fall loop or the hard landing: " + out.salto.clips.join(">"));
  if (out.salto.cargadas.length) fallos.push("an ordinary jump fetched " + out.salto.cargadas.join(","));
  if (!out.salto.clips.includes("saltar")) fallos.push("the jump did not show the jump pose (did the jump happen?): " + out.salto.clips.join(">"));

  // 3) flying
  i0 = (await muestras()).length;
  await decir("/volar"); await p.waitForTimeout(1200);
  if (!(await volando())) fallos.push("did not take off");
  const flota = await p.waitForFunction(() => globalThis.__numinia.view.avatares().lista.find((x) => x.id === "yo")?.clip === "flotar", null, { timeout: 20000 }).then(() => true, () => false);
  if (!flota) fallos.push("flying did not show the floating loop: " + (await clipsDesde(i0)).join(">"));
  await p.keyboard.down("Space"); await p.waitForTimeout(2800); await p.keyboard.up("Space"); // about 3 m/s up
  await p.waitForTimeout(1200);
  const alto = (await muestras()).at(-1)[3];
  out.vuelo = { flotar: flota, altoM: alto, clips: await clipsDesde(i0) };
  if (!(alto > 5)) fallos.push("did not climb: " + alto + " m");
  if ((await muestras()).at(-1)[1] !== "flotar") fallos.push("the floating loop did not hold while hovering: " + (await muestras()).at(-1)[1]);
  await foto(p, "vuelo");

  // 4) the flight ends high up: fall, hard landing, idle
  i0 = (await muestras()).length;
  await decir("/aterrizar");
  const quieto = await p.waitForFunction(() => { const l = globalThis.__numinia.view.avatares().lista.find((x) => x.id === "yo"); return l?.clip === "quieto" && !globalThis.__numinia.session.volando() && globalThis.__numinia.session.selfPosition(1).y < 1.5; }, null, { timeout: 30000 }).then(() => true, () => false);
  await p.waitForTimeout(500);
  const m = (await muestras()).slice(i0), clips = await clipsDesde(i0);
  const tBaja = m.find((f) => f[3] < alto - 0.3)?.[0], tCaer = m.find((f) => f[1] === "caer")?.[0], tAterriza = m.find((f) => f[1] === "aterrizar")?.[0];
  // the fastest the body came down, over about 100 ms (frame to frame one reconciliation can spike)
  let vmax = 0; for (let k = 0; k < m.length; k++) { let j = k + 1; while (j < m.length && m[j][0] - m[k][0] < 100) j++; if (j < m.length) vmax = Math.max(vmax, (m[k][3] - m[j][3]) / ((m[j][0] - m[k][0]) / 1000)); }
  out.caida = { desdeM: alto, clips, queda: quieto, caerTrasMs: tCaer !== undefined && tBaja !== undefined ? tCaer - tBaja : null, caerEnS: tCaer !== undefined && tBaja !== undefined ? R((tCaer - tBaja) / 1000) : null, aterrizaEnMs: tAterriza !== undefined && tBaja !== undefined ? tAterriza - tBaja : null, bajadaMaxMs: R(vmax, 1), cargadas: (await cargadas()).filter((c) => NUEVOS.includes(c)) };
  if (!clips.includes("caer")) fallos.push("the drop never showed the fall loop: " + clips.join(">"));
  if (tCaer !== undefined && tBaja !== undefined && tCaer - tBaja < 200) fallos.push(`the fall loop showed ${tCaer - tBaja} ms after the body started down (it waits for a moment of falling)`);
  const veces = clips.filter((c) => c === "aterrizar").length;
  if (veces !== 1) fallos.push(`the hard landing played ${veces} times (right: once): ${clips.join(">")}`);
  // the floating loop goes the frame the flight ends: once the clip is no longer «flotar» it never comes back (the list starts with the last hovering frames)
  const finVuelo = clips.findIndex((c) => c !== "flotar");
  if (finVuelo >= 0 && clips.slice(finVuelo).includes("flotar")) fallos.push("the floating loop came back after the flight ended: " + clips.join(">"));
  if (finVuelo < 0) fallos.push("the flight never ended in the clips: " + clips.join(">"));
  if (clips.includes("aterrizar") && clips.indexOf("caer") > clips.indexOf("aterrizar")) fallos.push("the landing came before the fall loop: " + clips.join(">"));
  if (!quieto) fallos.push("after the landing the idle did not come back: " + clips.join(">"));
  if (!(vmax > 11)) fallos.push(`the fall was slower than expected (max ${R(vmax, 1)} m/s): the drop was too short for a hard landing`);

  // 5) the lying pose, for real: a second throwaway world on its own server (port SP + 2) with the piece «derribado» on (8 s down, then back 40 m
  //    west) and a guardian six metres from where people appear. It walks up and strikes on its own; the server decides every step and blow.
  await p.close();
  const B = DIR + "/b", SP2 = SP + 2;
  mkdirSync(B + "/entorno", { recursive: true }); mkdirSync(B + "/datos", { recursive: true });
  writeFileSync(B + "/entorno/entorno.json", JSON.stringify({ schema: "numinia-engine/entorno@1", aparicion: { x: 0, z: 0, radio: 1 } }));
  writeFileSync(B + "/entorno/lucha.json", JSON.stringify({ schema: "numinia-engine/lucha@1", criaturas: [{ id: "guardian-1", especie: "guardian-crisalida", x: 6, y: 0, z: 0 }] }));
  writeFileSync(B + "/entorno/derribado.json", JSON.stringify({ schema: "numinia-engine/derribado@1", activa: true, reaparicion: { x: -40, y: 0, z: 0 }, muerteSegura: true, tiempoS: 8 }));
  extra.push(run("node", ["packages/server/src/main.ts"], { PORT: String(SP2), MUNDO_DIR: B + "/entorno", DATOS_DIR: B + "/datos", SESIONES_DIR: B + "/sesiones", AVENTURA_DIR: "" }));
  for (let i = 0; i < 120; i++) { try { if ((await fetch(`http://127.0.0.1:${SP2}/status`)).ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 500)); }
  const q = await ctx.newPage();
  q.on("pageerror", (e) => errs.push(String(e)));
  await q.goto(`http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP2}`);
  await q.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && (() => { const c = document.getElementById("carga"); return !c || c.hidden; })(), null, { timeout: 90000 });
  await grabar(q);
  const lista = () => q.evaluate(() => globalThis.__numinia.view.avatares().lista.find((x) => x.id === "yo"));
  const t5 = Date.now();
  const echado = await q.waitForFunction(() => { const l = globalThis.__numinia.view.avatares().lista.find((x) => x.id === "yo"); return l?.movimiento === "derribado" && l?.clip === "caer-muerto"; }, null, { timeout: 90000, polling: 100 }).then(() => true, () => false);
  const caidoEnS = R((Date.now() - t5) / 1000, 1);
  await q.waitForTimeout(4500); // «caer-muerto» is 3 s: played once, then held on the floor while the card lasts (8 s in all)
  const yacente = await lista(), mTumbado = await q.evaluate(() => globalThis.__muestras);
  const sigue = yacente?.movimiento === "derribado" && (() => { const fin = mTumbado.at(-1)[0]; return mTumbado.filter((f) => f[0] > fin - 1500).every((f) => f[2] === "derribado"); })();
  await foto(q, "derribado");
  out.derribado = { echado, caidoEnS, sigue, clip: yacente?.clip ?? null, movimiento: yacente?.movimiento ?? null, cargadas: (await q.evaluate(() => globalThis.__numinia.view.avatares().animaciones)).filter((c) => NUEVOS.includes(c)) };
  if (!echado) fallos.push("the guardian never felled the person, or the avatar did not show the lying move «derribado» with «caer-muerto»: " + JSON.stringify(mTumbado.filter((f, k, a) => k === 0 || f[1] !== a[k - 1][1]).map((f) => f[1] + "/" + f[2]).slice(0, 12)));
  if (!sigue) fallos.push("the lying pose did not hold while the card lasts: " + JSON.stringify(yacente));
  // the clock runs out (8 s): the server brings the person back on its own and the avatar stands up
  const dePie = await q.waitForFunction(() => { const l = globalThis.__numinia.view.avatares().lista.find((x) => x.id === "yo"); return l?.movimiento === null && l?.clip === "quieto"; }, null, { timeout: 30000 }).then(() => true, () => false);
  out.derribado.dePie = dePie;
  if (!dePie) fallos.push("the clock ran out and the avatar did not stand up: " + JSON.stringify(await lista()));
  if (errs.length) fallos.push("page errors: " + errs.join("; ").slice(0, 400));
} catch (e) { fallos.push("error: " + e.message); }
out.fallos = fallos; out.ok = fallos.length === 0;
await browser.close().catch(() => {}); kill();
console.log(JSON.stringify(out, null, 1)); process.exit(fallos.length ? 1 : 0);
