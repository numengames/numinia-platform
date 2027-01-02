// The real game clients receive local events. Nothing here invents a second match controller.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ponerDocumento, nodo, type Nodo } from "./util/dom-falso.ts";
import { crearCliente as pescar } from "../features/pesca/client.ts";
import { crearCliente as lanzar } from "../features/dardos/client.ts";
import { crearCliente as encestar } from "../features/canasta/client.ts";
import type { ClientPart, Msg } from "../packages/feature/src/index.ts";
import { fijarIdioma } from "../packages/feature/src/idioma.ts";
import { conectarLibro } from "../apps/plaza/libro-contexto.ts";

ponerDocumento();
const { mostrarActividades } = await import("../apps/plaza/actividades.ts");
const { accesosIndice, vaEnLaBarra } = await import("../apps/plaza/indice-juego.ts");
const { marcoDeId, MARCOS } = await import("../apps/plaza/marco-casa.ts");

function mundo() {
  fijarIdioma("es"); conectarLibro(() => ({}));
  const cuerpo = nodo("div"), pedidos: [string, string, Msg][] = [];
  ponerDocumento(cuerpo);
  function conectar(id: string, parte: ClientPart) {
    const eventos: Record<string, (m: Msg) => void> = {};
    const cambio: (() => void)[] = [];
    let nombres: string[] = [], activa = true, rechazo = "";
    parte.setup({
      self: () => 0, on: (n: string, f: (m: Msg) => void) => { eventos[n] = f; }, action() {},
      send(n: string, m: Msg) { pedidos.push([id, n, m]); return rechazo ? { ok: false, why: rechazo } : { ok: true }; },
      state: { keys: () => nombres.map((_, i) => String(i)), get: (k: string) => ({ nombre: nombres[+k], x: 4, z: 8, ocupado: false }), onChange: (f: () => void) => cambio.push(f) },
      estadoDe: () => ({ get: () => ({ activa }), onChange: (f: (k: string) => void) => cambio.push(() => f(id)) }),
    } as never);
    return { eventos, poner(...lugares: string[]) { nombres = lugares; cambio.forEach(f => f()); },
      apagar() { activa = false; cambio.forEach(f => f()); }, rechazar(t: string) { rechazo = t; } };
  }
  const p = pescar(), d = lanzar(), c = encestar();
  const pesca = conectar("pesca", p.parts[0]), dardos = conectar("dardos", d.parts[0]), canasta = conectar("canasta", c.parts[0]);
  const juegos = { pesca: p.pesca, dardos: d.dardos, canasta: c.canasta };
  let cierres = 0;
  const abrir = () => mostrarActividades(cuerpo as unknown as HTMLElement, juegos, () => { cierres++; });
  const buscar = (texto: string, raiz: Nodo = cuerpo) => {
    const b = raiz.querySelectorAll("button").find(b => b.textContent.startsWith(texto));
    assert.ok(b, `Missing ${texto}: ${raiz.textContent}`); return b;
  };
  return { cuerpo, pedidos, pesca, dardos, canasta, abrir, buscar, cierres: () => cierres };
}

test("the empty sheet follows live sites and feature switches, not the list of installed clients", () => {
  const m = mundo(); m.abrir();
  assert.equal(m.cuerpo.textContent, "Aquí no hay actividades."); assert.equal(m.cuerpo.querySelectorAll("button").length, 0);
  m.canasta.poner("Aro"); assert.match(m.cuerpo.textContent, /Canasta/); assert.doesNotMatch(m.cuerpo.textContent, /Pesca|Dardos/);
  m.canasta.apagar(); assert.equal(m.cuerpo.textContent, "Aquí no hay actividades.");
});

test("all sites are text; selecting the last sets the map course once without starting a game", () => {
  const m = mundo(), destino: unknown[] = [];
  conectarLibro(() => ({ mapa: { destino: () => destino[0], marcarDestino(s: unknown) { destino.push(s); return true; } } }));
  m.pesca.poner("Lago"); m.dardos.poner(...Array.from({ length: 20 }, (_, i) => `Diana ${i} <b>`));
  m.abrir(); m.buscar("Dardos").click();
  const pag = m.cuerpo.querySelector(".lb-pag")!;
  assert.equal(pag.querySelectorAll(".lb-fila").length, 20); assert.equal(pag.querySelector("b"), null);
  m.buscar("Diana 19").click(); m.buscar("Diana 19").click();
  assert.deepEqual(destino, [{ id: "c:dardos:19", nombre: "Diana 19 <b>", x: 4, z: 8 }]); assert.deepEqual(m.pedidos, []);
});

