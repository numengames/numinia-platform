// C5 of the floating screens: the conversation panel in the headset is movable by the shared handle (`asa`) and is placed in front of the
// eyes only the first time it opens in a conversation. Pure: the layout numbers, the placement rule, the drag manager moving a panel that
// declares the handle, and the handle painted on a recording stand-in for the canvas.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { piePistas, notaSinMarcar, DIALOGO_VR, DIALOGO_NACE, ID_ASA_DIALOGO, alturaDialogoM, cajaAsaDialogo, crearSitioDialogo, filaDialogo, yMedioOpcion } from "../packages/render/src/dialogo-vr-geom.ts";
import { crearGestorArrastre, ARRASTRE, type ManoGestor } from "../packages/render/src/panel-movible.ts";
import { pintarAsa } from "../packages/render/src/vr-pintura.ts";
import { codigo } from "./util/fuente.ts";

test("the handle's strip is on top, inside the canvas, and answers sit below it, where they sat before (+ the strip's height)", () => {
  const a = cajaAsaDialogo();
  assert.equal(a.h, 84, "the design height of the shared handle");
  assert.ok(a.x >= 28 && a.x + a.w <= DIALOGO_VR.w - 28, "its lit frame (28 px each side) stays inside the canvas");
  assert.equal(a.y, 0);
  assert.equal(DIALOGO_VR.h, 680 + DIALOGO_VR.asaAlto + DIALOGO_VR.pieAlto, "the old 1024 × 680 layout, pushed down by the strip, plus the footer under the answers");
  assert.equal(DIALOGO_VR.pieY, 680 + DIALOGO_VR.asaAlto, "the footer starts where the old canvas ended");
  assert.ok(DIALOGO_VR.fila0 + DIALOGO_VR.maxOpciones * DIALOGO_VR.filaAlto <= DIALOGO_VR.pieY, "the four answers end above the footer: the hint never covers one");
  assert.equal(DIALOGO_VR.fila0, 420 + DIALOGO_VR.asaAlto);
  assert.ok(DIALOGO_VR.fila0 + DIALOGO_VR.maxOpciones * DIALOGO_VR.filaAlto <= DIALOGO_VR.h, "the four answers fit the canvas");
  assert.ok(112 + 7 * 40 + 84 < DIALOGO_VR.fila0, "eight lines of text still end above the first answer");
  assert.ok(![1, 2, 3, 4].includes(ID_ASA_DIALOGO), "the handle's row is never an answer");
});

test("filaDialogo: the strip is the handle, answers are 1..n, everything else (and rows beyond the answers) is 0", () => {
  const A = DIALOGO_VR.asaAlto, F0 = DIALOGO_VR.fila0, H = DIALOGO_VR.filaAlto;
  assert.equal(filaDialogo(0, 3), ID_ASA_DIALOGO);
  assert.equal(filaDialogo(A - 1, 3), ID_ASA_DIALOGO);
  assert.equal(filaDialogo(A, 3), 0, "the title/text area is nothing");
  assert.equal(filaDialogo(F0 - 1, 3), 0);
  for (let k = 1; k <= 3; k++) {
    assert.equal(filaDialogo(F0 + (k - 1) * H, 3), k);
    assert.equal(filaDialogo(yMedioOpcion(k), 3), k, `the middle of answer ${k}`);
    assert.equal(filaDialogo(F0 + k * H - 1, 3), k, "the row's last pixel is still its own");
  }
  assert.equal(filaDialogo(yMedioOpcion(4), 3), 0, "no fourth answer when there are three");
  assert.equal(filaDialogo(yMedioOpcion(1), 0), 0, "no answers: no rows");
  assert.equal(filaDialogo(yMedioOpcion(5), 9), 0, "never more than four answers");
  assert.equal(filaDialogo(DIALOGO_VR.h - 1, 4), 0, "the footer line is nothing");
});

test("the plane keeps its proportions: 1,15 m wide, taller by the strip and the footer", () => {
  assert.ok(Math.abs(alturaDialogoM() - (1.15 * 864) / 1024) < 1e-9);
  assert.deepEqual({ ...DIALOGO_NACE }, { dist: 1.15, abajo: 0.12 }, "it is born where it always was: 1,15 m ahead, 0,12 m below the eyes");
});

