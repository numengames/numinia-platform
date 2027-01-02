// The drawing pieces that almost no world uses on entering (the beacons' beam, the web screens, the ancestors' hall, pictures/videos/sounds,
// the fusers of loaded models, the dice's fall) are not in the first load: each one's code arrives with its first use, and what a page asks
// while it loads is not lost. The faces are tested here with a fake chunk; the last test builds the page and looks at the start files.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
// @ts-ignore plain .mjs tools
import { construir, medirArranque } from "../tools/tamano.mjs";
import { pantallasWebDiferidas } from "../packages/render/src/web-diferida.ts";
import { salonDiferido } from "../packages/render/src/ancestros-diferido.ts";
import { sePuedeReproducir } from "../packages/render/src/medios-reproducir.ts";
import type { PantallaVista } from "../packages/render/src/web.ts";

const pantalla = (id: string, url = "https://numinia.com"): PantallaVista => ({ id, url, titulo: id, texto: "", x: 0, y: 1, z: 0, ry: 0, ancho: 2, alto: 1, enmarcar: true });
const esperar = () => new Promise<void>((r) => setTimeout(r, 0));

/** A fake web.ts: records what the real screens would be told. */
function fingirWeb() {
  const llamadas: string[] = [], oyentes = new Set<(p: PantallaVista) => void>();
  let creadas = 0;
  const real = {
    poner: (p: PantallaVista) => { llamadas.push(`poner ${p.id}`); },
    quitar: (id: string) => { llamadas.push(`quitar ${id}`); },
    ids: () => ["real"], actualizar: () => { llamadas.push("actualizar"); }, paneles: () => [{ id: "panel" }], estado: () => [{ id: "e" }],
    alAbrirFuera: (f: (p: PantallaVista) => void) => { oyentes.add(f); return () => { oyentes.delete(f); }; },
    puntoEnPantalla: () => ({ x: 1, y: 2 }), botonMundo: () => ({ x: 1, y: 2, z: 3 }), agujero: true,
  };
  return { llamadas, oyentes, real, creadas: () => creadas, traer: async () => ({ crearPantallasWeb: () => { creadas++; return real as never; } }) };
}

test("web screens: nothing is fetched until the first screen; what is asked while the chunk loads reaches it, in its final shape", async () => {
  const f = fingirWeb();
  let pedidos = 0;
  const cara = pantallasWebDiferidas({} as never, () => { pedidos++; return f.traer(); });
  assert.deepEqual([cara.ids(), cara.estado(), cara.paneles(), cara.puntoEnPantalla("a", 1, 1), cara.botonMundo("a"), cara.agujero], [[], [], [], null, null, false]);
  cara.actualizar(); cara.quitar("nunca");
  await esperar();
  assert.equal(pedidos, 0, "no screen, no chunk");
  const oyente = (_: PantallaVista) => {}, otro = (_: PantallaVista) => {};
  const quita = cara.alAbrirFuera(oyente); cara.alAbrirFuera(otro)();
  cara.poner(pantalla("a")); cara.poner(pantalla("b")); cara.poner(pantalla("a", "https://numen.games")); cara.quitar("b");
  assert.deepEqual(cara.ids(), ["a"], "while it loads the face knows what is wanted: the last ask wins and a quitar cancels");
  await esperar();
  assert.equal(pedidos, 1); assert.equal(f.creadas(), 1);
  assert.deepEqual(f.llamadas, ["poner a"], "the real screens are told once, with the final shape");
  assert.deepEqual([...f.oyentes], [oyente], "the listener asked for before is registered for real; the one taken away is not");
  assert.deepEqual([cara.ids(), cara.paneles(), cara.estado(), cara.agujero], [["real"], [{ id: "panel" }], [{ id: "e" }], true], "from now on the real answers");
  cara.poner(pantalla("c")); cara.quitar("c"); cara.actualizar();
  assert.deepEqual(f.llamadas.slice(1), ["poner c", "quitar c", "actualizar"]);
  assert.deepEqual([cara.puntoEnPantalla("a", 1, 1), cara.botonMundo("a")], [{ x: 1, y: 2 }, { x: 1, y: 2, z: 3 }]);
  const quita2 = cara.alAbrirFuera(otro); assert.ok(f.oyentes.has(otro)); quita2(); assert.ok(!f.oyentes.has(otro));
  quita(); assert.equal(f.oyentes.size, 0, "the unsubscribe of a listener made while loading takes it away once registered");
});

test("web screens: a listener taken away while the chunk still loads is never registered; a failed fetch is tried again with the next screen", async () => {
  const f = fingirWeb();
  let falla = true, pedidos = 0;
  const avisos: string[] = [], aviso = console.warn; console.warn = (...a: unknown[]) => { avisos.push(a.join(" ")); };
  try {
    const cara = pantallasWebDiferidas({} as never, () => { pedidos++; return falla ? Promise.reject(new Error("offline")) : f.traer(); });
    const quita = cara.alAbrirFuera(() => {}); cara.poner(pantalla("a")); quita();
    await esperar(); await esperar();
    assert.equal(pedidos, 1); assert.ok(avisos.some((a) => a.includes("offline")), "the failure is said");
    assert.deepEqual(cara.ids(), ["a"], "the screen is still wanted");
    falla = false; cara.poner(pantalla("b"));
    await esperar(); await esperar();
    assert.equal(pedidos, 2); assert.deepEqual(f.llamadas, ["poner a", "poner b"]); assert.equal(f.oyentes.size, 0);
  } finally { console.warn = aviso; }
});

