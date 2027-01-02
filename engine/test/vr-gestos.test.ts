// VRA1: «Gestos» and «Ir» in the headset's wrist menu. First the pure rows (apps/plaza/gestos-vr-logica.ts), then
// the menu itself, built by xr-menu.ts from a fake `__numinia` and a fake panel: what the rows say, what a press asks, what comes back. No browser,
// no headset: a press here is a call of the very functions the wheel and the computer's «Ir a su lado» call. The real thing (a ray and a trigger on
// a headset) is the QA mission «vr-gesto» / «vr-ir».
import { test } from "node:test";
import assert from "node:assert/strict";
import { GESTOS_VR_MAX, favoritosVR, filaEntradaGestosVR, hayGestosVR, respuestaGestoVR, vistaGestosVR } from "../apps/plaza/gestos-vr-logica.ts";
import { montarMenuVR } from "../apps/plaza/xr-menu.ts";
import { FAVORITOS_INICIALES, GESTOS, GRUPOS, MOVIMIENTOS, PARAR } from "../features/gestos/movimientos.ts";
import { PORCIONES } from "../packages/client/src/rueda.ts";
import { crearRegistro, type Marcador } from "../packages/client/src/mapa.ts";
import { MANDOS_VR } from "../packages/render/src/vr-mandos-tabla.ts";
import { fijarIdioma } from "../packages/feature/src/idioma.ts";

(globalThis as unknown as { document: unknown }).document = { documentElement: { lang: "es" } }; // «Gente» reads the page's language from the document
fijarIdioma("es");

const LISTA = MOVIMIENTOS.map((m) => ({ id: m.id, nombre: m.nombre, grupo: m.grupo }));
const GRUPOS_VR = GRUPOS.map((g) => ({ id: g.id, nombre: g.nombre }));

// ── the pure rows ───────────────────────────────────────────────────────────────────────────────────────────────────
test("gestures: the headset shows the wheel's own eight, from the wheel's own list and limit", () => {
  assert.equal(GESTOS_VR_MAX, PORCIONES); assert.equal(GESTOS_VR_MAX, 8);
  assert.equal(FAVORITOS_INICIALES.length, 8, "the wheel starts with eight");
  const v = vistaGestosVR({ favoritos: [...FAVORITOS_INICIALES], lista: LISTA, grupos: GRUPOS_VR, haciendo: null });
  assert.deepEqual(v.filas.map((f) => f.id), [...FAVORITOS_INICIALES], "the same ids in the same order");
  for (const f of v.filas) { assert.ok(GESTOS.includes(f.id), `${f.id} is a gesture the server takes`); assert.notEqual(f.id, PARAR); assert.equal(f.boton, "Hacer"); assert.equal(f.parar, false); assert.equal(f.ancho, 200); }
  assert.equal(v.titulo, "Gestos");
  assert.equal(v.filas[0]!.texto, LISTA.find((m) => m.id === FAVORITOS_INICIALES[0])!.nombre, "a row is named as the wheel names it");
  assert.equal(v.filas[0]!.detalle, GRUPOS_VR.find((g) => g.id === LISTA.find((m) => m.id === FAVORITOS_INICIALES[0])!.grupo)!.nombre, "and says its group");
});

test("gestures: an empty slot, an unknown id and a repeated id are skipped, and never more than eight are shown", () => {
  assert.deepEqual(favoritosVR(["saludar", null, "no-existe", "saludar", "bailar"], LISTA).map((m) => m.id), ["saludar", "bailar"]);
  const muchos = MOVIMIENTOS.map((m) => m.id);
  assert.ok(muchos.length > 8, "there are more moves than slots");
  assert.equal(favoritosVR(muchos, LISTA).length, 8, "the wheel has eight slots");
  assert.equal(favoritosVR(muchos, LISTA, 3).length, 3);
  assert.deepEqual(favoritosVR([], LISTA), []);
  assert.deepEqual(favoritosVR([null, null], LISTA), []);
});

