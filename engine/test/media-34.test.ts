// Shared browsing of a web screen (features/web/control.ts): who operates it, how the control passes and comes back, what clears it and
// what a late visitor sees. Headless: real instance, real pages, a fake prober (no network); one test uses the world's real roles and chat.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { AJUSTES_ESTADO, defineFeature, serverPart } from "../packages/feature/src/index.ts";
import { setBody, TICK_HZ } from "../packages/sim/src/index.ts";
import { fx } from "../packages/core/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { crearRoles } from "../packages/server/src/roles-mundo.ts";
import { agenteDe } from "../packages/instance/src/identidad.ts";
import chatServer from "../features/chat/server.ts";
import { crearCliente as crearChat } from "../features/chat/client.ts";
import { crearWeb } from "../features/web/server.ts";
import type { Cabeceras } from "../features/web/server.ts";
import { crearCliente } from "../features/web/client.ts";
import { secretoEn, textoControl } from "../features/web/control.ts";
import { INVITADO_RAFAGA } from "../features/web/feature.ts";
import { keeper } from "./util/base.ts";

const PROPIA = "https://sitio.example/propia";
const url = (n: number | string) => `https://sitio.example/${n}`;
const respira = () => new Promise<void>((ok) => setImmediate(ok));
const num = { kind: "fixed", min: -100, max: 100, step: 0.1, default: 0 } as const;
const monitores = defineFeature({
  id: "objetos", version: 1, describe: "Test monitors.", intents: { quitar: { describe: "Deletes m1.", spoken: "delete", fields: {} } },
  state: { describe: "Things.", fields: { tipo: { kind: "enum", values: ["video", "imagen"], default: "video" }, x: num, y: num, z: num } },
});
const ajustes = defineFeature({ id: AJUSTES_ESTADO.feature, version: 1, describe: "Who may share.", state: { describe: "Settings.", fields: { compartir: { kind: "text", maxBytes: 20, default: "" } } } });

/** Pages 0 and 1 direct, page 2 rules, the rest are guests. m1 and m2 are monitors in reach. */
function mundo(o: { n?: number; todos?: boolean; probar?: (u: string) => Promise<Cabeceras>; idioma?: string } = {}) {
  const dirigen = new Set<number>(), mandan = new Set<number>(), reloj = { ms: 1_000_000 };
  const web = crearWeb({ dominios: ["sitio.example", "youtube.com"], probar: o.probar ?? (async () => ({ xfo: null, csp: null })), reloj: () => reloj.ms, idioma: o.idioma ?? "es" });
  const inst = new Instance({
    seed: 3, capacity: 16, k: 50, snapshotEvery: 2, identitySign: signer("una-clave-de-prueba-larga"), log: () => {}, aparicion: { x: 0, z: 0, radio: 1 },
    features: [
      serverPart(ajustes, (api) => { api.state.set(AJUSTES_ESTADO.clave, { compartir: o.todos ? "todos" : "moderadores" }); }),
      serverPart(monitores, (api) => { for (const [k, x] of [["m1", 0], ["m2", 3]] as const) api.state.set(k, { tipo: "video", x, y: 1, z: -3 }); api.on("quitar", () => api.state.delete("m1")); }),
      web,
    ],
    puede: (_w, accion, e) => mandan.has(e) ? accion === "mandar" || accion === "dirigir" : accion === "dirigir" && dirigen.has(e),
  });
  const gente: ReturnType<typeof entrar>[] = [];
  function entrar() {
    const t = inst.join(gente.length), c = crearCliente();
    const s = new ClientSession(t, { features: [c.part], identity: keeper() });
    return { t, s, w: c.web };
  }
  const pump = (k = 4) => { for (let i = 0; i < k; i++) { for (const p of gente) p.t.flush(); inst.tick(); for (const p of gente) p.t.flush(); reloj.ms += 50; } };
  const llega = () => { const p = entrar(); gente.push(p); pump(); setBody(inst.sim, p.s.entity, { x: fx(0), y: 0, z: 0, vy: 0, air: 0, buf: 0 }); pump(2); return p; };
  const sale = (p: ReturnType<typeof entrar>) => { inst.disconnect(p.s.entity); gente.splice(gente.indexOf(p), 1); };
  for (let i = 0; i < (o.n ?? 4); i++) { const e = llega().s.entity; if (i < 2) dirigen.add(e); if (i === 2) mandan.add(e); }
  pump(24); // the permissions above reach every page
  /** Ask for something as this page; returns the refusal ("" = done). A second passes, so the rate limit is never the reason. */
  const pide = (p: ReturnType<typeof entrar>, f: (w: typeof p.w) => { ok: boolean }) => { p.w.estado.ultimoRechazo = ""; assert.ok(f(p.w).ok); pump(24); return p.w.estado.ultimoRechazo; };
  const ve = (p: ReturnType<typeof entrar>, id = "w1") => p.w.pantallas().find((x) => x.id === id);
  return { inst, gente, pump, llega, sale, pide, ve, dirigen, mandan, reloj };
}
/** The same world with screen w1 put by page 0. */
function conPantalla(o: Parameters<typeof mundo>[0] = {}) {
  const W = mundo(o);
  assert.equal(W.pide(W.gente[0], (w) => w.poner({ url: PROPIA, titulo: "Sala", x: 0, z: -3 })), "");
  return W;
}

