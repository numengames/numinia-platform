// One episode per adventure attempt, and the answers that belong to it, kept in this page's memory only. Fed with the
// player's own quest book as the server confirms it: nothing is asked for, stored or sent. Times are what this page saw,
// never a server measurement.
import type { MisionVista, FilaCatalogo, Dialogo } from "../../features/misiones/client.ts";
import type { Informe, InformeJugador, Prueba, Respuesta } from "./informe.ts";
import { armar, armarEpisodio, discoveries } from "./informe-armar.ts";
import { ACCIONES_JUEGO, ACCIONES_MEDIA } from "../../features/misiones/formato.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import type { StepHelp } from "./step-help.ts";

const observedActions = new Set<string>([...ACCIONES_JUEGO, ...ACCIONES_MEDIA]);
export type Episodio = {
  id: string; intento: number; visto_desde: string; cerrado?: string; estado: "activa" | "hecha" | "abandonada";
  /** The quest as last seen in this attempt. */
  vista: MisionVista;
  /** When each step (by number) was seen to become done; absent for steps already done when first seen. */
  hechos: Map<number, string>;
  practicados: Set<number>;
  /** Seen from its start: only then may a selected test be called undone. */
  entero: boolean;
  /** Tests with a verdict that could not be tied to an attempt: neither given nor undone. */
  dudosas: Set<string>;
  /** Help asked for before or during this attempt. */
  ayudas: NonNullable<Informe["ayuda"]>;
  discoveries: NonNullable<Informe["discoveries"]>;
};

export function crearEpisodios() {
  const todos: Episodio[] = [];
  const abandonos = new Set<string>();
  /** Help asked for while no attempt was under way: it belongs to the next one. */
  const esperando = new Map<string, Episodio["ayudas"]>();
  const ultimo = (id: string): Episodio | undefined => todos.findLast((e) => e.id === id);
  return {
    lista: (): readonly Episodio[] => todos,
    ayuda(id: string, a: Episodio["ayudas"][number]): void {
      const e = ultimo(id);
      if (e && !e.cerrado) e.ayudas.push(a);
      else esperando.set(id, [...(esperando.get(id) ?? []), a]);
    },
    /** The player asked to abandon: it counts only when the book comes without the quest. */
    abandono(id: string): void { abandonos.add(id); },
    /** Look at the book now; returns the attempts that closed with this look. */
    observar(libro: readonly MisionVista[], practica: { mision: string; paso: number } | null, ahora: string): Episodio[] {
      const cerrados: Episodio[] = [];
      for (const m of libro) {
        let e = ultimo(m.id);
        if (m.estado === "activa" && (!e || e.cerrado)) {
          e = { id: m.id, intento: (e?.intento ?? 0) + 1, visto_desde: ahora, estado: "activa", vista: structuredClone(m), hechos: new Map(), practicados: new Set(), dudosas: new Set(),
            entero: m.paso === 0 && !m.lista.some((s) => s.hecho), ayudas: esperando.get(m.id) ?? [], discoveries: [] };
          esperando.delete(m.id);
          todos.push(e);
          abandonos.delete(m.id);
        }
        // A quest already done when first seen has no attempt of this visit; an abandoned one takes no more news.
        if (!e || e.estado === "abandonada") continue;
        // The book arrives in pieces: a view with steps missing does not replace a whole one.
        if (m.lista.length === m.pasos || (m.estado === "hecha" && e.estado === "activa")) {
          // A completion header can close the attempt before the first step row arrives.
          const rows = m.lista.length === m.pasos ? m.lista : e.vista.lista;
          for (const s of rows) {
            const antes = e.vista.lista.find((x) => x.n === s.n);
            if ((!s.hecho && m.estado !== "hecha") || !antes || antes.hecho || e.estado !== "activa" || e.hechos.has(s.n)) continue;
            e.hechos.set(s.n, ahora);
            if (s.tipo !== "hace" || !observedActions.has(s.accion) || antes.accion !== s.accion) continue;
            const hint = e.ayudas.findLast(a => a.hint?.step === s.n)?.hint;
            e.discoveries.push({ id: m.id, title: m.titulo, attempt: e.intento, step: s.n, utc: ahora,
              mode: hint?.level === 2 ? "guided" : hint ? "assisted" : "spontaneous" });
          }
          e.vista = structuredClone(m.lista.length === m.pasos ? m : { ...m, lista: e.vista.lista.map((s) => ({ ...s, hecho: true })) });
        } else if (m.estado === "hecha" && m.evaluacion) e.vista.evaluacion = structuredClone(m.evaluacion);
        if (m.estado === "hecha" && e.estado === "activa") { e.estado = "hecha"; e.vista.estado = "hecha"; e.cerrado = ahora; cerrados.push(e); }
        if (practica?.mision === m.id && !e.cerrado) e.practicados.add(practica.paso);
      }
      for (const id of abandonos) {
        const e = ultimo(id);
        if (!e || e.cerrado || libro.some((m) => m.id === id)) continue;
        e.estado = "abandonada"; e.cerrado = ahora; cerrados.push(e); abandonos.delete(id);
      }
      return cerrados;
    },
  };
}
export type Episodios = ReturnType<typeof crearEpisodios>;

/** What the page heard, in order. `dialogo`: whether a conversation is open, and whether this page closed it (not the server). */
export type Suceso =
  | ["libro", readonly MisionVista[], { mision: string; paso: number } | null, string]
  | ["abandono", string]
  | ["elegir", Dialogo, number, string]
  | ["prueba", string, string]
  | ["ayuda", string, string, string, StepHelp?]
  | ["dialogo", boolean, boolean];

