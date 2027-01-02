// misiones — the book: sent whole on entering and after each change, only to its owner (quests, end cards, offers, marks).
import { corta, LIM } from "./formato.ts";
import type { Mision } from "./formato.ts";
import { filas as filasEvaluacion, resumen as resumenEvaluacion } from "./evaluacion.ts";
import { asentar, callan, cuentaDe, disponible, enTexto, evaluacionDe, marcados as marcadosDe, marcas, objetivo, pasoHecho, primerPendiente } from "./maquina.ts";
import type { Progreso } from "./maquina.ts";
import { faltaEspera, pendiente } from "./maquina.ts"; // U14 (5): steps that wait
import type { Estado } from "./estado.ts";
import type { Sitios } from "./sitios.ts";
import type { Progresos } from "./progreso.ts";
import { resultadoEn } from "./version.ts";
import { pruebasDeclaradas } from "./pruebas-declaradas.ts";

/** Completed quests sent in the book (the newest); all of them stay saved. */
export const LIBRO_HECHAS = 20;


export function libroDe(est: Estado, de: Progresos & Sitios) {
  const { ahora, tx } = est;
  const { prog, guardar, suyos, revisarLlegadas, revisarEsperas, enviarSitios } = de;
  // ---- the book: sent whole on entering and after each change, only to its owner ----
  const nombreSemilla = (e: number, r: { color: string; n: number }) => `${tx(e, `semilla_${r.color}`)}${r.n > 1 ? ` ×${r.n}` : ""}`;
  /** What a quest gives, as this connection reads it (`m`: the quest in its language). */
  const recompensa = (e: number, m: Mision) => corta(m.recompensas.map((r) => (r.tipo === "semilla" ? nombreSemilla(e, r) : `${tx(e, r.tipo)} «${r.nombre}»`)).join(", "), 120); // N10: an «objeto» is a digital good of yours
  // `paso` = the first step still to do; inside a grupo the others of its block are to do too (each `paso` says its
  // grupo, and `hecho` is true for what is already done in the block); `espera` = the seconds a step to do still waits
  /** P4: a quest's counters as the `mision` event carries them. */
  const cuentaWire = (p: Progreso, id: string) => { const c = cuentaDe(p, id); return { marcas: c.marcas, erroneas: c.marcas_erroneas, desmarcados: c.desmarcados }; };
  const fotosWire = (p: Progreso, id: string) => ({ fotos: cuentaDe(p, id).fotos_erroneas ?? 0 }); // P10
  const preguntasWire = (p: Progreso, id: string) => { const c = cuentaDe(p, id); return c.preguntas || c.respuestas_erroneas ? { preguntas: c.preguntas ?? 0, aciertos: c.aciertos_primera ?? 0, falladas: c.respuestas_erroneas ?? 0 } : {}; }; // P17: only once a question was answered
  /** The adventure's test ids travel whole or not at all: a cut list would pass for the selection. */
  const pruebasWire = (id: string) => {
    const s = pruebasDeclaradas(est.A, id).join(",");
    return s.length <= 512 ? { pruebas: s } : { pruebas: "", pruebasIncompletas: true };
  };
  const enviarMision = (to: number, p: Progreso, m: Mision, t: number) => {
    const act = p.activas[m.id], hecha = !act, ahora = hecha ? m.pasos.length : Math.min(primerPendiente(m, act), m.pasos.length - 1);
    const señala = m.pistas !== false; // P3: a quest with pistas:false sends its steps without a place (nothing to point at, nothing to read off the wire)
    est.M!.emit("mision", { id: m.id, titulo: m.titulo, descripcion: m.descripcion, estado: hecha ? "hecha" : "activa", paso: ahora, pasos: m.pasos.length, seguida: p.seguida === m.id, recompensa: recompensa(to, m), pistas: señala, ...pruebasWire(m.id), ...(m.pasos.some((s) => s.tipo === "marca") ? cuentaWire(p, m.id) : {}), ...(m.pasos.some((s) => s.tipo === "foto") ? fotosWire(p, m.id) : {}), ...preguntasWire(p, m.id) }, { to }); // P4: the counters only for a quest that marks; P10: and the photos only for one that photographs; P17: and the questions once one was answered
    m.pasos.forEach((s, n) => {
      const ob = señala ? objetivo(s, est.para(to), p) : { ...objetivo(s, est.para(to), p), x: 0, z: 0, nombre: "" }, espera = !hecha && pendiente(m, act, n) ? Math.ceil(faltaEspera(m, act, n, t) / 1000) : 0;
      est.M!.emit("paso", { mision: m.id, n, texto: s.texto, tipo: s.tipo, hecho: hecha || pasoHecho(m, act, n), x: ob.x, z: ob.z, donde: corta(ob.nombre, LIM.lugar), que: ob.que, grupo: s.grupo ?? "", espera, accion: s.tipo === "hace" ? s.accion : "", senala: s.senala ?? "", pista: señala && ahora === n ? s.pista ?? "" : "", instruccion: señala && ahora === n ? s.instruccion ?? "" : "" }, { to });
    });
  };
  /** P13: the end card of a completed quest that has `evaluacion` — one `evaluacion` and its rows, right after the quest's own messages. */
  const enviarEvaluacion = (to: number, p: Progreso, m: Mision) => {
    const ev = m.evaluacion, r = ev && evaluacionDe(p, m.id);
    if (!ev || !r || p.activas[m.id]) return;
    const fs = filasEvaluacion(m, ev, resultadoEn(r, est.A.misiones.get(m.id) ?? m, m));
    est.M!.emit("evaluacion", { mision: m.id, titulo: corta(ev.titulo, LIM.titulo), puntos: r.puntos, base: ev.base, minimo: ev.minimo, filas: Math.min(32, fs.length), resumen: resumenEvaluacion(fs) }, { to });
    fs.slice(0, 32).forEach((f, n) => est.M!.emit("evaluacionFila", { mision: m.id, n, tipo: f.tipo, clave: corta(f.clave, 32), etiqueta: corta(f.etiqueta, 80), texto: corta(f.texto, 160), valor: Math.min(360000, f.valor), resta: Math.min(99999, f.resta) }, { to }));
  };
  /** The adventures this player may take now (not in the book, not done unless repeatable, requirements met) that a person gives:
   * title, steps and the first giver. Nothing about any player; the same rule as the «!» marks (`pistas: false` quests stay out). */
  const enviarCatalogo = (to: number, p: Progreso) => {
    const filas = [...est.para(to).misiones.values()].filter((m) => m.pistas !== false && (est.A.dadores.get(m.id)?.length ?? 0) > 0 && disponible(p, m))
      .sort((a, b) => Number(b.id === est.recomendada) - Number(a.id === est.recomendada)).slice(0, 64); // the world's suggested start goes first
    est.M!.emit("catalogo", { filas: filas.length }, { to });
    filas.forEach((m, n) => est.M!.emit("catalogoFila", { n, mision: m.id, titulo: corta(m.titulo, LIM.titulo), pasos: m.pasos.length, pnj: est.A.dadores.get(m.id)![0], recomendada: m.id === est.recomendada }, { to }));
  };
  const conMarcables = () => [...est.A.cosas.values()].some((c) => c.marcable);
  const actualizarInforme = (e: number, p = prog(e), t = ahora()) => {
    if (est.M) est.informes.libro(de.kx(e), est.M.who(e)?.nombre ?? `Robot ${e}`, p, est.A, est.idioma === "en" ? "not started" : "sin empezar", t);
  };
  const enviarLibro = (e: number, solo = false, languageRefresh = false) => {
    if (!est.M) return;
    const p = prog(e), t = ahora();
    if (!languageRefresh) actualizarInforme(e, p, t);
    const activas = Object.keys(p.activas).map((id) => est.A.misiones.get(id)).filter((m): m is Mision => !!m);
    const hechas = p.hechas.map((id) => est.A.misiones.get(id)).filter((m): m is Mision => !!m).slice(-LIBRO_HECHAS);
    const mk = marcas(p, est.A, t), lim = LIM.marcas; // U14 (4): «!» / «✓» over people and things, for this player only (U14 (5): not on a step that still waits)
    const marcasMsg = { tiene: enTexto(mk.tiene, lim), hecho: enTexto(mk.hecho, lim), cosas: enTexto(mk.cosas, lim), entrega: enTexto(mk.entrega, lim), callan: enTexto(callan(p, est.A), LIM.callan) };
    for (const x of solo ? [e] : suyos(e)) {
      est.M.emit("libro", { activas: activas.length, hechas: hechas.length }, { to: x });
      for (const { id } of [...activas, ...hechas]) { const m = est.para(x).misiones.get(id)!; enviarMision(x, p, m, t); enviarEvaluacion(x, p, m); }
      est.M.emit("marcas", marcasMsg, { to: x });
      enviarCatalogo(x, p);
      if (conMarcables()) est.M.emit("marcados", { ids: enTexto(marcadosDe(p, est.A), lim) }, { to: x }); // P4: what is marked, in order (its place = its number); only in a world with marcable things
      enviarSitios(x, p);
    }
  };
  /** A finished grupo (mision@1 `grupo`) shows its counter complete for ~2 s (maquina.ts PAUSA_GRUPO_MS) and moves on at the
   * player's next deliberate action or at its time (`ahora`, the tick's check): save, re-arm the checks, send the book. */
  const asentarYa = (e: number, p: Progreso, porEvento: boolean): boolean => {
    if (!asentar(p, est.A, ahora(), porEvento)) return false;
    guardar(e, p); revisarLlegadas(e); revisarEsperas(e); enviarLibro(e);
    return true;
  };
  return { recompensa, enviarLibro, actualizarInforme, asentarYa };
}
export type Libro = ReturnType<typeof libroDe>;