test("placement: only when a conversation OPENS in a session; the next lines of the same conversation never re-place it", () => {
  const s = crearSitioDialogo();
  assert.equal(s.muestra(true, true), true, "first time it opens: in front of the eyes");
  assert.equal(s.muestra(true, true), false, "second line: stays");
  assert.equal(s.muestra(true, true), false, "a rejected answer repaints with the same conversation: stays");
  assert.equal(s.muestra(false, true), false, "closing places nothing");
  assert.equal(s.muestra(true, true), true, "a new conversation opens: in front of the eyes again");
  const f = crearSitioDialogo();
  assert.equal(f.muestra(true, false), false, "outside a headset session nothing is placed");
  assert.equal(f.muestra(true, true), false, "(opened outside the session: not a new opening)");
});

test("moves are counted while the conversation lasts and forgotten when it closes", () => {
  const s = crearSitioDialogo();
  s.muestra(true, true); s.mover(); s.mover();
  assert.equal(s.movidas, 2);
  s.muestra(true, true);
  assert.equal(s.movidas, 2, "the next line keeps the count");
  s.muestra(false, true);
  assert.equal(s.movidas, 0);
});

// a conversation panel as vr.ts builds it, with just the pose: where it stands (world), a drag that moves it, and the placement rule
type V = { x: number; y: number; z: number };
function panelDeConversacion(ojo: V) {
  const sitio = crearSitioDialogo();
  let pos: V = { x: 0, y: 0, z: 0 }, agarrada = false, colocaciones = 0;
  const poner = (): void => { pos = { x: ojo.x, y: ojo.y - DIALOGO_NACE.abajo, z: ojo.z - DIALOGO_NACE.dist }; colocaciones++; };
  const asa = {
    fila: ID_ASA_DIALOGO,
    pos: () => ({ ...pos }),
    poner(p: V) { pos = { ...p }; if (agarrada) sitio.mover(); },
    agarra(si: boolean) { agarrada = si; },
  };
  return {
    asa, sitio, get pos() { return pos; }, get colocaciones() { return colocaciones; },
    linea(hay = true) { if (sitio.muestra(hay, true)) poner(); },
  };
}
const mano = (gatillo: boolean, rayo: { origen: V; dir: V } | null, sobreAsa: boolean, clave: object): ManoGestor<object> => ({ lado: "der", gatillo, rayo, apunta: rayo ? { panel: clave, fila: sobreAsa ? ID_ASA_DIALOGO : 2 } : null });

test("end to end: the manager takes the conversation by its handle, it follows the hand, and later lines leave it where it was put", () => {
  const ojo = { x: 0, y: 1.6, z: 0 };
  const c = panelDeConversacion(ojo), clave = {}, gestor = crearGestorArrastre<object>();
  c.linea();
  assert.equal(c.colocaciones, 1);
  const inicio = { ...c.pos };
  assert.deepEqual(inicio, { x: 0, y: 1.6 - 0.12, z: -1.15 });
  const paneles = [{ clave, asa: c.asa }];
  const rayo = (x: number, y: number, z: number) => ({ origen: { x: 0.3, y: 1.3, z: -0.2 }, dir: (() => { const l = Math.hypot(x - 0.3, y - 1.3, z + 0.2); return { x: (x - 0.3) / l, y: (y - 1.3) / l, z: (z + 0.2) / l }; })() });
  // the ray on the handle, trigger up: nothing; trigger down: taken
  assert.equal(gestor.paso(paneles, [mano(false, rayo(0, 1.6, -1.15), true, clave)], ojo), null);
  assert.equal(gestor.paso(paneles, [mano(true, rayo(0, 1.6, -1.15), true, clave)], ojo), clave, "taken by the handle");
  // the hand sweeps to the right: the panel follows and stays in the ring
  gestor.paso(paneles, [mano(true, rayo(0.9, 1.5, -1.1), false, clave)], ojo);
  assert.ok(c.pos.x > 0.5, "it followed the hand to the right: x = " + c.pos.x);
  assert.ok(Math.hypot(c.pos.x - ojo.x, c.pos.z - ojo.z) <= ARRASTRE.maxM + 1e-9, "inside the 2 m ring");
  // let go
  assert.equal(gestor.paso(paneles, [mano(false, rayo(0.9, 1.5, -1.1), false, clave)], ojo), null);
  assert.equal(c.sitio.movidas >= 1, true, "the move was counted");
  const dejada = { ...c.pos };
  assert.notDeepEqual(dejada, inicio);
  // the next lines of the conversation (answers chosen, rejected answers): not re-placed
  c.linea(); c.linea(); c.linea();
  assert.deepEqual(c.pos, dejada, "stays where the player left it");
  assert.equal(c.colocaciones, 1, "placed once only");
  // the conversation ends and a new one opens: in front of the eyes again
  c.linea(false); c.linea();
  assert.equal(c.colocaciones, 2);
  assert.deepEqual(c.pos, inicio);
});