test("individual by default: no operator, nothing to navigate; shared: everybody sees what the operator opens, and back again", async () => {
  const W = conPantalla(), [A, B, , G] = W.gente;
  assert.deepEqual(G.w.control("w1"), { compartida: false, url: "", serie: 0, operador: -1, nombre: "", mando: "no" });
  assert.match(W.pide(A, (w) => w.navegar("w1", url(1))), /modo individual/);
  assert.equal(W.pide(A, (w) => w.compartir("w1")), "");
  assert.equal(A.w.control("w1").mando, "mio");
  assert.equal(B.w.control("w1").mando, "no", "a director does not take it from another director");
  assert.equal(W.ve(G)!.url, PROPIA, "nobody has navigated yet");
  let dibujos = 0; G.w.alCambiar((q) => { if (q === "pantallas") dibujos++; });
  assert.equal(W.pide(A, (w) => w.navegar("w1", url(1))), "");
  await respira(); W.pump();
  for (const p of W.gente) assert.deepEqual([W.ve(p)!.url, W.ve(p)!.marco, W.ve(p)!.compartida, W.ve(p)!.propia], [url(1), "si", true, PROPIA]);
  assert.ok(dibujos > 0, "the page is told to draw again");
  const serie = G.w.control("w1").serie;
  W.pide(A, (w) => w.navegar("w1", url(1)));
  assert.equal(G.w.control("w1").serie, serie + 1, "the same address opened again counts");
  assert.equal(W.pide(A, (w) => w.compartir("w1", false)), "");
  for (const p of W.gente) { assert.equal(W.ve(p)!.url, PROPIA); assert.equal(p.w.control("w1").compartida, false); }
});

test("no new permission: a guest neither shares, takes, navigates nor receives the control; a hand-made message changes nothing", () => {
  const W = conPantalla(), [A, B, , G] = W.gente;
  assert.match(W.pide(G, (w) => w.compartir("w1")), /dueños del mundo/);
  W.pide(A, (w) => w.compartir("w1"));
  for (const f of [(w: typeof G.w) => w.tomar("w1"), (w: typeof G.w) => w.navegar("w1", url(1)), (w: typeof G.w) => w.compartir("w1", false)]) assert.match(W.pide(G, f), /dueños del mundo/);
  assert.match(W.pide(G, (w) => w.ceder("w1", G.s.entity)), /tiene el control/);
  assert.match(W.pide(A, (w) => w.ceder("w1", G.s.entity)), /solo se cede a quien ya puede/);
  assert.match(W.pide(A, (w) => w.ceder("w1", 999)), /no está ahora/);
  assert.match(W.pide(B, (w) => w.navegar("w1", url(1))), /tiene el control/, "a director who does not operate it either");
  assert.equal(A.w.control("w1").mando, "mio");
  assert.equal(W.ve(G)!.url, PROPIA);
  assert.equal(G.w.estado.puede, false);
});

