// Secondary downloads of apps/plaza/main.ts that had a `catch` but no time limit. Each block is cut out of main.ts and run
// with a fake `import()`: a download that never settles must give up, a later one must work, and the late arrival of the
// abandoned one must do nothing.
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { boundedLoad, mountWhenLoaded, LOAD_TIMEOUT_MS } from "../apps/plaza/bounded-load.ts";

const main = readFileSync(new URL("../apps/plaza/main.ts", import.meta.url), "utf8");

function block(from: string, to: string): string {
  const a = main.indexOf(from), b = main.indexOf(to, a + 1);
  assert.ok(a >= 0 && b > a, `markers not found: ${from}`);
  return main.slice(a, b);
}
const AsyncFunction = (async () => {}).constructor as new (...a: string[]) => (...v: unknown[]) => Promise<unknown>;
function run(code: string, scope: Record<string, unknown>, result = ""): Promise<unknown> {
  const all = { boundedLoad, mountWhenLoaded, ...scope };
  const js = stripTypeScriptTypes(code).replace(/\bimport\("/g, 'fakeImport("') + result;
  return new AsyncFunction(...Object.keys(all), js)(...Object.values(all));
}
const flush = async (): Promise<void> => { for (let i = 0; i < 10; i++) await new Promise((r) => setImmediate(r)); };
const pass = async (t: TestContext, ms: number): Promise<void> => { t.mock.timers.tick(ms); await flush(); };
function quiet(t: TestContext): void { t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] }); t.mock.method(console, "warn", () => {}); }

/** The first `hung` downloads never settle until `late()`; the next ones bring `piece`. */
function stuck(piece: unknown, hung = 1) {
  const release: (() => void)[] = [];
  const net = {
    calls: 0,
    fakeImport: (): Promise<unknown> => (++net.calls <= hung ? new Promise((r) => release.push(() => r(piece))) : Promise.resolve(piece)),
    late: async (): Promise<void> => { release.forEach((f) => f()); await flush(); },
  };
  return net;
}

test("screen panel: a hung download gives up, the next press opens it, the late one opens nothing", async (t) => {
  quiet(t);
  let mounts = 0;
  const opened: unknown[] = [];
  const announced: string[] = [];
  const net = stuck({ montarPantallaPanel: () => { mounts++; return { abrir: (k: unknown) => opened.push(k) }; } });
  const open = await run(block("// The «Screen» panel (lazy)", 'alPrimerCuadro(() => void mountWhenLoaded("mover-ventanas"'), {
    cargarPeticiones: async () => {}, anunciar: (s: string) => announced.push(s), tx: (en: string) => en,
    fakeImport: net.fakeImport, loadFullscreen() {}, pantallasWeb: {}, ajustesMundo: {}, pantallaRed: {}, compartir: {}, constructor: {}, view: {}, soltar: {}, session: {}, chatDePagina: {},
  }, "\nreturn abrirPantalla;") as (k: string) => void;
  open("a"); await pass(t, LOAD_TIMEOUT_MS);
  assert.deepEqual(announced, ["Could not open the screen. Try again."]);
  open("b"); await flush(); await net.late();
  assert.equal(net.calls, 2);
  assert.equal(mounts, 1);
  assert.deepEqual(opened, ["b"]);
});

test("sharing requests: a hung download is reported, the next notice mounts once", async (t) => {
  quiet(t);
  let mounts = 0, notice = (): void => {};
  const said: string[] = [];
  let opens = 0;
  const net = stuck({ mountRequests: () => { mounts++; return () => { opens++; }; } });
  const load = await run(block("// The moderator inbox", "// Shares belong"), {
    fakeImport: net.fakeImport, ajustesMundo: { live: { inbox: { size: 1 }, subscribe: (f: () => void) => { notice = f; } } },
    chatDePagina: {}, constructor: {}, decirPantalla: (s: string) => said.push(s), tx: (a: string) => a,
  }, "\nreturn cargarPeticiones;") as () => Promise<() => void>;
  notice(); await pass(t, LOAD_TIMEOUT_MS);
  assert.equal(said.length, 1);
  notice(); const fromPanel = load(); await flush(); await net.late(); notice(); await flush();
  assert.equal(net.calls, 2);
  assert.equal(mounts, 1);
  assert.equal(opens, 0);
  (await fromPanel)();
  assert.equal(opens, 1);
});

