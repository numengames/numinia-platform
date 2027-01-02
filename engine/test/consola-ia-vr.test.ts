// consola-ia story 6 · the AI's console in the headset: the pure rows of the wrist panel (inside / outside a bubble, with / without a kept answer,
// recording, the first-time notice), the watch's button that exists only inside a bubble, and the menu that wires them (xr-menu.ts) with a fake
// headset. The browser legs are tools/e2e-piernas/consola-ia-movil.mjs (a phone, real touch) and consola-ia-vr.mjs (the emulated headset).
import { test } from "node:test";
import assert from "node:assert/strict";
import { ACCIONES_TECLA_VR, lineaEstadoVR, relojIA, vistaConsolaVR, type EstadoConsolaVR, type VistaConsolaVR } from "../apps/plaza/consola-ia-vr-logica.ts";
import { IDIOMAS, textos } from "../apps/plaza/consola-ia-nucleo.ts";
import { BOTONES_RELOJ, DISCO, botonRelojEn, circulosReloj } from "../packages/render/src/menu-vr.ts";
import { presentesDe } from "../packages/render/src/muneca.ts";
import { ACCIONES } from "../apps/plaza/teclas.ts";
import { montarMenuVR } from "../apps/plaza/xr-menu.ts";

const es = textos("es"), en = textos("en");
const estado = (o: Partial<EstadoConsolaVR> = {}): EstadoConsolaVR => ({
  dentro: true, nombre: "Ada", luz: "Atenta", modelo: "claude-sonnet-5", hayRespuesta: false, sonando: false, grabando: false, iniciando: false,
  segundos: "0", max: 20, avisoPendiente: false, nota: "", conversando: false, fase: "", cortable: false, ...o,
});
const filas = (v: VistaConsolaVR) => { assert.equal(v.tipo, "filas"); return v.tipo === "filas" ? v.filas : []; };
const botones = (v: VistaConsolaVR) => filas(v).flatMap((f) => (f.boton ? [f.boton.texto] : []));

test("outside a bubble there is no console to drive: one sentence, no button, and the watch draws nothing", () => {
  const v = vistaConsolaVR(estado({ dentro: false }), es);
  assert.deepEqual(filas(v).map((f) => f.id), ["fuera"]);
  assert.equal(filas(v)[0]!.texto, es.vrFuera);
  assert.deepEqual(botones(v), []);
  assert.equal(relojIA(estado({ dentro: false })), null);
  assert.equal(relojIA(estado({ dentro: false, grabando: true })), null, "recording state outside a bubble is never shown");
});

test("inside a bubble without a kept answer: the state line, «Conversación» and «Hablar» — no «Escuchar» (nothing to repeat), no «Cortar» (nothing to cut), no «Escribir» (no keyboard in a headset)", () => {
  const v = vistaConsolaVR(estado(), es);
  assert.deepEqual(filas(v).map((f) => f.id), ["estado", "conversar", "voz"]);
  assert.equal(filas(v)[0]!.texto, "Ada · Atenta · Modelo: claude-sonnet-5", "name, light and model in one readable line");
  assert.deepEqual(botones(v), ["Conversación", "Hablar"]);
  for (const f of filas(v)) assert.ok(!/escribir/i.test(`${f.texto} ${f.detalle ?? ""} ${f.boton?.texto ?? ""}`), "no row offers typing");
  assert.equal((v as { nota: string }).nota, es.vrSinTeclado, "the panel says why there is no «Escribir» and what to do instead");
  assert.equal(relojIA(estado()), false);
});

test("with a kept answer «Escuchar» appears; while it sounds the same button says «Parar»", () => {
  assert.deepEqual(botones(vistaConsolaVR(estado({ hayRespuesta: true }), es)), ["Escuchar", "Conversación", "Hablar"]);
  const suena = vistaConsolaVR(estado({ hayRespuesta: true, sonando: true }), es);
  assert.deepEqual(botones(suena), ["Parar", "Conversación", "Hablar"]);
  assert.deepEqual(filas(suena).find((f) => f.id === "escuchar")!.boton!.accion, "escuchar", "one verb, an interruptor");
  assert.deepEqual(botones(vistaConsolaVR(estado({ sonando: true }), es)), ["Parar", "Conversación", "Hablar"], "a sounding repetition can always be stopped");
});