test("hand over and take back between directors; whoever rules may always take it", () => {
  const W = conPantalla(), [A, B, M, G] = W.gente;
  W.pide(A, (w) => w.compartir("w1")); W.pide(A, (w) => w.navegar("w1", url(1)));
  assert.match(W.pide(B, (w) => w.tomar("w1")), /pídaselo/);
  assert.equal(W.pide(A, (w) => w.ceder("w1", B.s.entity)), "");
  assert.deepEqual([A.w.control("w1").mando, B.w.control("w1").mando, G.w.control("w1").mando, G.w.control("w1").operador], ["puede", "mio", "no", B.s.entity]);
  assert.equal(W.ve(G)!.url, url(1), "the page stays when the control passes");
  assert.match(B.w.estado.ultimoRelevo, /Usted tiene ahora el control/);
  assert.match(G.w.estado.ultimoRelevo, /tiene ahora el control de «Sala»/);
  assert.match(W.pide(A, (w) => w.navegar("w1", url(2))), /tiene el control/);
  assert.equal(W.pide(B, (w) => w.navegar("w1", url(3))), "");
  assert.equal(W.pide(A, (w) => w.tomar("w1")), "", "who handed it over takes it back");
  assert.match(B.w.estado.ultimoRelevo, /ya no tiene el control/);
  assert.match(W.pide(B, (w) => w.tomar("w1")), /pídaselo/, "and it was not B's to take back");
  assert.equal(W.pide(M, (w) => w.tomar("w1")), "");
  assert.equal(W.pide(M, (w) => w.ceder("w1")), "", "left free");
  assert.deepEqual([G.w.control("w1").operador, G.w.control("w1").nombre, B.w.control("w1").mando], [-1, "", "puede"]);
  assert.equal(W.pide(B, (w) => w.tomar("w1")), "");
});

test("the operator leaves: the control is free, the page stays, and whoever gets the same connection number inherits nothing", () => {
  const W = conPantalla(), [A, B, , G] = W.gente;
  W.pide(A, (w) => w.compartir("w1")); W.pide(A, (w) => w.navegar("w1", url(1)));
  const numero = A.s.entity;
  W.sale(A); // `dirigen` still holds the number: the worst case, the next one may direct too
  const N = W.llega();
  assert.equal(N.s.entity, numero, "the number is used again");
  assert.deepEqual([N.w.control("w1").mando, N.w.control("w1").operador, W.ve(G)!.url], ["puede", -1, url(1)]);
  assert.match(W.pide(N, (w) => w.navegar("w1", url(2))), /Solo puede hacerlo quien tiene el control/);
  // nor the right to take it back
  W.pide(N, (w) => w.tomar("w1")); W.pide(N, (w) => w.ceder("w1", B.s.entity));
  W.sale(N);
  const O = W.llega();
  assert.equal(O.s.entity, numero);
  assert.match(W.pide(O, (w) => w.tomar("w1")), /pídaselo/);
});

test("losing the role frees the control and keeps the page; another identity on the same connection too", () => {
  const W = conPantalla(), [A, B, , G] = W.gente;
  W.pide(A, (w) => w.compartir("w1")); W.pide(A, (w) => w.navegar("w1", url(1)));
  W.dirigen.delete(A.s.entity); W.pump(24);
  assert.deepEqual([G.w.control("w1").operador, W.ve(G)!.url], [-1, url(1)]);
  assert.match(A.w.estado.ultimoRelevo, /ya no tiene el control/);
  assert.match(W.pide(A, (w) => w.navegar("w1", url(2))), /dueños del mundo/);
  assert.equal(W.pide(B, (w) => w.tomar("w1")), "");
  W.inst.conns.find((c) => c.entity === B.s.entity)!.who = agenteDe("robot", "Robot"); W.pump(24);
  assert.equal(G.w.control("w1").operador, -1);
});

test("removing the screen, or the monitor under it, clears everything: a new one with the same id starts individual", () => {
  const W = conPantalla(), [A, , , G] = W.gente;
  W.pide(A, (w) => w.compartir("w1")); W.pide(A, (w) => w.navegar("w1", url(1)));
  W.pide(A, (w) => w.quitar("w1"));
  assert.equal(G.w.control("w1").compartida, false);
  W.pide(A, (w) => w.poner({ url: PROPIA, titulo: "Sala", x: 0, z: 0, en: "m1" }));
  assert.deepEqual([W.ve(G)!.url, W.ve(G)!.compartida], [PROPIA, false]);
  W.pide(A, (w) => w.compartir("w1"));
  A.s.features.send("objetos", "quitar", {}); W.inst.tick();
  W.pump(24);
  assert.equal(W.ve(G), undefined);
  assert.equal(G.w.control("w1").compartida, false);
});

