// pesca en VR: manejo de la caña (devolver, volver a lanzar, cambiar de mano, tensión). Casos puros: sin three, sin DOM, sin servidor.
// Se monta apps/plaza/pesca-vr.ts con un controlador falso que copia las reglas de features/pesca/client.ts (recoger, pulsar con su
// temporizador de 200 ms, soltar) y un servidor mínimo (solo cuenta los `recoger(true)` que llegan en la picada, que es lo que engancha).
// No toca señales sonoras ni visuales: solo lo que se envía al controlador y quién sujeta la caña.
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { montarPescaManos } from "../apps/plaza/pesca-vr.ts";

type Lado = "izq" | "der";
type Fase = "nada" | "espera" | "mordisqueo" | "picada" | "pelea";
type Entrada = { gatillo: number; agarre: number; mano: boolean };
type Llevable = { lado(): Lado | null; puede(): true | string; pasar(a: Lado): void; soltar?(): true | string };

function montar() {
  const reloj = { t: 1000 };
  const nowReal = performance.now;
  performance.now = () => reloj.t;
  mock.timers.enable({ apis: ["setTimeout"] });
  const est = { fase: "nada" as Fase, sitio: "a", tension: 0, arrancada: "no" as "no" | "aviso" | "si" };
  const llamadas: string[] = [];
  const oyentes: ((q: string) => void)[] = [];
  let temporizador: ReturnType<typeof setTimeout> | null = null;
  const srv = { ganchos: 0, recoge: false }; // servidor mínimo: enganches recibidos en picada y último `recoger`
  const ok = { ok: true as const };
  const pesca = {
    estado: () => est,
    lanzar: (s?: string) => { llamadas.push(`lanzar:${s}`); return ok; },
    // client.ts: recoger — fuera de pesca no hace nada; limpia el temporizador de pulsar
    recoger: (a: boolean) => {
      if (est.fase === "nada") return { ok: false as const, why: "no estás pescando" };
      if (temporizador) { clearTimeout(temporizador); temporizador = null; }
      llamadas.push(`recoger:${a}`); srv.recoge = a; if (a && est.fase === "picada") srv.ganchos++;
      return ok;
    },
    // client.ts: pulsar — recoger(true) y, 200 ms después, recoger(false)
    pulsar: () => { llamadas.push("pulsar"); const r = pesca.recoger(true); if (r.ok) temporizador = setTimeout(() => { temporizador = null; pesca.recoger(false); }, 200); return r; },
    soltar: () => { if (est.fase === "nada") return { ok: false as const, why: "no estás pescando" }; llamadas.push("soltar"); return ok; },
    alCambiar: (fn: (q: string) => void) => { oyentes.push(fn); return () => {}; },
  };
  const mando: Record<Lado, Entrada | null> = { izq: { gatillo: 0, agarre: 0, mano: false }, der: { gatillo: 0, agarre: 0, mano: false } };
  const tip = { x: 0, y: 1.2, z: -0.1 };
  const sujeciones: (Lado | null)[] = [], notas: string[] = [], vibraciones: Lado[] = [];
  let cerca: { lado: Lado; sitio: string; d: number } | null = { lado: "der", sitio: "a", d: 0.05 };
  let marcoFn: () => void = () => {};
  let llevable: Llevable | null = null;
  const view = {
    pesca: { cadaCuadro: (fn: () => void) => { marcoFn = fn; return () => {}; }, sujetar: (l: Lado | null) => { sujeciones.push(l); }, resaltar: () => {}, instruccion: () => {},
      alAlcance: () => cerca, punta: () => ({ ...tip }), soporte: () => ({ x: 0, y: 0, z: 0 }), mirada: () => ({ x: 0, z: -1 }) },
    vr: { active: true, nota: (t: string) => notas.push(t) },
    manos: { reglas() {}, vibrar: (l: Lado) => { vibraciones.push(l); }, entrada: (l: Lado) => mando[l], llevable: (_n: string, l: Llevable) => { llevable = l; return () => {}; } },
  };
  const pagina = montarPescaManos({ pesca: pesca as never, view: view as never, session: { selfPosition: () => ({ x: 0, y: 0, z: 0 }) } });
  const f = {
    est, llamadas, srv, mando, tip, sujeciones, notas, pagina, llevable: () => llevable!,
    quitarCerca: () => { cerca = null; }, ponerCerca: (l: Lado) => { cerca = { lado: l, sitio: "a", d: 0.05 }; },
    marco: (ms = 16) => { reloj.t += ms; marcoFn(); },
    quieto: (ms: number) => { for (let i = 0; i < Math.ceil(ms / 16); i++) f.marco(); },
    fase: (x: Fase) => { est.fase = x; for (const fn of oyentes) fn("estado"); },
    /** golpe de muñeca hacia delante: 7,5 m/s durante 12 cuadros */
    lance: () => { for (let i = 0; i < 12; i++) { tip.z -= 0.12; f.marco(); } },
    /** la caña sube de golpe: 6 m/s durante 12 cuadros */
    tiron: () => { for (let i = 0; i < 12; i++) { tip.y += 0.1; f.marco(); } },
    cuantas: (x: string) => llamadas.filter((l) => l === x).length,
    fin: () => { performance.now = nowReal; mock.timers.reset(); },
  };
  return f;
}
/** coge la caña con el agarre de la derecha y deja pasar el silencio de 300 ms del traspaso */
function coger(f: ReturnType<typeof montar>, lado: Lado = "der") {
  f.ponerCerca(lado); f.mando[lado]!.agarre = 1; f.marco(); f.mando[lado]!.agarre = 0; f.marco(); f.quitarCerca(); f.quieto(400);
}

