// VRA1: the headset's controls as numbers and tables, with no headset: what the right stick's up/down means while flying, where the dash
// binding is allowed, what darkens the comfort vignette, and the whole control scheme (packages/render/src/vr-mandos-tabla.ts) held
// together with the code that reads the buttons (vr.ts), the page that asks for the dash (main.ts), the sheet shown on entering
// (apps/plaza/xr-mandos.ts) and the docs. The real thing — a thumb on a headset's stick — cannot be judged here: it is the QA mission «vr-*».
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { UMBRAL_VUELO, VUELO_CADUCA_MS, direccionVuelo, hayImpulso, hayMovimientoVR, hayPieza } from "../packages/render/src/vr-mandos.ts";
import { BOTON_VR, MANDOS_VR, conflictos, type MandoVR } from "../packages/render/src/vr-mandos-tabla.ts";
import { lineasMandos } from "../apps/plaza/xr-mandos.ts";

const leer = (r: string): string => readFileSync(new URL(`../${r}`, import.meta.url), "utf8");
const sinComentarios = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
const VR_CRUDO = leer("packages/render/src/vr.ts");
const VR = sinComentarios(VR_CRUDO);
const MAIN = sinComentarios(leer("apps/plaza/main.ts"));

// ── flight: the right stick's up/down ───────────────────────────────────────────────────────────────────────────────
test("flight: the right stick pushed away from you climbs, towards you descends — the same two inputs as Space and Ctrl", () => {
  assert.equal(direccionVuelo(-1, false), 1, "stick forward (its y is negative) = up");
  assert.equal(direccionVuelo(1, false), -1, "stick back = down");
  assert.equal(direccionVuelo(-0.9, false), 1);
  assert.equal(direccionVuelo(0.9, false), -1);
  // the page turns it into the keyboard's inputs: up = BTN_JUMP (Space), down = BTN_BAJAR (Ctrl); nothing new reaches the server
  assert.match(MAIN, /if \(v > 0\) b \|= BTN_JUMP; else if \(v < 0\) b \|= BTN_BAJAR;/, "the page maps the headset's push onto the keyboard's buttons");
  assert.match(MAIN, /view\.vr\.active && session\.volando\(\)\) \{ const v = view\.vr\.alturaVuelo\(\)/, "and only while the server has you flying");
});

test("flight: inside the dead band, or with a dialogue / the entry bubble using the stick, it is zero", () => {
  assert.equal(UMBRAL_VUELO, 0.5);
  for (const ry of [0, 0.2, -0.2, 0.5, -0.5]) assert.equal(direccionVuelo(ry, false), 0, `ry ${ry} is inside the band`);
  assert.equal(direccionVuelo(-0.5001, false), 1, "just past the band it counts");
  assert.equal(direccionVuelo(0.5001, false), -1);
  assert.equal(direccionVuelo(-1, true), 0, "a dialogue or the entry bubble owns the stick");
  assert.equal(direccionVuelo(1, true), 0);
  assert.equal(direccionVuelo(Number.NaN, false), 0, "a broken reading is no push");
});

test("flight: a sweep of the stick gives exactly three answers and never a ramp (no acceleration of the view)", () => {
  const vistos = new Set<number>();
  for (let i = -20; i <= 20; i++) vistos.add(direccionVuelo(i / 20, false));
  assert.deepEqual([...vistos].sort(), [-1, 0, 1]);
});

