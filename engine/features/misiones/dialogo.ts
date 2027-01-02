// misiones — conversations (one open per connection, with the options it was shown) and what choosing an option does to the quests.
import { corta, LIM } from "./formato.ts";
import type { Accion, Cosa, Nodo } from "./formato.ts";
import { bloqueados, desmarcar, marcablesAhora, marcados as marcadosDe, marcar, opcionesDe, registrar } from "./maquina.ts";
import type { Suceso } from "./maquina.ts";
import { esperando } from "./maquina.ts"; // U14 (5): steps that wait
import { claveClase, leerTotales, sumarAcierto } from "./clase.ts"; // H2: the class totals per question, no names
import type { Estado, Hablante, Vista } from "./estado.ts";
import type { Premios } from "./premios.ts";
import type { Libro } from "./libro.ts";
import type { Sitios } from "./sitios.ts";
import type { Progresos } from "./progreso.ts";

/** P4: the minimal card of a marcable thing without `dialogo`. */
const tarjeta = (c: Cosa): Nodo => ({ texto: c.descripcion || c.nombre, opciones: [] });

export function dialogoDe(est: Estado, de: Progresos & Sitios & Libro & Premios) {
  const { o, tx, ahora, abiertos } = est;
  const { prog, guardar, todaviaNo, esPersona, pararRonda, soltarRonda, cerca, recompensa, enviarLibro, asentarYa, tras, tomar } = de;
  // ---- conversations: one open per connection, with the options it was shown ----
  const hablante = (id: string): Hablante | undefined => est.A.pnjs.get(id) ?? (est.A.cosas.get(id)?.dialogo || est.A.cosas.get(id)?.marcable ? est.A.cosas.get(id) : undefined);
  /** The node a speaker shows: the written one, or (P4, a marcable thing with nothing written to say now) its minimal card. */
  const nodoDe = (n: Hablante, nodo: string): Nodo => (n.dialogo ? n.dialogo.nodos[nodo] : undefined) ?? tarjeta(n as Cosa);
  /** In reach of this speaker: a person through the pnj feature, a thing through the misiones one (each owns its entities). */
  const alAlcance = (e: number, n: Hablante): boolean => esPersona(n) ? !!est.P && cerca(est.P, e, n) : est.M?.within(e, n.id) === true; // P2: a person where THIS player finds it
  /** The same speaker as this connection reads it. */
  const enSuIdioma = (e: number, n: Hablante): Hablante => (esPersona(n) ? est.para(e).pnjs.get(n.id) : est.para(e).cosas.get(n.id)) ?? n;
  const decir = (e: number, n: Hablante, nodo: string): string => {
    const texto = nodoDe(enSuIdioma(e, n), nodo).texto;
    if (!esPersona(n)) return texto; // a thing's lines are never phrased by anyone else
    try { return corta(o.frasear?.({ pnj: n.id, nodo, texto, jugador: est.M?.who(e)?.nombre ?? "" }) || texto, LIM.linea); } catch { return texto; } // the written line is the fallback
  };
  const abrir = (e: number, n: Hablante, nodo: string) => {
    pararRonda(e, n); // P16: she stands still while you talk (before the card goes out)
    const p = prog(e), marcando = !esPersona(n) && n.marcable !== undefined && marcablesAhora(p, est.A, ahora()).includes(n.id);
    let vistas: Vista[] = opcionesDe(nodoDe(n, nodo), p, est.A);
    if (marcando) { // P4: the card of a marcable thing ends with its two buttons (the author's options are at most two: formato.ts checks it)
      const mc = (n as Cosa).marcable!, ya = marcadosDe(p, est.A).includes(n.id);
      vistas = [...vistas.slice(0, 2), { texto: ya ? mc.desmarcar : mc.marcar, si: [], marca: ya ? "desmarcar" : "marcar" }, { texto: ya ? mc.dejar : mc.desechar, si: [], marca: "cerrar" }];
    }
    abiertos.set(e, { pnj: n.id, nodo, vistas, texto: nodoDe(n, nodo).texto });
    mostrar(e, n, nodo, vistas);
  };
  /** Send an open conversation as this connection reads it: the answers are the ones it was given, in the same order. */
  const mostrar = (e: number, n: Hablante, nodo: string, vistas: readonly Vista[]) => {
    const suyo = enSuIdioma(e, n), escritas = nodoDe(n, nodo).opciones, suyas = nodoDe(suyo, nodo).opciones, mc = esPersona(n) ? undefined : (n as Cosa).marcable, suyoMc = esPersona(n) ? undefined : (suyo as Cosa).marcable;
    const boton = (["marcar", "desmarcar", "dejar", "desechar"] as const);
    const texto = (v: Vista | undefined): string => {
      if (!v) return "";
      if (v.marca) { const k = boton.find((b) => mc?.[b] === v.texto && (v.marca === "cerrar" ? b === "dejar" || b === "desechar" : b === v.marca)); return (k && suyoMc?.[k]) ?? v.texto; }
      return suyas[escritas.indexOf(v)]?.texto ?? v.texto;
    };
    est.P?.emit("dialogo", { pnj: n.id, nombre: suyo.nombre, texto: decir(e, n, nodo), o1: texto(vistas[0]), o2: texto(vistas[1]), o3: texto(vistas[2]), o4: texto(vistas[3]), ...oferta(e, vistas) }, { to: e });
  };
  /** The language changed with a conversation open: the same line and answers again, nothing chosen, nothing counted. */
  const repetir = (e: number) => { const d = abiertos.get(e), n = d && hablante(d.pnj); if (d && n) mostrar(e, n, d.nodo, d.vistas); };
  /** The quest card of a conversation that offers one (an answer shown with `dar_mision`): its title, summary, steps and
   *  rewards, so the page can lay the offer out before you accept it. A conversation that offers none sends nothing more. */
  const oferta = (e: number, vistas: readonly Vista[]): { mision: string; titulo: string; resumen: string; objetivos: string; premios: string } | Record<string, never> => {
    const ac = vistas.find((v) => v.accion?.tipo === "dar_mision")?.accion, m = ac && ac.tipo === "dar_mision" ? est.para(e).misiones.get(ac.mision) : undefined;
    if (!m) return {};
    return { mision: m.id, titulo: m.titulo, resumen: m.descripcion, objetivos: corta(m.pasos.map((s) => s.texto).join("\n"), 512), premios: recompensa(e, m) }; // the wire carries 512 bytes of steps: a long quest shows its first ones
  };
  const cerrar = (e: number, n: Hablante) => { abiertos.delete(e); soltarRonda(e, n.id); est.P?.emit("fin", { pnj: n.id, nombre: est.nombreDe(e, n) }, { to: e }); };
  // H2: the class totals. Only counts, per quest and question step, in ONE store key per quest (`r:<quest>`): who answered, when and in which session are
  // never passed in here, so they cannot be kept. A world without questions never calls it, so nothing new is written.
  const apuntarClase = (mision: string, cambia: (t: ReturnType<typeof leerTotales>) => void) => {
    if (!est.M) return;
    const k = claveClase(mision), t = leerTotales(est.M.store.get(k));
    cambia(t);
    if (!est.M.store.set(k, t)) est.M.log(`no pude guardar los totales de la clase de «${mision}»`);
  };
  const hacer = (e: number, n: Hablante, ac: Exclude<Accion, { tipo: "despedir" }>, pregunta = false): { ok: true } | { ok: false; motivo: string } => {
    const m = est.A.misiones.get(ac.mision);
    if (!m) return { ok: false, motivo: tx(e, "mision_no_existe") };
    const p = prog(e);
    if (ac.tipo === "dar_mision") return tomar(e, p, m);
    const pr = pregunta ? { pregunta: true as const } : {}; // P17: the right answer of a question: `registrar` counts it only if the step completes
    const x: Suceso = !esPersona(n) ? { tipo: "usa", cosa: n.id, mision: m.id, ahora: ahora(), ...pr } // P3: a thing's option counts the `usa` step that names it
      : ac.tipo === "avanzar_paso" ? { tipo: "avanzar", pnj: n.id, mision: m.id, ahora: ahora(), ...pr } : { tipo: "entregar", pnj: n.id, mision: m.id, ahora: ahora() };
    asentarYa(e, p, true);
    const h = registrar(p, est.A, x, (r) => apuntarClase(r.mision, (t) => sumarAcierto(t, r.paso, r.primera))); // H2: a right answer reaches the class totals only when the step really completes
    if (!h.length) {
      const w = esperando(p, est.A, x), antes = bloqueados(p, est.para(e), x, (texto) => tx(e, "antes_toca", { texto }))[0];
      return { ok: false, motivo: w ? todaviaNo(e, w) : antes ? antes.antes : ac.tipo === "avanzar_paso" ? tx(e, "eso_no_toca") : tx(e, "no_llevas", { nombre: est.nombreDe(e, n) }) }; // P3: a locked step says its `antes`
    }
    tras(e, p, h);
    return { ok: true };
  };

  /** P4: mark or unmark `n` (a marcable thing) for this player and let the steps that now hold complete — or not: a step asks for
   * EXACTLY a set, so 3 right and 1 wrong is not done, and unmarking the wrong one finishes it. */
  const alternar = (e: number, n: Hablante, que: "marcar" | "desmarcar"): { ok: true } | { ok: false; motivo: string } => {
    const p = prog(e);
    asentarYa(e, p, true);
    const dice = (k: string, v?: Record<string, string | number>) => tx(e, k, v), r = (que === "marcar" ? marcar : desmarcar)(p, est.para(e), n.id, ahora(), dice);
    if (!r.ok) return r;
    const h = registrar(p, est.A, { tipo: "marca", marcados: marcadosDe(p, est.A), ahora: ahora() });
    if (h.length) tras(e, p, h);
    else { guardar(e, p); enviarLibro(e); }
    return { ok: true };
  };
  return { hablante, alAlcance, abrir, repetir, cerrar, apuntarClase, hacer, alternar };
}
export type Dialogo = ReturnType<typeof dialogoDe>;
