// EFX1 «viaje»: the world's loading screen as a journey. The owner's choice (style, two colours, a phrase) lives in the world's
// sheet (aventura/ficha.json, key `viaje`). Checked here: the setting's validation (Result with paths, never throws), the default
// when absent, the early delivery (written into the page's first paint and into /status), saving it from the settings form
// (only when the form carries it) and what the loading screen's HTML + script expect.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { validarViaje, viajeDeFicha, viajeATexto, VIAJE_DEFECTO, VIAJE_FRASE_MAX } from "../packages/schema/src/viaje.ts";
import { validarFicha, leerFicha } from "../packages/server/src/aventura.ts";
import { Pagina, conViaje } from "../packages/server/src/pagina.ts";
import { crearFichaViva } from "../packages/server/src/ficha-viva.ts";
import { carpeta } from "./util/tmp.ts";

const casa = readFileSync(new URL("../apps/plaza/index.html", import.meta.url), "utf8");
const base = { formato: "ficha@1", nombre: "Torre" };

test("no setting: the default is the jump in the house colours, saying the world's name (empty phrase)", () => {
  const r = validarViaje(undefined);
  assert.ok(r.ok);
  assert.deepEqual(r.value, { estilo: "salto", colores: ["#efa517", "#a6dad5"], frase: "" });
  assert.deepEqual(VIAJE_DEFECTO, r.value);
  assert.equal(viajeDeFicha(base), null, "a sheet that says nothing chooses nothing");
  assert.equal(viajeDeFicha(null), null);
});

test("a full setting is read; missing keys read the default; colours are kept lower-case", () => {
  const r = validarViaje({ estilo: "portal", colores: ["#AA00FF", "#00ffaa"], frase: "  Entrando  " });
  assert.ok(r.ok);
  assert.deepEqual(r.value, { estilo: "portal", colores: ["#aa00ff", "#00ffaa"], frase: "Entrando" });
  const solo = validarViaje({ estilo: "portal" });
  assert.ok(solo.ok); assert.deepEqual(solo.value, { estilo: "portal", colores: ["#efa517", "#a6dad5"], frase: "" });
  assert.equal(viajeATexto(r.value), "portal,#aa00ff,#00ffaa");
});