export function crearRegistro(fuente: { libro(): readonly MisionVista[]; catalogo(): readonly FilaCatalogo[] }, avisar: (texto: string) => void) {
  const episodios = crearEpisodios();
  let refrescar: (() => void) | undefined;
  const respuestas: Respuesta[] = [];
  /** Every verdict received, also those that could not be tied to one answer (only the visit report lists those). */
  const veredictos: Prueba[] = [];
  const ayudas: { id: string; entry: Episodio["ayudas"][number] }[] = [];
  let libro: readonly MisionVista[] = [];
  /** The conversation going on and the adventure its answers belong to. */
  let charla: { pnj: string; aventura: string; intento: number } | null = null;
  /** Answers chosen and not yet replied to by the server. */
  let enVuelo: Respuesta[] = [];

  /** Which adventure a line is about: the one offered, or the only one whose step to do now is with this person. */
  const aventuraDe = (d: Dialogo): string | undefined => {
    const de = libro.filter((m) => m.estado === "activa" && m.lista.some((s) => !s.hecho && s.que === d.pnj && (s.n === m.paso || (!!s.grupo && s.grupo === m.lista.find((x) => x.n === m.paso)?.grupo))));
    return de.length === 1 ? de[0]!.id : undefined;
  };
  const elegida = (d: Dialogo, n: number, utc: string): void => {
    const misma = charla?.pnj === d.pnj ? charla : null;
    const id = d.oferta?.mision ?? misma?.aventura ?? aventuraDe(d);
    const e = id ? episodios.lista().findLast((x) => x.id === id) : undefined;
    // After a closed attempt, an offer or an abandonment starts the next one, even within the same conversation.
    const nuevo = !!e?.cerrado && (!!d.oferta || e.estado === "abandonada");
    charla = id ? { pnj: d.pnj, aventura: id, intento: misma?.aventura === id && !nuevo ? misma.intento : !e ? 1 : e.cerrado ? e.intento + 1 : e.intento } : null;
    const r: Respuesta = { utc, persona: d.nombre, pregunta: d.texto, respuesta: d.opciones[n - 1] ?? String(n), ...(charla && { aventura: charla.aventura, intento: charla.intento }) };
    respuestas.push(r);
    enVuelo.push(r);
  };
  const informe = (clave?: number): Informe => {
    const ahora = new Date().toISOString(), e = clave === undefined ? undefined : episodios.lista()[clave];
    const book = fuente.libro(), catalog = fuente.catalogo();
    const titles = new Map(catalog.map(c => [c.mision, c.titulo]));
    for (const m of book) titles.set(m.id, m.titulo);
    if (e) return armarEpisodio(e, respuestas, ahora, titles.get(e.id));
    const elegidas = episodios.lista().flatMap((x) => (x.entero ? x.vista.pruebas ?? [] : []));
    const report = armar(book, catalog, respuestas, ahora, veredictos, elegidas,
      ayudas.map(({ id, entry }) => ({ ...entry, aventura: titles.get(id) ?? entry.aventura })));
    const found = episodios.lista().flatMap(x => discoveries(x, titles.get(x.id)));
    if (found.length) report.discoveries = found;
    return report;
  };
  const noCargo = (e: unknown): void => {
    console.warn("report: the page builder did not load; check the connection and try again", e);
    avisar(tx("The report could not be loaded. Check the connection and try again.", "No se pudo cargar el informe. Revise la conexión y vuelva a intentarlo."));
  };
  const descargar = (clave?: number): void => {
    const i = informe(clave);
    void import("./informe-html.ts").then(({ html }) => {
      const url = URL.createObjectURL(new Blob([html(i)], { type: "text/html;charset=utf-8" }));
      const a = document.createElement("a"); a.href = url; a.download = `report-${i.generado.slice(0, 19).replace(/:/g, "")}.html`; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    }, noCargo);
  };
  return {
    anotar(s: Suceso): void {
      if (s[0] === "libro") {
        libro = s[1];
        for (const e of episodios.observar(libro, s[2], s[3])) avisar(tx(`Report ready in the book: ${e.vista.titulo}`, `Informe listo en el libro: ${e.vista.titulo}`));
        refrescar?.();
      } else if (s[0] === "abandono") episodios.abandono(s[1]);
      else if (s[0] === "elegir") elegida(s[1], s[2], s[3]);
      else if (s[0] === "prueba") {
        veredictos.push({ id: s[1], veredicto: s[2] });
        // The verdict does not say which answer it judges: tie it only when a single one waits for a reply.
        if (enVuelo.length === 1) Object.assign(enVuelo[0]!, { prueba: s[1], veredicto: s[2] });
        if (enVuelo.length !== 1 || !enVuelo[0]!.aventura) for (const e of new Map(episodios.lista().map((x) => [x.id, x])).values()) e.dudosas.add(s[1]);
      } else if (s[0] === "ayuda") {
        const a = { aventura: s[2], utc: s[3], ...(s[4] && { hint: s[4] }) };
        ayudas.push({ id: s[1], entry: a });
        episodios.ayuda(s[1], a);
      } else {
        if (!s[1]) charla = null;
        if (!s[2]) enVuelo = [];
      }
    },
    informe,
    cerrados: (): ReturnType<InformeJugador["cerrados"]> => episodios.lista().flatMap((e, clave) => (e.cerrado ? [{ clave, titulo: e.vista.titulo, intento: e.intento, estado: e.estado }] : [])),
    ver(clave?: number): void {
      void import("./informe-jugador.ts").then((m) => {
        refrescar = m.verInforme(() => informe(clave), () => descargar(clave));
      }, noCargo);
    },
    descargar,
  };
}
export type Registro = ReturnType<typeof crearRegistro>;
