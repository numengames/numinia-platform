// misiones — evidence that a person DID something, for the step `hace`: events other pieces already emit when their own server part accepted
// the action (a button pressed, a thing taken or thrown, a ball shot), and the movement of movimiento.ts. Nothing is taken from the page and
// nothing from where somebody stands. Counts of repeated actions live in memory with the attempt (maquina.ts); nothing new is stored.
import type { ServerApi } from "../../packages/feature/src/index.ts";
import type { Logro } from "./logros.ts";
import type { Estado } from "./estado.ts";
import { ACCIONES_MOVIMIENTO, corta } from "./formato.ts";
import type { AccionHace } from "./formato.ts";
import { cortarRacha, registrar } from "./maquina.ts";
import type { Hecho, Parcial, Progreso, Suceso } from "./maquina.ts";
import { crearMovimiento } from "./movimiento.ts";

type Msg = Readonly<Record<string, unknown>>;
export type Visto = { accion: AccionHace; tambien?: AccionHace; cual?: string; modelo?: string; disparador?: string };
/** Which event of which piece shows which actions. `leer` returns null when that event is not one of them. */
const FUENTES: { feature: string; evento: string; acciones: AccionHace[]; leer: (m: Msg) => Visto | null }[] = [
  { feature: "botones", evento: "pulsado", acciones: ["pulsa_boton"], leer: (m) => ({ accion: "pulsa_boton", cual: String(m.boton) }) },
  // «soltada» is not evidence: leaving the world drops the thing too
  { feature: "cogibles", evento: "cambio", acciones: ["coge_objeto", "lanza_objeto"], leer: (m) => (m.que === "cogida" ? { accion: "coge_objeto", cual: String(m.cosa) } : m.que === "lanzada" ? { accion: "lanza_objeto", cual: String(m.cosa) } : null) },
  // a basket is a throw too: one event, one step of each quest (the first in file order that asks for either)
  { feature: "canasta", evento: "tiro", acciones: ["tira_canasta", "encesta"], leer: (m) => (m.canasta === true ? { accion: "encesta", tambien: "tira_canasta", cual: String(m.sitio) } : { accion: "tira_canasta", cual: String(m.sitio) }) },
];