test("a bad colour, a long phrase and an unknown style come back as issues with their path, never thrown", () => {
  const colorMalo = validarViaje({ colores: ["#efa517", "turquesa"] });
  assert.ok(!colorMalo.ok); assert.equal(colorMalo.issues[0].path, "viaje.colores[1]"); assert.match(colorMalo.issues[0].message, /#rrggbb/);
  const corto = validarViaje({ colores: ["#fff", "#a6dad5"] });
  assert.ok(!corto.ok); assert.equal(corto.issues[0].path, "viaje.colores[0]", "three-digit colours are refused: one writing only");
  const largo = validarViaje({ frase: "x".repeat(VIAJE_FRASE_MAX + 1) });
  assert.ok(!largo.ok); assert.equal(largo.issues[0].path, "viaje.frase"); assert.match(largo.issues[0].message, /40 characters/);
  assert.ok(validarViaje({ frase: "x".repeat(VIAJE_FRASE_MAX) }).ok, "exactly 40 is fine");
  assert.ok(validarViaje({ frase: "ñ".repeat(VIAJE_FRASE_MAX) }).ok, "characters, not bytes");
  const html = validarViaje({ frase: "<b>hola</b>" });
  assert.ok(!html.ok); assert.equal(html.issues[0].path, "viaje.frase");
  const estilo = validarViaje({ estilo: "portl" });
  assert.ok(!estilo.ok); assert.equal(estilo.issues[0].path, "viaje.estilo"); assert.match(estilo.issues[0].message, /did you mean "portal"/);
  const clave = validarViaje({ colors: [] });
  assert.ok(!clave.ok); assert.equal(clave.issues[0].path, "viaje.colors"); assert.match(clave.issues[0].message, /did you mean "colores"/);
  const dos = validarViaje({ estilo: "x", frase: 7 });
  assert.ok(!dos.ok); assert.deepEqual(dos.issues.map((i) => i.path), ["viaje.estilo", "viaje.frase"], "every problem at once");
  assert.equal(validarViaje({ estilo: "x" }, "ficha.json.viaje").ok, false);
  for (const raro of [42, "portal", [], [1, 2], true, { colores: "x" }, { colores: [1, 2] }, { colores: [null, undefined] }, { estilo: null }, { frase: null }, Object.create(null)]) {
    assert.doesNotThrow(() => validarViaje(raro), `never throws on ${JSON.stringify(raro)}`);
  }
  assert.equal(validarViaje([]).ok, false); assert.equal(validarViaje("portal").ok, false);
  assert.equal(viajeDeFicha({ ...base, viaje: { estilo: "x" } }), null, "a wrong setting never breaks the page: it plays the default");
});

test("the sheet: a bad viaje is refused with the path inside ficha.json; a good one passes and the rest of the sheet is untouched", () => {
  const mala = validarFicha({ ...base, viaje: { colores: ["#efa517", "rojo"] } });
  assert.ok(!mala.ok); assert.equal(mala.issues[0].path, "ficha.json.viaje.colores[1]");
  const buena = validarFicha({ ...base, viaje: { estilo: "portal", frase: "Hola" } });
  assert.ok(buena.ok);
  assert.deepEqual(viajeDeFicha(buena.value), { estilo: "portal", colores: ["#efa517", "#a6dad5"], frase: "Hola" });
  assert.ok(validarFicha(base).ok, "no viaje: as before");
});

// ---- the first paint ----
test("the page's own HTML has the journey's elements: a canvas, the notice, the phrase line and the script", () => {
  assert.match(casa, /<canvas class="c-lienzo" aria-hidden="true"><\/canvas>/);
  assert.match(casa, /class="c-aviso"[^>]*role="status"/);
  assert.match(casa, /class="c-aviso"[^>]*data-en="[^"]+" data-es="[^"]+" hidden/, "the 8 s notice in both languages, hidden until the script shows it");
  assert.match(casa, /<p class="c-nombre"><\/p>/);
  assert.match(casa, /<script>\s*\(function\(\)\{\s*var e=document\.getElementById\("carga"\)/, "the script is inline: it runs before the page's code has arrived");
  assert.doesNotMatch(casa, /c-luna-mask/, "the moon is gone");
});

test("early delivery: the choice is written into the HTML as data-v on the loading screen, once, and the phrase into .c-nombre", () => {
  const v = { estilo: "portal" as const, colores: ["#aa00ff", "#00ffaa"] as [string, string], frase: "Entrando" };
  const r = conViaje(casa, v);
  assert.match(r, /<div id="carga" data-v="portal,#aa00ff,#00ffaa"/);
  assert.equal(conViaje(r, v), r, "a page that already carries it is left alone");
  assert.equal(conViaje("<p>nada</p>", v), "<p>nada</p>", "a page without the loading screen is left as it is");
});

const www = () => { const d = carpeta("viaje-www-"); writeFileSync(join(d, "index.html"), casa); return d; };
const pedir = (p: Pagina, extra: Record<string, string> = {}) => {
  let cuerpo = "", cabeceras: Record<string, string | number | string[]> = {};
  const res = { writeHead(_c: number, h: Record<string, string | number | string[]>) { cabeceras = h; }, end(b?: string | Buffer) { cuerpo = b ? b.toString() : ""; } };
  const req = { headers: { host: "localhost", ...extra }, socket: {} };
  p.servir("GET", "/", req as never, res as never);
  return { cuerpo, cabeceras };
};

test("the page server writes the world's choice into the first paint, and a world that chose nothing gets no attribute (the script plays the default)", () => {
  const p = new Pagina(www(), { titulo: "Torre", precomprimir: false });
  const sin = pedir(p);
  assert.doesNotMatch(sin.cuerpo, /data-v=/);
  assert.match(sin.cuerpo, /<p class="c-nombre">Torre<\/p>/);
  p.viaje = () => ({ estilo: "portal", colores: ["#aa00ff", "#00ffaa"], frase: "Entrando <ya>" });
  const con = pedir(p);
  assert.match(con.cuerpo, /<div id="carga" data-v="portal,#aa00ff,#00ffaa"/);
  assert.match(con.cuerpo, /<p class="c-nombre">Entrando &lt;ya&gt;<\/p>/, "the phrase replaces the name on the screen, escaped");
  assert.notEqual(con.cabeceras.etag, sin.cabeceras.etag, "another choice, another ETag");
  p.viaje = () => ({ estilo: "salto", colores: ["#efa517", "#a6dad5"], frase: "" });
  const salto = pedir(p);
  assert.match(salto.cuerpo, /data-v="salto,#efa517,#a6dad5"/);
  assert.match(salto.cuerpo, /<p class="c-nombre">Torre<\/p>/, "empty phrase = the world's name");
});

// ---- saving from the settings form ----
const SHA = "a".repeat(64);
function viva(ficha: Record<string, unknown>) {
  const dir = carpeta("viaje-ficha-");
  writeFileSync(join(dir, "ficha.json"), JSON.stringify(ficha));
  const log: string[] = [];
  const v = crearFichaViva({ aventura: dir, ficha: leerFicha(dir).ficha, maxPlayers: 1000, tieneImagen: (h) => h === SHA, dentro: () => 0, log: (l) => log.push(l) });
  return { v, leer: () => JSON.parse(readFileSync(join(dir, "ficha.json"), "utf8")), log };
}
const form = { nombre: "Torre", portada: "", avatar: "", aforo: 0 };

test("saving: only a form that carries the journey changes it; the rest of the file is kept; the state follows", () => {
  const { v, leer } = viva({ ...base, notas: "x", tema: { acento: "#ff0000" } });
  assert.deepEqual(v.ajustes().viaje, { estilo: "salto", colores: ["#efa517", "#a6dad5"], frase: "", propio: false });
  const r1 = v.cambiar({ ...form, nombre: "Torre 2" }, "t"); assert.ok(r1.ok);
  assert.equal(leer().viaje, undefined, "a form without the journey writes none (an older page, a title change)");
  const r2 = v.cambiar({ ...form, viaje: { estilo: "portal", colores: ["#AA00FF", "#00ffaa"], frase: " Entrando " } }, "t"); assert.ok(r2.ok);
  assert.deepEqual(leer().viaje, { estilo: "portal", colores: ["#AA00FF", "#00ffaa"], frase: "Entrando" });
  assert.equal(leer().notas, "x"); assert.deepEqual(leer().tema, { acento: "#ff0000" });
  assert.deepEqual(v.ajustes().viaje, { estilo: "portal", colores: ["#aa00ff", "#00ffaa"], frase: "Entrando", propio: true });
  const r3 = v.cambiar({ ...form, nombre: "Torre 3" }, "t"); assert.ok(r3.ok);
  assert.equal(leer().viaje.estilo, "portal", "a later form without it keeps it");
  const r4 = v.cambiar({ ...form, viaje: { estilo: "salto", colores: ["#efa517", "#a6dad5"], frase: "" } }, "t"); assert.ok(r4.ok);
  assert.deepEqual(leer().viaje, { estilo: "salto", colores: ["#efa517", "#a6dad5"] }, "an empty phrase leaves the key out");
  const r5 = v.cambiar({ ...form, viaje: { estilo: "", colores: ["", ""], frase: "" } }, "t"); assert.ok(r5.ok);
  assert.equal(leer().viaje, undefined, "an empty style = back to the house default: the key goes");
  assert.equal(v.ajustes().viaje.propio, false);
});

test("saving a bad journey is refused with the reason and never touches the file", () => {
  const { v, leer } = viva({ ...base, viaje: { estilo: "portal" } });
  const antes = JSON.stringify(leer());
  const mal = v.cambiar({ ...form, viaje: { estilo: "portal", colores: ["#efa517", "azul"], frase: "" } }, "t");
  assert.ok(!mal.ok); assert.match(mal.texto, /viaje\.colores\[1\]/);
  const largo = v.cambiar({ ...form, viaje: { estilo: "salto", colores: ["#efa517", "#a6dad5"], frase: "y".repeat(41) } }, "t");
  assert.ok(!largo.ok); assert.match(largo.texto, /viaje\.frase/);
  const raro = v.cambiar({ ...form, viaje: { estilo: "espiral", colores: ["#efa517", "#a6dad5"], frase: "" } }, "t");
  assert.ok(!raro.ok); assert.match(raro.texto, /viaje\.estilo/);
  assert.equal(JSON.stringify(leer()), antes, "byte for byte the same");
  assert.equal(v.ajustes().viaje.estilo, "portal", "the live state did not move either");
});

// ---- through a real server: /status and the page's first byte ----
import { startServer } from "../packages/server/src/server.ts";
import partes from "../features/servidor.ts";

test("through a real server: the first byte of the page and /status carry the choice, and a change in the file's owner is live", async () => {
  const aventura = carpeta("viaje-srv-");
  writeFileSync(join(aventura, "ficha.json"), JSON.stringify({ ...base, viaje: { estilo: "portal", colores: ["#aa00ff", "#00ffaa"], frase: "Entrando" } }));
  const srv = await startServer({ port: 0, host: "127.0.0.1", statsMs: 60_000, log: () => {}, secret: "una-clave-de-prueba-larga", admin: "codigo-de-administracion-largo", aventura, www: www(), features: partes, motor: { build: "dev", commit: "0".repeat(40), imagen: "" } });
  try {
    const st = await (await fetch(`http://127.0.0.1:${srv.port}/status`)).json();
    assert.deepEqual(st.viaje, { estilo: "portal", colores: ["#aa00ff", "#00ffaa"], frase: "Entrando" });
    const html = await (await fetch(`http://127.0.0.1:${srv.port}/`)).text();
    assert.match(html, /<div id="carga" data-v="portal,#aa00ff,#00ffaa"/);
    assert.match(html, /<p class="c-nombre">Entrando<\/p>/);
  } finally { await srv.close(); }
  const sin = carpeta("viaje-srv-");
  writeFileSync(join(sin, "ficha.json"), JSON.stringify(base));
  const srv2 = await startServer({ port: 0, host: "127.0.0.1", statsMs: 60_000, log: () => {}, secret: "una-clave-de-prueba-larga", admin: "codigo-de-administracion-largo", aventura: sin, www: www(), features: partes, motor: { build: "dev", commit: "0".repeat(40), imagen: "" } });
  try {
    const st = await (await fetch(`http://127.0.0.1:${srv2.port}/status`)).json();
    assert.equal(st.viaje, undefined, "no choice: /status says nothing and the page plays the default");
    const html = await (await fetch(`http://127.0.0.1:${srv2.port}/`)).text();
    assert.doesNotMatch(html, /data-v=/);
  } finally { await srv2.close(); }
});

// ---- the arrival (carga.ts) ----
import { ocultarCarga, LLEGADA_MS, crearProgresoMalla } from "../apps/plaza/carga.ts";
import vm from "node:vm";

const pantallaFalsa = (data: Record<string, string> = {}) => {
  const clases: string[] = [], oyentes: (() => void)[] = [];
  return { hidden: false, dataset: data as Record<string, string | undefined>, clases, oyentes, classList: { add: (c: string) => clases.push(c) }, addEventListener: (_t: string, f: () => void) => { oyentes.push(f); } };
};

test("ocultarCarga with an arrival: writes the moment (data-l), waits for the arrival, then fades; twice starts nothing twice", () => {
  const el = pantallaFalsa(), tareas: [() => void, number][] = [];
  const poner = (f: () => void, ms: number) => { tareas.push([f, ms]); };
  ocultarCarga(el, 700, poner, LLEGADA_MS, 12345.6);
  assert.equal(el.dataset.l, "12346");
  assert.deepEqual(el.clases, [], "the fade has not started: the arrival plays first");
  assert.equal(tareas.length, 1); assert.equal(tareas[0][1], LLEGADA_MS); assert.equal(LLEGADA_MS, 440, "380 ms of acceleration + 60 ms of flash");
  ocultarCarga(el, 700, poner, LLEGADA_MS, 99999);
  assert.equal(el.dataset.l, "12346"); assert.equal(tareas.length, 1, "a second call changes nothing");
  tareas[0][0]();
  assert.deepEqual(el.clases, ["ida"]); assert.equal(tareas.length, 2); assert.equal(tareas[1][1], 700, "then the usual cap on the fade");
  tareas[1][0](); assert.equal(el.hidden, true);
});

test("ocultarCarga without an arrival (reduced motion, own picture, mesh: the loop never says it plays) fades at once, as before", () => {
  const el = pantallaFalsa(), tareas: [() => void, number][] = [];
  ocultarCarga(el, 700, (f, ms) => { tareas.push([f, ms]); });
  assert.deepEqual(el.clases, ["ida"]); assert.equal(el.dataset.l, undefined); assert.equal(tareas.length, 1);
  const sinData = { hidden: false, classList: { add: () => {} }, addEventListener: () => {} } as never;
  assert.doesNotThrow(() => ocultarCarga(sinData, 700, () => {}, LLEGADA_MS), "a screen without dataset just fades");
});

test("the real progress reaches the screen as data-p for every world (not only the mesh), and never goes back", () => {
  const dataset: Record<string, string | undefined> = {};
  const c = crearProgresoMalla({ style: { setProperty: () => {} }, classList: { add: () => {} }, querySelector: () => null, dataset });
  assert.equal(dataset.p, undefined);
  c.etapa("codigo"); assert.equal(dataset.p, "0.1");
  c.etapa("vista"); assert.equal(dataset.p, "0.55");
  c.etapa("codigo"); assert.equal(dataset.p, "0.55");
  c.etapa("listo"); assert.equal(dataset.p, "1");
});

// ---- the inline script, run against a fake canvas ----
const guion = /<script>\s*(\(function\(\)\{\s*var e=document\.getElementById\("carga"\)[\s\S]*?\}\)\(\);)\s*<\/script>/.exec(casa)![1];
function correr(o: { reducido?: boolean; visible?: boolean; datos?: Record<string, string>; ancho?: number; alto?: number }) {
  const llamadas: string[] = [], pidio: ((t: number) => void)[] = [], timers: [() => void, number][] = [];
  const g = new Proxy({} as Record<string, unknown>, { get: (t, k: string) => (k in t ? t[k] : (...a: unknown[]) => { llamadas.push(k); if (a.some((x) => typeof x === "number" && !Number.isFinite(x))) llamadas.push("NaN"); }), set: (t, k: string, v) => { t[k] = v; if (k === "strokeStyle" || k === "fillStyle") llamadas.push(`${k}=${v}`); return true; } });
  const lienzo = { width: 0, height: 0, getContext: () => g, offsetParent: o.visible === false ? null : {} };
  const aviso = { hidden: true };
  const e = { dataset: { ...(o.datos ?? {}) } as Record<string, string | undefined>, hidden: false, querySelector: (s: string) => (s === ".c-lienzo" ? lienzo : s === ".c-aviso" ? aviso : null) };
  const ctx = { document: { getElementById: () => e }, matchMedia: () => ({ matches: o.reducido === true }), innerWidth: o.ancho ?? 800, innerHeight: o.alto ?? 600, setTimeout: (f: () => void, ms: number) => { timers.push([f, ms]); return 0; }, requestAnimationFrame: (f: (t: number) => void) => { pidio.push(f); return 0; }, Math };
  vm.runInNewContext(guion, ctx);
  return { llamadas, pidio, timers, lienzo, aviso, e, g };
}
const arcos = (l: string[]) => l.filter((x) => x === "arc").length;

test("the script, reduced motion: one still picture (stars as short lines), no loop, no flash, never says it plays", () => {
  const s = correr({ reducido: true, datos: { v: "salto,#efa517,#a6dad5" } });
  assert.equal(s.pidio.length, 1, "it asks for exactly one frame");
  s.pidio[0](100);
  assert.equal(s.pidio.length, 1, "…and never a second one: nothing moves, nothing runs");
  assert.ok(s.llamadas.filter((x) => x === "stroke").length > 20, "stars are drawn");
  assert.ok(!s.llamadas.includes("NaN"), "the first frame already has real numbers (the still picture is not blank)");
  assert.equal(arcos(s.llamadas), 0, "no flash and no ring");
  assert.equal(s.e.dataset.j, undefined, "so the arrival is not played either: the screen just fades");
  s.e.dataset.l = "1"; s.pidio[0](2000);
  assert.equal(arcos(s.llamadas), 0, "even asked for the arrival, reduced motion draws no flash");
  assert.deepEqual([s.lienzo.width, s.lienzo.height], [800, 600], "sized to the window");
});

test("the script, moving: loops at most every 30 ms, says it plays, draws the world's colours, and the portal differs from the jump", () => {
  const salto = correr({ datos: { v: "salto,#112233,#445566" } });
  salto.pidio[0](100);
  assert.equal(String(salto.e.dataset.j), "1");
  assert.ok(salto.llamadas.includes("strokeStyle=#fed") && salto.llamadas.some((x) => x === "strokeStyle=#112233") && salto.llamadas.some((x) => x === "strokeStyle=#445566"), "off-white stars plus the two colours");
  const antes = salto.pidio.length;
  const g = salto.pidio[salto.pidio.length - 1]; // the loop's guard: a frame that comes sooner than 30 ms asks again and draws nothing
  const n = salto.llamadas.length; g(110);
  assert.equal(salto.llamadas.length, n, "10 ms after the last frame: nothing drawn"); assert.equal(salto.pidio.length, antes + 1);
  const dos = correr({ datos: { v: "salto,#112233,#445566" } });
  dos.pidio[0](100); const n1 = dos.llamadas.filter((x) => x === "stroke").length;
  dos.pidio[dos.pidio.length - 1](200); // the SECOND frame (state kept between frames: a variable local to one frame would turn into NaN here)
  assert.ok(dos.llamadas.filter((x) => x === "stroke").length > n1 + 20, "the second frame draws the stars too");
  assert.ok(!dos.llamadas.includes("NaN"), "no NaN on the second frame");
  const por = correr({ datos: { v: "portal,#112233,#445566" } });
  por.pidio[0](100);
  assert.ok(!por.llamadas.includes("NaN"));
  assert.ok(por.llamadas.filter((x) => x === "stroke").length > 20, "the portal draws too");
  const sinNada = correr({});
  sinNada.pidio[0](100);
  assert.ok(sinNada.llamadas.includes("strokeStyle=#efa517") || sinNada.llamadas.includes("strokeStyle=#a6dad5"), "no data-v: the house's colours");
});

test("the script: the arrival draws the flash with its dark ring; the loop stops when the screen goes", () => {
  const s = correr({ datos: { v: "salto,#112233,#445566", l: "100" } });
  s.pidio[0](200); // 100 ms in: still accelerating
  assert.equal(arcos(s.llamadas), 0);
  s.pidio[s.pidio.length - 1](500); // 400 ms in (> 380): 20 ms of flash
  assert.ok(arcos(s.llamadas) >= 2, "flash disc + dark ring");
  assert.ok(s.llamadas.includes("strokeStyle=#111"), "the dark ring is there: it reads on any sky");
  assert.ok(s.llamadas.includes("fillStyle=#ffe"), "the bright disc");
  s.e.hidden = true;
  const total = s.llamadas.length;
  s.pidio[s.pidio.length - 1](600);
  assert.equal(s.llamadas.length, total, "hidden: nothing drawn");
  assert.equal(s.lienzo.width, 0, "the canvas memory is given back");
  const n = s.pidio.length; s.pidio[s.pidio.length - 1](700); assert.equal(s.pidio.length, n, "and no further frame is asked for");
});

test("the script: a canvas that is not on screen (the world's own picture, the mesh) costs nothing; the notice shows after 8 s", () => {
  const s = correr({ visible: false });
  assert.equal(s.pidio.length, 0, "not a single frame asked for");
  assert.equal(s.timers.length, 1); assert.equal(s.timers[0][1], 8000);
  assert.equal(s.aviso.hidden, true); s.timers[0][0](); assert.ok(!s.aviso.hidden, "«Taking longer than usual» appears (a status line, so it is read)");
});

test("the 8 s notice and the elements it needs exist in the page, in both languages, and the moon is gone from the CSS and the markup", () => {
  assert.match(casa, /data-en="Taking longer than usual" data-es="Tarda más de lo normal"/);
  assert.doesNotMatch(casa, /c-luna|<mask/);
  assert.match(casa, /#carga\.eb \.c-lienzo, #carga\.eb \.c-fondo \{ display: none; \}/, "the mesh variant hides the canvas");
});
