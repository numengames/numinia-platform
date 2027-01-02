// Where a sound comes from, chosen in the headset: browsed on the sound panel, sent with the builder's `emisor` order. Fake view and
// client: nothing here says how it looks or feels in a headset.
import { test } from "node:test";
import assert from "node:assert/strict";
import { montarConstructorVR, PRENSION_MS } from "../apps/plaza/constructor-xr.ts";
import { fijarIdioma } from "../packages/client/src/idioma.ts";
fijarIdioma("es");

type Dialogo = { nombre: string; texto: string; opciones: string[] } | null;
type Cosa = Record<string, unknown> & { id: string };
const espera = (ms = 60) => new Promise((r) => setTimeout(r, ms));

function montar() {
  const sitio = { x: 0, y: 0, z: 0 };
  const cosas = new Map<string, Cosa>([
    ["s1", { id: "s1", nombre: "Fuente", tipo: "sonido", areaForma: "auto", emisorObjeto: "", oculto: false, ...sitio }],
    ["o1", { id: "o1", nombre: "Lámpara", tipo: "modelo", modelo: "m1", ...sitio, x: 2 }],
    ["o2", { id: "o2", nombre: "Banco", tipo: "modelo", modelo: "m2", ...sitio, x: 5 }],
    ["s2", { id: "s2", nombre: "Otro", tipo: "sonido", ...sitio }],
  ]);
  const enviados: [string, string, string][] = [], notas: string[] = [], vistos: boolean[] = [], cogidos: string[] = [];
  let panel: Dialogo = null, gatillo = 0, apunta = "s1", previo = false;
  const elegir: ((n: number) => void)[] = [], oyentes: ((que: string) => void)[] = [];
  const c = {
    estado: { puede: true, seleccionado: "", seleccionados: [] as string[], ultimoRechazo: "", modo: "mover" },
    objeto: (id: string) => { const o = cosas.get(id); return o ? { ...o } : null; },
    lista: () => [...cosas.values()].map((o) => ({ ...o })),
    biblioteca: [{ id: "altavoz", modelo: "alt" }],
    seleccionar: (id: string) => { c.estado.seleccionado = id; return { ok: true as const }; },
    transformar: () => ({ ok: true as const }), duplicar: () => ({ ok: true as const }),
    area: () => ({ ok: true as const }),
    emisor: (cual: string, objeto = "", id = "") => { enviados.push([cual, objeto, id]); return { ok: true as const }; },
    escuchar: (fn: (que: string) => void) => { oyentes.push(fn); return () => { oyentes.splice(oyentes.indexOf(fn), 1); }; },
  };
  const view = {
    vr: { active: true, nota: (t: string) => { notas.push(t); }, dialogo: (d: Dialogo) => { panel = d; },
      onElegir: (f: (n: number) => void) => { elegir.push(f); }, estadoPaneles: () => ({ dialogo: previo || !!panel }) },
    verOcultos: (si: boolean) => { vistos.push(si); },
    editor: { pickRayo: () => apunta, puntoBajoRayo: () => sitio, dondeEsta: () => sitio, poner: () => {}, sostener: (k: string | null) => { if (k) cogidos.push(k); } },
    manos: { rayoDe: () => ({ origen: sitio, dir: { x: 0, y: 0, z: -1 } }), entrada: (l: string) => ({ gatillo: l === "der" ? gatillo : 0, agarre: 0, mano: false }), vibrar: () => {} },
  };
  const m = montarConstructorVR(c as never, view as never);
  const pulsar = async (ms = 50) => { gatillo = 1; await espera(ms); gatillo = 0; await espera(); };
  const ax = async (n: number) => { for (const f of elegir) f(n); await espera(); };
  return {
    c, m, view, cosas, enviados, notas, vistos, cogidos, oyentes, pulsar, ax, panel: () => panel,
    apuntar: (k: string) => { apunta = k; }, charlaPrevia: (si: boolean) => { previo = si; },
    abrir: async () => { m.entrar(); await pulsar(); await pulsar(); },
    /** auto area: «another setting» once goes from the shape to the source */
    fuente: async () => { m.entrar(); await pulsar(); await pulsar(); await ax(3); },
  };
}