test("full screen viewer: a hung download gives up, the next request mounts once", async (t) => {
  quiet(t);
  let mounts = 0;
  const net = stuck({ montarPantallaCompleta: () => { mounts++; return {}; } });
  const load = await run(block("const loadFullscreen", "// ---- J4/J5"), {
    fakeImport: net.fakeImport, asiento: { mio: () => null, lista: () => [] }, view: {}, escribiendo: () => false, pesca: {}, exponerAntes() {},
  }, "\nreturn loadFullscreen;") as () => Promise<unknown>;
  const first = load().then(() => "mounted", () => "gave up");
  await pass(t, LOAD_TIMEOUT_MS);
  void load().catch(() => {}); await flush(); await net.late();
  assert.equal(await Promise.race([first, flush().then(() => "still waiting")]), "gave up");
  assert.equal(net.calls, 2);
  assert.equal(mounts, 1);
});

test("guide: a hung download gives up, the next change mounts once", async (t) => {
  quiet(t);
  let mounts = 0, changed = (): void => {};
  const net = stuck({ montarGuia: () => { mounts++; return {}; } });
  await run(block("let guiaPagina", "// M7 embed mode"), {
    fakeImport: net.fakeImport, espejoCtl: { interruptor: { activa: () => true }, vista: () => ({ guia: {} }), alCambiar: (f: () => void) => { changed = f; } }, session: {}, view: {},
  });
  await pass(t, LOAD_TIMEOUT_MS);
  changed(); await flush(); await net.late(); changed(); await flush();
  assert.equal(net.calls, 2);
  assert.equal(mounts, 1);
});

/** Pieces nobody asks for again: they must retry on their own. */
async function onItsOwn(t: TestContext, from: string, to: string, piece: unknown, scope: Record<string, unknown>) {
  quiet(t);
  const net = stuck(piece);
  await run(block(from, to), { fakeImport: net.fakeImport, ...scope });
  await pass(t, LOAD_TIMEOUT_MS); await pass(t, 2_000); await net.late();
  return net;
}

test("embed bridge: a hung download is asked for again and mounted once", async (t) => {
  let mounts = 0;
  const net = await onItsOwn(t, "// M7 embed mode", 'espejoCtl.alCambiar((que) => { if (que === "ficha"', { montarEmbed: () => { mounts++; } },
    { window: { parent: {} }, location: { search: "?embed=1" }, estado: null, espejoCtl: {} });
  assert.equal(net.calls, 2);
  assert.equal(mounts, 1);
});

test("black-and-white theme: a hung download is asked for again and applied once", async (t) => {
  let applied = 0;
  // two files per attempt: only the first one hangs
  const net = await onItsOwn(t, "// entorno.json `tema:", "espejoCtl.configurar", { temaMapa() {}, aplicarTemaByn: () => { applied++; } },
    { estado: { temaHud: "black-and-white" } });
  assert.equal(net.calls, 4);
  assert.equal(applied, 1);
});

test("AI view panel: a hung download is asked for again and mounted once", async (t) => {
  let mounts = 0;
  const net = await onItsOwn(t, "// IA8 (M-11", "const miAvatar", { montarVerIA: () => { mounts++; return { abrir() {} }; } },
    { params: new URLSearchParams("veria"), iaPagina: {}, session: {}, anunciar() {}, nombreDelMundo: "", chatDePagina: {}, constructor: {} });
  assert.equal(net.calls, 2);
  assert.equal(mounts, 1);
});
