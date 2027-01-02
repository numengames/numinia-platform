// AC1-M2: another person's text or link runs nothing in your page. One block per acceptance criterion (the fourth is `npm run tamano`).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { enlaceAbrible } from "../packages/relieve/src/direccion.ts";
import { pintarDatos } from "../apps/plaza/hud-datos.ts";
import { montarObjetivo } from "../apps/plaza/objetivo.ts";
import { montarWeb } from "../apps/plaza/web.ts";
import { montarVideoPantalla } from "../apps/plaza/video-pantalla.ts";
import { crearPantallasWeb } from "../packages/render/src/web.ts";
import { crearCliente } from "../features/disparadores/client.ts";
import { htmlDirector } from "../apps/plaza/informe-html.ts";
import { crearInformeDirector } from "../apps/plaza/informe-director.ts";
import * as THREE from "three/webgpu";

// ---------------------------------------------------------------- 3. the guard on innerHTML (needs no DOM)
/** Today's uses that the rule below cannot see through, read one by one (AC1-M2): each is an icon or our own SVG (barra-foto, ficha, códice,
 * mapa, marco-casa, movil), a name from a list written in the code (skills, moves, settings categories, menu sections, filters), a text of the
 * page held in a variable, or a number. None carries a person's or a server's text. Key: file, then the piece. */
const REVISADOS: Record<string, Record<string, number>> = {
  "apps/plaza/barra-huecos.ts": {"foto":1},
  "apps/plaza/ciudad.ts": {"o.icono(\"globe-hemisphere-west\")":1,"texto":1},
  "apps/plaza/combate.ts": {"s.tecla":1,"coste":1,"s.nombre":1},
  "apps/plaza/constructor-ficha.ts": {"corta()":1,"k":1,"t[0]":1,"t[1]":1,"ETIQUETAS_FICHA.soltar":1,"ETIQUETAS_FICHA.anclar":1},
  "apps/plaza/constructor-ventanas.ts": {"dibujo":1},
  "apps/plaza/constructor.ts": {"t":1},
  "apps/plaza/dialogo.ts": {"t":1,"minutosDe(lectura.textContent ?? \"\")":1},
  "apps/plaza/ficha.ts": {"sello":2,"dibujoHolo(llenos, selH)":1},
  "apps/plaza/foto.ts": {"FILTROS.filter((f) => f.matriz).map((f) => `<filter id=\"foto-f-${f.id}\" color-interpolation-filters=\"sRGB\"><feColorMatrix type=\"matrix\" values=\"${valoresSvg(f.matriz!)}\"/></filter>`).join(\"\")":1,"FILTROS.map((f, i) => `<button type=\"button\" data-filtro=\"${f.id}\" aria-pressed=\"${f.id === \"natural\"}\" title=\"${f.describe} (${i + 1})\">${f.nombre}</button>`).join(\"\")":1},
  "apps/plaza/graboso.ts": {"t":1},
  // This report includes participant and world text. Allow only this one use, under the conditions
  // that block 4 below checks: `htmlDirector`'s page (every field escaped or counted) in a frame with an empty `sandbox`.
  "apps/plaza/informe-director.ts": {"pagina":1},
  "apps/plaza/lector.ts": {"html":1},
  "apps/plaza/libro-aventuras.ts": {"relleno.toFixed(1)":1,"largo.toFixed(1)":1},
  "apps/plaza/libro-codice.ts": {"dibujo(l.dibujo, l.n)":1},
  "apps/plaza/libro-escuchar.ts": {"texto":1},
  "apps/plaza/montar-hud.ts": {"texto":1},
  "apps/plaza/mapa-mini.ts": {"adornosHtml(\"otro\")":1},
  "apps/plaza/marco-casa.ts": {"adornosHtml(o.pieza)":1},
  "apps/plaza/menu-ajustes-ui.ts": {"c.nombre":2},
  "apps/plaza/menu-secciones-ui.ts": {"nombre":1,"o.extra":1},
  "apps/plaza/movil.ts": {"o.html":1,"burbuja":2,"masTxt":1},
  "apps/plaza/pantalla.ts": {"corto":1},
  "apps/plaza/rueda.ts": {"i":1,"m.nombre":1},
  "apps/plaza/voz.ts": {"t":1},
};