test("recording: «Hablar» becomes «Enviar» and «Cancelar», with the seconds; the watch's button goes red", () => {
  const v = vistaConsolaVR(estado({ grabando: true, segundos: "7" }), es);
  assert.deepEqual(filas(v).map((f) => f.id), ["estado", "grabando", "cancelar"]);
  assert.equal(filas(v)[1]!.texto, "Grabando… 7 s de 20 s");
  assert.equal(filas(v)[1]!.color, "mal");
  assert.deepEqual(filas(v).flatMap((f) => (f.boton ? [f.boton.accion] : [])), ["enviar", "cancelar"]);
  assert.equal(relojIA(estado({ grabando: true })), true);
});

test("the microphone opening: «Hablar» and «Conversación» are greyed, never a second press", () => {
  assert.equal(filas(vistaConsolaVR(estado({ iniciando: true }), es)).find((f) => f.id === "voz")!.boton!.estilo, "desactivado");
  assert.equal(filas(vistaConsolaVR(estado({ iniciando: true }), es)).find((f) => f.id === "conversar")!.boton!.estilo, "desactivado");
});

test("the notice of the first time is a card with «Ahora no» / «Entendido, grabar»; once recording it never comes back", () => {
  const v = vistaConsolaVR(estado({ avisoPendiente: true }), es);
  assert.equal(v.tipo, "aviso");
  if (v.tipo === "aviso") {
    assert.equal(v.titulo, es.avisoVozTitulo); assert.equal(v.texto, es.avisoVoz);
    assert.deepEqual([v.no.accion, v.si.accion], ["rechazar-aviso", "aceptar-aviso"]);
  }
  assert.equal(vistaConsolaVR(estado({ avisoPendiente: true, grabando: true }), es).tipo, "filas");
});

test("a note of what came back replaces the keyboard hint; every row has text for a screen reader", () => {
  const v = vistaConsolaVR(estado({ nota: "Mensaje enviado a Ada." }), es);
  assert.equal((v as { nota: string }).nota, "Mensaje enviado a Ada.");
  for (const e of [estado(), estado({ hayRespuesta: true }), estado({ grabando: true }), estado({ dentro: false })]) {
    for (const f of filas(vistaConsolaVR(e, en))) { assert.ok(f.texto.length > 0); if (f.boton) assert.ok(f.boton.texto.length > 0); }
  }
  assert.equal(lineaEstadoVR({ nombre: "Ada", luz: "Listening", modelo: "" }, en), "Ada · Listening", "no model declared: no empty «Model:»");
});

test("words: the headset's lines exist in every language", () => {
  for (const k of ["vrUltima", "vrUltimaDetalle", "vrVoz", "vrVozListo", "grabandoSinTeclas", "vrSinTeclado", "vrFuera", "vrConversacion", "vrConversacionListo", "vrCortar", "conversar", "terminarConv", "cortar", "convSufijoSinTeclas", "convEmpiezaSinTeclas"] as const) {
    for (const [idioma, t] of Object.entries(IDIOMAS)) assert.ok(t[k] && t[k].length > 0, `${idioma}.${k}`);
  }
  assert.ok(es.grabandoSinTeclas.includes("{seg}") && es.grabandoSinTeclas.includes("{max}") && en.grabandoSinTeclas.includes("{seg}") && en.grabandoSinTeclas.includes("{max}"));
});

test("the watch: the console's button exists only when asked for, sits clear of the others, and a fingertip finds it", () => {
  const sin = circulosReloj({ ciudad: true, graboso: true }), con = circulosReloj({ ciudad: true, graboso: true, ia: true });
  assert.ok(!sin.some((c) => c.id === "ia")); assert.equal(con.length, sin.length + 1);
  const ia = con.find((c) => c.id === "ia")!;
  for (const c of con) if (c.id !== "ia") assert.ok(Math.hypot(c.cx - ia.cx, c.cy - ia.cy) >= c.r + ia.r + 8, `«ia» does not touch «${c.id}»`);
  assert.equal(botonRelojEn(ia.cx, ia.cy, { ciudad: true, ia: true }), "ia");
  assert.equal(botonRelojEn(ia.cx, ia.cy, { ciudad: true }), null, "outside a bubble the spot is empty");
  assert.ok(Math.hypot(ia.cx - 256, ia.cy - 256) + ia.r <= DISCO.r, "inside the disc");
  assert.deepEqual(presentesDe({ ciudad: false, graboso: null, ia: null }), { ciudad: false, graboso: false, ia: false });
  assert.deepEqual(presentesDe({ ciudad: false, graboso: null, ia: false }), { ciudad: false, graboso: false, ia: true });
  assert.ok(BOTONES_RELOJ.includes("ia"));
});