test("the handle painted with pintarAsa on the dialogue's box says the shared sentence in both languages and stays inside the strip", () => {
  const rec = (idioma: string, estado: "reposo" | "encima" | "agarrado") => {
    const textos: string[] = []; const ys: number[] = [];
    const g = { fillStyle: "", strokeStyle: "", lineWidth: 1, font: "", textAlign: "left", textBaseline: "alphabetic",
      save() {}, restore() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arcTo() {}, fill() {}, stroke() {},
      arc(_x: number, y: number, r: number) { ys.push(y - r, y + r); },
      measureText: (t: string) => ({ width: t.length * 13 }), fillText(t: string, _x: number, y: number) { textos.push(t); ys.push(y); } };
    pintarAsa(g as unknown as CanvasRenderingContext2D, cajaAsaDialogo(), estado, idioma);
    return { textos, ys };
  };
  assert.deepEqual(rec("es", "reposo").textos, ["Agarra y mueve"]);
  assert.deepEqual(rec("en-GB", "reposo").textos, ["Grab and move"]);
  assert.deepEqual(rec("es", "agarrado").textos, ["Suelta donde quieras"]);
  assert.deepEqual(rec("en", "agarrado").textos, ["Let go where you like"], "the whole sentence fits the 928 px box");
  for (const y of rec("es", "encima").ys) assert.ok(y >= 0 && y <= DIALOGO_VR.asaAlto, `everything drawn lies inside the strip (y = ${y})`);
});

test("wiring: vr.ts's dialogue panel declares the handle, and manos.ts does not send a handle press to the page as an answer", () => {
  const vr = readFileSync(new URL("../packages/render/src/vr.ts", import.meta.url), "utf8");
  const panel = readFileSync(new URL("../packages/render/src/vr-dialogo.ts", import.meta.url), "utf8");
  assert.match(panel, /const panelDialogo: Panel = \{[\s\S]*?asa: \{\s*fila: ID_ASA_DIALOGO/, "the dialogue Panel declares an asa on the handle's row");
  assert.match(panel, /pintarAsa\(dg, cajaAsaDialogo\(\)/, "painted with the shared handle");
  assert.match(vr, /sitioDialogo\.muestra\(!!d, !!session\)/, "placement goes through the one-time rule");
  assert.doesNotMatch(codigo("packages/render/src/vr.ts"), /const abria = !dialogo/, "the old «place every time it was null» rule is gone");
  const manos = readFileSync(new URL("../packages/render/src/manos.ts", import.meta.url), "utf8");
  assert.match(manos, /a\.panel\?\.asa && a\.fila === a\.panel\.asa\.fila\) return/, "a press on a handle row emits no «panel» event");
});

test("the footer tells apart what confirms from what leaves, names the marked answer, and says how to mark one when none is", () => {
  for (const es of [true, false]) {
    const sin = piePistas(es, null), con = piePistas(es, "Pasa");
    assert.ok(/B/.test(sin.salir) && !/A\/X/.test(sin.salir), "leaving is B only, on its own line");
    assert.ok(/A\/X/.test(sin.elegir) && !/\bB\b/.test(sin.elegir), "confirming is trigger or A/X, never B");
    assert.ok(con.elegir.includes("Pasa"), "the marked answer is named");
    assert.ok(!sin.elegir.includes("Pasa") && sin.elegir !== con.elegir, "with none marked it says how to mark one");
    assert.ok(notaSinMarcar(es).length > 10 && notaSinMarcar(es).length <= 88, "the note fits the two lines of the note panel");
  }
  assert.ok(piePistas(true, "x".repeat(100)).elegir.length < 60, "a long answer does not push the line off the panel");
});

test("wiring: A/X with a conversation open and no answer marked shows the note and never jumps; the footer is drawn below the answers", () => {
  const vr = readFileSync(new URL("../packages/render/src/vr.ts", import.meta.url), "utf8");
  const panel = readFileSync(new URL("../packages/render/src/vr-dialogo.ts", import.meta.url), "utf8");
  const ax = /if \(dialogo && encima\) for \(const f of oyentes\.elegir\) f\(encima\);[^\n]*\n\s*else if \(dialogo\) ponerNota\(notaSinMarcar\([^\n]*\n\s*else jumpWanted = true;/;
  assert.ok(ax.test(vr), "the A/X branch: choose the marked answer, else (dialogue open) a note, else the jump");
  assert.ok(/piePistas\(/.test(panel) && /DIALOGO_VR\.pieY/.test(panel), "the footer is painted from the pure helper at pieY");
  assert.ok(!/Apunta y aprieta el gatillo · B: salir/.test(vr + panel), "the old one-line hint (drawn over the fourth answer) is gone");
});
