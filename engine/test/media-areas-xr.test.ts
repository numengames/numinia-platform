// A sound's area in the headset: the builder's hands (constructor-xr.ts) open it on VR's conversation panel and send one bounded
// order per press. Fake view and client: nothing here says how it looks or feels in a headset.
import { test } from "node:test";
import assert from "node:assert/strict";
import { montarConstructorVR, PRENSION_MS } from "../apps/plaza/constructor-xr.ts";
import { TOPES_AREA } from "../apps/plaza/constructor-area.ts";
import { LIMITES_AREA } from "../features/objetos/feature.ts";
import { fijarIdioma } from "../packages/client/src/idioma.ts";
import type { CambioArea } from "../apps/plaza/constructor-tipos.ts";
fijarIdioma("es");

type Dialogo = { nombre: string; texto: string; opciones: string[] } | null;
const espera = (ms = 60) => new Promise((r) => setTimeout(r, ms));

function montar(tipo = "sonido") {
  const obj: Record<string, unknown> & { id: string } = { id: "s1", nombre: "Fuente", tipo, areaForma: "auto", areaEscucha: "espacial", areaAltura: 3, areaInicio: 0.5, areaBorde: 1, alcance: "burbuja" };
  const enviados: CambioArea[] = [], notas: string[] = [];
  let panel: Dialogo = null, gatillo = 0;
  const elegir: ((n: number) => void)[] = [], atras: (() => void)[] = [], manos: ((e: { tipo: string; fila?: number }) => void)[] = [];
  const c = {
    estado: { puede: true, seleccionado: "", seleccionados: [] as string[], ultimoRechazo: "", modo: "mover" },
    objeto: (id: string) => (id === obj.id ? { ...obj } : null),
    seleccionar: (id: string) => { c.estado.seleccionado = id; return { ok: true as const }; },
    transformar: () => ({ ok: true as const }), duplicar: () => ({ ok: true as const }),
    area: (x: CambioArea) => { // the server's echo: the object changes
      enviados.push(x);
      for (const [k, v] of Object.entries(x)) obj[`area${k[0]!.toUpperCase()}${k.slice(1)}`] = v;
      return { ok: true as const };
    },
  };
  const view = {
    vr: { active: true, nota: (t: string) => { notas.push(t); }, dialogo: (d: Dialogo) => { panel = d; },
      onElegir: (f: (n: number) => void) => { elegir.push(f); }, onAtras: (f: () => void) => { atras.push(f); } },
    editor: { pickRayo: () => "s1", puntoBajoRayo: () => ({ x: 0, y: 0, z: 0 }), dondeEsta: () => ({ x: 0, y: 0, z: 0 }), poner: () => {}, sostener: () => {} },
    manos: { rayoDe: () => ({ origen: { x: 0, y: 1, z: 0 }, dir: { x: 0, y: 0, z: -1 } }), entrada: (l: string) => ({ gatillo: l === "der" ? gatillo : 0, agarre: 0, mano: false }), vibrar: () => {},
      on: (f: (e: { tipo: string; fila?: number }) => void) => { manos.push(f); } },
  };
  const m = montarConstructorVR(c as never, view as never);
  const pulsar = async (ms = 50) => { gatillo = 1; await espera(ms); gatillo = 0; await espera(); };
  return {
    c, m, obj, view, enviados, notas, pulsar, panel: () => panel,
    ax: async (n: number) => { for (const f of elegir) f(n); await espera(); },
    rayo: async (n: number) => { for (const f of manos) f({ tipo: "panel", fila: n }); await espera(); },
    b: () => { for (const f of atras) f(); },
    abrir: async () => { m.entrar(); await pulsar(); await pulsar(); },
  };
}

test("a second short press on the selected sound opens its area; A/X and the ray change it, one order per press", async () => {
  const t = montar();
  try {
    t.m.entrar(); await t.pulsar();
    assert.equal(t.panel(), null, "the first press only selects");
    await t.pulsar(PRENSION_MS + 120);
    assert.equal(t.panel(), null, "a long press takes it, it opens nothing");
    await t.pulsar();
    assert.match(t.panel()!.texto, /1\/1 · Forma del área: esfera con caída/);
    assert.equal(t.panel()!.opciones.length, 4);
    await t.ax(1); assert.deepEqual(t.enviados, [{ forma: "cilindro" }]);
    assert.match(t.panel()!.texto, /1\/5 · Forma del área: cilindro/, "the panel repaints with what the object holds now");
    await t.rayo(3); await t.rayo(2); await t.rayo(3); await t.rayo(3); await t.rayo(1);
    assert.deepEqual(t.enviados.slice(1), [{ escucha: "uniforme" }, { altura: 2.5 }], "«uniforme» hides where the fading starts: then edge, then height");
    await t.ax(3); await t.ax(3); await t.ax(3); await t.ax(1);
    assert.deepEqual(t.enviados.at(-1), { borde: 0.75 });
    await t.ax(3);
    t.obj.areaAltura = LIMITES_AREA.altura[1]; const antes = t.enviados.length;
    await t.ax(2); assert.equal(t.enviados.length, antes, "nothing is sent past the bound"); assert.equal(t.notas.at(-1), "Ese es el límite.");
    await t.ax(4); assert.equal(t.panel(), null);
    await t.ax(1); assert.equal(t.enviados.length, antes, "closed: presses are not ours");
    assert.deepEqual(TOPES_AREA, { altura: LIMITES_AREA.altura, borde: LIMITES_AREA.borde, inicio: LIMITES_AREA.inicio });
  } finally { t.m.parar(); }
});

test("B closes the panel and keeps building; losing the role, the selection or VR closes it", async () => {
  const t = montar();
  try {
    await t.abrir(); assert.ok(t.panel());
    t.b(); assert.equal(t.panel(), null); assert.equal(t.m.activo(), true);
    t.b(); assert.equal(t.m.activo(), false, "a second B leaves the mode");
    for (const perder of [() => { t.c.estado.puede = false; }, () => { t.c.seleccionar(""); }, () => { t.view.vr.active = false; }]) {
      t.c.estado.puede = true; t.view.vr.active = true; t.c.seleccionar("");
      await t.abrir(); assert.ok(t.panel());
      perder(); await espera();
      assert.equal(t.panel(), null);
      await t.ax(1); assert.equal(t.enviados.length, 0);
    }
  } finally { t.m.parar(); }
});

test("a conversation keeps the panel: it is not covered, and if one arrives the presses are its own", async () => {
  const t = montar();
  const charla = { nombre: "Guía", texto: "Hola", opciones: ["Sí", "No"] };
  try {
    t.view.vr.dialogo(charla);
    await t.abrir(); assert.deepEqual(t.panel(), charla);
    t.view.vr.dialogo(null);
    await t.pulsar(); assert.equal(t.panel()!.nombre, "Área de sonido");
    t.view.vr.dialogo(charla);
    await t.ax(1); await t.rayo(2);
    assert.equal(t.enviados.length, 0); assert.deepEqual(t.panel(), charla);
  } finally { t.m.parar(); }
});

test("what is not a sound gets no panel", async () => {
  const t = montar("modelo");
  try { await t.abrir(); await t.pulsar(); assert.equal(t.panel(), null); assert.deepEqual(t.notas, []); }
  finally { t.m.parar(); }
});
