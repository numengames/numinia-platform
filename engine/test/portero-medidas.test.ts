// H5: the gatekeeper's counters. Unit only: a temp folder, an injected clock, no sockets, no ports.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Script } from "node:vm";
import { medidas, vista } from "../packages/server/src/portero-medidas.ts";
import { carpeta as carpetaTemporal } from "./util/tmp.ts";

const H = 3_600_000;
const T0 = Date.UTC(2026, 11, 13, 6, 0, 0);
const carpeta = () => carpetaTemporal("h5-");
const reloj = (t0 = T0) => {
  let t = t0;
  const f = () => t;
  f.a = (ms: number) => { t += ms; };
  f.set = (v: number) => { t = v; };
  return f;
};
// The shape is declared by the module under test; tests read it structurally.
type R = { totales: any; mundos: any[]; activos: { n: number; mundos: string[] }; almacenamiento: { ok: boolean; errores: number }; [k: string]: any };
const res = (m: { resumen: () => unknown }) => m.resumen() as R;
const mundo = (r: R, id: string) => r.mundos.find((x) => x.id === id);
const esperar = async (cond: () => boolean, ms = 2000) => {
  const fin = Date.now() + ms;
  while (!cond() && Date.now() < fin) await new Promise((r) => setTimeout(r, 10));
  return cond();
};

test("H5 counts wakes, sleeps, fulls, recycles and failures: totals and per world", () => {
  const ahora = reloj();
  const m = medidas(join(carpeta(), "m.json"), ahora);
  m.registrar("despertar", "alfa"); m.registrar("despertar", "beta");
  m.registrar("lleno", "alfa"); m.registrar("lleno", "alfa");
  m.registrar("fallo", "beta");
  ahora.a(2 * H);
  m.registrar("reciclar", "alfa"); m.registrar("dormir", "alfa");
  const r = res(m);
  assert.equal(r.totales.despertares, 2);
  assert.equal(r.totales.dormires, 1);
  assert.equal(r.totales.llenos, 2);
  assert.equal(r.totales.reciclajes, 1);
  assert.equal(r.totales.fallos, 1);
  assert.equal(mundo(r, "alfa").despertares, 1);
  assert.equal(mundo(r, "alfa").llenos, 2);
  assert.equal(mundo(r, "alfa").reciclajes, 1);
  assert.equal(mundo(r, "beta").fallos, 1);
  assert.equal(mundo(r, "beta").llenos, 0);
  assert.deepEqual(r.mundos.map((x) => x.id), ["alfa", "beta"], "sorted by id");
  m.cerrar();
});

test("H5 hours on include the session in progress; active now and the peak", () => {
  const ahora = reloj();
  const m = medidas(join(carpeta(), "m.json"), ahora);
  m.registrar("despertar", "a");
  ahora.a(H);
  m.registrar("despertar", "b");
  ahora.a(H);
  let r = res(m);
  assert.deepEqual(r.activos, { n: 2, mundos: ["a", "b"] });
  assert.equal(r.totales.pico, 2);
  assert.equal(mundo(r, "a").horasEncendido, 2);
  assert.equal(mundo(r, "b").horasEncendido, 1);
  assert.equal(r.totales.horasEncendido, 3);
  assert.equal(mundo(r, "a").activo, true);
  m.registrar("dormir", "a");
  ahora.a(H);
  r = res(m);
  assert.equal(r.activos.n, 1);
  assert.equal(r.totales.pico, 2, "the peak does not go down");
  assert.equal(mundo(r, "a").horasEncendido, 2, "a sleeping world stops counting");
  assert.equal(mundo(r, "a").activo, false);
  assert.equal(mundo(r, "b").horasEncendido, 2);
  assert.equal(r.totales.horasEncendido, 4);
  m.cerrar();
});

test("H5 last full is UTC ISO, null before the first", () => {
  const ahora = reloj();
  const m = medidas(join(carpeta(), "m.json"), ahora);
  m.registrar("despertar", "a");
  assert.equal(res(m).totales.ultimoLleno, null);
  assert.equal(mundo(res(m), "a").ultimoLleno, null);
  ahora.a(5 * H);
  m.registrar("lleno", "a");
  assert.equal(res(m).totales.ultimoLleno, "2026-12-13T11:00:00.000Z");
  assert.equal(mundo(res(m), "a").ultimoLleno, "2026-12-13T11:00:00.000Z");
  m.cerrar();
});