// ── the menu (xr-menu.ts) with a fake headset and a fake console ──
type Proveedor = { contenido(v: string): { tipo: string; filas?: { texto: string; botones?: { texto?: string; accion: () => void }[] }[]; nota?: string; titulo?: string; volver?: { texto: string; accion: () => void }; pasos?: { texto: string; accion: () => void }[] }; alAbrir?(v: string): void };
function menuConConsola(consola: (() => unknown) | undefined) {
  let proveedor: Proveedor | null = null, reloj: (() => { ia?: boolean | null }) | null = null;
  const notas: string[] = [];
  const vr = { iconos() {}, nota: (t: string) => notas.push(t), relojEstado: (f: typeof reloj) => { reloj = f; }, onPulsa() {}, onReloj() {}, menu: { cerrar() {} }, exit: async () => {}, menuProveedor: (p: Proveedor) => { proveedor = p; } };
  const n = { ajustes: { lista: () => [], set() {} } };
  montarMenuVR({ vr: vr as never, n: () => n, ciudadUrl: null, linea: () => "", retrato: () => null, puedeConstruir: () => false, nombre: () => "Tú", consola } as never);
  return { reloj: () => reloj!(), vista: () => proveedor!.contenido("ia"), notas };
}
function consolaFalsa(e: EstadoConsolaVR) {
  const pedidas: string[] = [];
  return { pedidas, c: { estadoVR: () => e, vistaVR: () => vistaConsolaVR(e, es), accionVR: (a: string) => { pedidas.push(a); return { ok: true }; } } };
}

test("menu: the watch has the console's button only inside a bubble, and red while recording", () => {
  assert.equal(menuConConsola(undefined).reloj().ia, null, "a page without the console chunk");
  assert.equal(menuConConsola(() => null).reloj().ia, null, "no bubble entered yet");
  assert.equal(menuConConsola(() => consolaFalsa(estado({ dentro: false })).c).reloj().ia, null, "left the bubble");
  assert.equal(menuConConsola(() => consolaFalsa(estado()).c).reloj().ia, false);
  assert.equal(menuConConsola(() => consolaFalsa(estado({ grabando: true })).c).reloj().ia, true);
});

test("menu: the console's view lists the verbs of the bar and each button asks the console for that very verb", () => {
  const f = consolaFalsa(estado({ hayRespuesta: true }));
  const m = menuConConsola(() => f.c);
  const v = m.vista();
  assert.equal(v.tipo, "lista");
  assert.deepEqual(v.filas!.map((x) => x.texto), ["Ada · Atenta · Modelo: claude-sonnet-5", "Última respuesta", "Conversación sin manos", "Mensaje de voz"]);
  v.filas![1]!.botones![0]!.accion(); v.filas![2]!.botones![0]!.accion(); v.filas![3]!.botones![0]!.accion();
  assert.deepEqual(f.pedidas, ["escuchar", "conversar", "grabar"]);
  assert.equal(v.nota, es.vrSinTeclado);
});

test("menu: the first-time notice is a card whose buttons accept or refuse; outside a bubble the view says so, with no button", () => {
  const f = consolaFalsa(estado({ avisoPendiente: true }));
  const v = menuConConsola(() => f.c).vista();
  assert.equal(v.tipo, "ficha"); assert.equal(v.titulo, es.avisoVozTitulo);
  v.pasos![0]!.accion(); v.volver!.accion();
  assert.deepEqual(f.pedidas, ["aceptar-aviso", "rechazar-aviso"]);
  const fuera = menuConConsola(() => null).vista();
  assert.equal(fuera.tipo, "lista"); assert.deepEqual(fuera.filas, []);
});

