// misiones — after steps are done: what they hand over (goods, the grant, signals, a sequence) and taking a quest.
import { corta, LIM } from "./formato.ts";
import type { Mision, Paso } from "./formato.ts";
import { filas as filasEvaluacion, resumen as resumenEvaluacion } from "./evaluacion.ts";
import { aceptar, aceptarTodas, evaluacionDe, seguir } from "./maquina.ts";
import type { Hecho, Progreso } from "./maquina.ts";
import { eventosDe } from "./secuencia.ts"; // U14 (5): a moment only its player sees
import { claveConcesion, concesion } from "./concesion.ts"; // U14 (6): the reward granted, recorded once
import { sueloAhora } from "./sitios.ts";
import type { Estado } from "./estado.ts";
import type { Libro } from "./libro.ts";
import type { Sitios } from "./sitios.ts";
import type { Progresos } from "./progreso.ts";
import { resultadoEn } from "./version.ts";

export function premiosDe(est: Estado, de: Progresos & Sitios & Libro) {
  const { ahora, cifradas, tx } = est;
  const { guardar, suyos, revisarLlegadas, revisarEsperas, recompensa, enviarLibro } = de;
  /** U14 (5): the steps just done that name a sequence send it to this player's pages alone — once: a page that comes
   * back later never sees it again. Each sequence is turned into its events once. */
  const reproducir = (e: number, hechos: Hecho[]) => {
    for (const h of hechos) {
      const id = est.A.misiones.get(h.mision)?.pasos[h.paso]?.secuencia;
      if (!id || !est.M) continue;
      for (const x of suyos(e)) {
        const s = est.para(x).secuencias.get(id), k = `${est.idiomaDe(x)}|${id}`;
        if (!s) continue;
        let evs = cifradas.get(k);
        if (!evs) cifradas.set(k, (evs = eventosDe(s, est.A.pnjs, sueloAhora(est.M).altura)));
        for (const [ev, msg] of evs) est.M.emit(ev, msg, { to: x });
      }
    }
  };
  /** Y1: what goes to the inventory (misiones never stores objects): one server-only `otorga` per Semilla reward; whoever listens (inventario) keeps it. */
  const otorgar = (e: number, m: Mision) => { for (const r of m.recompensas) if (r.tipo === "semilla") est.M!.emit("otorga", { quien: e, tipo: "token", clase: "semilla", nombre: `Semilla ${r.color}`, color: r.color, n: r.n }, "server"); };
  /** Y3: a `coge` step with `otorga` hands over that objeto@1 the moment it is done (the same door as a reward; inventario keeps it and tells the player). */
  const otorgarPaso = (e: number, s: Paso) => {
    if (s.tipo !== "coge" || !s.otorga || !est.M) return;
    const d = est.objetos.get(s.otorga);
    if (!d) { est.M.log(`misiones: el paso «${s.id}» otorga «${s.otorga}», que la aventura ya no define`); return; }
    est.M.emit("otorga", { quien: e, tipo: d.tipo, clase: corta(d.clase, 32), nombre: corta(d.nombre, 40), objeto: d.id }, "server");
  };
  /** U14 (6): a quest with rewards completed by someone with identity: ONE grant record (concesion.ts), written only if
   * its key is absent — never over it. Without identity (I1) nothing is recorded, like its progress. */
  const conceder = (e: number, m: Mision) => {
    const w = est.M?.who(e);
    if (!est.M || !w || !m.recompensas.length) return;
    const k = claveConcesion(m.id, w.id);
    if (est.M.store.get(k) !== undefined) return; // granted before (another tab, a repeatable quest done again): the first stays
    const c = concesion(m, w, new Date().toISOString());
    if (!est.M.store.set(k, c)) { est.M.log(`no pude apuntar la concesión de «${m.id}» a ${w.id}`); return; }
    // N10: each «objeto» reward goes to the server's goods keeper (features/bienes), once — the grant above is the «once»
    for (const r of m.recompensas) if (r.tipo === "objeto") est.M.emit("concedido", { jugador: w.id, mision: m.id, objeto: r.id, nombre: r.nombre, descripcion: r.descripcion, modelo: r.modelo, licencia: r.licencia, instante: c.instante }, "server");
  };

  /** After steps were completed: save, tell (announced), resend the book, re-arm the arrival checks. A `recibe` step
   * says what you got («You received: …»). */
  /** B02: tell the cable (server only) that a named signal of a quest happened for `e`. */
  const senal = (e: number, mision: string, paso: number, completada: boolean, evento: string | undefined) => {
    if (evento) est.M!.emit("senal", { quien: e, mision, paso, completada, evento }, "server");
  };
  /** entorno/misiones.json `todas_al_entrar`: puts in this player's book every quest it may take (no notice per quest: they are simply there). */
  const darTodas = (e: number, p: Progreso) => {
    if (!est.A.todasAlEntrar) return;
    const nuevas = aceptarTodas(p, est.A, ahora());
    if (!nuevas.length) return;
    if (nuevas.some((m) => m.id === est.recomendada) && nuevas.some((m) => m.id === p.seguida)) seguir(p, est.recomendada); // first entry: what was auto-followed is just file order
    guardar(e, p);
    for (const m of nuevas) senal(e, m.id, -1, false, m.senalInicio);
  };
  const tras = (e: number, p: Progreso, hechos: Hecho[]) => {
    guardar(e, p);
    if (hechos.some((h) => h.completada)) darTodas(e, p); // a quest just done may open others
    let abrirLibro = false; // P3: a `coge` step with abreLibro was done
    const tarjetas: Mision[] = []; // P13: quests completed now that have an end card
    for (const h of hechos) {
      const m = est.A.misiones.get(h.mision)!, s = m.pasos[h.paso];
      if (s.tipo === "coge" && s.abreLibro) abrirLibro = true;
      otorgarPaso(e, s); // Y3: the thing you picked up brings its weapon or relic (before «completada»: it is in the Reserva when the page says it)
      est.M!.hecho("aventura.paso", { aventura: m.id, paso: String(h.paso) }); // MIS-248: the world's book, no person
      if (h.completada) { est.M!.hecho("aventura.terminada", { aventura: m.id, resultado: "completada" }); conceder(e, m); } // before anyone hears «completada»: the record exists when the page says it
      for (const x of suyos(e)) {
        const A = est.para(x), suya = A.misiones.get(m.id)!; // each connection in its language
        est.M!.emit("avance", { mision: m.id, texto: s.tipo === "recibe" ? corta(tx(x, "has_recibido", { nombre: A.cosas.get(s.cosa)?.nombre ?? s.cosa }), LIM.textoPaso) : suya.pasos[h.paso].texto }, { to: x });
        if (h.completada) est.M!.emit("completada", { mision: m.id, titulo: suya.titulo, texto: suya.textos.completada, recompensa: recompensa(x, suya) }, { to: x });
      }
      if (h.completada) otorgar(e, m);
      senal(e, m.id, h.paso, h.completada, s.senal); // B02: after the person was told, so a receiver sees the book as it is now
      if (h.completada) senal(e, m.id, h.paso, true, m.senalFinal);
      if (h.completada && m.evaluacion && evaluacionDe(p, m.id)) tarjetas.push(m);
    }
    enviarLibro(e);
    for (const m of tarjetas) { // P13: after the book, so the card is whole on the page when it is told to open
      const r = evaluacionDe(p, m.id)!;
      for (const x of suyos(e)) {
        const suya = est.para(x).misiones.get(m.id)!, ev = suya.evaluacion ?? m.evaluacion!;
        est.M!.emit("abrirEvaluacion", { mision: m.id, titulo: corta(ev.titulo, LIM.titulo), puntos: r.puntos, resumen: resumenEvaluacion(filasEvaluacion(suya, ev, resultadoEn(r, m, suya))) }, { to: x });
      }
    }
    if (abrirLibro) for (const x of suyos(e)) est.M!.emit("abrirLibro", {}, { to: x }); // P3: after the book, so the page opens it whole
    revisarLlegadas(e);
    revisarEsperas(e); // U14 (5): a new block may start a wait
    reproducir(e, hechos); // U14 (5): a step that names a sequence plays it for this player
  };
  const tomar = (e: number, p: Progreso, m: Mision): { ok: true } | { ok: false; motivo: string } => {
    if (est.A.todasAlEntrar && p.activas[m.id]) { // already in the book: choosing it is following it
      seguir(p, m.id); guardar(e, p); enviarLibro(e);
      senal(e, m.id, -1, false, m.senalInicio);
      return { ok: true };
    }
    const A = est.para(e), r = aceptar(p, A.misiones.get(m.id) ?? m, A, ahora(), (k, v) => tx(e, k, v));
    if (!r.ok) return r;
    seguir(p, m.id); // accepting by choice follows it; the book can switch at any time
    guardar(e, p);
    est.M!.hecho("aventura.empezada", { aventura: m.id }); // MIS-248
    for (const x of suyos(e)) { const suya = est.para(x).misiones.get(m.id) ?? m; est.M!.emit("aceptada", { mision: m.id, titulo: suya.titulo, texto: suya.textos.aceptada }, { to: x }); }
    enviarLibro(e);
    revisarLlegadas(e);
    revisarEsperas(e);
    senal(e, m.id, -1, false, m.senalInicio); // B02: accepted
    return r;
  };
  return { tras, tomar, darTodas };
}
export type Premios = ReturnType<typeof premiosDe>;