test("H5 persists on close and reloads; downtime is never counted as activity", () => {
  const dir = carpeta(); const archivo = join(dir, "m.json");
  const a1 = reloj();
  const m1 = medidas(archivo, a1);
  m1.registrar("despertar", "a");
  a1.a(H);
  m1.registrar("despertar", "b");
  m1.registrar("lleno", "b");
  a1.a(H);
  m1.cerrar(); // closes both open sessions: a = 2 h, b = 1 h
  const a2 = reloj(T0 + 100 * H); // the gatekeeper was down for 98 h
  const m2 = medidas(archivo, a2);
  let r = res(m2);
  assert.equal(r.activos.n, 0, "nothing is awake after a restart until the engine says so");
  assert.equal(r.totales.horasEncendido, 3);
  assert.equal(mundo(r, "a").horasEncendido, 2);
  assert.equal(r.totales.despertares, 2);
  assert.equal(r.totales.llenos, 1);
  assert.equal(r.totales.pico, 2);
  a2.a(50 * H);
  assert.equal(res(m2).totales.horasEncendido, 3, "time passing with nothing awake adds nothing");
  m2.registrar("dormir", "a"); // a sleep for a world we never saw wake: no time invented
  assert.equal(res(m2).totales.horasEncendido, 3);
  m2.registrar("despertar", "a");
  a2.a(H);
  assert.equal(res(m2).totales.horasEncendido, 4);
  m2.cerrar();
});

test("H5 a crash (no close) loses the open session but never counts the gap", async () => {
  const dir = carpeta(); const archivo = join(dir, "m.json");
  const a1 = reloj();
  const m1 = medidas(archivo, a1);
  m1.registrar("despertar", "a");
  assert.ok(await esperar(() => existsSync(archivo)), "written in the background soon after an event");
  const m2 = medidas(archivo, reloj(T0 + 500 * H)); // m1 is simply abandoned, as in a crash
  const r = res(m2);
  assert.equal(r.totales.despertares, 1);
  assert.equal(r.totales.horasEncendido, 0);
  assert.equal(r.activos.n, 0);
  m1.cerrar(); m2.cerrar();
});

test("H5 the file is atomic, small, whitelisted: no visits, IPs, passes or routes", () => {
  const dir = carpeta(); const archivo = join(dir, "m.json");
  // A hand-edited / hostile file: extra fields and junk numbers must not survive nor poison the counters.
  writeFileSync(archivo, JSON.stringify({
    version: 1, ip: "203.0.113.9", pase: "secreto", ruta: "/mundo/x",
    totales: { despertares: 7, llenos: -3, fallos: "mucho", ultimoLleno: "<b>x</b>", ip: "1.2.3.4" },
    mundos: { ok: { despertares: 2, visitas: [1, 2, 3], ip: "9.9.9.9" }, "../../etc": { despertares: 1 }, "198.51.100.7": { despertares: 1 } },
  }));
  const m = medidas(archivo, reloj());
  const r = res(m);
  assert.equal(r.totales.despertares, 7);
  assert.equal(r.totales.llenos, 0);
  assert.equal(r.totales.fallos, 0);
  assert.equal(r.totales.ultimoLleno, null);
  m.registrar("despertar", "ok");
  m.cerrar();
  const crudo = readFileSync(archivo, "utf8");
  for (const mal of ["203.0.113", "secreto", "/mundo/x", "visitas", "9.9.9.9", "etc", "198.51", "<b>"]) assert.ok(!crudo.includes(mal), mal);
  const j = JSON.parse(crudo);
  assert.deepEqual(Object.keys(j).sort(), ["desde", "guardado", "mundos", "totales", "version"]);
  assert.deepEqual(readdirSync(dir), ["m.json"], "no temporary file left behind");
  assert.ok(statSync(archivo).size < 4096);
});

test("H5 bounded: 1000 distinct ids and hostile ids never grow the file", () => {
  const dir = carpeta(); const archivo = join(dir, "m.json");
  const m = medidas(archivo, reloj());
  for (let i = 0; i < 1000; i++) { m.registrar("despertar", `w${i}`); m.registrar("dormir", `w${i}`); }
  m.registrar("despertar", "x".repeat(10_000));
  m.registrar("despertar", "con espacios/ruta?q=1");
  m.registrar("despertar", "");
  m.registrar("despertar", undefined as unknown as string);
  m.registrar("rarito" as any, "a");
  const r = res(m);
  assert.ok(r.mundos.length <= 201, String(r.mundos.length));
  assert.equal(r.totales.despertares, 1004, "totals still count everything valid; bad event names are ignored");
  assert.ok(mundo(r, "otros"), "the overflow lands in one bucket");
  m.cerrar();
  assert.ok(statSync(archivo).size < 64 * 1024);
  const crudo = readFileSync(archivo, "utf8");
  assert.ok(!crudo.includes("espacios") && !crudo.includes("xxxxxxxx"));
});

