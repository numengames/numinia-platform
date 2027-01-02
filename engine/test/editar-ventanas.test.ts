// A4: «Edit interface» knows the floating windows. Pure parts: the table of windows (ids must be the ones the windows keep their spot under),
// where a spot comes from, the silhouette (size, arrow keys), and the player's layer from outside a window (keep, back, reset) which tells
// the open windows. The panel itself (apps/plaza/edicion.ts) is checked in the browser by tools/e2e-piernas/editar-ventanas.mjs.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { VENTANAS, ORIGEN_SITIO, tamanoSilueta, dentroDePantalla, pasoSilueta, PASO_DISPOSICION } from "../packages/client/src/disposicion.ts";
import { alCambiarSitioJugador, guardarSitioJugador, quitarSitioJugador, quitarSitiosJugador, sitioDelJugador, sitioEnEfecto, PREFIJO_CLAVE } from "../apps/plaza/arrastrar.ts";
import { aFraccion, aPixeles } from "../packages/feature/src/sitios.ts";

const guardados = new Map<string, string>();
const def = (k: string, v: unknown): void => { Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true }); };
def("localStorage", {
  getItem: (k: string) => guardados.get(k) ?? null, setItem: (k: string, v: string) => { guardados.set(k, v); }, removeItem: (k: string) => { guardados.delete(k); },
  get length() { return guardados.size; }, key: (i: number) => [...guardados.keys()][i] ?? null,
});
const V = { w: 1280, h: 720 };
beforeEach(() => { guardados.clear(); });

test("the list names the ten windows, in order, with ids unique and valid for the world's layer", () => {
  assert.deepEqual(VENTANAS.map((v) => v.es), ["Frases", "Gente", "Tú", "Mochila", "Avisos", "Mapa grande", "Teclas y ayuda", "Libro", "Ajustes", "Conversación"]);
  assert.equal(new Set(VENTANAS.map((v) => v.id)).size, 10);
  for (const v of VENTANAS) { assert.match(v.id, /^[a-z0-9][a-z0-9_.-]{0,40}$/); assert.ok(v.en && v.ancho > 0 && v.alto > 0); }
});

test("every id of the list is a window of the page: built by crearDialogo or kept under that key by the book, Settings or the conversation box", () => {
  const fuentes = ["frases", "gente", "ficha", "inventario", "avisos", "mapa", "main", "misiones", "menu-ajustes-ui", "dialogo"].map((n) => readFileSync(new URL(`../apps/plaza/${n}.ts`, import.meta.url), "utf8")).join("\n");
  for (const v of VENTANAS) assert.ok(fuentes.includes(`id: "${v.id}"`) || fuentes.includes(`numinia.panel.${v.id}"`), `no window of the page is called «${v.id}»`);
});

test("a spot says where it comes from: the player's, else the world's, else the engine's", () => {
  const a = { fx: 0.1, fy: 0.2 }, b = { fx: 0.9, fy: 0.9 };
  assert.equal(sitioEnEfecto(a, b).capa, "jugador");
  assert.equal(sitioEnEfecto(null, b).capa, "mundo");
  assert.equal(sitioEnEfecto(null, undefined).capa, "motor");
  assert.deepEqual(Object.keys(ORIGEN_SITIO).sort(), ["jugador", "motor", "mundo"]);
  assert.equal(ORIGEN_SITIO.motor.es, "el del motor"); assert.equal(ORIGEN_SITIO.mundo.es, "el del mundo"); assert.equal(ORIGEN_SITIO.jugador.es, "el tuyo");
});

test("the silhouette has the window's real size when it can be measured, the table's when not, and never more than the screen", () => {
  assert.deepEqual(tamanoSilueta({ w: 384, h: 560 }, { w: 360, h: 320 }, V), { w: 384, h: 560 });
  assert.deepEqual(tamanoSilueta(null, { w: 360, h: 320 }, V), { w: 360, h: 320 });
  assert.deepEqual(tamanoSilueta({ w: 0, h: 0 }, { w: 360, h: 320 }, V), { w: 360, h: 320 });
  assert.deepEqual(tamanoSilueta({ w: NaN, h: 10 }, { w: 360, h: 320 }, V), { w: 360, h: 320 });
  assert.deepEqual(tamanoSilueta({ w: 1000, h: 900 }, { w: 1, h: 1 }, V), { w: 1000, h: 720 });
});