test("guarda: el modelo del controlador copia client.ts (recoger limpia el temporizador, pulsar suelta a los 200 ms)", () => {
  const src = readFileSync(new URL("../features/pesca/client.ts", import.meta.url), "utf8");
  assert.match(src, /if \(soltando\) \{ clearTimeout\(soltando\); soltando = null; \}/);
  assert.match(src, /soltando = setTimeout\(\(\) => \{ soltando = null; pesca\.recoger\(false\); \}, 200\)/);
});

test("devolución: el agarre cerrado al coger no la devuelve; abrir y cerrar de nuevo, sí; y el mismo agarre no la vuelve a coger", () => {
  const f = montar();
  try {
    coger(f); assert.equal(f.pagina.sujeta(), "der");
    f.quieto(100); assert.equal(f.pagina.sujeta(), "der", "sigue en la mano");
    f.mando.der!.agarre = 1; f.marco();
    assert.equal(f.pagina.sujeta(), null, "agarre otra vez: vuelve al soporte"); assert.equal(f.sujeciones.at(-1), null);
    f.ponerCerca("der"); f.quieto(100);
    assert.equal(f.pagina.sujeta(), null, "el agarre sigue cerrado: no la coge de nuevo");
    f.mando.der!.agarre = 0; f.marco(); f.mando.der!.agarre = 1; f.marco();
    assert.equal(f.pagina.sujeta(), "der", "abrir y cerrar: la coge");
  } finally { f.fin(); }
});

test("devolución con pez en la línea: suelta el pez, deja de recoger y la caña queda libre", () => {
  const f = montar();
  try {
    coger(f); f.fase("espera"); f.fase("pelea");
    f.mando.der!.gatillo = 1; f.marco();
    assert.equal(f.srv.recoge, true);
    f.mando.der!.agarre = 1; f.marco();
    assert.equal(f.pagina.sujeta(), null);
    const i = f.llamadas.indexOf("soltar"); assert.ok(i >= 0, "soltar al pez");
    assert.equal(f.llamadas.at(-1), "recoger:false", "y el recoger se corta");
    assert.ok(f.llamadas.indexOf("recoger:false") > i);
  } finally { f.fin(); }
});

