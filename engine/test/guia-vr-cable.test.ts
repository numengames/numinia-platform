// The page's wiring of the VR movement help (apps/plaza/guia-vr-cable.ts), with stubs: no headset, no three.js, no DOM, no timers, no network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cablearGuiaVR } from "../apps/plaza/guia-vr-cable.ts";

function montar(o: { entra?: boolean } = {}) {
  const oyentesXR = new Map<string, (() => void)[]>(), oyentesSes = new Map<string, (() => void)[]>(), manos: ((e: { tipo: string }) => void)[] = [];
  const reg = (m: Map<string, (() => void)[]>) => (t: string, f: () => void) => { m.set(t, [...(m.get(t) ?? []), f]); };
  const emitir = (m: Map<string, (() => void)[]>, t: string) => (m.get(t) ?? []).forEach((f) => f());
  const s: { sesion: { addEventListener: (t: string, f: () => void) => void } | null; extras: boolean; llamadas: string[]; abre: boolean; tics: (() => void)[]; parados: number } =
    { sesion: null, extras: false, llamadas: [], abre: o.entra ?? true, tics: [], parados: 0 };
  const sesionNueva = () => ({ addEventListener: reg(oyentesSes) });
  const c = cablearGuiaVR({
    xr: { addEventListener: reg(oyentesXR), getSession: () => s.sesion },
    vr: { estadoPaneles: () => ({ extras: s.extras }) },
    manos: { on: (f) => { manos.push(f); } },
    ayuda: { alEntrar: () => { s.llamadas.push("alEntrar"); return s.abre; }, hecho: (e) => { s.llamadas.push(`hecho:${e}`); return true; }, refrescar: () => { s.llamadas.push("refrescar"); } },
    cada: (f) => { s.tics.push(f); return () => { s.parados++; }; },
  });
  return { s, c, empezar: () => { s.sesion = sesionNueva(); emitir(oyentesXR, "sessionstart"); }, fuentes: () => emitir(oyentesSes, "inputsourceschange"), acaba: () => { s.sesion = null; emitir(oyentesSes, "end"); }, mano: (tipo: string) => manos.forEach((f) => f({ tipo })) };
}

test("no llama a alEntrar hasta que los extras de VR están a la vista", () => {
  const { s, empezar } = montar(); empezar();
  assert.equal(s.tics.length, 1, "espera con un temporizador");
  s.tics[0](); assert.deepEqual(s.llamadas, [], "extras aún no: nada");
  s.extras = true; s.tics[0]();
  assert.deepEqual(s.llamadas, ["alEntrar"]); assert.equal(s.parados, 1, "y deja de esperar");
});

test("si las manos aún no están listadas, reintenta cuando cambian las fuentes de entrada", () => {
  const { s, c, empezar, fuentes } = montar({ entra: false }); empezar(); s.extras = true;
  s.tics[0](); assert.equal(c.abierta(), false);
  s.abre = true; fuentes();
  assert.deepEqual(s.llamadas, ["alEntrar", "refrescar", "alEntrar"]);
  assert.equal(c.abierta(), true);
});

test("un cambio de fuentes repinta la ayuda aunque la guía no deba salir", () => {
  const { s, empezar, fuentes } = montar({ entra: false }); empezar(); fuentes(); fuentes();
  assert.equal(s.llamadas.filter((x) => x === "refrescar").length, 2);
});

test("el evento «salto» de las manos es el paso de saltar; otros eventos no cuentan", () => {
  const { s, mano } = montar();
  mano("salto"); mano("agarrar"); mano("soltar");
  assert.deepEqual(s.llamadas, ["hecho:saltar"]);
});

test("al acabar la sesión se para la espera y la siguiente sesión vuelve a intentarlo", () => {
  const { s, c, empezar, acaba } = montar(); empezar(); s.extras = true; s.tics[0]();
  assert.equal(c.abierta(), true); acaba(); assert.equal(c.abierta(), false);
  empezar(); assert.equal(s.tics.length, 2, "nueva espera"); s.tics[1]();
  assert.equal(s.llamadas.filter((x) => x === "alEntrar").length, 2);
});

test("la espera no es infinita: tras 60 intentos sin extras se rinde", () => {
  const { s, empezar } = montar(); empezar();
  for (let i = 0; i < 60; i++) s.tics[0]();
  assert.equal(s.parados, 1); assert.deepEqual(s.llamadas, []);
});

test("la página lo cablea: main.ts llama a cablearGuiaVR con la ayuda del menú, dentro del bloque que solo carga con VR", () => {
  const t = readFileSync(new URL("../apps/plaza/main.ts", import.meta.url), "utf8");
  const i = t.indexOf("cablearGuiaVR({"), v = t.indexOf("void view.vrSupported().then(");
  assert.ok(v > 0 && i > v, "la llamada está después de vrSupported() (los ordenadores sin visor no la cargan)");
  assert.match(t.slice(i, i + 400), /ayuda: menuVR\.ayuda/); assert.match(t.slice(i, i + 400), /manos: view\.manos/);
});