test("a bite and a hooked fish use the client's own reel pulse, advice and live tension without replacing the button", () => {
  const m = mundo(), e = m.pesca.eventos; m.pesca.poner("Lago");
  e.lanzado({ quien: 0, sitio: "0" }); m.abrir(); assert.doesNotMatch(m.cuerpo.textContent, /Recoger el sedal/);
  e.picada({ ventana: 2 }); const b = m.buscar("Recoger el sedal"); b.click();
  assert.deepEqual(m.pedidos[0], ["pesca", "recoger", { activo: true }]);
  e.pelea({ pez: "Trucha", fuerza: 1 }); assert.match(m.cuerpo.textContent, /Trucha/);
  e.tension({ tension: 94, progreso: 53, arrancada: "no" });
  assert.equal(m.buscar("Recoger el sedal"), b); assert.match(m.cuerpo.textContent, /Afloja/); assert.match(m.cuerpo.textContent, /53%/);
  m.buscar("Dejar ir").click(); assert.equal(m.pedidos.at(-1)?.[1], "soltar"); assert.equal(m.cierres(), 0);
});

test("opening and closing mid-duel cannot lose a turn; a rival's turn still belongs to the match", () => {
  const m = mundo(), e = m.dardos.eventos; m.pesca.poner("Lago"); m.dardos.poner("Diana");
  const duelo = { sitio: "0", ronda: 1, a: 0, b: 1, nombreA: "Azul", nombreB: "Verde", puntosA: 42, puntosB: 27, turnoDe: 1 };
  e.duelo(duelo); m.abrir().desmontar(); m.abrir();
  assert.deepEqual(m.pedidos, []); assert.match(m.cuerpo.textContent, /Azul 42.*Verde 27/);
  assert.doesNotMatch(m.cuerpo.textContent, /Tirar|Cambiar turno/);
  e.duelo({ ...duelo, turnoDe: 0, retirando: true }); m.buscar("Cambiar turno").click();
  assert.deepEqual(m.pedidos[0], ["dardos", "cambiar", { sitio: "0" }]);
  m.buscar("Terminar").click(); assert.equal(m.cierres(), 1); assert.deepEqual(m.pedidos[1], ["dardos", "salir", {}]);
});

test("a spectator cannot end somebody else's duel", () => {
  const m = mundo(); m.dardos.poner("Diana"); m.dardos.eventos.duelo({ sitio: "0", a: 1, b: 2, ronda: 2, turnoDe: 1 });
  m.abrir(); assert.match(m.cuerpo.textContent, /Marcar rumbo/); assert.doesNotMatch(m.cuerpo.textContent, /Terminar/);
});

test("a live hoop score follows the player; a rejected exit stays on the page", () => {
  const m = mundo(), e = m.canasta.eventos; m.canasta.poner("Aro"); e.oleada({ sitio: "0", tiempo: 35 });
  const vista = m.abrir(); e.tiro({ quien: 0, numero: 4, oleada: 9, puntos: 3 }); e.tiro({ quien: 1, numero: 2, oleada: 6 });
  assert.match(m.cuerpo.textContent, /Puntos: 9 · Tiros: 4/);
  m.canasta.rechazar("Sin permiso"); m.buscar("Terminar").click(); assert.match(m.cuerpo.textContent, /Sin permiso/); assert.equal(m.cierres(), 0);
  m.canasta.rechazar(""); m.buscar("Terminar").click(); assert.equal(m.cierres(), 1); assert.deepEqual(m.pedidos.at(-1), ["canasta", "salir", {}]);
  vista.desmontar(); const antes = m.cuerpo.textContent; e.fin({ quien: 0, tiros: 4, puntos: 9 }); assert.equal(m.cuerpo.textContent, antes);
});

test("the index and the bar share one door into the independent frame", () => {
  const b = nodo("button", { id: "actividades-abrir" }); ponerDocumento(b); let veces = 0; b.addEventListener("click", () => veces++);
  const a = accesosIndice().find(x => x.id === "ir-actividades")!;
  assert.ok(a.disponible?.()); assert.ok(vaEnLaBarra(a.id)); a.run(); assert.equal(veces, 1);
  const marco = marcoDeId("actividades"); assert.equal(marco.acceso, a.id); assert.equal(marco.marco, "suelta");
  assert.deepEqual(MARCOS.suelta, { ancho: 820, alto: 665 });
});
