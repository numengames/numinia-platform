// The VR movement guide for bare hands (apps/plaza/guia-vr.ts) and the help the wrist menu re-opens (xr-mandos.ts `lineasMovimiento`).
// Pure logic: no headset, no three.js scene, no network. What this does NOT prove: that the signs read well on a Quest, that a pinch or
// a jump ticks a step (the page still has to call `ayuda.hecho`), or that the entry is detected on a real session. Those are the
// manual tests of the QA adventure (qa.json).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { crearGuiaVR, debeMostrarse, entradaDe, gestoDe, guiaVistaVR, lineasPasoGuia, marcarGuiaVR, olvidarGuiaVR, pasosGuia, textoSaltarGuia, textoSiguienteGuia } from "../apps/plaza/guia-vr.ts";
import { fijarIdioma, idiomaActivo } from "../packages/feature/src/idioma.ts";
import { lineasMandos, lineasMovimiento } from "../apps/plaza/xr-mandos.ts";
import type { EntradaVR, GestoVR } from "../apps/plaza/xr-mandos.ts";
import { codigo } from "./util/fuente.ts";

const memoria = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); }, m }; };
const conAlmacen = (a: unknown, fn: () => void) => { const g = globalThis as { localStorage?: unknown }; const antes = Object.getOwnPropertyDescriptor(g, "localStorage"); Object.defineProperty(g, "localStorage", { value: a, configurable: true, writable: true }); try { fn(); } finally { if (antes) Object.defineProperty(g, "localStorage", antes); else delete g.localStorage; } };

test("entrada: solo manos = «manos»; cualquier mando = «mandos»; nada o error = «desconocida»", () => {
  assert.equal(entradaDe([{ hand: {}, handedness: "left" }, { hand: {}, handedness: "right" }]), "manos");
  assert.equal(entradaDe([{ handedness: "left", gamepad: {} }, { handedness: "right", gamepad: {} }]), "mandos");
  assert.equal(entradaDe([{ hand: {}, handedness: "left" }, { handedness: "right", gamepad: {} }]), "mandos", "un mando en la mano: no se impone la guía de manos");
  assert.equal(entradaDe([]), "desconocida"); assert.equal(entradaDe(null), "desconocida"); assert.equal(entradaDe([{ handedness: "none" }]), "desconocida");
  assert.equal(entradaDe({ [Symbol.iterator]() { throw new Error("sesión caída"); } }), "desconocida");
});

test("ajuste: «remar» y «brazos» solo si son exactamente eso; cualquier otro valor es apuntar (como vr.ts)", () => {
  assert.equal(gestoDe("remar"), "remar"); assert.equal(gestoDe("brazos"), "brazos"); assert.equal(gestoDe("apuntar"), "apuntar"); assert.equal(gestoDe(undefined), "apuntar"); assert.equal(gestoDe("x"), "apuntar");
  const VR = readFileSync(new URL("../packages/render/src/vr.ts", import.meta.url), "utf8");
  assert.match(VR, /gestoAndar = v === "remar" \? "remar" : v === "brazos" \? "brazos" : "apuntar"/, "vr.ts hace la misma normalización");
});

test("pasos: apuntar = andar, saltar; remar = andar, frenar, saltar; un gesto por paso y nada que las manos no hacen", () => {
  assert.deepEqual(pasosGuia("apuntar").map((p) => p.evento), ["andar", "saltar"]);
  assert.deepEqual(pasosGuia("brazos").map((p) => p.evento), ["andar", "saltar"]);
  assert.deepEqual(pasosGuia("remar").map((p) => p.evento), ["andar", "frenar", "saltar"]);
  const prohibido = /\b(run|turn|dash|correr|girar|impulso|corre|gira)\b/i;
  const activo = idiomaActivo();
  try {
    for (const g of ["apuntar", "remar", "brazos"] as GestoVR[]) for (const idioma of ["en", "es"] as const) {
      fijarIdioma(idioma);
      pasosGuia(g).forEach((_, i) => { const l = lineasPasoGuia(g, i); assert.ok(l.every((x) => x.length <= 46), `corto: ${l.join("|")}`); assert.doesNotMatch(l.join(" "), prohibido); assert.match(l[0], /(Step|Paso) \d (of|de) \d/); assert.match(l[0], idioma === "es" ? /^Guía · Paso/ : /^Guide · Step/); });
      assert.doesNotMatch(lineasPasoGuia(g, 0).join(" "), g === "apuntar" ? /row|remar|remo/i : g === "remar" ? /point where|apunta adonde/i : /pinch|pellizca|point where|apunta adonde/i, `${g}: no mezcla el otro gesto`);
    }
    fijarIdioma("es");
    assert.equal(lineasPasoGuia("apuntar", 2)[0], "¡Listo!");
    assert.equal(textoSaltarGuia(), "Saltar guía"); assert.equal(textoSiguienteGuia(), "Siguiente");
    fijarIdioma("en");
    assert.equal(lineasPasoGuia("apuntar", 2)[0], "Done!");
    assert.equal(textoSaltarGuia(), "Skip guide"); assert.equal(textoSiguienteGuia(), "Next");
  } finally { fijarIdioma(activo); }
});