type Uso = { fichero: string; linea: number; trozo: string };
const SUMIDEROS = [/\.(?:inner|outer)HTML\s*\+?=(?!=)\s*/g, /\[["'`](?:inner|outer)HTML["'`]\]\s*\+?=(?!=)\s*/g, /\b(?:inner|outer)HTML\s*:\s*/g,
  /\binsertAdjacentHTML\(\s*[^,]+,\s*/g, /\b(?:setHTMLUnsafe|createContextualFragment|document\.write(?:ln)?)\(\s*/g, /\.srcdoc\s*=(?!=)\s*/g];
/** Helpers that hand one of their arguments to innerHTML: file → pattern that ends right before that argument. */
const ENVOLTORIOS: Record<string, RegExp[]> = { "apps/plaza/movil.ts": [/\bhtml:\s*(?!string)/g] };

/** Where the string or comment opening at `i` ends (exclusive). */
function salta(s: string, i: number): number {
  const q = s[i]!;
  if (q === "/" && s[i + 1] === "/") { const n = s.indexOf("\n", i); return n < 0 ? s.length : n; }
  if (q === "/" && s[i + 1] === "*") return s.indexOf("*/", i + 2) + 2;
  if (q !== '"' && q !== "'" && q !== "`") return i;
  for (let j = i + 1; j < s.length; j++) {
    if (s[j] === "\\") j++;
    else if (s[j] === q) return j + 1;
    else if (q === "`" && s[j] === "$" && s[j + 1] === "{") j = cierra(s, j + 1);
  }
  return s.length;
}
/** The index of the bracket that closes the one at `i`. */
function cierra(s: string, i: number): number {
  for (let j = i + 1, n = 0; j < s.length; j++) {
    const k = salta(s, j);
    if (k > j) { j = k - 1; continue; }
    if ("([{".includes(s[j]!)) n++;
    else if (")]}".includes(s[j]!)) { if (!n) return j; n--; }
  }
  return s.length;
}
/** The first place outside strings and brackets where `es` answers true, from `i`; -1 if none. */
function busca(s: string, es: (j: number) => boolean, i = 0): number {
  for (let j = i; j < s.length; j++) {
    const k = salta(s, j);
    if (k > j) { j = k - 1; continue; }
    if ("([{".includes(s[j]!)) { j = cierra(s, j); continue; }
    if (es(j)) return j;
  }
  return -1;
}
/** The expression that starts at `i`: up to `;`, a comma, a closing bracket, or a line break nothing continues. */
function expresion(s: string, i: number): string {
  const fin = busca(s, (j) => ";,)]}".includes(s[j]!) || (s[j] === "\n" && !/[=+?:|&(]\s*$/.test(s.slice(i, j)) && !/^\s*[+?:|&.]/.test(s.slice(j))), i);
  return s.slice(i, fin < 0 ? s.length : fin).replace(/\s*\/\/[^\n"'`]*$/, "").trim();
}
/** The pieces of an expression that are not an icon, a text of ours or a constant. */
function ajenos(e: string): string[] {
  e = e.replace(/^(?:\s|\/\*[\s\S]*?\*\/|\/\/[^\n]*\n)+/, "").trim();
  if (!e) return [];
  const si = busca(e, (j) => e[j] === "?" && e[j + 1] !== "." && e[j + 1] !== "?" && e[j - 1] !== "?");
  if (si >= 0) {
    let abiertos = 0;
    const no = busca(e, (j) => { if (e[j] === "?" && e[j + 1] !== "." && e[j + 1] !== "?" && e[j - 1] !== "?") abiertos++; return e[j] === ":" && abiertos-- === 0; }, si + 1);
    if (no >= 0) return [...ajenos(e.slice(si + 1, no)), ...ajenos(e.slice(no + 1))];
  }
  const o = busca(e, (j) => e[j] === "+" || e.startsWith("||", j) || e.startsWith("??", j));
  if (o >= 0) return [...ajenos(e.slice(0, o)), ...ajenos(e.slice(o + (e[o] === "+" ? 1 : 2)))];
  if (/^["']/.test(e) && salta(e, 0) === e.length) return [];
  if (e[0] === "`" && salta(e, 0) === e.length) {
    const out: string[] = [];
    for (let j = 1; j < e.length - 1; j++) {
      if (e[j] === "\\") j++;
      else if (e[j] === "$" && e[j + 1] === "{") { const k = cierra(e, j + 1); out.push(...ajenos(e.slice(j + 2, k))); j = k; }
    }
    return out;
  }
  if (e[0] === "(" && cierra(e, 0) === e.length - 1) return ajenos(e.slice(1, -1));
  const llamada = /^(icono|tx)\(/.exec(e);
  if (llamada && cierra(e, llamada[0].length - 1) === e.length - 1) {
    if (llamada[1] === "icono") return []; // the name is only a key of the house table
    const args = e.slice(3, -1), coma = busca(args, (j) => args[j] === ",");
    return coma < 0 ? ajenos(args) : [...ajenos(args.slice(0, coma)), ...ajenos(args.slice(coma + 1))];
  }
  if (/^(?:-?\d+(?:\.\d+)?|[A-Z][A-Z0-9_]+)$/.test(e)) return [];
  return [e.replace(/\s+/g, " ")];
}
function usos(fichero: string, texto: string): Uso[] {
  const out: Uso[] = [];
  for (const patron of [...SUMIDEROS, ...(ENVOLTORIOS[fichero] ?? [])]) for (const m of texto.matchAll(patron)) {
    const antes = texto.slice(texto.lastIndexOf("\n", m.index) + 1, m.index);
    if (/^\s*(?:\*|\/)|\s\/\/\s/.test(antes)) continue; // a mention in a comment
    for (const trozo of ajenos(expresion(texto, m.index + m[0].length))) out.push({ fichero, linea: texto.slice(0, m.index).split("\n").length, trozo });
  }
  return out;
}
const sobran = (todos: Uso[]): string[] => {
  const cuenta = new Map<string, number>();
  return todos.filter((u) => { const k = `${u.fichero}\n${u.trozo}`, n = (cuenta.get(k) ?? 0) + 1; cuenta.set(k, n); return n > (REVISADOS[u.fichero]?.[u.trozo] ?? 0); })
    .map((u) => `${u.fichero}:${u.linea} puts «${u.trozo}» in the page as HTML. Write it with textContent or append(); if it really is an icon or our own fixed markup, read it and add it to REVISADOS in test/pagina-texto-ajeno.test.ts.`);
};

test("guard: a new innerHTML that puts anything but an icon, our words or a constant fails and says how to fix it", () => {
  const todos: Uso[] = [];
  for (const raiz of ["apps", "packages", "features"]) for (const f of readdirSync(raiz, { recursive: true, encoding: "utf8" })) {
    if (!/\.(ts|js|mjs|html)$/.test(f) || /(^|\/)(node_modules|dist)\//.test(f)) continue;
    const ruta = `${raiz}/${f}`, texto = readFileSync(ruta, "utf8");
    if (/HTML|srcdoc|createContextualFragment|document\.write|\bhtml:/.test(texto)) todos.push(...usos(ruta, texto));
  }
  assert.deepEqual(sobran(todos), []);
  for (const malo of ["x.innerHTML = nombre;", "x.insertAdjacentHTML(\"beforeend\", `<b>${p.nombre}</b>`);", "x.innerHTML += a ? icono(\"x\") : p.url"])
    assert.match(sobran(usos("apps/plaza/nuevo.ts", malo))[0] ?? "", /textContent/, malo);
  assert.deepEqual(usos("apps/plaza/nuevo.ts", "x.innerHTML = `${icono(n, 18)}<span>${tx(\"a;b\", \"c\")}</span>${si ? \"<i>\" : \"\"}`;"), []);
});

// ---------------------------------------------------------------- a DOM of a few lines, enough for the panels
const todos: Nodo[] = [], pulsados: Nodo[] = [];
class Nodo {
  tag: string; hijos: (Nodo | string)[] = []; attrs: Record<string, string> = {}; style: Record<string, string> = {}; dataset: Record<string, string> = {};
  oyentes: Record<string, (e?: unknown) => void> = {}; html = ""; id = ""; className = ""; hidden = false; padre: Nodo | null = null; width = 0; height = 0;
  [k: string]: any;
  constructor(tag: string) { this.tag = tag; todos.push(this); }
  get ownerDocument() { return doc; }
  set innerHTML(v: string) { this.html = v; this.hijos = []; } get innerHTML() { return this.html; }
  set textContent(v: string) { this.hijos = [String(v)]; }
  get textContent(): string { return this.hijos.map((h) => (typeof h === "string" ? h : h.textContent)).join(""); }
  append(...n: (Nodo | string)[]) { for (const x of n) { if (typeof x !== "string") x.padre = this; this.hijos.push(x); } }
  appendChild(n: Nodo) { this.append(n); return n; } insertBefore(n: Nodo) { this.append(n); return n; }
  prepend(...n: Nodo[]) { this.append(...n); }
  replaceChildren(...n: (Nodo | string)[]) { this.hijos = []; this.append(...n); }
  remove() { if (this.padre) this.padre.hijos = this.padre.hijos.filter((h) => h !== this); }
  setAttribute(k: string, v: string) { this.attrs[k] = v; } removeAttribute(k: string) { delete this.attrs[k]; delete this[k]; }
  addEventListener(k: string, f: (e?: unknown) => void) { this.oyentes[k] = f; } removeEventListener() {}
  focus() {} load() {}
  showModal() { this.open = true; } close() { this.open = false; this.oyentes.close?.(); }
  click() { pulsados.push(this); this.oyentes.click?.(); }
  getContext() { return new Proxy({ measureText: () => ({ width: 0 }) } as Record<string, unknown>, { get: (o, k: string) => o[k] ?? (() => {}), set: () => true }); }
  /** Every element under (and including) this one. */
  arbol(): Nodo[] { return [this, ...this.hijos.flatMap((h) => (typeof h === "string" ? [] : h.arbol()))]; }
}
const body = new Nodo("body");
const doc = { createElement: (t: string) => new Nodo(t), createElementNS: (_n: string, t: string) => new Nodo(t), getElementById: (id: string) => body.arbol().find((n) => n.id === id) ?? null, body, addEventListener() {}, removeEventListener() {}, hidden: false, documentElement: new Nodo("html") };
const ventanas: string[] = [];
Object.assign(globalThis, { document: doc, location: { origin: "https://mundo.example", hostname: "mundo.example" }, innerWidth: 1000, innerHeight: 800, addEventListener() {}, removeEventListener() {},
  window: { confirm: () => true, open: (u: string) => { ventanas.push(u); } } });

const MALAS = ["javascript:alert(1)", "JavaScript:alert(1)", "data:text/html,<script>alert(1)</script>", "blob:https://otro.example/1", "https://user:pw@otro.example/", "https://user@otro.example/", "http://otro.example/", ""];
const BUENAS = ["https://otro.example/a", "http://localhost:9875/a", "http://127.0.0.1:9875/a", "http://[::1]:9875/a"];
/** What an address left in a tree: frames and links that point somewhere. */
const restos = (raiz: Nodo) => ({ marcos: raiz.arbol().filter((n) => n.tag === "iframe").length, enlaces: raiz.arbol().filter((n) => n.tag === "a" && n.href).length });
const nada = { marcos: 0, enlaces: 0 };

test("1: one answer to «may this be opened»", () => {
  for (const u of MALAS) assert.equal(enlaceAbrible(u), false, u);
  for (const u of BUENAS) assert.equal(enlaceAbrible(u), true, u);
});

test("1a: a screen in the world (render/web.ts) — no frame and no link for a bad address, both for a good one", async () => {
  for (const [url, vale] of [...MALAS.map((u) => [u, false] as const), ...BUENAS.map((u) => [u, true] as const)]) {
    for (const enmarcar of [true, false]) {
      const capa = new Nodo("div");
      const camera = new THREE.PerspectiveCamera(); camera.position.set(0, 1.5, 3); camera.lookAt(0, 1.5, 0); camera.updateMatrixWorld(true);
      const antes = todos.length;
      const v = crearPantallasWeb({ world: new THREE.Scene(), camera, enXR: () => false, cajas: () => [], padre: capa as unknown as HTMLElement });
      v.poner({ id: "p", url, titulo: "t", texto: "", x: 0, y: 1.5, z: 0, ry: 0, ancho: 2, alto: 1.2, enmarcar });
      for (let i = 0; i < 100 && !todos.slice(antes).some((n) => n.className === "web-pantalla"); i++) await new Promise((ok) => setTimeout(ok, 5));
      v.actualizar();
      const el = todos.slice(antes).find((n) => n.className === "web-pantalla")!;
      assert.ok(el, "the screen's element was built");
      assert.equal(el.arbol().some(n => n.className === "web-return"), vale && enmarcar);
      assert.deepEqual(restos(el), vale ? { marcos: enmarcar ? 1 : 0, enlaces: enmarcar ? 1 : 2 } : nada, `${url} enmarcar=${enmarcar}`);
    }
  }
});

for (const en of ["", "monitor"]) test(`Shared navigation and private return on ${en || "standalone screen"}`, async () => {
  const parent = new Nodo("div") as unknown as HTMLElement, world = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(); camera.position.z = 3; camera.updateMatrixWorld(true);
  const view = crearPantallasWeb({ world, camera, enXR: () => false, cajas: () => [], padre: parent });
  const page = { id: "w1", url: BUENAS[0], propia: BUENAS[0], titulo: "A", texto: "", en, marco: "si", fichero: false,
    inicio: 0, compartida: false, x: 0, y: 0, z: 0, ry: 0, ancho: 3, alto: 2 };
  let serie = 0;
  const web = { pantallas: () => [page], control: () => ({ serie }), alCambiar() {} };
  const start = todos.length;
  const app = montarWeb({ web, view: { web: view, vr: { exit: async () => {} } }, padre: parent });
  for (let i = 0; i < 100 && !todos.slice(start).some(n => n.className === "web-pantalla"); i++) await new Promise(ok => setTimeout(ok, 5));
  const frame = () => { app.sincronizar(); view.actualizar(); return todos.slice(start).findLast(n => n.tag === "iframe")!; };
  const first = frame(); assert.ok(first);
  const reset = todos.slice(start).findLast(n => n.className === "web-return")!;
  view.traducir((_, es) => es); assert.equal(reset.textContent, "Reabrir solo para mí");
  view.traducir(en => en); assert.equal(reset.textContent, "Reopen just for me");
  reset.click();
  const privateFrame = frame(); assert.ok(privateFrame !== first); assert.equal(privateFrame.src, page.propia);
  page.compartida = true;
  const shared = frame(); assert.ok(shared !== privateFrame, "sharing restores the advertised address");
  assert.ok(frame() === shared, "operator changes without navigation preserve the frame");
  serie++;
  const reopened = frame(); assert.ok(reopened !== shared, "the operator can reopen the same address");
  assert.ok(frame() === reopened);
  const button = todos.slice(start).findLast(n => n.className === "web-return")!;
  assert.ok(button); button.click();
  const local = frame(); assert.ok(local !== reopened); assert.equal(local.src, page.url);
  assert.deepEqual(local.attrs, first.attrs);
  page.compartida = false;
  assert.ok(frame() !== local);
  assert.equal(world.children.length, 1);
});

test("1b: the card after leaving VR (plaza/web.ts)", () => {
  const padre = new Nodo("div");
  const w = montarWeb({ web: { pantallas: () => [], alCambiar() {} }, view: { web: { poner() {}, quitar() {}, traducir() {}, ids: () => [], alAbrirFuera() {} }, vr: { exit: async () => {} } }, padre: padre as unknown as HTMLElement });
  for (const url of [...MALAS, ...BUENAS]) {
    w.mostrar({ id: "p", url, titulo: "t" } as never);
    assert.deepEqual(restos(padre), { marcos: 0, enlaces: BUENAS.includes(url) ? 1 : 0 }, url);
  }
});

test("1c: the video panel (video-pantalla.ts) — link and player", () => {
  const padre = new Nodo("div");
  const w = montarVideoPantalla({ video: { abierto: () => null, uno: () => null, cerrar() {}, alCambiar() {} }, vr: () => false, nivelBajo: () => false, yo: () => null, padre: padre as unknown as HTMLElement });
  for (const url of [...MALAS, ...BUENAS]) {
    w.mostrar({ id: "v", titulo: "t", proveedor: "enlace", modo: "panel", url, pagina: url, padre: false } as never);
    padre.arbol().find((n) => n.id === "video-reproducir")!.oyentes.click!();
    const vale = BUENAS.includes(url);
    assert.deepEqual(restos(padre), vale ? { marcos: 1, enlaces: 1 } : nada, url);
    w.ocultar();
  }
});

test("1d: a wired link (disparadores/client.ts) opens no window for a bad address", () => {
  const oye: Record<string, (m: Record<string, unknown>) => void> = {};
  const nadaQueHacer: unknown = new Proxy(() => nadaQueHacer, { get: (_o, k) => (k === "on" ? (e: string, f: never) => { oye[e] = f; } : nadaQueHacer), apply: () => nadaQueHacer });
  crearCliente().parts[0]!.setup(nadaQueHacer as never);
  for (const url of MALAS) oye.enlace!({ enlace: url });
  assert.deepEqual(ventanas, []);
  for (const url of BUENAS) oye.enlace!({ enlace: url });
  assert.deepEqual(ventanas, BUENAS);
});

// ---------------------------------------------------------------- 2. statistics and «Objetivo»
const ETIQUETAS = `<img src=x onerror=alert(1)>`;
const sinHtml = (raiz: Nodo) => raiz.arbol().every((n) => n.tag !== "img" && !n.html.includes("onerror"));

test("2a: the statistics block writes a name with tags as text", () => {
  const hud = new Nodo("div");
  pintarDatos(hud as unknown as HTMLElement, [[`Tú: ${ETIQUETAS}`], ["Render: ", { b: ETIQUETAS }]]);
  assert.ok(hud.textContent.includes(`Tú: ${ETIQUETAS}`) && sinHtml(hud), hud.textContent);
  assert.ok(!/hud\.innerHTML|hud\.insertAdjacentHTML/.test(readFileSync("apps/plaza/main.ts", "utf8")));
});

test("2b: «Objetivo» writes every value of the creature as text", () => {
  const caja = new Nodo("div"); caja.id = "objetivo"; body.append(caja);
  const bicho = { key: "k", nombre: ETIQUETAS, coherencia: ETIQUETAS, coherenciaMax: ETIQUETAS, modo: "viva", entrena: true, armadura: ETIQUETAS, total: 0, golpes: 0, decimas: 0 };
  montarObjetivo({ lucha: { criaturas: () => [bicho as never], alCambiar: () => () => {} }, interaccion: { actual: () => ({ feature: "lucha", key: "k", distance: 2 }) } }).pintar();
  assert.equal(caja.arbol().filter((n) => n.textContent === ETIQUETAS && n.tag === "span").length, 1, "the name, as text");
  assert.ok(caja.textContent.includes(`${ETIQUETAS} / ${ETIQUETAS}`) && sinHtml(caja), caja.textContent);
});

// ---------------------------------------------------------------- 4. the conditions of the one exception above: the director's report
const INFORME = "apps/plaza/informe-director.ts";
/** Tries to close the script, the style, an attribute and the tag it lands in. */
const MARCA = `</script></style>"'><zz onzz="1">&`;
/** Made-up results that reach every part of the report. */
function inventados() {
  const hora = "2026-12-30T10:00:00Z";
  return { mundo: "World", fecha: "2026-12-30T10:11:12.000Z", jugadores: [0, 1].map((i) => ({ nombre: `Player ${i}`, informe: {
    formato: "informe@1", verificado: false, generado: hora,
    equipo: { navegador: "n", aparato: "pc", pantalla: "1x1", fps_medios: 60, motor: "m", errores_consola: "e" },
    aventuras: [{ id: "a", titulo: "1 Fishing: the hook", estado: i ? "activa" : "hecha", pasos_hechos: i ? 1 : 3, pasos: 3, puntos: 5, base: 10,
      contadores: { fish: 2 }, filas: [{ etiqueta: "l", texto: "t", valor: 1, resta: 0 }, { etiqueta: "l2", texto: "", valor: 2, resta: 0 }],
      inicio: hora, fin: hora, duracion_s: 1, veces: 1, abandonos: 0, intentos: 1, fallos: 0, ultimo_paso: "s", nota: "n",
      pasos_detalle: [{ n: 0, texto: "s", inicio: hora, fin: hora, duracion_s: 1, intentos: 1, fallos: 0 }] }],
    respuestas: [{ utc: hora, persona: "Ann", pregunta: "q", respuesta: "r" }, { utc: hora, persona: "Ann", pregunta: "q2", respuesta: "r2", prueba: "Q1", veredicto: i ? "no_pasa" : "pasa" }],
    pendientes: [{ aventura: "1 Fishing: the hook", paso: "s2" }, { aventura: "2 Hunt", paso: "not started" }],
  } })) };
}
const GUIONES = /<script\b[^>]*>([\s\S]*?)<\/script>/g;
const ETIQUETAS_DEL_INFORME = "!doctype html head meta title style body p main header div h1 h2 h3 button section script span svg circle text b small ul ol li i details summary table thead tbody tr th td".split(" ");
const ATRIBUTOS_DEL_INFORME = "html lang style charset name content http-equiv class type id hidden viewBox role aria-label cx cy r stroke-dasharray transform x y text-anchor dominant-baseline tabindex scope".split(" ");
/** The page is our markup only, whatever the data says; returns its markup (without style and scripts). */
function revisar(pagina: string, limpia: string, que: string): string {
  const guiones = [...pagina.matchAll(GUIONES)], nuestros = [...limpia.matchAll(GUIONES)];
  assert.equal(guiones.length, 2, que);
  assert.ok(!guiones[0]![1]!.includes("<"), `${que}: the data cannot close its script`);
  const fijo = (s: string) => s.replace(/a\.download="[\w-]*\.json"/, "a.download=NAME");
  assert.equal(fijo(guiones[1]![1]!), fijo(nuestros[1]![1]!), `${que}: the script is ours`);
  assert.match(guiones[1]![1]!, /a\.download="[\w-]*\.json"/, que);
  assert.equal(/<style>[\s\S]*?<\/style>/.exec(pagina)![0], /<style>[\s\S]*?<\/style>/.exec(limpia)![0], que);
  const marcado = pagina.replace(GUIONES, "<script></script>").replace(/<style>[\s\S]*?<\/style>/, "<style></style>");
  for (const [, nombre, resto] of marcado.matchAll(/<\/?([^\s/>]*)([^>]*)>/g)) {
    assert.ok(ETIQUETAS_DEL_INFORME.includes(nombre!), `${que}: <${nombre}>`);
    for (const a of resto!.replace(/="[^"]*"/g, "").split(/[\s/]+/).filter(Boolean)) assert.ok(ATRIBUTOS_DEL_INFORME.includes(a), `${que}: ${a} in <${nombre}>`);
  }
  for (const [, v] of marcado.matchAll(/\sstyle="([^"]*)"/g)) assert.match(v!, /^(?:width:\d+%|--escala-texto:[\d.]+)$/, que);
  assert.deepEqual(marcado.match(/http-equiv="[^>]*>/g), [`http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">`], que);
  assert.match(marcado, /<p>\d+ of \d+<\/p>/, `${que}: the totals are numbers`);
  return marcado;
}

test("4a: the exception is one use in one file — one generator, an empty sandbox, no other way into the frame", () => {
  const s = readFileSync(INFORME, "utf8");
  assert.deepEqual(usos(INFORME, s).map((u) => u.trozo), ["pagina"]);
  assert.match(s, /^import \{ htmlDirector \} from "\.\/informe-html\.ts";$/m);
  assert.deepEqual(s.match(/\bpagina\s*\+?=(?!=)[^;,(]*/g), ['pagina = ""', "pagina = htmlDirector"]);
  assert.deepEqual(s.match(/\bsrcdoc\b[^;]*/g), ["srcdoc = pagina", 'srcdoc = ""']);
  assert.deepEqual(s.match(/.*\bsandbox\b.*/g)?.map((l) => l.trim()), ['marco.setAttribute("sandbox", "");']);
  assert.doesNotMatch(s, /allow-|innerHTML|outerHTML|insertAdjacentHTML|HTMLUnsafe|createContextualFragment|document\.write|contentWindow|contentDocument|\.src\s*=/);
  for (const [fichero, malo] of [["apps/plaza/informe.ts", "marco.srcdoc = pagina;"], [INFORME, "a.srcdoc = pagina;\nb.srcdoc = pagina;"], [INFORME, "marco.srcdoc = nombre;"]])
    assert.equal(sobran(usos(fichero!, malo!)).length, 1, `${fichero}: ${malo}`);
});

test("4b: every field of the report, text or number, stays data", () => {
  const pintar = (d: unknown) => htmlDirector(d as never, "", 1.5);
  const limpia = pintar(inventados());
  revisar(limpia, limpia, "clean");
  const hojas = (v: unknown, ruta: string[] = []): string[][] => (v && typeof v === "object" ? Object.entries(v).flatMap(([k, x]) => hojas(x, [...ruta, k])) : [ruta]);
  const con = (ruta: string[], valor: unknown) => { const d = inventados(); let o: any = d; for (const k of ruta.slice(0, -1)) o = o[k]; o[ruta.at(-1)!] = valor; return d; };
  const valorEn = (ruta: string[]) => ruta.reduce((o: any, k) => o[k], inventados() as any);
  const vistos = new Set<string>();
  for (const ruta of hojas(inventados())) {
    // a number is also tried wrapped in a list: it prints the same text and is not a number either
    for (const valor of typeof valorEn(ruta) === "number" ? [MARCA, [MARCA]] : [MARCA])
      if (revisar(pintar(con(ruta, valor)), limpia, ruta.join(".")).includes("&#60;zz")) vistos.add(ruta.at(-1) === "fish" ? "contadores" : ruta.at(-1)!);
  }
  // the walk did reach the visible fields: they are there, escaped
  for (const campo of ["mundo", "nombre", "titulo", "persona", "pregunta", "respuesta", "prueba", "veredicto", "aventura", "paso", "etiqueta", "texto", "valor", "contadores", "puntos", "base", "pasos_hechos"])
    assert.ok(vistos.has(campo), campo);
  const claves = inventados(); claves.jugadores[0]!.informe.aventuras[0]!.contadores = { [MARCA]: MARCA } as never;
  assert.ok(revisar(pintar(claves), limpia, "a counter's name").includes("&#60;zz"));
});

test("4c: the director's panel — an empty sandbox, only the generator's page in the frame, and the download is that page", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const ficheros: Blob[] = [], sueltas: string[] = [];
  t.mock.method(URL, "createObjectURL", (b: Blob) => { ficheros.push(b); return "blob:prueba"; });
  t.mock.method(URL, "revokeObjectURL", (u: string) => { sueltas.push(u); });
  Object.assign(doc.documentElement.style, { getPropertyValue: () => "" });
  let llegar!: (d: { generado: string; jugadores: unknown[] }) => void, respuesta: { ok: boolean; why?: string } = { ok: true };
  const panel = crearInformeDirector({ fuente: { pedir: () => respuesta, alLlegar: (fn) => { llegar = fn; return () => {}; } }, mundo: () => MARCA });
  const dlg = body.arbol().find((n) => n.id === "informe-director")!;
  const marco = dlg.arbol().find((n) => n.tag === "iframe")!, bajar = dlg.arbol().find((n) => n.tag === "button" && n.textContent === "Download report")!;
  const datos = inventados(); datos.jugadores[0]!.nombre = MARCA;
  const enlace = () => pulsados.filter((n) => n.tag === "a").at(-1)!;

  panel.abrir();
  assert.deepEqual([marco.attrs, marco.srcdoc, bajar.disabled], [{ sandbox: "" }, "", true]);
  llegar({ generado: datos.fecha, jugadores: datos.jugadores });
  assert.equal(marco.srcdoc, htmlDirector({ mundo: MARCA, fecha: datos.fecha, jugadores: datos.jugadores as never }, "", 1));
  assert.equal(ficheros.length, 0, "opening saves nothing");
  bajar.click();
  assert.deepEqual([enlace().href, enlace().download], ["blob:prueba", "group-report-2026-12-30T101112.html"]);
  assert.ok(!body.arbol().includes(enlace()), "the link does not stay in the page");
  assert.equal(ficheros[0]!.type, "text/html;charset=utf-8");
  assert.equal(await ficheros[0]!.text(), marco.srcdoc);
  t.mock.timers.tick(10_000);
  assert.deepEqual(sueltas, ["blob:prueba"]);

  panel.descargar(); llegar({ generado: `../..${MARCA}.exe`, jugadores: datos.jugadores });
  assert.match(enlace().download, /^group-report-[\w-]*\.html$/);
  assert.equal(ficheros.length, 2);
  llegar({ generado: datos.fecha, jugadores: datos.jugadores });
  assert.equal(ficheros.length, 2, "one request, one file");
  panel.descargar(); panel.cerrar(); llegar({ generado: datos.fecha, jugadores: datos.jugadores });
  respuesta = { ok: false, why: MARCA }; panel.descargar(); llegar({ generado: datos.fecha, jugadores: datos.jugadores });
  assert.equal(ficheros.length, 2, "nothing is saved after closing or a refusal");
  assert.deepEqual(marco.attrs, { sandbox: "" });
});
