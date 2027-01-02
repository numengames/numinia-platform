// misiones — where each person stands for ONE player (the ground, `posiciones`, rounds), who is in reach there, and telling the page.
import { alAlcanceEnAltura, INTERACT_SLACK_M } from "../../packages/feature/src/index.ts";
import type { ServerApi } from "../../packages/feature/src/index.ts";
import type { Lugar, Pnj } from "./formato.ts";
import { aTexto, compilar, redondeaPunto, rondaEn } from "./ronda.ts"; // P16: a person's round
import type { Ronda } from "./ronda.ts";
import { lugarDe } from "./maquina.ts";
import type { Progreso } from "./maquina.ts";
import { alSuelo } from "./secuencia.ts";
import { sueloDe } from "../suelo-mundo.ts"; // the ground people and things stand on (the espacio base, the nature, or flat)
import type { Estado, Hablante, RelojRonda } from "./estado.ts";
import type { Progresos } from "./progreso.ts";

// Lote 5 (nobody buried in the plaza): `posicion.y` stays ABSOLUTE, as every world written so far assumes (a tower floor, a balcony). Where the
// world has relieve the page draws a person at the `y` it is given, so one that would stand below the ground at its x,z (or gave no `y`) is
// published ON the ground instead; only those follow the ground when it changes (`sueloAhora().clave`). One above the ground never moves.
export const sueloAhora = (api: ServerApi) => sueloDe(api.estadoDe("espacio-base").get("mundo"), api.estadoDe("naturaleza").get("mundo"));
export const sobreSuelo = (suelo: { altura: (x: number, z: number) => number }, o: { posicion: { x: number; z: number; y: number }; sinY?: true }) => alSuelo(suelo.altura(o.posicion.x, o.posicion.z), o.posicion.y, o.sinY === true);

