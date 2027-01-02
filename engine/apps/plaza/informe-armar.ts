// Turns what the page knows into `informe@1`: the whole visit, or one attempt. Loaded only when a report is opened.
import type { MisionVista, FilaCatalogo } from "../../features/misiones/client.ts";
import type { Episodio } from "./informe-episodios.ts";
import type { Informe, Prueba, Respuesta } from "./informe.ts";
import { tx } from "../../packages/feature/src/idioma.ts";

/** The last verdict of each test. */
const ultimos = (dados: readonly Prueba[]): Prueba[] => [...new Map(dados.map((p) => [p.id, p.veredicto]))].map(([id, veredicto]) => ({ id, veredicto }));
const dadosEn = (respuestas: readonly Respuesta[]): Prueba[] => respuestas.flatMap((r) => (r.prueba && r.veredicto ? [{ id: r.prueba, veredicto: r.veredicto }] : []));
/** A selected test without any evidence is «not done»; one not selected is listed only when a verdict came. */
const conPendientes = (dados: readonly Prueba[], elegidas: readonly string[], dudosas?: ReadonlySet<string>): Prueba[] =>
  ultimos([...elegidas.filter((id) => !dudosas?.has(id)).map((id) => ({ id, veredicto: "no_realizada" })), ...dados]);

export function armar(libro: readonly MisionVista[], catalogo: readonly FilaCatalogo[], respuestas: readonly Respuesta[], generado: string, pruebas: readonly Prueba[] = dadosEn(respuestas),
  elegidas: readonly string[] = [], ayuda: NonNullable<Informe["ayuda"]> = [], dudosas?: ReadonlySet<string>): Informe {
  const pendientes: Informe["pendientes"] = [];
  const aventuras = libro.map((m) => {
    const hecha = m.estado === "hecha";
    if (!hecha) for (const s of m.lista) if (!s.hecho) pendientes.push({ aventura: m.titulo, paso: s.texto });
    const ev = m.evaluacion;
    return {
      id: m.id, titulo: m.titulo, estado: m.estado as string, pasos: m.pasos, pasos_hechos: hecha ? m.pasos : m.lista.filter((s) => s.hecho).length,
      ...(m.cuenta && { contadores: { ...m.cuenta } }),
      ...(ev && { puntos: ev.puntos, base: ev.base, filas: ev.filas.filter(Boolean).map((f) => ({ etiqueta: f.etiqueta, texto: f.texto, valor: f.valor, resta: f.resta })) }),
    };
  });
  const tengo = new Set(libro.map((m) => m.id));
  for (const c of catalogo) if (!tengo.has(c.mision)) pendientes.push({ aventura: c.titulo, paso: tx("not started", "sin empezar") });
  const sinLista = libro.filter((m) => m.pruebasIncompletas).map((m) => m.titulo);
  return { ...(sinLista.length && { pruebas_sin_lista: sinLista }), formato: "informe@1", verificado: false, generado, aventuras, respuestas: respuestas.map((r) => ({ ...r })), pendientes, pruebas: conPendientes(pruebas, elegidas, dudosas), ayuda: ayuda.map((x) => ({ ...x })) };
}

/** The report of one attempt: only its own adventure and its own answers. */
export function armarEpisodio(e: Episodio, respuestas: readonly Respuesta[], generado: string, title = e.vista.titulo): Informe {
  const suyas = respuestas.filter((r) => r.aventura === e.id && r.intento === e.intento);
  const help = e.ayudas.map(entry => ({ ...entry, aventura: title }));
  const i = armar([{ ...e.vista, titulo: title }], [], suyas, generado, dadosEn(suyas), e.entero ? e.vista.pruebas ?? [] : [], help, e.dudosas), a = i.aventuras[0]!;
  if (e.discoveries.length) i.discoveries = discoveries(e, title);
  Object.assign(a, {
    estado: e.estado, intento: e.intento, visto_desde: e.visto_desde,
    ...(e.cerrado && { cerrado: e.cerrado, duracion_observada_s: Math.round((Date.parse(e.cerrado) - Date.parse(e.visto_desde)) / 1000) }),
    pasos_detalle: e.vista.lista.map((s) => ({ texto: s.texto, hecho: s.hecho || e.estado === "hecha", ...(e.hechos.has(s.n) && { hecho_utc: e.hechos.get(s.n) }) })),
    pasos_practicados: [...e.practicados].map((n) => n + 1),
  });
  return i;
}

export function discoveries(e: Episodio, title = e.vista.titulo) {
  return e.discoveries.map(d => ({ ...d, title }));
}