test("gestures: the move being made offers «Stop»; one that is not a favourite gets a row of its own on top; an unknown one adds nothing", () => {
  const favs = [...FAVORITOS_INICIALES];
  const a = vistaGestosVR({ favoritos: favs, lista: LISTA, grupos: GRUPOS_VR, haciendo: "bailar" });
  assert.equal(a.filas.length, 8); const bailar = a.filas.find((f) => f.id === "bailar")!;
  assert.deepEqual([bailar.boton, bailar.parar, bailar.detalle], ["Parar", true, "Lo haces ahora"]);
  assert.equal(a.filas.filter((f) => f.parar).length, 1, "only the one being made says «Stop»");
  const fuera = MOVIMIENTOS.find((m) => !favs.includes(m.id))!;
  const b = vistaGestosVR({ favoritos: favs, lista: LISTA, grupos: GRUPOS_VR, haciendo: fuera.id });
  assert.equal(b.filas.length, 9); assert.equal(b.filas[0]!.id, fuera.id); assert.equal(b.filas[0]!.parar, true, "so a person can always end what they are doing");
  const c = vistaGestosVR({ favoritos: favs, lista: LISTA, grupos: GRUPOS_VR, haciendo: "no-existe" });
  assert.equal(c.filas.length, 8);
});

test("gestures: with no favourites it says where to choose them; the entry row names the first three", () => {
  const v = vistaGestosVR({ favoritos: [null, null, null, null, null, null, null, null], lista: LISTA, grupos: GRUPOS_VR, haciendo: null });
  assert.deepEqual(v.filas, []); assert.match(v.vacio, /rueda/); assert.match(v.vacio, /ordenador o el móvil/);
  const e = filaEntradaGestosVR(favoritosVR(FAVORITOS_INICIALES, LISTA));
  assert.equal(e.texto, "Gestos"); assert.equal(e.boton, "Abrir");
  const tres = FAVORITOS_INICIALES.slice(0, 3).map((id) => LISTA.find((m) => m.id === id)!.nombre).join(" · ");
  assert.equal(e.detalle, `${tres} …`, "three names, then «…» because there are more");
  assert.match(filaEntradaGestosVR([]).detalle, /Elige tus favoritos/);
});

test("gestures: English words come from the same rows", () => {
  fijarIdioma("en");
  try {
    const v = vistaGestosVR({ favoritos: ["saludar", "bailar"], lista: LISTA, grupos: GRUPOS_VR, haciendo: "bailar" });
    assert.equal(v.titulo, "Gestures"); assert.deepEqual(v.filas.map((f) => f.boton), ["Do", "Stop"]); assert.equal(v.filas[1]!.detalle, "You are doing it now");
    assert.equal(filaEntradaGestosVR([]).boton, "Open");
    assert.equal(respuestaGestoVR({ ok: true }, "parar").nota, "You stop");
    assert.equal(respuestaGestoVR({ ok: true }, { nombre: "Dance" }).nota, "Doing: Dance");
  } finally { fijarIdioma("es"); }
});

test("gestures: what the page answered becomes the headset's note; the menu closes only when the gesture went", () => {
  assert.deepEqual(respuestaGestoVR({ ok: true }, { nombre: "Saludar" }), { nota: "Haces: Saludar", cerrar: true });
  assert.deepEqual(respuestaGestoVR({ ok: true }, "parar"), { nota: "Paras", cerrar: true });
  assert.deepEqual(respuestaGestoVR({ ok: false, why: "Espera un momento: un movimiento por segundo." }, { nombre: "Saludar" }), { nota: "Espera un momento: un movimiento por segundo.", cerrar: false });
});

test("gestures: offered only where the server carries the piece and the world does not hide it from the interface", () => {
  const con = { features: [{ id: "gestos" }, { id: "impulso" }] };
  assert.equal(hayGestosVR(con, false), true);
  assert.equal(hayGestosVR(con, true), false, "interfaz.ocultar hides the touch button; it hides the wrist row too");
  assert.equal(hayGestosVR({ features: [{ id: "impulso" }] }, false), false, "a server without the piece");
  assert.equal(hayGestosVR(null, false), false, "before the catalog arrives");
  assert.equal(hayGestosVR(undefined, false), false);
});

// ── the menu, built from a fake page ───────────────────────────────────────────────────────────────────────────────────────
type Boton = { texto?: string; accion: () => void; estilo?: string; ancho?: number };
type FilaMenu = { texto: string; detalle?: string; icono?: string; botones?: Boton[] };
type Cont = { tipo: string; titulo?: string; vacio?: string; nota?: string; filas: FilaMenu[] };
const reg = crearRegistro();
const marc = (id: string, tipo: string, nombre: string, x: number, z: number): Marcador => ({ id, tipo, nombre, x, z } as Marcador);
const MARCADORES: Marcador[] = [marc("tu", "tu", "Tú", 0, 0), marc("p7", "persona", "Ana", -5, 0), marc("p9", "agente", "Lía", 0, -12), marc("c:farol:f1", "objeto", "Farol", 0.2, 0)];