test("devolución con mano seguida: el pellizco solo la devuelve sin pez y junto al soporte", () => {
  const f = montar();
  try {
    f.mando.der = { gatillo: 1, agarre: 0, mano: true };
    f.ponerCerca("der"); f.marco(); assert.equal(f.pagina.sujeta(), "der", "el pellizco coge");
    f.mando.der!.gatillo = 0; f.marco(); f.quitarCerca(); f.quieto(400);
    f.fase("espera"); f.mando.der!.gatillo = 1; f.quieto(100);
    assert.equal(f.pagina.sujeta(), "der", "con la línea echada el pellizco recoge, no devuelve");
    f.mando.der!.gatillo = 0; f.marco(); f.fase("nada"); f.ponerCerca("der"); f.quieto(50);
    f.mando.der!.gatillo = 1; f.marco();
    assert.equal(f.pagina.sujeta(), null, "sin pez y junto al soporte: vuelve");
  } finally { f.fin(); }
});

test("devolución: mando que se duerme con la caña en la mano la devuelve (sin pez), sin lanzar nada", () => {
  const f = montar();
  try {
    coger(f); f.mando.der = null; f.marco();
    assert.equal(f.pagina.sujeta(), null); assert.equal(f.llamadas.filter((l) => l.startsWith("lanzar")).length, 0);
  } finally { f.fin(); }
});

test("relanzamiento: perder el pez (nada) y lanzar de nuevo sin recargar; el gatillo apretado al perderlo no deja el recoger puesto", () => {
  const f = montar();
  try {
    coger(f); f.lance();
    assert.equal(f.cuantas("lanzar:a"), 1);
    f.fase("espera"); f.fase("picada"); f.fase("pelea");
    f.mando.der!.gatillo = 1; f.marco(); assert.equal(f.srv.recoge, true);
    f.fase("nada"); // el pez se escapa con el gatillo todavía apretado
    f.quieto(100);
    const antes = f.llamadas.length; f.quieto(100);
    assert.equal(f.llamadas.length, antes, "sin pesca no se envía nada más");
    f.quieto(800); f.tip.z = -0.1; f.marco(); f.marco();
    f.lance();
    assert.equal(f.cuantas("lanzar:a"), 2, "segundo lance con la misma caña");
    assert.equal(f.pagina.sujeta(), "der");
  } finally { f.fin(); }
});

test("relanzamiento: con la mano ya cerrada desde el lance, la picada engancha igualmente (recoger(true) se reenvía en la picada)", () => {
  const f = montar();
  try {
    coger(f); f.lance(); f.fase("espera");
    f.mando.der!.gatillo = 1; f.quieto(100); // cierra la mano esperando: en espera el servidor ignora el recoger
    f.fase("mordisqueo"); f.quieto(50);
    f.fase("picada"); f.quieto(100);
    assert.ok(f.srv.ganchos >= 1, "la picada con la mano cerrada debe enganchar; ganchos=" + f.srv.ganchos);
  } finally { f.fin(); }
});

test("cambio de mano: espera con recoger puesto, pasa a la izquierda, corta el recoger, una sola caña, y el gatillo ya cerrado debe abrirse antes de recoger", () => {
  const f = montar();
  try {
    coger(f); f.fase("espera"); f.mando.der!.gatillo = 1; f.quieto(50);
    assert.equal(f.llevable().lado(), "der"); assert.equal(f.llevable().puede(), true);
    f.mando.izq!.gatillo = 1; // la mano que recibe ya trae el gatillo cerrado
    f.llevable().pasar("izq"); f.marco();
    assert.equal(f.pagina.sujeta(), "izq"); assert.equal(f.sujeciones.at(-1), "izq");
    assert.equal(f.srv.recoge, false, "el recoger de la mano anterior se corta");
    f.mando.der!.gatillo = 1; f.quieto(50); // la mano que cedió no maneja nada
    f.fase("picada"); f.quieto(100);
    assert.equal(f.srv.ganchos, 0, "el gatillo que pasó la caña sigue cerrado: no engancha hasta abrir");
    f.mando.izq!.gatillo = 0; f.quieto(50); f.mando.izq!.gatillo = 1; f.quieto(50);
    assert.equal(f.srv.recoge, true, "abrir y cerrar: recoge");
    const activas = f.sujeciones.filter((x) => x !== null).length; assert.equal(f.sujeciones.at(-1), "izq"); assert.equal(activas, 2, "coger + pasar: una sola caña a la vez");
  } finally { f.fin(); }
});