test("late entry: whoever comes in later sees the operator's page at once, and only screens that are shared", async () => {
  const W = conPantalla(), [A] = W.gente;
  W.pide(A, (w) => w.poner({ url: url("otra"), titulo: "Otra", x: 4, z: -3 }));
  W.pide(A, (w) => w.compartir("w1")); W.pide(A, (w) => w.navegar("w1", url(7))); await respira(); W.pump();
  const T = W.llega();
  assert.deepEqual([W.ve(T)!.url, W.ve(T)!.marco, T.w.control("w1").operador, T.w.control("w1").mando], [url(7), "si", A.s.entity, "no"]);
  assert.deepEqual([W.ve(T, "w2")!.url, T.w.control("w2").compartida], [url("otra"), false]);
  // a video keeps the instant it was opened, so a late page joins it part way
  W.pide(A, (w) => w.navegar("w1", "https://www.youtube.com/watch?v=dQw4w9WgXcQ"));
  const inicio = W.ve(T)!.inicio;
  assert.ok(inicio > 0);
  W.pump(60);
  assert.equal(W.ve(W.llega())!.inicio, inicio);
});

test("addresses: the world's list, https, no key or session; removing the site from the list takes the shared page down", () => {
  const W = conPantalla(), [A, , M, G] = W.gente;
  W.pide(A, (w) => w.compartir("w1"));
  assert.match(W.pide(A, (w) => w.navegar("w1", "https://fuera.example/")), /no está en la lista/);
  assert.match(W.pide(A, (w) => w.navegar("w1", "http://sitio.example/")), /Solo páginas https/);
  assert.match(W.pide(A, (w) => w.navegar("w1", "https://sitio.example/?a=1&access_token=x")), /access_token/);
  assert.equal(W.ve(G)!.url, PROPIA);
  W.pide(M, (w) => w.dominioPoner("nuevo.example"));
  assert.equal(W.pide(A, (w) => w.navegar("w1", "https://nuevo.example/")), "");
  W.pide(M, (w) => w.dominioQuitar("nuevo.example"));
  assert.deepEqual([W.ve(G)!.url, G.w.control("w1").operador], [PROPIA, A.s.entity]);
  for (const mala of ["https://a.b/?token=1", "https://a.b/#access_token=1", "https://a.b/#/ruta?sessionId=1", "https://a.b/?X-Amz-Signature=1", "https://a.b/?apiKey=1"]) assert.ok(secretoEn(mala), mala);
  for (const buena of ["https://a.b/", "https://a.b/?q=token", "https://a.b/?page=2#section", "https://a.b/?design=1&author=x"]) assert.equal(secretoEn(buena), "", buena);
});

test("a site's late answer about an address already left behind is thrown away", async () => {
  const pendientes = new Map<string, (c: Cabeceras) => void>();
  const W = conPantalla({ probar: (u) => (u === PROPIA ? Promise.resolve(null) : new Promise((ok) => pendientes.set(u, ok))) }), [A, , , G] = W.gente;
  W.pide(A, (w) => w.compartir("w1")); W.pide(A, (w) => w.navegar("w1", url(1))); W.pide(A, (w) => w.navegar("w1", url(2)));
  pendientes.get(url(1))!({ xfo: "DENY", csp: null }); await respira(); W.pump();
  assert.deepEqual([W.ve(G)!.url, W.ve(G)!.marco], [url(2), "?"]);
  pendientes.get(url(2))!({ xfo: "DENY", csp: null }); await respira(); W.pump();
  assert.equal(W.ve(G)!.marco, "no");
});

test("the world lets everyone share: a guest operates only their own link, within their allowance; a director may take it", () => {
  const W = mundo({ n: 5, todos: true }), [A, , , G, H] = W.gente;
  W.reloj.ms += 60_000;
  assert.equal(W.pide(G, (w) => w.poner({ url: PROPIA, titulo: "Mia", x: 0, z: 0, en: "m1" })), "");
  assert.match(W.pide(H, (w) => w.compartir("w1")), /no es tuya/);
  assert.equal(W.pide(G, (w) => w.compartir("w1")), "");
  assert.match(W.pide(G, (w) => w.ceder("w1", H.s.entity)), /solo se cede a quien ya puede/);
  W.reloj.ms += 60_000;
  for (let i = 0; i < INVITADO_RAFAGA; i++) assert.equal(W.pide(G, (w) => w.navegar("w1", url(i))), "");
  assert.match(W.pide(G, (w) => w.navegar("w1", url("mas"))), /espera/);
  assert.equal(A.w.control("w1").mando, "puede");
  assert.equal(W.pide(A, (w) => w.tomar("w1")), "");
  assert.match(W.pide(G, (w) => w.tomar("w1")), /pídaselo/);
  // the director puts another link there: the screen stops being the guest's, and so does any way back
  W.pide(A, (w) => w.ceder("w1", G.s.entity));
  assert.equal(G.w.control("w1").mando, "mio");
  W.pide(A, (w) => w.poner({ url: url("nueva"), titulo: "D", x: 0, z: 0, en: "m1" }));
  assert.deepEqual([G.w.control("w1").operador, G.w.control("w1").mando, W.ve(H)!.url], [-1, "no", url("nueva")]);
});