test("H5 a failing disk never throws and never stops the counters", () => {
  const dir = carpeta();
  const m = medidas(join(dir, "no", "existe", "m.json"), reloj());
  assert.doesNotThrow(() => { m.registrar("despertar", "a"); m.registrar("lleno", "a"); m.registrar("dormir", "a"); });
  assert.doesNotThrow(() => m.cerrar());
  const r = res(m);
  assert.equal(r.totales.despertares, 1);
  assert.equal(r.totales.llenos, 1);
  assert.equal(r.almacenamiento.ok, false);
  assert.ok(r.almacenamiento.errores >= 1);
  const m2 = medidas(dir, reloj()); // the path is a folder: unreadable as a file
  assert.doesNotThrow(() => { m2.registrar("despertar", "a"); m2.cerrar(); });
  assert.equal(res(m2).totales.despertares, 1);
});

test("H5 a corrupt file starts clean; a clock going back adds no negative time; a double wake keeps the first start", () => {
  const dir = carpeta(); const archivo = join(dir, "m.json");
  writeFileSync(archivo, "{no json");
  const ahora = reloj();
  const m = medidas(archivo, ahora);
  assert.equal(res(m).totales.despertares, 0);
  m.registrar("despertar", "a");
  ahora.a(H);
  m.registrar("despertar", "a"); // duplicate while awake: counted as an event, session not restarted
  assert.equal(mundo(res(m), "a").horasEncendido, 1);
  ahora.set(T0 - 10 * H);
  assert.equal(mundo(res(m), "a").horasEncendido, 0);
  assert.ok(res(m).totales.horasEncendido >= 0);
  m.cerrar();
});

test("H5 summary is plain JSON and never carries the file path", () => {
  const dir = carpeta();
  const m = medidas(join(dir, "secreto-m.json"), reloj());
  m.registrar("despertar", "a");
  const txt = JSON.stringify(m.resumen());
  assert.ok(!txt.includes("secreto-m") && !txt.includes(dir));
  assert.equal(JSON.parse(txt).version, 1);
  m.cerrar();
});

test("H5 vista: self-contained accessible HTML, ES/EN, one fetch of /resumen, no refresh loop, no HTML built from data", () => {
  const h = vista();
  assert.match(h, /^<!doctype html>/i);
  assert.match(h, /<html lang="[a-z]{2}"/);
  assert.match(h, /<title>[^<]+<\/title>/);
  assert.match(h, /<meta name="viewport"/);
  assert.match(h, /<main\b/);
  assert.match(h, /<h1\b/);
  assert.match(h, /<caption\b/);
  assert.match(h, /scope="col"/);
  assert.match(h, /aria-live="polite"/);
  assert.match(h, /<noscript>/);
  assert.match(h, /<button\b/);
  for (const palabra of ["Wakes", "Despertares", "Hours on", "Horas encendido", "Last full", "Último lleno", "Recycles", "Reciclajes", "Peak", "Pico", "Failures", "Fallos", "Active", "Activos"]) assert.ok(h.includes(palabra), palabra);
  assert.match(h, /fetch\(["']\/resumen["']/);
  assert.ok(!/https?:\/\//i.test(h.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, "")), "no third parties, no absolute URLs");
  assert.ok(!/<script[^>]*\ssrc=|<link[^>]*href=|@import|<img|<iframe/i.test(h));
  assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(|new Function/.test(h), "data goes in with textContent only");
  assert.ok(!/setInterval|setTimeout|requestAnimationFrame|http-equiv="refresh"/i.test(h), "no continuous refresh");
  assert.match(h, /prefers-reduced-motion|prefers-color-scheme/);
  const js = /<script>([\s\S]*?)<\/script>/.exec(h);
  assert.ok(js, "one inline script");
  assert.doesNotThrow(() => new Script(js![1]), "the inline script compiles");
  assert.ok(h.length < 20_000, "light");
});