export type Piezas = {
  prog: (e: number) => Progreso; suyos: (e: number) => number[];
  asentarYa: (e: number, p: Progreso, porEvento: boolean) => boolean; tras: (e: number, p: Progreso, h: Hecho[]) => void;
};
export function crearEvidencia(est: Estado, api: ServerApi, { prog, suyos, asentarYa, tras }: Piezas, logros: readonly Logro[] = []) {
  // Session discoveries hold one bit of credit per configured goal, never a movement trail.
  const descubiertos = new Map<number, Set<string>>();
  const metas = new Map<string, { accion: AccionHace; cual?: string }>();
  let observar = false;
  function descubrir(e: number, x: Visto, p: Progreso) {
    if (est.practicas.has(e)) return;
    for (const l of logros) {
      if ((l.accion !== x.accion && l.accion !== x.tambien) || (l.cual && l.cual !== x.cual)) continue;
      const clave = `!${l.id}`, ids = descubiertos.get(e) ?? new Set<string>();
      if (ids.has(clave)) continue;
      ids.add(clave); descubiertos.set(e,ids);
      api.emit("aviso", { texto: est.idiomaDe(e) === "es" ? `Logro: ${l.es}` : `Achievement: ${l.en}` }, { to: e });
    }
    if (!metas.size) return;
    for (const [id, meta] of metas) {
      if ((meta.accion !== x.accion && meta.accion !== x.tambien) || (meta.cual && meta.cual !== x.cual)) continue;
      if (p.activas[id] || p.hechas.includes(id) || descubiertos.get(e)?.has(id)) continue;
      const paso = est.para(e).misiones.get(id)?.pasos[0];
      if (paso?.tipo !== "hace" || !paso.logro) continue;
      const ids = descubiertos.get(e) ?? new Set<string>();
      ids.add(id); descubiertos.set(e, ids);
      api.emit("aviso", { texto: corta(`${est.idiomaDe(e) === "es" ? "Descubrimiento espontáneo" : "Spontaneous discovery"}: ${paso.logro}`, 160) }, { to: e });
    }
  }
  function recuperar(e: number, p: Progreso, id: string) {
    const meta = metas.get(id), act = p.activas[id];
    const credits = descubiertos.get(e);
    if (!meta || !act || act.paso !== 0 || !credits?.has(id)) return;
    const h = registrar(p, est.A, { tipo: "hace", ...meta, ahora: est.ahora() }, undefined, undefined, id);
    if (!h.length) return;
    credits.delete(id);
    tras(e, p, h);
  }
  /** The person did ONE of these (the first a quest asks for counts); true = it completed or counted for a step. */
  const anotar = (e: number, ...hechos: Visto[]): boolean => {
    const p = prog(e), parciales: Parcial[] = [];
    asentarYa(e, p, true);
    for (const x of hechos) descubrir(e, x, p);
    for (const x of hechos) {
      const suceso: Suceso = { tipo: "hace", ...x, ahora: est.ahora() };
      const h = registrar(p, est.A, suceso, undefined, (r) => parciales.push(r));
      for (const r of parciales) { // «2/5 · Encesta…»: text and sound, like any notice
        for (const y of suyos(e)) {
          const texto = corta(`${r.van}/${r.de} · ${est.para(y).misiones.get(r.mision)!.pasos[r.paso].texto}`, 160);
          api.emit("aviso", { texto }, { to: y });
        }
      }
      if (h.length) tras(e, p, h);
      if (h.length || parciales.length) return true;
    }
    return false;
  };
  const oidas = new Set<string>();
  const ultimoTiro = new Map<number, string>();
  /** Listen to the pieces this adventure's steps need, once each (a world without such steps listens to nothing more). */
  const oir = (): void => {
    const antes = new Map(metas);
    metas.clear(); observar = false;
    for (const [id, m] of est.A.misiones) {
      const s = m.pasos[0];
      if (s?.tipo !== "hace" || !s.logro) continue;
      metas.set(id, { accion: s.accion, ...(s.cual ? { cual: s.cual } : {}) });
      if ((ACCIONES_MOVIMIENTO as readonly string[]).includes(s.accion)) observar = true;
    }
    // A live content change keeps what each session already earned; only a goal that is gone or asks for something else loses its credit.
    for (const ids of descubiertos.values()) for (const [id, era] of antes) {
      const es = metas.get(id);
      if (es?.accion !== era.accion || es.cual !== era.cual) ids.delete(id);
    }
    const pedidas = new Set([...est.A.misiones.values()].flatMap((m) => m.pasos.flatMap((s) => (s.tipo === "hace" ? [s.accion] : []))));
    for (const l of logros) {
      pedidas.add(l.accion);
      if ((ACCIONES_MOVIMIENTO as readonly string[]).includes(l.accion)) observar = true;
    }
    for (const f of FUENTES) {
      const clave = `${f.feature}.${f.evento}`;
      if (oidas.has(clave) || !f.acciones.some((a) => pedidas.has(a))) continue;
      oidas.add(clave);
      api.listen(f.feature, f.evento, (m) => {
        const e = Number(m.quien), x = f.leer(m);
        if (!x) return;
        if (f.feature === "canasta") {
          const tiro = `${api.tick()}:${String(m.sitio)}:${String(m.numero)}`;
          if (ultimoTiro.get(e) === tiro) return; // told twice when the thrower is far away: still one throw
          ultimoTiro.set(e, tiro);
          if (m.canasta !== true) cortarRacha(prog(e), est.A, "encesta", x.cual);
        }
        anotar(e, x);
      });
    }
  };
  const movimiento = crearMovimiento(api, (e, accion) => { if (est.moviles.has(e)) anotar(e, { accion }); else if (observar) descubrir(e, { accion }, prog(e)); });
  est.olvidarMovimiento = movimiento.olvidar;
  oir();
  return {
    anotar, oir, recuperar,
    tick: (t: number): void => movimiento.mirar(observar ? new Set(api.players()) : est.moviles, t),
    irse: (e: number): void => { est.moviles.delete(e); movimiento.olvidar(e); ultimoTiro.delete(e); descubiertos.delete(e); },
  };
}