test("guía: solo el paso en turno cuenta; acabar, «Siguiente» o saltar la marcan como vista una sola vez", () => {
  let fin = 0; const g = crearGuiaVR({ gesto: "remar", alTerminar: () => { fin++; } });
  assert.equal(g.hecho("saltar"), false, "un salto en el paso de andar no lo adelanta"); assert.equal(g.paso(), 0);
  assert.equal(g.hecho("andar"), true); assert.equal(g.hecho("andar"), false); assert.equal(g.hecho("frenar"), true);
  assert.equal(g.terminada(), false); assert.equal(g.hecho("saltar"), true);
  assert.equal(g.terminada(), true); assert.equal(fin, 1);
  g.saltar(); g.siguiente(); assert.equal(fin, 1, "alTerminar corre una vez");
  let f2 = 0; const h = crearGuiaVR({ gesto: "apuntar", alTerminar: () => { f2++; } }); h.saltar(); assert.equal(h.terminada(), true); assert.equal(f2, 1);
  let f3 = 0; const s = crearGuiaVR({ gesto: "apuntar", alTerminar: () => { f3++; } }); s.siguiente(); assert.equal(f3, 0); s.siguiente(); assert.equal(f3, 1);
});

test("omitir y volver a entrar: no se repite; con mandos no se impone; almacén bloqueado = se vuelve a enseñar sin error", () => {
  const a = memoria();
  conAlmacen(a, () => {
    assert.equal(guiaVistaVR(), false); assert.equal(debeMostrarse("manos", guiaVistaVR()), true, "primera entrada con manos: sale");
    const g = crearGuiaVR({ gesto: "apuntar", alTerminar: marcarGuiaVR }); g.saltar();
    assert.equal(a.m.get("numinia.vr.guia.movimiento"), "vista");
    assert.equal(debeMostrarse("manos", guiaVistaVR()), false, "segunda entrada: no se repite");
    olvidarGuiaVR(); assert.equal(guiaVistaVR(), false, "olvidar la devuelve");
    assert.equal(debeMostrarse("mandos", false), false, "con mandos nunca");
    assert.equal(debeMostrarse("desconocida", false), false, "sin saber qué sostienes, tampoco");
  });
  const bloqueado = { getItem() { throw new Error("SecurityError"); }, setItem() { throw new Error("SecurityError"); }, removeItem() { throw new Error("SecurityError"); } };
  conAlmacen(bloqueado, () => { assert.equal(guiaVistaVR(), false); marcarGuiaVR(); olvidarGuiaVR(); assert.equal(guiaVistaVR(), false); });
  conAlmacen(undefined, () => { assert.equal(guiaVistaVR(), false); marcarGuiaVR(); });
});

test("ayuda de muñeca: cambia con la entrada y el ajuste en el momento, en inglés y en español", () => {
  const casos: [EntradaVR, GestoVR, RegExp, RegExp][] = [
    ["manos", "apuntar", /Point/, /Row|stick/], ["manos", "remar", /Row/, /point where|stick/], ["manos", "brazos", /Swing/, /pinch|point where|stick/i], ["mandos", "apuntar", /Controllers/, /pinch/i], ["mandos", "remar", /Controllers/, /pinch|Row/i],
  ];
  for (const [e, g, si, no] of casos) { const t = lineasMovimiento(e, g, "en").join("\n"); assert.match(t, si, `${e}/${g}`); assert.doesNotMatch(t, no, `${e}/${g}`); }
  assert.notDeepEqual(lineasMovimiento("manos", "apuntar", "en"), lineasMovimiento("mandos", "apuntar", "en"));
  assert.notDeepEqual(lineasMovimiento("manos", "apuntar", "es"), lineasMovimiento("manos", "remar", "es"));
  for (const e of ["manos", "mandos", "desconocida"] as EntradaVR[]) for (const g of ["apuntar", "remar", "brazos"] as GestoVR[]) {
    const en = lineasMovimiento(e, g, "en"), es = lineasMovimiento(e, g, "es");
    assert.equal(en.length, es.length); assert.ok(en.length <= 5); for (const l of [...en, ...es]) assert.ok(l.length <= 46, l);
  }
  const manos = lineasMovimiento("manos", "apuntar", "en").join(" ") + lineasMovimiento("manos", "remar", "en").join(" ");
  assert.doesNotMatch(manos, /\b(run|turn|dash)\b/i, "las manos no giran, ni corren, ni hacen impulso");
});

test("la hoja de mandos no cambia: 8 líneas, sin guía ni remar (la ayuda va aparte)", () => {
  assert.equal(lineasMandos("en").length, 8); assert.equal(lineasMandos("es").length, 8);
  assert.doesNotMatch(lineasMandos("en").join("\n"), /\bguide\b|\brow\b/i);
});

test("el menú de la muñeca: solo toca Ajustes (fila de ayuda); la Bolsa y su código no cambian", () => {
  const src = readFileSync(new URL("../apps/plaza/xr-menu.ts", import.meta.url), "utf8");
  assert.match(src, /porVista: Record<string, \(\) => Contenido> = \{ tu, gente, bolsa,/, "las mismas vistas, ninguna nueva en el panel");
  const sin = codigo("apps/plaza/xr-menu.ts");
  assert.doesNotMatch(sin.slice(sin.indexOf("function bolsa()"), sin.indexOf("function misiones()")), /ayuda|guia|Movement/i, "la Bolsa no se toca");
});