test("cambio de mano: en la picada y la pelea se rechaza con frase; en reposo no se lanza ni se tira por el salto de la punta; ida y vuelta", () => {
  const f = montar();
  try {
    coger(f);
    f.llevable().pasar("izq"); f.tip.x = -0.6; f.tip.y = 1.9; f.tip.z = -0.6; f.quieto(100);
    f.llevable().pasar("der"); f.tip.x = 0; f.tip.y = 1.2; f.tip.z = -0.1; f.quieto(100);
    assert.equal(f.pagina.sujeta(), "der", "ida y vuelta");
    assert.deepEqual(f.llamadas.filter((x) => x.startsWith("lanzar") || x === "pulsar" || x.startsWith("recoger")), []);
    for (const x of ["mordisqueo", "picada", "pelea"] as Fase[]) { f.fase(x); assert.equal(typeof f.llevable().puede(), "string", x); }
    f.fase("espera"); assert.equal(f.llevable().puede(), true);
  } finally { f.fin(); }
});

test("cambio de mano: la mano libre vuelve a responder (devolver con la nueva y coger con la otra)", () => {
  const f = montar();
  try {
    coger(f); f.llevable().pasar("izq"); f.marco();
    f.mando.izq!.agarre = 0; f.marco(); f.mando.izq!.agarre = 1; f.marco();
    assert.equal(f.pagina.sujeta(), null, "la mano nueva la devuelve");
    f.mando.izq!.agarre = 0; f.ponerCerca("der"); f.mando.der!.agarre = 0; f.marco(); f.mando.der!.agarre = 1; f.marco();
    assert.equal(f.pagina.sujeta(), "der", "la mano que cedió la vuelve a coger");
  } finally { f.fin(); }
});

test("tensión: el gatillo mantenido en la pelea recoge una vez; abrir la mano afloja una vez", () => {
  const f = montar();
  try {
    coger(f); f.lance(); f.fase("espera"); f.fase("picada"); f.fase("pelea");
    f.mando.der!.gatillo = 1; f.quieto(300);
    assert.equal(f.cuantas("recoger:true"), 1);
    f.mando.der!.gatillo = 0.45; f.quieto(50); assert.equal(f.srv.recoge, true, "histéresis: medio abierto sigue recogiendo");
    f.mando.der!.gatillo = 0.1; f.quieto(50);
    assert.equal(f.srv.recoge, false); assert.equal(f.cuantas("recoger:false"), 1);
  } finally { f.fin(); }
});

test("tensión: un tirón en plena pelea con la mano cerrada no deja caer el recoger a los 200 ms", () => {
  const f = montar();
  try {
    coger(f); f.lance(); f.fase("espera"); f.fase("picada"); f.fase("pelea");
    f.mando.der!.gatillo = 1; f.quieto(1000);
    assert.equal(f.srv.recoge, true);
    f.tiron();
    mock.timers.tick(400);
    assert.equal(f.srv.recoge, true, "la mano sigue cerrada: el servidor debe seguir recogiendo; llamadas=" + JSON.stringify(f.llamadas.slice(-5)));
  } finally { f.fin(); }
});

test("tensión: un tirón con la mano abierta pulsa 200 ms y suelta (no cambia)", () => {
  const f = montar();
  try {
    coger(f); f.lance(); f.fase("espera"); f.fase("picada");
    f.quieto(800); f.tiron();
    assert.equal(f.srv.ganchos, 1, "el tirón engancha en la picada");
    mock.timers.tick(400);
    assert.equal(f.srv.recoge, false);
  } finally { f.fin(); }
});