test("arrow keys move the silhouette by 10 px (Shift 50) and keep it whole on screen; other keys are not theirs", () => {
  const caja = { w: 400, h: 300 };
  assert.deepEqual(pasoSilueta({ x: 100, y: 100 }, "ArrowRight", false, caja, V), { x: 100 + PASO_DISPOSICION, y: 100 });
  assert.deepEqual(pasoSilueta({ x: 100, y: 100 }, "ArrowUp", true, caja, V), { x: 100, y: 50 });
  assert.deepEqual(pasoSilueta({ x: 3, y: 0 }, "ArrowLeft", false, caja, V), { x: 0, y: 0 });
  assert.deepEqual(pasoSilueta({ x: 880, y: 420 }, "ArrowDown", true, caja, V), { x: 880, y: 420 });
  assert.deepEqual(pasoSilueta({ x: 880, y: 420 }, "ArrowRight", true, caja, V), { x: 880, y: 420 });
  assert.equal(pasoSilueta({ x: 10, y: 10 }, "Enter", false, caja, V), null);
  assert.equal(pasoSilueta({ x: 10, y: 10 }, "a", false, caja, V), null);
  assert.deepEqual(dentroDePantalla(-30, 9999, caja, V), { x: 0, y: 420 });
  assert.deepEqual(dentroDePantalla(50, 50, { w: 2000, h: 2000 }, V), { x: 0, y: 0 }); // bigger than the screen: against the corner
});

test("keeping the silhouette stores the spot as fractions under numinia.panel.<id>; the window opens where the silhouette was", () => {
  const caja = { w: 400, h: 300 };
  const s = aFraccion(880, 420, caja, V);                  // the bottom-right corner
  guardarSitioJugador("gente", s);
  assert.deepEqual(JSON.parse(guardados.get("numinia.panel.gente")!), { fx: 1, fy: 1 });
  assert.deepEqual(sitioDelJugador("gente", caja, V), { fx: 1, fy: 1 });
  assert.deepEqual(aPixeles(sitioDelJugador("gente", caja, V)!, caja, V), { x: 880, y: 420 });
  assert.equal(sitioDelJugador("frases", caja, V), null);
  guardarSitioJugador("frases", { fx: 7, fy: -3 });        // never outside 0..1
  assert.deepEqual(sitioDelJugador("frases", caja, V), { fx: 1, fy: 0 });
});

test("«Back» removes only that window's spot and tells the open windows; «Reset» removes every window's spot and nothing else", () => {
  let avisos = 0; const parar = alCambiarSitioJugador(() => { avisos++; });
  guardarSitioJugador("gente", { fx: 0, fy: 0 }); guardarSitioJugador("libro", { fx: 1, fy: 1 }); guardarSitioJugador("dialogo", { fx: 0.5, fy: 0.5 });
  guardados.set("numinia.ui.disposicion", "{\"mov\":{},\"oculto\":[]}"); guardados.set("numinia.panel.nueva-del-futuro", "{\"fx\":0,\"fy\":0}");
  assert.equal(avisos, 3);
  quitarSitioJugador("gente");
  assert.equal(avisos, 4);
  assert.equal(guardados.has("numinia.panel.gente"), false); assert.equal(guardados.has("numinia.panel.libro"), true);
  const n = quitarSitiosJugador(VENTANAS.map((v) => v.id));
  assert.equal(n, 3, "libro, dialogo and the window the list does not know");
  assert.equal(avisos, 5);
  assert.deepEqual([...guardados.keys()], ["numinia.ui.disposicion"], "the frames' layout is not a window's spot");
  parar(); quitarSitioJugador("libro"); assert.equal(avisos, 5, "a listener that stopped hears nothing");
  assert.ok(PREFIJO_CLAVE.endsWith("."));
});

test("a bad value kept on the device reads as no spot; a listener that throws never stops the others", () => {
  guardados.set("numinia.panel.gente", "{no json");
  assert.equal(sitioDelJugador("gente", { w: 100, h: 100 }, V), null);
  guardados.set("numinia.panel.gente", JSON.stringify({ x: 100, y: 50 })); // the old px form is read as fractions, not rewritten from here
  assert.ok(sitioDelJugador("gente", { w: 400, h: 300 }, V));
  assert.equal(guardados.get("numinia.panel.gente"), JSON.stringify({ x: 100, y: 50 }));
  let oyo = false; const a = alCambiarSitioJugador(() => { throw new Error("boom"); }), b = alCambiarSitioJugador(() => { oyo = true; });
  quitarSitioJugador("gente"); a(); b();
  assert.ok(oyo);
});