function montar(o: { catalogo?: { features: { id: string }[] } | null; ocultos?: boolean; favoritos?: (string | null)[]; haciendo?: string | null; rechazar?: string; viajes?: boolean; nadie?: boolean } = {}) {
  let proveedor: { contenido(v: string): Cont } | null = null;
  const notas: string[] = [], hechos: string[] = [], paradas: number[] = [], idos: number[] = [], balizas: string[] = [], cerrados: number[] = [], vistas: string[] = [];
  const vr = { iconos() {}, nota: (t: string) => notas.push(t), relojEstado() {}, onPulsa() {}, onReloj() {}, exit: async () => {}, menuProveedor: (p: typeof proveedor) => { proveedor = p; },
    menu: { abierto: false, cerrar: () => { cerrados.push(1); return true; }, ir: (v: string) => { vistas.push(v); }, pintar() {} } };
  const res = (): { ok: boolean; why?: string } => (o.rechazar ? { ok: false, why: o.rechazar } : { ok: true });
  const n = {
    ajustes: { lista: () => [], set() {} },
    session: { entity: 1, selfPosition: () => ({ x: 0, z: 0 }), remotePositions: () => [{ id: 7, x: -5, z: 0 }, { id: 9, x: 0, z: -12 }],
      features: { catalog: o.catalogo === undefined ? { features: [{ id: "gestos" }, { id: "impulso" }] } : o.catalogo, cards: () => [] } },
    gestos: { lista: MOVIMIENTOS, grupos: GRUPOS, hacer: (id: string) => { hechos.push(id); return res(); }, parar: () => { paradas.push(1); return res(); } },
    rueda: { estado: () => ({ favoritos: o.favoritos ?? [...FAVORITOS_INICIALES] }) },
    view: { avatares: () => ({ lista: [{ id: "yo", movimiento: o.haciendo ?? null }, { id: 7, movimiento: "saludar" }] }), cam: { yaw: () => 0 }, beacon: (x: number, z: number, nombre: string) => { balizas.push(`${nombre}@${x},${z}`); } },
    gente: {}, ia: { de: (q: number) => (q === 9 ? { nombre: "Lía" } : null) },
    viajar: { activo: () => o.viajes !== false, ir: (q: number) => { idos.push(q); return { ok: true }; }, pedirGente: () => ({ ok: true }), estado: { gente: o.nadie ? [] : [{ quien: 7, nombre: "Ana" }], todos: o.nadie ? 0 : 1, pedida: true } },
    mapa: { marcadores: () => MARCADORES, tipo: (t: string) => reg.tipo(t) },
  };
  const menu = montarMenuVR({ vr: vr as never, n: () => n, ciudadUrl: null, linea: () => "", retrato: () => null, puedeConstruir: () => false, nombre: () => "Tú", gestosOcultos: () => !!o.ocultos } as never);
  const vista = (v: string): Cont => proveedor!.contenido(v);
  return { vista, menu, notas, hechos, paradas, idos, balizas, cerrados, vistas };
}
const pulsar = (f: FilaMenu | undefined, i = 0): void => { assert.ok(f, "the row exists"); const b = f!.botones?.[i]; assert.ok(b, `the row «${f!.texto}» has button ${i}`); if (b!.estilo !== "desactivado") b!.accion(); }; // the panel itself ignores a greyed-out button

test("menu «Gente»: the people come first, each with «Ir a su lado»; the last row opens «Gestos» and says your first favourites", () => {
  const m = montar(), c = m.vista("gente");
  const gente = c.filas.slice(0, -1), gestos = c.filas.at(-1)!;
  assert.equal(gente.length, 1);
  assert.equal(gente[0]!.texto, "Ana"); assert.equal(gente[0]!.botones![0]!.texto, "Ir a su lado", "the buttons the people's rows already had keep their places");
  assert.equal(gestos.texto, "Gestos"); assert.match(gestos.detalle!, /^Saludar|Saludo/i);
  assert.deepEqual(gestos.botones!.map((b) => b.texto), ["Abrir"]);
  pulsar(gestos); assert.deepEqual(m.vistas, ["gestos"], "opens the loose view");
  pulsar(gente[0]); assert.deepEqual(m.idos, [7], "the computer's very request"); assert.equal(m.cerrados.length, 1);
});