/** A fake ancestros.ts. */
function fingirSalon() {
  const llamadas: string[] = [];
  const real = {
    muros: (l: unknown[]) => { llamadas.push(`muros ${l.length}`); }, hologramas: (l: unknown[]) => { llamadas.push(`hologramas ${l.length}`); }, paneles: (l: unknown[]) => { llamadas.push(`paneles ${l.length}`); },
    dice: (id: string, t: string, ms?: number) => { llamadas.push(`dice ${id} ${t} ${ms}`); }, actualizar: (dt: number) => { llamadas.push(`actualizar ${dt}`); },
    ocupado: () => true, contar: () => ({ muros: 4, techo: true, luz: true, hologramas: 1, paneles: 2, encendidos: 1, placas: 0 }), rumboDe: () => 90,
  };
  return { llamadas, traer: async () => ({ crearSalon: () => real as never }) };
}
const holo = (id: string) => ({ id, nombre: id, x: 0, y: 0, z: 0, rumbo: 0, encendido: false });

test("the hall: empty lists fetch nothing; the first wall, hologram or panel does, and what was said meanwhile is said then", async () => {
  const f = fingirSalon();
  let pedidos = 0;
  const cara = salonDiferido({} as never, () => { pedidos++; return f.traer(); });
  cara.muros([]); cara.hologramas([]); cara.paneles([]); cara.dice("h1", "hola"); cara.actualizar(0.1, null);
  await esperar();
  assert.equal(pedidos, 0, "a world with no hall never fetches it");
  assert.deepEqual([cara.ocupado(null), cara.contar(), cara.rumboDe("h1")], [false, { muros: 0, techo: false, luz: false, hologramas: 0, paneles: 0, encendidos: 0, placas: 0 }, null]);
  cara.muros([{ id: "m", x0: 0, y0: 0, z0: 0, x1: 1, y1: 1, z1: 1 }]);
  cara.hologramas([holo("h1")]);
  cara.dice("h1", "hola", 500); cara.dice("otro", "nadie");
  cara.muros([{ id: "m", x0: 0, y0: 0, z0: 0, x1: 2, y1: 1, z1: 1 }]); cara.paneles([]);
  await esperar();
  assert.equal(pedidos, 1);
  assert.deepEqual(f.llamadas, ["muros 1", "hologramas 1", "dice h1 hola 500"], "the last list of each kind, then the words said while loading to a hologram that exists");
  cara.actualizar(0.5, null); cara.muros([]); cara.dice("h1", "otra", undefined);
  assert.deepEqual(f.llamadas.slice(3), ["actualizar 0.5", "muros 0", "dice h1 otra undefined"], "once loaded, even an empty list is the real one's to handle");
  assert.deepEqual([cara.ocupado(null), cara.contar().muros, cara.rumboDe("h1")], [true, 4, 90]);
});

test("the hall: a list emptied while the chunk loads is handed over empty; a failed fetch is tried again with the next list", async () => {
  const f = fingirSalon();
  let falla = true, pedidos = 0;
  const avisos: string[] = [], aviso = console.warn; console.warn = (...a: unknown[]) => { avisos.push(a.join(" ")); };
  try {
    const cara = salonDiferido({} as never, () => { pedidos++; return falla ? Promise.reject(new Error("offline")) : f.traer(); });
    cara.hologramas([holo("h1")]); cara.hologramas([]); await esperar(); await esperar();
    assert.equal(pedidos, 1); assert.ok(avisos.some((a) => a.includes("offline")));
    falla = false; cara.paneles([{ id: "p", titulo: "t", lineas: [], x: 0, y: 0, z: 0, rumbo: 0 }]);
    await esperar(); await esperar();
    assert.equal(pedidos, 2); assert.deepEqual(f.llamadas, ["hologramas 0", "paneles 1"]);
  } finally { console.warn = aviso; }
});

test("which files the browser can play is answered without the media code (medios-reproducir.ts)", () => {
  assert.equal(sePuedeReproducir("mp3"), false, "no document in this test: nothing plays");
  const docAntes = (globalThis as { document?: unknown }).document;
  (globalThis as { document?: unknown }).document = { createElement: (t: string) => ({ canPlayType: (m: string) => (t === "audio" && m === "audio/mpeg" ? "probably" : "") }) };
  try {
    assert.equal(sePuedeReproducir("mp3"), true); assert.equal(sePuedeReproducir("ogg"), false); assert.equal(sePuedeReproducir("webm"), false);
    assert.equal(sePuedeReproducir("glb"), true, "an extension it has no rule for is not refused");
  } finally { if (docAntes === undefined) delete (globalThis as { document?: unknown }).document; else (globalThis as { document?: unknown }).document = docAntes; }
});

test("the production page leaves the drawing pieces out of the first load and still ships them as chunks", () => {
  const out = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "dibujo-diferido-"));
  try {
    construir(out);
    const inicio = new Set((medirArranque(out) as { ficheros: { nombre: string }[] }).ficheros.map((f) => f.nombre));
    const assets = readdirSync(join(out, "assets"));
    for (const modulo of ["rayo", "web", "ancestros", "medios", "fundir", "fundir-quietos", "dados-3d"]) {
      const trozo = assets.find((a) => new RegExp(`^${modulo}-[\\w-]{8}\\.js$`).test(a));
      assert.ok(trozo, `${modulo}: its chunk exists (${assets.filter((a) => a.includes(modulo)).join(", ") || "none"})`);
      assert.ok(!inicio.has(trozo!), `${modulo}: and the page does not fetch it before the first frame`);
    }
  } finally { rmSync(out, { recursive: true, force: true }); }
});