test("browsing the source sends nothing; «use this» sends the builder's order", async () => {
  const t = montar();
  try {
    await t.fuente();
    assert.equal(t.panel()!.nombre, "De dónde sale el sonido");
    assert.match(t.panel()!.texto, /2\/2 · Sale de: su propia esfera\. Señale un objeto/);
    assert.equal(t.panel()!.opciones[2], "Otro ajuste");
    await t.ax(2); await t.ax(2);
    assert.match(t.panel()!.texto, /un altavoz nuevo \(pone uno aquí\)\. Ahora: su propia esfera/);
    assert.deepEqual(t.enviados, [], "no speaker is planted on the way");
    await t.ax(2);
    assert.match(t.panel()!.texto, /Lámpara \(o1\), a 2,0 m/);
    assert.equal(t.panel()!.opciones[2], "Usar esta fuente");
    await t.ax(3);
    assert.deepEqual(t.enviados, [["objeto", "o1", "s1"]]);
    Object.assign(t.cosas.get("s1")!, { emisorObjeto: "o1", oculto: true }); await espera(); // the server's echo
    assert.equal(t.panel()!.opciones[2], "Otro ajuste");
    assert.match(t.panel()!.texto, /Sale de: Lámpara \(o1\)/);
    await t.ax(1); await t.ax(1); await t.ax(3);
    assert.deepEqual(t.enviados.at(-1), ["invisible", "", "s1"], "back to a source that needs no object");
  } finally { t.m.parar(); }
});

test("pointing at an object offers it: the press neither selects nor grabs it", async () => {
  const t = montar();
  try {
    await t.fuente();
    t.apuntar("o2"); await t.pulsar(PRENSION_MS + 120);
    assert.equal(t.c.estado.seleccionado, "s1");
    assert.deepEqual(t.cogidos, []);
    assert.match(t.panel()!.texto, /Banco \(o2\)/);
    assert.deepEqual(t.enviados, []);
    await t.ax(3);
    assert.deepEqual(t.enviados, [["objeto", "o2", "s1"]]);
    t.apuntar("s2"); await t.pulsar();
    assert.equal(t.c.estado.seleccionado, "s2", "another sound is not a source: it is selected as always");
    assert.equal(t.panel(), null);
  } finally { t.m.parar(); }
});

test("outside the source setting a press on another object selects it", async () => {
  const t = montar();
  try {
    await t.abrir();
    t.apuntar("o1"); await t.pulsar();
    assert.equal(t.c.estado.seleccionado, "o1");
    assert.equal(t.panel(), null);
  } finally { t.m.parar(); }
});

test("a speaker in use offers no second one; a candidate that disappears is dropped", async () => {
  const t = montar();
  try {
    t.cosas.set("a1", { id: "a1", nombre: "altavoz", tipo: "modelo", modelo: "alt", x: 1, y: 0, z: 0 });
    Object.assign(t.cosas.get("s1")!, { emisorObjeto: "a1", oculto: true });
    await t.fuente();
    for (let i = 0; i < 6; i++) { await t.ax(2); assert.doesNotMatch(t.panel()!.texto, /altavoz nuevo/); }
    t.apuntar("o2"); await t.pulsar();
    t.cosas.delete("o2"); await espera();
    assert.equal(t.panel()!.opciones[2], "Otro ajuste");
    await t.ax(3); assert.deepEqual(t.enviados, []);
  } finally { t.m.parar(); }
});

test("the server's refusal is said in the headset, only for what was asked here", async () => {
  const t = montar();
  try {
    await t.fuente();
    const rechazar = (por: string) => { t.c.estado.ultimoRechazo = por; for (const f of t.oyentes) f("rechazado"); };
    rechazar("de otra cosa");
    assert.ok(!t.notas.includes("No: de otra cosa"));
    await t.ax(2); await t.ax(3);
    rechazar("no es suyo");
    assert.equal(t.notas.at(-1), "No: no es suyo");
  } finally { t.m.parar(); }
  assert.equal(t.oyentes.length, 0);
});

test("a conversation keeps the panel, even one opened before the builder loaded", async () => {
  const t = montar();
  try {
    t.charlaPrevia(true);
    await t.abrir(); assert.equal(t.panel(), null);
    t.charlaPrevia(false);
    await t.pulsar(); await t.ax(3);
    const charla = { nombre: "Guía", texto: "Hola", opciones: ["Sí"] };
    t.view.vr.dialogo(charla);
    await t.ax(2); await t.ax(3);
    t.apuntar("o1"); await t.pulsar();
    assert.deepEqual(t.panel(), charla);
    assert.deepEqual(t.enviados, []);
  } finally { t.m.parar(); }
});

test("invisible sounds show while the hands build, and the panel speaks English too", async () => {
  const t = montar();
  try {
    fijarIdioma("en");
    await t.fuente();
    assert.equal(t.panel()!.nombre, "Source of the sound");
    await t.ax(2);
    assert.equal(t.panel()!.opciones[2], "Use this source");
    assert.deepEqual(t.vistos, [true]);
    t.m.salir(); assert.deepEqual(t.vistos, [true, false]);
    t.m.entrar(); t.view.vr.active = false; await espera();
    assert.deepEqual(t.vistos, [true, false, true, false]);
  } finally { fijarIdioma("es"); t.m.parar(); }
});
