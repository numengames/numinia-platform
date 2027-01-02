// misiones — every player's results as `informe@1`, for whoever directs the world. Server memory ONLY: never written to
// disk or to the store, so nothing of it travels in the world's zip and a restart empties it.
import { cuentaDe, disponible, evaluacionDe, pasoHecho } from "./maquina.ts";
import type { Progreso } from "./maquina.ts";
import { filas as filasEvaluacion } from "./evaluacion.ts";
import { pruebasDeclaradas } from "./pruebas-declaradas.ts";
import type { Aventura } from "./formato.ts";
import type { Resultado } from "./evaluacion.ts";
import { diccionario, resultadoEn } from "./version.ts";

/** Newest answers kept per player. */
const RESPUESTAS_MAX = 500;
/** Players kept (the oldest goes first). */
const JUGADORES_MAX = 500;
/** Bytes of one `informeTrozo` piece. */
const TROZO_BYTES = 512;

export type Respuesta = { utc: string; persona: string; pregunta: string; respuesta: string; prueba?: string; veredicto?: string; aventura?: string; intento?: number };
type Paso = { n: number; texto: string; inicio?: string; fin?: string; duracion_s?: number; intentos: number; fallos: number };
type Tiempos = { inicio?: string; fin?: string; duracion_s?: number; veces: number; abandonos: number; intentos: number; fallos: number; ultimo_paso?: string; pasos_detalle: Paso[]; nota?: string; pruebas?: string[] };
export type Equipo = { navegador: string; aparato: string; pantalla: string; fps_medios: number; motor: string; errores_consola: string };
type Aventuras = ({ id: string; titulo: string; estado: string; pasos_hechos: number; pasos: number; contadores?: Record<string, number | undefined>; puntos?: number; base?: number; filas?: { etiqueta: string; texto: string; valor: number; resta: number }[] } & Partial<Tiempos>)[];
type Ficha = { nombre: string; aventuras: Aventuras; pendientes: { id: string; n?: number; aventura: string; paso: string }[]; respuestas: Respuesta[]; tiempos: Map<string, Tiempos>; resultados: Map<string, Resultado>; equipo?: Equipo };
const seg = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 1000);