test("flight: the right stick's SIDEWAYS push still snap-turns, one step per push, and never reads its vertical axis", () => {
  assert.match(VR, /else if \(Math\.abs\(rx\) > 0\.6\) \{\s*pagLatched = false;\s*if \(!turnLatched\) \{ turnLatched = true; yawDeg \+= rx > 0 \? -giroDeg : giroDeg;/, "turn = rx, latched until the stick returns to the middle");
  assert.match(VR, /vueloY = direccionVuelo\(ry, !!dialogo \|\| !!condVR\?\.abierto\);/, "the vertical axis only feeds the flight height");
  const giro = VR_CRUDO.slice(VR_CRUDO.indexOf("// snap turn: one step per push"), VR_CRUDO.indexOf("// movement in the direction the head looks"));
  assert.ok(giro.length > 100, "found the snap-turn block");
  assert.doesNotMatch(sinComentarios(giro), /\bry\b/, "the turn never looks at the vertical push");
});

// ── the comfort vignette ──────────────────────────────────────────────────────────────────────────────────────────────
test("vignette: closes for walking, a snap turn, or a vertical push while flying; a push on the ground moves nothing and darkens nothing", () => {
  assert.equal(hayMovimientoVR(0, false, 0, false), false, "standing still");
  assert.equal(hayMovimientoVR(0.4, false, 0, false), true, "walking");
  assert.equal(hayMovimientoVR(0, true, 0, false), true, "a snap turn");
  assert.equal(hayMovimientoVR(0, false, 1, true), true, "climbing");
  assert.equal(hayMovimientoVR(0, false, -1, true), true, "descending");
  assert.equal(hayMovimientoVR(0, false, 1, false), false, "pushing up on the ground: nothing moves");
  assert.equal(hayMovimientoVR(0, false, 0, true), false, "hovering with no push: nothing moves");
  assert.ok(VUELO_CADUCA_MS >= 100 && VUELO_CADUCA_MS <= 500, "flying counts only for a few ticks after the page last asked");
  assert.match(VR, /hayMovimientoVR\(m, turned, vueloY, performance\.now\(\) < volandoHasta\)/, "vr.ts asks it each frame");
  assert.match(VR, /alturaVuelo\(\): -1 \| 0 \| 1 \{ volandoHasta = performance\.now\(\) \+ VUELO_CADUCA_MS;/, "the page's flight read stamps «flying»");
});

// ── the dash: where it is allowed ───────────────────────────────────────────────────────────────────────────────────────
test("dash: asked only where the world's server carries the dash piece; never before its catalog arrives", () => {
  assert.equal(hayImpulso(null), false, "no catalog yet");
  assert.equal(hayImpulso(undefined), false);
  assert.equal(hayImpulso({ features: [] }), false);
  assert.equal(hayImpulso({ features: [{ id: "gestos" }, { id: "chat" }] }), false, "a server without the piece");
  assert.equal(hayImpulso({ features: [{ id: "gestos" }, { id: "impulso" }] }), true);
  assert.equal(hayPieza({ features: [{ id: "gestos" }] }, "gestos"), true);
  assert.equal(hayPieza({}, "gestos"), false, "a catalog with no feature list");
});

test("dash: a stick click is the same request as the T key — the page's `impulsoDePagina.pedir()` — and only after the dash gate", () => {
  assert.match(MAIN, /if \(view\.vr\.takeImpulso\(\) && hayImpulso\(session\.features\.catalog\)\) impulsoDePagina\.pedir\(\);/);
  assert.match(leer("features/impulso/client.ts"), /run: \(\) => \{ pagina\.pedir\(\); \}/, "the key's action runs that very call");
  assert.match(leer("apps/plaza/teclas.ts"), /id: "impulso"[^\n]*defecto: \["KeyT"\]/, "the T key");
});

test("dash: the click is read on the rising edge only, never with a dialogue or the menu in front, and never as run or jump", () => {
  assert.match(VR, /const clic = !!b\[3\]\?\.pressed;\s*if \(clic && !hs\[2\] && !dialogo && !menu\.abierto\) impulsoWanted = true;\s*hs\[2\] = clic;/);
  assert.match(VR, /takeImpulso\(\): boolean \{ const j = impulsoWanted; impulsoWanted = false; return j; \}/, "a press waits for the page's next tick, once");
});

// ── the button numbers the code reads are the table's ────────────────────────────────────────────────────────────────────
test("buttons: the xr-standard numbers vr.ts reads are the table's (trigger 0, grip 1, stick click 3, A/X 4, B/Y 5)", () => {
  assert.deepEqual({ ...BOTON_VR }, { gatillo: 0, agarre: 1, palancaClic: 3, ax: 4, by: 5 });
  const ab = /const ax = !!b\[(\d)\]\?\.pressed, by = !!b\[(\d)\]\?\.pressed;/.exec(VR), clic = /const clic = !!b\[(\d)\]\?\.pressed;/.exec(VR), agarre = /buttons\?\.\[(\d)\]\?\.pressed\) agarre = true;/.exec(VR);
  assert.ok(ab && clic && agarre, "vr.ts reads A/X, B/Y, the stick click and the grip where the test looks");
  assert.deepEqual([Number(ab![1]), Number(ab![2]), Number(clic![1]), Number(agarre![1])], [BOTON_VR.ax, BOTON_VR.by, BOTON_VR.palancaClic, BOTON_VR.agarre]);
});

// ── the table ───────────────────────────────────────────────────────────────────────────────────────────────────────────
const IDS_ESPERADOS = ["andar", "girar", "saltar", "usar", "agarrar", "impulso", "soltar", "subir", "bajar", "aterrizar", "menu", "atras", "gestos", "ir", "controles", "recentrar"];

test("table: every control has a unique id, an input, and words in both languages — what it does and when it does nothing", () => {
  assert.deepEqual(MANDOS_VR.map((m) => m.id), IDS_ESPERADOS);
  assert.equal(new Set(MANDOS_VR.map((m) => m.id)).size, MANDOS_VR.length);
  for (const m of MANDOS_VR) {
    assert.match(m.entrada, /^(left|right|either|menu)\/[a-z+-]+$/, `${m.id}: entrada ${m.entrada}`);
    for (const campo of ["control", "efecto", "salvo"] as const) {
      assert.ok(m[campo].en.length > 0 && m[campo].es.length > 0, `${m.id}.${campo} in both languages`);
      if (m[campo].en !== "—") assert.notEqual(m[campo].en, m[campo].es, `${m.id}.${campo}: the Spanish is its own words`);
    }
    assert.ok(["empujar", "pulsar", "mantener", "apuntar"].includes(m.gesto), `${m.id} gesture`);
    assert.ok(["cualquiera", "suelo", "vuelo", "mano-llena", "menu"].includes(m.contexto), `${m.id} context`);
  }
});

test("table: no two controls claim the same input for the same gesture in the same context", () => {
  assert.deepEqual(conflictos(), []);
  const malo: MandoVR[] = [MANDOS_VR.find((m) => m.id === "saltar")!, { ...MANDOS_VR.find((m) => m.id === "menu")!, id: "otro", entrada: "either/ax" }];
  assert.deepEqual(conflictos(malo), [["saltar", "otro"]], "the checker does find a clash");
  const solapa: MandoVR[] = [{ ...MANDOS_VR[0]!, id: "a", entrada: "right/stick-y+", contexto: "cualquiera", gesto: "empujar" }, { ...MANDOS_VR[0]!, id: "b", entrada: "right/stick-y+", contexto: "vuelo", gesto: "empujar" }];
  assert.deepEqual(conflictos(solapa), [["a", "b"]], "«anywhere» overlaps every context");
  const distinto: MandoVR[] = [{ ...MANDOS_VR[0]!, id: "a", entrada: "right/stick-y+", contexto: "suelo", gesto: "empujar" }, { ...MANDOS_VR[0]!, id: "b", entrada: "right/stick-y+", contexto: "vuelo", gesto: "empujar" }];
  assert.deepEqual(conflictos(distinto), [], "two different contexts may share an input");
});

test("table: the press that dashes and the hold that drops are one input in two ways, and the table says the press also dashes", () => {
  const impulso = MANDOS_VR.find((m) => m.id === "impulso")!, soltar = MANDOS_VR.find((m) => m.id === "soltar")!;
  assert.equal(impulso.entrada, soltar.entrada);
  assert.equal(impulso.gesto, "pulsar"); assert.equal(soltar.gesto, "mantener"); assert.equal(soltar.contexto, "mano-llena");
  assert.match(soltar.efecto.en, /also asks for the dash/);
  assert.match(leer("packages/render/src/manos.ts"), /export const SOLTAR_PULSAR_MS = 500;/, "the hold is half a second");
  assert.match(soltar.control.en, /0\.5 s/);
});

test("table: flight rows live only in the flying context, on the right stick's vertical axis, and say who moves the avatar", () => {
  const subir = MANDOS_VR.find((m) => m.id === "subir")!, bajar = MANDOS_VR.find((m) => m.id === "bajar")!, girar = MANDOS_VR.find((m) => m.id === "girar")!;
  assert.deepEqual([subir.contexto, bajar.contexto], ["vuelo", "vuelo"]);
  assert.deepEqual([subir.entrada, bajar.entrada], ["right/stick-y+", "right/stick-y-"]);
  assert.equal(girar.entrada, "right/stick-x", "the snap turn keeps left/right");
  assert.match(subir.efecto.en, /Space/); assert.match(bajar.efecto.en, /Ctrl/);
  assert.match(subir.efecto.en, /the server moves you/);
});

test("table: the wrist-menu rows say where they live and that they ask what the computer asks", () => {
  const gestos = MANDOS_VR.find((m) => m.id === "gestos")!, ir = MANDOS_VR.find((m) => m.id === "ir")!;
  assert.deepEqual([gestos.contexto, ir.contexto], ["menu", "menu"]);
  assert.deepEqual([gestos.gesto, ir.gesto], ["apuntar", "apuntar"]);
  assert.match(gestos.efecto.en, /eight/); assert.match(gestos.efecto.en, /same request as the wheel/);
  assert.match(ir.efecto.en, /same request as the computer's «Go to them»/);
});

// ── the sheet shown on entering, and the docs ────────────────────────────────────────────────────────────────────────────
test("sheet: the controls sheet names the dash and flight in both languages, inside its eight lines", () => {
  const en = lineasMandos("en").join("\n"), es = lineasMandos("es").join("\n");
  assert.equal(lineasMandos("en").length, 8); assert.equal(lineasMandos("es").length, 8);
  assert.match(en, /stick click: dash/); assert.match(en, /flying: up\/down/);
  assert.match(es, /clic palanca: impulso/); assert.match(es, /volando: subir\/bajar/);
});

test("docs: the piece's page lists every control of the table by its id, and the index of EXTENDER.md points at it", () => {
  const doc = leer("docs/extender/vr-mandos.md");
  for (const m of MANDOS_VR) assert.ok(doc.includes(`\`${m.id}\``), `docs/extender/vr-mandos.md names «${m.id}»`);
  assert.match(leer("docs/EXTENDER.md"), /\(extender\/vr-mandos\.md\)/, "ONE line in the index of EXTENDER.md");
  assert.match(doc, /UNVERIFIED|not verified|no real headset/i, "it says what cannot be checked without a headset");
});
