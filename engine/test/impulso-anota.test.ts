// impulso: what the browser leg writes down inside the page (tools/e2e-impulso-anota.mjs). The two ways the leg went red on a starved machine with the
// engine right: the event log keeps 32 events and a busy plaza pushes the sound out before it is counted, and «press during the wait» arrived when the
// wait was over. No browser: a fake page object with the engine's own rule for the log.
import { test } from "node:test";
import assert from "node:assert/strict";
import { anotar } from "../tools/e2e-impulso-anota.mjs";

type Ev = { feature: string; event: string; msg: Record<string, unknown> };
type Anota = { sonidos: number; enfriaAlPulsar: number[]; chipEnEspera: boolean };

function pagina(t: { after(fn: () => void): void }) {
  const g = globalThis as Record<string, any>, antes = { n: g.__numinia, d: g.document, l: g.addEventListener };
  const log: Ev[] = [], botones: string[] = [], oyentes: ((e: { code: string }) => void)[] = [];
  let imp = 0, dibujos = 0;
  g.__numinia = { session: { features: { log }, predicho: () => ({ imp }) }, view: { sync() { dibujos++; } } };
  g.document = { querySelectorAll: () => botones.map((c) => ({ classList: { contains: (x: string) => x === c } })) };
  g.addEventListener = (tipo: string, fn: (e: { code: string }) => void, captura?: boolean) => { if (tipo === "keydown" && captura) oyentes.push(fn); };
  t.after(() => { g.__numinia = antes.n; g.document = antes.d; g.addEventListener = antes.l; delete g.__anota; });
  anotar();
  return {
    log, botones, anota: g.__anota as Anota, dibujos: () => dibujos,
    llega: (feature: string, event: string, msg = {}) => { log.push({ feature, event, msg }); if (log.length > 32) log.shift(); }, // packages/feature: «last 32 events»
    espera: (n: number) => { imp = n; }, pulsa: (code: string) => { for (const f of oyentes) f({ code }); }, cuadro: () => g.__numinia.view.sync({}, []),
  };
}

test("impulso (leg): the sound of a dash is counted even when 40 events of a fight push it out of the 32-event log", (t) => {
  const p = pagina(t);
  p.llega("sonido", "suena", { sonido: "impulso" });
  for (let i = 0; i < 40; i++) p.llega("lucha", "ataca");
  p.llega("sonido", "suena", { sonido: "campana" });
  p.llega("sonido", "suena", { sonido: "impulso" });
  assert.equal(p.log.filter((l) => l.msg.sonido === "impulso").length, 1, "the log itself has lost the first one");
  assert.equal(p.log.length, 32, "and it still keeps 32");
  assert.equal(p.anota.sonidos, 2);
});

test("impulso (leg): each press keeps the wait the simulation had left when the key arrived; other keys are not noted", (t) => {
  const p = pagina(t);
  p.pulsa("KeyT"); p.espera(37); p.pulsa("KeyT"); p.pulsa("KeyW"); p.espera(0); p.pulsa("KeyT");
  assert.deepEqual(p.anota.enfriaAlPulsar, [0, 37, 0]);
});

test("impulso (leg): the shaded chip counts only if it was seen during the wait, and the page still draws", (t) => {
  const p = pagina(t);
  p.botones.push("enfriando"); p.cuadro();
  assert.equal(p.anota.chipEnEspera, false, "not in the wait");
  p.botones.length = 0; p.espera(20); p.cuadro();
  assert.equal(p.anota.chipEnEspera, false, "in the wait, chip clear");
  p.botones.push("enfriando"); p.cuadro(); p.espera(0); p.botones.length = 0; p.cuadro();
  assert.equal(p.anota.chipEnEspera, true);
  assert.equal(p.dibujos(), 4);
});