export function sitiosDe(est: Estado, de: Progresos) {
  const { ahora, enviadoSitio, rondas, planes, claveDe } = est;
  const { prog, suyos, kx } = de;
  const esPersona = (n: Hablante): n is Pnj => est.A.pnjs.get(n.id) === n;
  /** P16: a round with each stop's height put on the ground at its x, z (a stop without `y` stands on it; one with `y` is absolute, never below it). */
  const planDe = (suelo: { altura: (x: number, z: number) => number; clave: string }, l: Lugar, n: Pnj) => {
    const c = planes.get(l);
    if (c && c.clave === suelo.clave) return c;
    const puntos = l.ronda!.puntos.map((q) => redondeaPunto({ ...q, y: alSuelo(suelo.altura(q.x, q.z), q.y ?? 0, q.y === undefined) }));
    const ronda: Ronda = { ...l.ronda!, puntos }, nuevo = { clave: suelo.clave, ronda, plan: compilar(ronda, l.giro ?? n.giro) };
    planes.set(l, nuevo);
    return nuevo;
  };
  const relojDe = (k: string, n: Pnj, lugar: number): RelojRonda => {
    let por = rondas.get(k);
    if (!por) rondas.set(k, (por = new Map()));
    let r = por.get(n.id);
    if (!r || r.lugar !== lugar) por.set(n.id, (r = { lugar, desde: ahora(), parado: 0, paro: 0, quienes: new Set() }));
    return r;
  };
  /** P16: ms of her round that have run for this player (time standing talking does not count). */
  const transcurrido = (r: RelojRonda) => Math.max(0, (r.paro || ahora()) - r.desde - r.parado);
  /** P2: where this person stands for THIS player, as the world's ground puts it (`posiciones`, else its own place). P16: with a `ronda` and the
   * connection's progress key `k`, where she is on her round at this very moment (and what the page needs to walk it too). */
  const sitioPara = (suelo: { altura: (x: number, z: number) => number; clave: string }, n: Pnj, p: Progreso, k?: string): { x: number; z: number; y: number; giro: number; propio: boolean; ronda?: { texto: string; vel: number; ida: boolean; rt: number; quieta: boolean; giro: number; firma: string } } => {
    const l = n.posiciones.length ? lugarDe(n, p, est.A) : null;
    if (l?.ronda && k !== undefined) {
      const { ronda, plan } = planDe(suelo, l, n), rel = relojDe(k, n, n.posiciones.indexOf(l)), ms = transcurrido(rel), pose = rondaEn(plan, ms);
      const rt = plan.ciclo > 0 ? Math.round(ms % (plan.ciclo * 1000)) / 1000 : 0, quieta = rel.paro !== 0;
      return { x: pose.x, z: pose.z, y: pose.y, giro: pose.giro, propio: false, ronda: { texto: aTexto(ronda.puntos), vel: ronda.velocidad, ida: ronda.modo === "ida_y_vuelta", rt, quieta, giro: l.giro ?? n.giro, firma: `r|${rel.lugar}|${rel.desde}|${rel.parado}|${quieta ? 1 : 0}|${suelo.clave}` } };
    }
    if (k !== undefined && rondas.size) rondas.get(k)?.delete(n.id); // not on a round any more (or yet): the next one begins at its start
    return l ? { x: l.posicion.x, z: l.posicion.z, y: sobreSuelo(suelo, l), giro: l.giro ?? n.giro, propio: false } : { x: n.posicion.x, z: n.posicion.z, y: sobreSuelo(suelo, n), giro: n.giro, propio: true };
  };
  /** P16: a conversation with her opens (or goes on): her clock for this player stops where she stands, facing the page's new `ronda`. */
  const pararRonda = (e: number, n: Hablante) => {
    if (!esPersona(n) || !n.posiciones.length) return;
    const p = prog(e), l = lugarDe(n, p, est.A);
    if (!l?.ronda) return;
    const rel = relojDe(kx(e), n, n.posiciones.indexOf(l));
    if (rel.quienes.has(e)) return;
    rel.quienes.add(e);
    if (!rel.paro) rel.paro = ahora();
    for (const x of suyos(e)) enviarSitios(x, prog(x));
  };
  /** P16: the conversation with her closed: her round goes on from where she stopped, the time she stood talking not counted. */
  const soltarRonda = (e: number, pnj: string, aviso = true) => {
    const k = claveDe.get(e), rel = k ? rondas.get(k)?.get(pnj) : undefined;
    if (!rel || !rel.quienes.delete(e)) return;
    if (!rel.quienes.size && rel.paro) { rel.parado += ahora() - rel.paro; rel.paro = 0; }
    if (aviso) for (const x of suyos(e)) enviarSitios(x, prog(x));
  };
  /** A person the world hides (pnj@1 `oculto` at the start; the cable's `muestra` / `oculta` after): it is in the state, so the page and the cable can
   * find it, but nobody sees it, lists it or talks to it. The shared state is the one source (`ponerPnjs` keeps what the cable set). */
  const oculta = (id: string): boolean => est.P?.state.get(id)?.oculto === true;
  /** P2: is this player within reach of this person, where THIS player finds it? A person without `posiciones` (or standing at its own
   * place for this player) is api.within, exactly as before; elsewhere the same rule runs on the place the player's quests give it. */
  const cerca = (api: ServerApi, e: number, n: Pnj): boolean => {
    if (oculta(n.id)) return false; // a hidden person is nowhere: not to talk to, not to take a quest from
    if (!n.posiciones.length) return api.within(e, n.id);
    const s = sitioPara(sueloAhora(api), n, prog(e), kx(e));
    if (s.propio) return api.within(e, n.id);
    const me = api.position(e);
    if (!me) return false;
    const r = n.radio + INTERACT_SLACK_M;
    return (s.x - me.x) ** 2 + (s.z - me.z) ** 2 <= r * r && alAlcanceEnAltura(me.y, s.y);
  };
  /** P2: the places THIS player's quests give the people who have `posiciones` — one `sitio` for each that differs from what this
   * connection last heard (the first time always: so the page knows a later change is a move to walk; a world without `posiciones` sends none). */
  const enviarSitios = (to: number, p: Progreso) => {
    if (!est.P || !est.M || !est.A.pnjs.size) return;
    let suelo: ReturnType<typeof sueloAhora> | null = null;
    for (const n of est.A.pnjs.values()) {
      if (!n.posiciones.length) continue;
      suelo ??= sueloAhora(est.M);
      const s = sitioPara(suelo, n, p, kx(to)), firma = s.ronda ? s.ronda.firma : `${s.x},${s.z},${s.y},${s.giro}`; // P16: a round is sent when it begins, stops or goes on, never as she walks (the page walks it)
      let vistos = enviadoSitio.get(to);
      if (vistos?.get(n.id) === firma) continue;
      if (!vistos) enviadoSitio.set(to, (vistos = new Map()));
      vistos.set(n.id, firma);
      est.P.emit("sitio", { pnj: n.id, x: s.x, z: s.z, y: s.y, giro: s.giro }, { to });
      if (s.ronda) est.P.emit("ronda", { pnj: n.id, puntos: s.ronda.texto, vel: s.ronda.vel, ida: s.ronda.ida, rt: s.ronda.rt, quieta: s.ronda.quieta, giro: s.ronda.giro }, { to });
    }
  };
  return { esPersona, pararRonda, soltarRonda, oculta, cerca, sitioPara, enviarSitios };
}
export type Sitios = ReturnType<typeof sitiosDe>;