test("with the world's real roles and the chat: share, go, hand over by name and leave; an English world answers in English", () => {
  const ADMIN = "codigo-de-administracion-largo", firmar = signer("una-clave-de-prueba-larga"), reloj = { ms: Date.parse("2026-12-31T10:00:00Z") };
  const roles = crearRoles({ construir: false, admin: ADMIN, firmar, cerrar: (e) => inst.disconnect(e), ahora: () => reloj.ms, log: () => {} });
  const web = crearWeb({ dominios: ["sitio.example"], pantallas: [{ id: "sala", url: PROPIA, titulo: "Room", x: 0, y: 2, z: -3 }], probar: async () => null, reloj: () => reloj.ms, idioma: "en" });
  const inst: Instance = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: [chatServer, web, roles.part], log: () => {}, identitySign: firmar, puede: (who, accion) => roles.puede(who, accion) });
  const gente = [0, 1].map((i) => { const t = inst.join(i), c = crearChat(() => reloj.ms), w = crearCliente(); const s = new ClientSession(t, { features: [c.part, w.part], identity: keeper() }); return { t, s, chat: c.chat, w: w.web }; });
  const pump = (k: number) => { for (let i = 0; i < k; i++) { for (const p of gente) p.t.flush(); inst.tick(); for (const p of gente) p.t.flush(); reloj.ms += 1000 / TICK_HZ; } };
  const [A, G] = gente;
  const di = (p: typeof A, texto: string) => { assert.deepEqual(p.chat.decir(texto), { ok: true }, texto); pump(TICK_HZ + 2); return p.chat.lineas.filter((l) => l.tipo === "aviso").map((l) => l.texto).at(-1) ?? ""; };
  pump(4);
  assert.match(di(G, "/web share sala"), /world's owners/);
  di(A, `/dueño ${ADMIN}`);
  assert.equal(di(A, "/web share sala"), "Done.", "a screen of the world's file may be shared: the file is not touched");
  assert.equal(di(A, `/web go sala ${url(1)}`), "Done.");
  assert.deepEqual(G.w.pantallas().map((p) => [p.url, p.propia]), [[url(1), PROPIA]]);
  assert.match(di(A, "/web give sala Nobody Here"), /not in this world now/);
  assert.match(di(A, "/web go sala"), /Shared browsing/);
  assert.equal(di(A, "/web give sala"), "Done.");
  assert.equal(G.w.control("sala").operador, -1);
  assert.equal(di(A, "/web take sala"), "Done.");
  assert.equal(di(A, "/web share sala no"), "Done.");
  assert.equal(G.w.pantallas()[0].url, PROPIA);
});

test("every sentence exists in both languages with the same marks, and an unknown language reads English", () => {
  for (const k of ["individual", "ya_compartida", "ya_suya", "ocupada", "no_opera", "no_esta", "no_autorizada", "varias", "secreto", "empieza", "termina", "toma", "libre", "abre", "suyo", "perdido", "uso", "hecho"]) {
    const vars = { nombre: "N", titulo: "T", sitio: "S", campo: "C" }, en = textoControl("en", k, vars), es = textoControl("es", k, vars);
    assert.notEqual(en, k); assert.notEqual(es, k); if (k !== "uso") assert.notEqual(en, es, k);
    assert.equal(textoControl("fr", k, vars), en);
    assert.deepEqual([/«T»/.test(es), /\bN\b/.test(es), /\bS\b/.test(es)], [/«T»/.test(en), /\bN\b/.test(en), /\bS\b/.test(en)], k);
  }
});
