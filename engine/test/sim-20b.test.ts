// The director's results: by adventure, the human verdict apart from what the game observed, and nothing invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { arbol, htmlAventuras, porAventura, separarComprobaciones, veredictosHumanos } from "../apps/plaza/informe-director-aventuras.ts";
import type { Datos, Jugador } from "../apps/plaza/informe-director-aventuras.ts";
import { crearInformeDirector } from "../apps/plaza/informe-director.ts";
import { fijarIdioma } from "../packages/client/src/idioma.ts";
import { descargaResumen, resumen } from "../apps/plaza/informe-director-resumen.ts";
import { crearInformes } from "../features/misiones/informes.ts";

const BAD = `</script><img src=x onerror=1>"'&`;
const utc = "2026-12-31T10:00:00Z";
const answer = (extra: Record<string, string>) => ({ utc, persona: "Ann", pregunta: "q", respuesta: BAD, ...extra });
const player = (nombre: string, aventuras: unknown[], respuestas: unknown[], pendientes: unknown[] = []) =>
  ({ nombre, informe: { formato: "informe@1", verificado: false, generado: utc, aventuras, respuestas, pendientes } }) as Jugador;
const players = (): Jugador[] => [
  player(BAD, [{ id: "a", titulo: "Hook", estado: "hecha", pasos_hechos: 2, pasos: 2, intentos: 3, fallos: 1, duracion_s: 40 }],
    [answer({ prueba: "Q1", veredicto: "no_pasa" }), answer({ prueba: "Q1", veredicto: "pasa" }), answer({ veredicto: "fallo" })]),
  player("Bo", [], [], [{ aventura: "Hook", paso: "not started" }, { aventura: "Hunt", paso: "not started" }]),
];

test("completing is not passing, a game check is not a human verdict, and absent is not failed", () => {
  const split = separarComprobaciones(players());
  const [, , auto] = split[0]!.informe.respuestas;
  assert.deepEqual([auto!.veredicto, auto!.comprobacion], [undefined, "fallo"]);
  const v = veredictosHumanos(split);
  assert.deepEqual(v.map((p) => [p.prueba, p.participantes.map((x) => x.veredicto)]), [["Q1", ["pasa", null]]]);
  const a = porAventura(split);
  assert.deepEqual(a.map((x) => [x.titulo, x.participantes.map((p) => p.estado)]), [["Hook", ["hecha", "sin_empezar"]], ["Hunt", ["sin_datos", "sin_empezar"]]]);
  const text = JSON.stringify(arbol({ mundo: "W", fecha: utc, jugadores: split }));
  for (const t of ["Completed (not a verdict)", "Not done", "Passed", "Hints used: Not recorded", "No overall human verdict for this adventure"]) assert.ok(text.includes(t), t);
  assert.ok(!text.includes('"Failed"'));
});