test("menu: a refusal of the console is told with the headset's note, never silently", () => {
  const e = estado();
  const c = { estadoVR: () => e, vistaVR: () => vistaConsolaVR(e, es), accionVR: () => ({ ok: false, why: "starting" }) };
  const m = menuConConsola(() => c);
  m.vista().filas![1]!.botones![0]!.accion();
  assert.deepEqual(m.notas, ["starting"]);
});

// ── story 5 on the wrist: «Conversación» and «Cortar» ──
test("conversation on the wrist: «Conversación» starts it; once on, the row is the live state with «Terminar conversación» and «Hablar» goes away (the console would refuse it)", () => {
  const dentro = vistaConsolaVR(estado({ conversando: true, fase: "Conversación: te escucho…" }), es);
  assert.deepEqual(filas(dentro).map((f) => f.id), ["estado", "conversar"]);
  const f = filas(dentro)[1]!;
  assert.equal(f.texto, "Conversación: te escucho…", "the row says the turn's state in one sentence a screen reader reads whole");
  assert.deepEqual([f.boton!.texto, f.boton!.accion], ["Terminar conversación", "conversar"], "one verb, an interruptor, the console's `ia-conversar`");
  assert.ok(!/esc\b/i.test(`${f.texto} ${f.detalle ?? ""}`), "no key named in a headset");
  assert.equal(relojIA(estado({ conversando: true })), true, "the microphone is open: the watch's button goes red");
  assert.equal(relojIA(estado()), false);
  const antes = vistaConsolaVR(estado(), es);
  assert.deepEqual(filas(antes).find((x) => x.id === "conversar")!.boton!.accion, "conversar");
});

test("conversation on the wrist: no «Conversación» while a voice message is being recorded (the console refuses both at once)", () => {
  assert.ok(!filas(vistaConsolaVR(estado({ grabando: true }), es)).some((f) => f.id === "conversar"));
});

test("«Cortar» exists only while there is something to cut, and asks for the console's `cortar`", () => {
  assert.ok(!filas(vistaConsolaVR(estado(), es)).some((f) => f.id === "cortar"), "nothing sounds or thinks: no dead button");
  for (const e of [estado({ cortable: true }), estado({ cortable: true, conversando: true, fase: "Conversación: Ada habla" }), estado({ cortable: true, hayRespuesta: true })]) {
    const c = filas(vistaConsolaVR(e, es)).find((f) => f.id === "cortar");
    assert.ok(c, "a row to cut");
    assert.deepEqual([c.boton!.texto, c.boton!.accion], ["Cortar", "cortar"]);
  }
  const en2 = filas(vistaConsolaVR(estado({ cortable: true }), en)).find((f) => f.id === "cortar")!;
  assert.equal(en2.boton!.texto, "Cut");
});

test("menu: «Conversación» and «Cortar» in the wrist view ask the console for those very verbs", () => {
  const f = consolaFalsa(estado({ cortable: true }));
  const v = menuConConsola(() => f.c).vista();
  const por = (txt: string) => v.filas!.find((x) => x.texto === txt)!.botones![0]!;
  por("Conversación sin manos").accion(); por("Cortar a la IA").accion();
  assert.deepEqual(f.pedidas, ["conversar", "cortar"]);
  assert.equal(menuConConsola(() => consolaFalsa(estado({ conversando: true })).c).reloj().ia, true);
});

test("parity: every `ia-*` action of the Keymap has a wrist verb with a row, or is a written exception (only «Escribir»: no keyboard in a headset)", () => {
  const ids = ACCIONES.map((a) => a.id).filter((id) => id.startsWith("ia-")).sort();
  assert.deepEqual(Object.keys(ACCIONES_TECLA_VR).sort(), ids, "a new `ia-*` action needs its wrist verb or a written exception");
  const todas = [estado({ hayRespuesta: true, cortable: true }), estado({ grabando: true }), estado({ conversando: true, fase: "x", cortable: true })];
  const accionesVistas = new Set(todas.flatMap((e) => filas(vistaConsolaVR(e, es)).flatMap((f) => (f.boton ? [f.boton.accion] : []))));
  for (const [id, a] of Object.entries(ACCIONES_TECLA_VR)) {
    if (a === null) assert.equal(id, "ia-escribir"); else assert.ok(accionesVistas.has(a), `${id} → ${a} has a row in some state`);
  }
});