test("menu «Gente»: with nobody else here, the empty sentence becomes a row and the gestures row still follows it", () => {
  const c = montar({ nadie: true }).vista("gente");
  assert.deepEqual(c.filas.map((f) => f.texto), ["Ahora no hay nadie más en este mundo.", "Gestos"]);
  const sin = montar({ nadie: true, ocultos: true }).vista("gente");
  assert.deepEqual(sin.filas, [], "no gestures row: the list shows its own empty sentence, no filler row");
  assert.equal(sin.vacio, "Ahora no hay nadie más en este mundo.");
});

test("menu «Gente»: no «Gestos» row where the world has no such piece, hides it, or the catalog has not arrived", () => {
  for (const o of [{ catalogo: { features: [{ id: "impulso" }] } }, { ocultos: true }, { catalogo: null }]) {
    const m = montar(o), c = m.vista("gente");
    assert.equal(c.filas.length, 1, JSON.stringify(o)); assert.equal(c.filas[0]!.texto, "Ana");
    const v = m.vista("gestos"); assert.deepEqual(v.filas, []); assert.equal(v.vacio, "Este mundo no tiene gestos.");
  }
});

test("menu «Gestos»: one row per favourite with «Hacer»; a press asks the wheel's request with that move's id and closes the menu", () => {
  const m = montar(), v = m.vista("gestos");
  assert.equal(v.tipo, "lista"); assert.equal(v.titulo, "Gestos"); assert.equal(v.filas.length, 8);
  assert.deepEqual(v.filas.map((f) => f.texto), FAVORITOS_INICIALES.map((id) => MOVIMIENTOS.find((x) => x.id === id)!.nombre));
  assert.ok(v.filas.every((f) => f.botones!.length === 1 && f.botones![0]!.texto === "Hacer" && f.botones![0]!.estilo === "normal"));
  pulsar(v.filas[2]); assert.deepEqual(m.hechos, [FAVORITOS_INICIALES[2]]);
  assert.deepEqual(m.notas, [`Haces: ${MOVIMIENTOS.find((x) => x.id === FAVORITOS_INICIALES[2])!.nombre}`]);
  assert.equal(m.cerrados.length, 1, "it went: the menu steps aside");
});

test("menu «Gestos»: the favourites are the wheel's, whatever the person chose on the computer or the phone", () => {
  const m = montar({ favoritos: ["conjurar", null, "bailar"] }), v = m.vista("gestos");
  assert.deepEqual(v.filas.map((f) => f.texto), ["conjurar", "bailar"].map((id) => MOVIMIENTOS.find((x) => x.id === id)!.nombre));
  pulsar(v.filas[1]); assert.deepEqual(m.hechos, ["bailar"]);
});

test("menu «Gestos»: a refusal (too fast, unknown, the server's) is told with its reason and the menu stays open", () => {
  const m = montar({ rechazar: "Espera un momento: un movimiento por segundo." }), v = m.vista("gestos");
  pulsar(v.filas[0]);
  assert.deepEqual(m.hechos, [FAVORITOS_INICIALES[0]]); assert.deepEqual(m.notas, ["Espera un momento: un movimiento por segundo."]); assert.equal(m.cerrados.length, 0);
});

test("menu «Gestos»: the move you are making says «Parar» and a press ends it with the wheel's `parar`", () => {
  const m = montar({ haciendo: "bailar" }), v = m.vista("gestos");
  const fila = v.filas.find((f) => f.texto === MOVIMIENTOS.find((x) => x.id === "bailar")!.nombre)!;
  assert.equal(fila.botones![0]!.texto, "Parar"); assert.equal(fila.botones![0]!.estilo, "accion"); assert.equal(fila.detalle, "Lo haces ahora");
  pulsar(fila); assert.equal(m.paradas.length, 1); assert.deepEqual(m.hechos, []); assert.deepEqual(m.notas, ["Paras"]);
});

test("menu: it hands out the headset's control table for the docs and QA", () => {
  assert.equal(montar().menu.mandos(), MANDOS_VR);
});