test("the file is self-contained, escaped, carries its JSON and follows the language", () => {
  const d: Datos = { mundo: BAD, fecha: utc, jugadores: separarComprobaciones(players()) };
  const page = htmlAventuras(d);
  assert.ok(!page.includes("<img"));
  assert.equal(page.match(/<\/script>/g)!.length, 2);
  assert.doesNotMatch(page, /(?:src|href)=["']?https?:/);
  const json = JSON.parse(/<script type="application\/json" id="datos">([\s\S]*?)<\/script>/.exec(page)![1]!);
  assert.equal(json.formato, "informe-director-aventuras@1");
  assert.equal(json.mundo, BAD);
  assert.equal(json.aventuras.length, 2);
  fijarIdioma("es");
  try {
    const es = htmlAventuras(d);
    assert.match(es, /<html lang="es">/);
    for (const t of ["Resultados por aventura", "Superada", "No realizada"]) assert.ok(es.includes(t), t);
  } finally { fijarIdioma("en"); }
});

test("the summary sets automatic checks apart from human verdicts, in both languages, keeping the step detail", () => {
  const steps = [{ n: 0, texto: "step one", intentos: 2, fallos: 1 }];
  const d: Datos = { mundo: BAD, fecha: utc, jugadores: separarComprobaciones([player("Ann", [{ id: "a", titulo: "Hook", estado: "activa", pasos_hechos: 0, pasos: 1, pasos_detalle: steps }], [answer({ prueba: "Q1", veredicto: "pasa", aventura: "a" }), answer({ veredicto: "fallo" })])]) };
  const charted = "<main><p>charts</p></main>";
  assert.deepEqual(resumen({ ...d, jugadores: [player("Bob", [], [])] }), [], "nothing to add in English without automatic checks");
  for (const [lang, title] of [["en", "Automatic checks and human verdicts"], ["es", "Comprobaciones automáticas y veredictos humanos"]] as const) {
    fijarIdioma(lang);
    try {
      assert.ok(JSON.stringify(resumen(d)).includes(title), lang);
      const page = descargaResumen(d, charted);
      assert.ok(page.includes(title), lang);
      assert.ok(!page.includes("<img"));
      if (lang === "en") { assert.ok(page.startsWith("<main><p>charts</p><section>")); continue; }
      assert.ok(page.includes('<html lang="es"'));
      assert.equal(page.match(/<\/script>/g)!.length, 2);
      const json = JSON.parse(/<script type="application\/json" id="datos">([\s\S]*?)<\/script>/.exec(page)![1]!);
      assert.deepEqual(json.jugadores[0].informe.aventuras[0].pasos_detalle, steps);
      assert.equal(json.jugadores[0].informe.respuestas[1].comprobacion, "fallo");
    } finally { fijarIdioma("en"); }
  }
});

test("the server names the adventure only when told, the attempt only while under way, and drops it on a merge", () => {
  const i = crearInformes();
  const line = { utc, persona: "Ann", pregunta: "q", respuesta: "r" };
  const A = { misiones: new Map([["m", { id: "m", titulo: "Hook", pasos: [{ id: "s", texto: "t" }] }]]), pnjs: new Map(), cosas: new Map(), dadores: new Map() } as unknown as Parameters<typeof i.libro>[3];
  const active = { activas: { m: { paso: 0, hechos: [], tiene: [] } }, hechas: [] } as unknown as Parameters<typeof i.libro>[2];
  const read = (): [string?, number?][][] => JSON.parse(i.trozos(utc).join("")).jugadores.map((j: { informe: { respuestas: { aventura?: string; intento?: number }[] } }) => j.informe.respuestas.map((r) => [r.aventura ?? null, r.intento ?? null]));
  i.respuesta("g:guest", "Ann", line, "m"); // not started yet
  i.libro("g:guest", "Ann", active, A, "not started", Date.parse(utc));
  i.respuesta("g:guest", "Ann", line, "m");
  i.respuesta("g:guest", "Ann", line);
  assert.deepEqual(read(), [[["m", null], ["m", 1], [null, null]]]);
  i.respuesta("g:account", "Ann", line);
  i.adoptar("guest", "account");
  assert.deepEqual(read(), [[[null, null], ["m", null], ["m", null], [null, null]]]);
});

class El {
  tag: string; children: (El | string)[] = []; style: Record<string, string> = {}; attrs: Record<string, string> = {}; listeners: Record<string, () => void> = {}; [k: string]: any;
  constructor(tag: string) { this.tag = tag; this.hidden = false; }
  set textContent(v: string) { this.children = [String(v)]; }
  get textContent(): string { return this.children.map((c) => (typeof c === "string" ? c : c.textContent)).join(""); }
  append(...n: (El | string)[]) { this.children.push(...n); }
  appendChild(n: El) { this.append(n); return n; }
  replaceChildren(...n: (El | string)[]) { this.children = n; }
  setAttribute(k: string, v: string) { this.attrs[k] = v; }
  addEventListener(k: string, f: () => void) { this.listeners[k] = f; }
  showModal() { this.open = true; } close() { this.open = false; } remove() {}
  click() { this.listeners.click?.(); }
  all(): El[] { return [this, ...this.children.flatMap((c) => (typeof c === "string" ? [] : c.all()))]; }
}

test("the director's panel switches to the view by adventure and saves that file", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const files: Blob[] = [];
  t.mock.method(URL, "createObjectURL", (b: Blob) => { files.push(b); return "blob:x"; });
  t.mock.method(URL, "revokeObjectURL", () => {});
  const body = new El("body");
  Object.assign(globalThis, { document: { createElement: (tag: string) => new El(tag), body, documentElement: { style: { getPropertyValue: () => "" }, lang: "en" } } });
  let arrive!: (d: { generado: string; jugadores: unknown[] }) => void;
  const panel = crearInformeDirector({ fuente: { pedir: () => ({ ok: true }), alLlegar: (fn) => { arrive = fn; return () => {}; } }, mundo: () => "W" });
  const find = (text: string) => body.all().find((n) => n.tag === "button" && n.textContent === text)!;
  const frame = body.all().find((n) => n.tag === "iframe")!;
  panel.abrir();
  assert.equal(find("Download by adventure").disabled, true);
  arrive({ generado: utc, jugadores: players() });
  find("By adventure").click();
  const view = body.all().find((n) => n.id === "informe-director-aventuras")!;
  assert.equal(frame.hidden, true);
  assert.equal(view.hidden, false);
  assert.ok(view.textContent.includes("Human verdicts by QA test") && view.textContent.includes(BAD));
  assert.ok(view.all().every((n) => n.tag !== "img"));
  find("Download by adventure").click();
  assert.ok((await files.at(-1)!.text()).includes("informe-director-aventuras@1"));
  find("Group overview").click();
  assert.equal(frame.hidden, false);
  panel.abrir();
  assert.equal(view.textContent, "", "no stale results while loading");
});
