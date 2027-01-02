// misiones — what the pieces of the server part share: ONE object, made once per crearMisiones. No piece keeps state of its own.
import type { ServerApi } from "../../packages/feature/src/index.ts";
import { IDIOMA_MISIONES, textoMision } from "./formato.ts";
import type { Aventura, Cosa, Fichero, Lugar, Opcion, Pnj } from "./formato.ts";
import type { Plan, Ronda } from "./ronda.ts";
import type { ObjetoAventura } from "../inventario/objeto.ts";
import type { eventosDe } from "./secuencia.ts";
import type { sueloDe } from "../suelo-mundo.ts";
import type { Progreso } from "./maquina.ts";
import { crearInformes } from "./informes.ts";
import { conPalabras } from "./version.ts";
import type { Practice } from "./practica.ts";

/** P5's seam. A line as the adventure wrote it → the line the person says. Today it is returned as written. One day an
 * LLM may PHRASE it (never decide: options, actions and conditions stay in the tree and in code) under numinia.org
 * STD-050: the system prompt holds only the person's role and the house rules; the player's name and anything a person
 * wrote go in one fenced <material> block, rebuilt each time; the answer is checked (length, no new options) and the
 * written line is the fallback. Called only when someone talks (event cadence), never per tick. */
export type Frasear = (l: { pnj: string; nodo: string; texto: string; jugador: string }) => string;
/** `reloj` (U14 (5)): the server's clock in ms (default Date.now) — steps that wait (`espera`) count with it and it is
 * saved with the progress, so it must survive restarts; tests pass their own. `idioma`: the WORLD's language (ficha.json `idioma`, read by
 * packages/server/src/idiomas.ts) for what a player is told and the labels a file leaves out; omitted = Spanish. A player
 * whose page asked for another language (intent `idioma`) is told everything in that one. */
export type OpcionesMisiones = { aventura?: { misiones: Fichero[]; pnj: Fichero[]; cosas: Fichero[]; secuencias?: Fichero[]; objetos?: Fichero[] }; frasear?: Frasear; reloj?: () => number; idioma?: string; todasAlEntrar?: boolean };

/** P3: who can hold a conversation — a person, or a quest thing that carries a `dialogo` (inspecting it opens the same panel).
 * P4: or a `marcable` thing, which without `dialogo` opens a minimal card (its name and description) just to mark it. */
export type Hablante = Pnj | Cosa;
/** P4: what a card option does besides the conversation: mark, unmark, or just close (desechar / dejar marcado). */
export type Vista = Opcion & { marca?: "marcar" | "desmarcar" | "cerrar" };
/** P16: one player's clock on one person's round. */
export type RelojRonda = { lugar: number; desde: number; parado: number; paro: number; quienes: Set<number> };
/** Puts people (or things) in the world on this ground; `solo` = only those ids. */
export type Poner = (suelo: ReturnType<typeof sueloDe>, solo?: ReadonlySet<string>) => void;

export function crearEstado(o: OpcionesMisiones) {
  const idioma = o.idioma ?? IDIOMA_MISIONES;
  const versiones = new Map<string, Aventura>(); // language -> the adventure in use with its words; made when somebody reads it
  const est = {
    o,
    idioma,
    practicas: new Map<number, Practice>(), // connection -> the objective it is practising: memory only, credits nothing
    recomendada: "", // entorno/misiones.json `recomendada`: the adventure this world suggests starting with (never imposed)
    informes: crearInformes(), // everybody's results, for whoever directs: memory only
    versiones,
    leerEn: null as ((idioma: string) => Aventura) | null, // set by server.ts: the adventure's files read in that language
    /** The language this connection reads: what its page asked for, else the world's. */
    idiomaDe: (e: number): string => (est.M ?? est.P)?.idiomaDe(e) ?? est.idioma,
    /** The adventure in use with the words of a language. Only to WRITE what somebody is sent: what happens is decided on `A`. */
    enIdioma: (i: string): Aventura => {
      if (i === est.idioma || !est.leerEn) return est.A;
      let v = versiones.get(i);
      if (!v) versiones.set(i, (v = conPalabras(est.A, est.leerEn(i))));
      return v;
    },
    para: (e: number): Aventura => est.enIdioma(est.idiomaDe(e)),
    tx: (e: number, clave: string, vars?: Record<string, string | number>) => textoMision(est.idiomaDe(e), clave, vars),
    /** The name of a person or a quest thing of `A` as this connection reads it. */
    nombreDe: (e: number, n: Hablante): string => (est.A.cosas.get(n.id) === n ? est.para(e).cosas : est.para(e).pnjs).get(n.id)?.nombre ?? n.nombre,
    ahora: () => (o.reloj ? o.reloj() : Date.now()),
    A: { misiones: new Map(), pnjs: new Map(), cosas: new Map(), secuencias: new Map(), dadores: new Map(), explicitos: new Map() } as Aventura,
    P: null as ServerApi | null, // the `pnj` feature's api, once set up
    M: null as ServerApi | null, // the `misiones` feature's api, once set up
    objetos: new Map<string, ObjetoAventura>(),      // Y3: the adventure's valid objeto@1 (a `coge` step may hand one over)
    ponerPnjs: (() => {}) as Poner, // set by pnj.ts
    enviadoSitio: new Map<number, Map<string, string>>(), // P2: connection -> person -> the place last sent to it
    // P16: where each player is in each round. One clock per (player, person), made when the `posiciones` entry with a `ronda` begins to hold
    // for that player (the first time the server looks after the change: the book going out) and thrown away when it stops holding or the
    // player leaves. Elapsed time = now - desde - parado; while someone of that player talks to her `paro` holds the instant she stopped and
    // time does not run. Kept in memory only: after a restart a round begins again.
    rondas: new Map<string, Map<string, RelojRonda>>(), // progress key -> person -> clock
    planes: new WeakMap<Lugar, { clave: string; ronda: Ronda; plan: Plan }>(), // a round with its heights put on the ground (per ground)
    progresos: new Map<string, Progreso>(),      // "g:<guest>" (saved) or "e<entity>" (no identity: memory only)
    claveDe: new Map<number, string>(),          // entity -> its progress key (who() is gone by onLeave)
    abiertos: new Map<number, { pnj: string; nodo: string; vistas: Vista[]; texto: string }>(), // open conversations
    escribiendo: new Map<number, { pnj: string; op: Vista }>(), // written answer: the option each person chose, waiting for features/clave's verdict
    llegadas: new Set<number>(),                 // players whose current step somewhere is llega_a
    moviles: new Set<number>(),                  // players with a movement step (`hace`: camina, salta…) to do now
    olvidarMovimiento: (() => {}) as (e: number) => void, // set by evidencia.ts
    esperas: new Map<number, number>(),          // U14 (5): connection -> when its next wait ends (ms): then its book again, once
    ultimaFoto: new Map<number, number>(),       // P10: connection -> when its last photo that counted for a step was looked at (ms)
    avisosAntes: new Map<number, Map<string, number>>(), // P3: connection -> «<quest>:<step>» -> when its `antes` notice was last sent (ms)
    cifradas: new Map<string, ReturnType<typeof eventosDe>>(), // U14 (5): each sequence turned into its events once per language
  };
  return est;
}
export type Estado = ReturnType<typeof crearEstado>;