export function crearInformes() {
  const fichas = new Map<string, Ficha>(); // progress key ("g:<id>" or "e<entity>"; "x<n>" once a connection without identity left)
  let idas = 0;
  const ficha = (k: string, nombre: string): Ficha => {
    let f = fichas.get(k);
    if (!f) {
      f = { nombre, aventuras: [], pendientes: [], respuestas: [], tiempos: new Map(), resultados: new Map() };
      fichas.set(k, f);
      if (fichas.size > JUGADORES_MAX) fichas.delete(fichas.keys().next().value!);
    }
    f.nombre = nombre;
    return f;
  };
  const mover = (de: string, a: string) => {
    const f = fichas.get(de);
    if (!f) return;
    fichas.delete(de);
    const g = fichas.get(a);
    // Merged into another record, the moved attempt numbers no longer name an attempt: they are dropped, the adventure stays.
    if (g) g.respuestas = [...g.respuestas, ...f.respuestas.map(({ intento: _, ...r }) => r)].slice(-RESPUESTAS_MAX);
    else fichas.set(a, f);
  };
  const tiempos = (f: Ficha, id: string): Tiempos => {
    let t = f.tiempos.get(id);
    if (!t) f.tiempos.set(id, (t = { veces: 0, abandonos: 0, intentos: 0, fallos: 0, pasos_detalle: [] }));
    return t;
  };
  return {
    /** One answer to a question step (`paso` = the step's id or number as the judge names it). */
    intento(k: string, nombre: string, mision: string, n: number, fallo: boolean): void {
      const t = tiempos(ficha(k, nombre), mision), p = t.pasos_detalle[n];
      t.intentos++; if (p) p.intentos++;
      if (fallo) { t.fallos++; if (p) p.fallos++; }
    },
    equipo(k: string, nombre: string, e: Equipo): void { ficha(k, nombre).equipo = e; },
    /** Free text the player wrote: untrusted material. */
    nota(k: string, nombre: string, mision: string, texto: string): void { tiempos(ficha(k, nombre), mision).nota = texto; },
    /** `mision`: the one adventure the line is about (absent when in doubt). The attempt is named only while it is under way. */
    respuesta(k: string, nombre: string, r: Respuesta, mision?: string): void {
      const f = ficha(k, nombre);
      const activa = f.aventuras.some((a) => a.id === mision && a.estado === "activa");
      f.respuestas.push({ ...r, ...(mision && { aventura: mision, ...(activa && { intento: f.tiempos.get(mision)?.veces }) }) });
      if (f.respuestas.length > RESPUESTAS_MAX) f.respuestas.shift();
    },
    /** The player's quests as they stand now. */
    libro(k: string, nombre: string, p: Progreso, A: Aventura, sinEmpezar: string, ahora: number): void {
      const utc = new Date(ahora).toISOString();
      const ids = [...Object.keys(p.activas), ...p.hechas];
      if (!ids.length && !fichas.has(k)) return;
      const f = ficha(k, nombre);
      f.pendientes = [];
      const antes = f.aventuras;
      f.aventuras = [...new Set(ids)].flatMap((id) => {
        const m = A.misiones.get(id);
        if (!m) return [];
        const act = p.activas[id], hechos = m.pasos.filter((_, n) => !act || pasoHecho(m, act, n)).length;
        if (act) m.pasos.forEach((s, n) => { if (!pasoHecho(m, act, n)) f.pendientes.push({ id, n, aventura: m.titulo, paso: s.texto }); });
        const ev = m.evaluacion, r = ev && !act ? evaluacionDe(p, id) : undefined;
        if (r) f.resultados.set(id, r);
        const t = tiempos(f, id), previa = antes.find((x) => x.id === id);
        // A quest found already under way (restart, or back after leaving) has no known start: none is made up.
        if (!previa || previa.estado === "abandonada" || (previa.estado === "hecha" && act)) {
          t.veces++;
          t.inicio = act && !hechos ? utc : undefined; t.fin = t.duracion_s = undefined;
          t.pasos_detalle = m.pasos.map((s, n) => ({ n, texto: s.texto, intentos: 0, fallos: 0 }));
          if (t.inicio) t.pasos_detalle[0]!.inicio = utc;
          // Only an attempt seen from its start may later say a selected test was left undone.
          t.pruebas = t.inicio ? pruebasDeclaradas(A, id) : undefined;
        }
        m.pasos.forEach((s, n) => {
          const d = t.pasos_detalle[n];
          if (d) d.texto = s.texto; // reworded while people play: the same step, in the words now in use
          if (!d || d.fin || !previa || (act && !pasoHecho(m, act, n))) return;
          d.fin = utc; if (d.inicio) d.duracion_s = seg(d.inicio, utc);
          const sig = t.pasos_detalle[n + 1]; if (sig && !sig.inicio) sig.inicio = utc;
        });
        if (!act && previa?.estado === "activa") { t.fin = utc; if (t.inicio) t.duracion_s = seg(t.inicio, utc); }
        t.ultimo_paso = act ? m.pasos.find((_, n) => !pasoHecho(m, act, n))?.texto : undefined;
        return [{ ...t,
          id, titulo: m.titulo, estado: act ? "activa" : "hecha", pasos: m.pasos.length, pasos_hechos: hechos,
          contadores: { ...cuentaDe(p, id) },
          ...(ev && r && { puntos: r.puntos, base: ev.base, filas: filasEvaluacion(m, ev, r).map((x) => ({ etiqueta: x.etiqueta, texto: x.texto, valor: x.valor, resta: x.resta })) }),
        }];
      });
      for (const v of antes) if (!ids.includes(v.id)) { // dropped before finishing
        const t = tiempos(f, v.id);
        if (v.estado === "activa") { t.abandonos++; t.fin = utc; if (t.inicio) t.duracion_s = seg(t.inicio, utc); }
        f.aventuras.push({ ...v, ...t, estado: v.estado === "activa" ? "abandonada" : v.estado });
      }
      for (const m of A.misiones.values()) if (!ids.includes(m.id) && m.pistas !== false && (A.dadores.get(m.id)?.length ?? 0) > 0 && disponible(p, m)) f.pendientes.push({ id: m.id, aventura: m.titulo, paso: sinEmpezar });
    },
    /** A connection without identity left: keep its results apart, as the entity number will be used again. */
    irse(k: string): void { if (k.startsWith("e")) mover(k, `x${++idas}`); },
    adoptar(invitado: string, sub: string): void { mover(`g:${invitado}`, `g:${sub}`); },
    olvidar(id: string): void { fichas.delete(`g:${id}`); },
    /** Everybody's results as JSON, cut into pieces that fit one event each. `lee`: the adventure in use (`de`, whose words were kept) and the
     * same one in the reader's language (`a`): the adventure's sentences go in that one; names and notes people wrote stay as written. */
    trozos(generado: string, lee?: { de: Aventura; a: Aventura; language?: string }): string[] {
      const di = lee && lee.de !== lee.a ? diccionario(lee.de, lee.a) : null;
      // The records of players who left were last worded when they were here: the adventure's sentences are read again now, by step
      // while the quest keeps its number of steps.
      const enSuIdioma = (f: Ficha, a: Aventuras[number]): Aventuras[number] => {
        if (!lee) return a;
        const m = lee.de.misiones.get(a.id), t = lee.a.misiones.get(a.id), r = f.resultados.get(a.id);
        // Two steps can have identical source text and different translations.
        const next = f.pendientes.find(q => q.id === a.id)?.n;
        const step = (n: number | undefined, text: string) => n !== undefined && t && (t.pasos.length === a.pasos || m?.pasos[n]?.texto === text) ? t.pasos[n]?.texto ?? text : di?.(text) ?? text;
        return { ...a, titulo: t?.titulo ?? a.titulo, ...(a.ultimo_paso && { ultimo_paso: step(next, a.ultimo_paso) }), ...(a.pasos_detalle && { pasos_detalle: a.pasos_detalle.map((s) => ({ ...s, texto: step(s.n, s.texto) })) }),
          ...(a.filas && m && t?.evaluacion && r && { base: t.evaluacion.base, filas: filasEvaluacion(t, t.evaluacion, resultadoEn(r, m, t)).map((x) => ({ etiqueta: x.etiqueta, texto: x.texto, valor: x.valor, resta: x.resta })) }) };
      };
      const respuestas = (f: Ficha) => (di ? f.respuestas.map((r) => ({ ...r, persona: di(r.persona), pregunta: di(r.pregunta), respuesta: di(r.respuesta) })) : f.respuestas);
      const pendientes = (f: Ficha) => f.pendientes.map(q => {
        const quest = lee?.a.misiones.get(q.id);
        const start = lee?.language ? (lee.language === "es" ? "sin empezar" : "not started") : q.paso;
        return { aventura: quest?.titulo ?? q.aventura, paso: q.n === undefined ? start : quest?.pasos[q.n]?.texto ?? q.paso };
      });
      // With the answer list full an older verdict may be gone: nothing is then called undone.
      const jugadores = [...fichas.values()].map((f) => ({ nombre: f.nombre, informe: { formato: "informe@1" as const, verificado: false as const, generado, aventuras: f.aventuras.map((a) => enSuIdioma(f, { ...a, ...f.tiempos.get(a.id), ...(f.respuestas.length >= RESPUESTAS_MAX && { pruebas: undefined }) })), equipo: f.equipo, respuestas: respuestas(f), pendientes: pendientes(f) } }));
      const out: string[] = [];
      let trozo = "", bytes = 0;
      const enc = new TextEncoder();
      for (const ch of JSON.stringify({ generado, jugadores })) {
        const n = enc.encode(ch).length;
        if (bytes + n > TROZO_BYTES) { out.push(trozo); trozo = ""; bytes = 0; }
        trozo += ch; bytes += n;
      }
      out.push(trozo);
      return out;
    },
  };
}
