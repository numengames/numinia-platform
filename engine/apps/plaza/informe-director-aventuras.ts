// The director's report by adventure. It only reorders what the server already sent to whoever directs: nothing is asked for,
// stored or inferred. What the game observed (completed, attempts, wrong answers, times) is never turned into a verdict: the four
// human results come only from answers that carry a QA test. One tree draws both the panel (text nodes only) and the file.
import { idiomaActivo, tx } from "../../packages/client/src/idioma.ts";
import type { Informe, Respuesta } from "./informe.ts";
import { papelInforme } from "./informe-html.ts";

/** The director's record, as the server sends it: its step detail is not the player's (timings and counts, not «done»). */
type Paso = { n: number; texto: string; inicio?: string; fin?: string; duracion_s?: number; intentos: number; fallos: number };
type Aventura = Omit<Informe["aventuras"][number], "pasos_detalle"> & {
  inicio?: string; fin?: string; duracion_s?: number; veces?: number; abandonos?: number; intentos?: number; fallos?: number; ultimo_paso?: string; nota?: string;
  pasos_detalle?: Paso[];
  /** The tests the adventure selects; only on attempts the server saw from their start. */
  pruebas?: string[];
};
export type Jugador = { nombre: string; informe: Omit<Informe, "aventuras" | "respuestas"> & { aventuras: Aventura[]; respuestas: (Respuesta & { comprobacion?: string })[] } };
export type Datos = { mundo: string; fecha: string; jugadores: Jugador[] };

const HUMANOS = ["pasa", "en_parte", "no_pasa"];

/** `veredicto` stays for what a person judged (it names its QA test); the game's own check of a question moves to `comprobacion`. */
export function separarComprobaciones(jugadores: readonly Jugador[]): Jugador[] {
  return jugadores.map((j) => ({ ...j, informe: { ...j.informe, respuestas: j.informe.respuestas.map((r) => {
    if (!r.veredicto || r.prueba) return r;
    const { veredicto, ...resto } = r;
    return { ...resto, comprobacion: veredicto };
  }) } }));
}

/** One entry per adventure, with every participant's own record (absent data stays absent). */
export function porAventura(jugadores: readonly Jugador[]) {
  const claves = new Map<string, { id: string | null; titulo: string }>();
  for (const j of jugadores) for (const a of j.informe.aventuras) claves.set(a.id, { id: a.id, titulo: a.titulo });
  const titulos = new Set([...claves.values()].map((a) => a.titulo));
  for (const j of jugadores) for (const p of j.informe.pendientes) if (!titulos.has(p.aventura)) { titulos.add(p.aventura); claves.set(`\0${p.aventura}`, { id: null, titulo: p.aventura }); }
  return [...claves.values()].map(({ id, titulo }) => ({ id, titulo, participantes: jugadores.map((j) => {
    const a = id === null ? undefined : j.informe.aventuras.find((x) => x.id === id);
    const pendientes = j.informe.pendientes.filter((p) => p.aventura === titulo).map((p) => p.paso);
    const respuestas = id === null ? [] : j.informe.respuestas.filter((r) => r.aventura === id);
    return { jugador: j.nombre, estado: a?.estado ?? (pendientes.length ? "sin_empezar" : "sin_datos"), registro: a ?? null, pendientes, respuestas };
  }) }));
}

/** The human result of every QA test judged or selected: each participant's last verdict; «no_realizada» for a selected
 *  test without any; null when it was not selected for them (or that is unknown). Neither is «failed». */
export function veredictosHumanos(jugadores: readonly Jugador[]) {
  const ultimas = jugadores.map((j) => new Map(j.informe.respuestas.filter((r) => r.prueba && HUMANOS.includes(r.veredicto ?? "")).map((r) => [r.prueba!, r])));
  const elegidas = jugadores.map((j) => new Set(j.informe.aventuras.flatMap((a) => a.pruebas ?? [])));
  const pruebas = new Set([...elegidas.flatMap((s) => [...s]), ...ultimas.flatMap((m) => [...m.keys()])]);
  return [...pruebas].map((prueba) => ({ prueba, participantes: jugadores.map((j, n) => {
    const r = ultimas[n]!.get(prueba);
    return { jugador: j.nombre, veredicto: r?.veredicto ?? (elegidas[n]!.has(prueba) ? "no_realizada" : null), pregunta: r?.pregunta ?? null, respuesta: r?.respuesta ?? null, utc: r?.utc ?? null, aventura: r?.aventura ?? null, intento: r?.intento ?? null };
  }) }));
}

// ---- the tree ----
export type Nodo = { tag: "section" | "h2" | "h3" | "h4" | "p" | "div" | "table" | "thead" | "tbody" | "tr" | "th" | "td" | "ul" | "li" | "details" | "summary"; hijos: (Nodo | string)[] };
export const n = (tag: Nodo["tag"], ...hijos: (Nodo | string)[]): Nodo => ({ tag, hijos });

export const resultado = (v: string | null): string =>
  v === "pasa" ? tx("Passed", "Superada") : v === "en_parte" ? tx("Partial", "Parcial") : v === "no_pasa" ? tx("Failed", "Fallida") : v === "no_realizada" ? tx("Not done", "No realizada") : tx("No data", "Sin datos");
export const estado = (e: string): string =>
  e === "hecha" ? tx("Completed (not a verdict)", "Completada (no es un veredicto)") : e === "activa" ? tx("In progress", "En curso")
    : e === "abandonada" ? tx("Abandoned", "Abandonada") : e === "sin_empezar" ? tx("Not started", "Sin empezar") : tx("No data", "Sin datos");
const nada = (): string => tx("Not recorded", "No consta");
const dato = (v: unknown): string => (v === undefined || v === null || v === "" ? nada() : String(v));
const segundos = (v: unknown): string => (typeof v === "number" ? `${v} s` : nada());
export const tabla = (cabeza: string[], filas: string[][]): Nodo =>
  n("div", n("table", n("thead", n("tr", ...cabeza.map((c) => n("th", c)))), n("tbody", ...filas.map((f) => n("tr", ...f.map((c, i) => n(i ? "td" : "th", c)))))));
export const lista = (l: string[]): Nodo => n("ul", ...l.map((x) => n("li", x)));

/** The game's own check of a question; never a human result. */
const comprobado = (c: string | undefined): string => (c === "acierto" ? tx("Right", "Acierto") : c === "fallo" ? tx("Wrong", "Fallo") : "–");
/** Adventure titles by id (the id itself when no record names it). */
const titulos = (d: Datos): Map<string, string> => new Map(d.jugadores.flatMap((j) => j.informe.aventuras.map((a) => [a.id, a.titulo] as const)));
const unida = (t: Map<string, string>, id: string | null | undefined): string => (id ? t.get(id) ?? id : tx("Not linked", "Sin vincular"));
const respuestasDe = (l: Jugador["informe"]["respuestas"], t: Map<string, string>): Nodo => tabla(
  ["UTC", tx("Adventure", "Aventura"), tx("Attempt", "Intento"), tx("Who asked", "Quién preguntó"), tx("Question", "Pregunta"), tx("Answer", "Respuesta"), tx("Automatic check", "Comprobación automática"), tx("Human result", "Resultado humano")],
  l.map((r) => [r.utc, unida(t, r.aventura), dato(r.intento), r.persona, r.pregunta, r.respuesta, comprobado(r.comprobacion), r.prueba ? `${r.prueba}: ${resultado(r.veredicto ?? null)}` : "–"]));

/** What this report cannot say, because the data does not carry it. */
export const limites = (): string[] => [
  tx("An answer or verdict is linked to an adventure only when its conversation acts on that one alone, and to an attempt only while it is under way. The rest stay unlinked.", "Una respuesta o un veredicto se liga a una aventura solo si su conversación actúa sobre esa sola, y a un intento solo mientras está en curso. El resto queda sin vincular."),
  tx("Hints used are not recorded.", "Las pistas usadas no se registran."),
  tx("«Not done» is said only of tests an adventure declares, on attempts seen from their start. Each participant shows their last verdict, whichever attempt gave it.", "«No realizada» solo se dice de las pruebas que una aventura declara, en intentos vistos desde su inicio. De cada participante sale su último veredicto, sea del intento que sea."),
  tx("Attempts and errors count answers to question steps only. Step detail is that of the latest start.", "Intentos y errores cuentan solo respuestas a pasos con pregunta. El detalle por paso es el del último inicio."),
  tx("Kept in server memory only: a restart empties it.", "Solo en la memoria del servidor: un reinicio lo vacía."),
];

function participante(p: ReturnType<typeof porAventura>[number]["participantes"][number], t: Map<string, string>): Nodo {
  const a = p.registro;
  const hijos: (Nodo | string)[] = [n("summary", `${p.jugador}: ${estado(p.estado)}`)];
  if (a) {
    hijos.push(lista([
      `${tx("Progress", "Progreso")}: ${a.pasos_hechos}/${a.pasos}`,
      `${tx("Starts", "Inicios")}: ${dato(a.veces)} · ${tx("abandoned", "abandonos")}: ${dato(a.abandonos)}`,
      `${tx("Start", "Inicio")}: ${dato(a.inicio)} · ${tx("end", "fin")}: ${dato(a.fin)} · ${tx("duration", "duración")}: ${segundos(a.duracion_s)}`,
      `${tx("Answer attempts", "Intentos de respuesta")}: ${dato(a.intentos)} · ${tx("errors", "errores")}: ${dato(a.fallos)}`,
      `${tx("Hints used", "Pistas usadas")}: ${nada()}`,
      ...Object.entries(a.contadores ?? {}).map(([k, v]) => `${k}: ${dato(v)}`),
      ...(a.puntos === undefined ? [] : [`${tx("Automatic score", "Puntuación automática")}: ${a.puntos}/${a.base}`]),
      ...(a.filas ?? []).map((f) => `${f.etiqueta}: ${f.texto || f.valor}`),
      ...(a.nota ? [`${tx("Participant's note", "Nota del participante")}: ${a.nota}`] : []),
    ]));
    if (a.pasos_detalle?.length) hijos.push(tabla([tx("Step", "Paso"), tx("Finished", "Terminado"), tx("Duration", "Duración"), tx("Attempts", "Intentos"), tx("Errors", "Errores")],
      a.pasos_detalle.map((s) => [s.texto, dato(s.fin), segundos(s.duracion_s), dato(s.intentos), dato(s.fallos)])));
  }
  if (p.pendientes.length) hijos.push(n("h4", tx("Pending", "Pendiente")), lista(p.pendientes));
  if (p.respuestas.length) hijos.push(n("h4", tx("Answers and verdicts linked to this adventure", "Respuestas y veredictos ligados a esta aventura")), respuestasDe(p.respuestas, t));
  return n("details", ...hijos);
}

export function arbol(d: Datos): Nodo[] {
  const t = titulos(d), aventuras = porAventura(d.jugadores), pruebas = veredictosHumanos(d.jugadores);
  if (!d.jugadores.length) return [n("p", tx("Nobody has played yet.", "Todavía no ha jugado nadie."))];
  return [
    n("section", n("h2", tx("Human verdicts by QA test", "Veredictos humanos por prueba de QA")),
      ...(pruebas.length ? pruebas.map((p) => n("div", n("h3", p.prueba), tabla(
        [tx("Participant", "Participante"), tx("Human result", "Resultado humano"), tx("Question", "Pregunta"), tx("Answer", "Respuesta"), tx("Adventure", "Aventura"), tx("Attempt", "Intento"), "UTC"],
        p.participantes.map((x) => [x.jugador, resultado(x.veredicto), x.pregunta ?? "–", x.respuesta ?? "–", x.utc ? unida(t, x.aventura) : "–", dato(x.intento), x.utc ?? "–"]))))
        : [n("p", tx("No human verdict recorded. That is not a failure.", "No consta ningún veredicto humano. Eso no es un fallo."))])),
    ...aventuras.map((a) => n("section", n("h2", a.titulo),
      n("p", tx("Progress is observed by the game. No overall human verdict for this adventure is recorded.", "El progreso lo observa el juego. No consta un veredicto humano global de esta aventura.")),
      ...a.participantes.map((p) => participante(p, t)))),
    n("section", n("h2", tx("Participants: answers and device", "Participantes: respuestas y aparato")),
      ...d.jugadores.map((j) => {
        const e = (j.informe as { equipo?: Record<string, unknown> }).equipo;
        return n("details", n("summary", j.nombre),
          n("h4", tx("Answers", "Respuestas")),
          j.informe.respuestas.length ? respuestasDe(j.informe.respuestas, t) : n("p", nada()),
          ...(e ? [n("h4", tx("Device (reported by the participant's page)", "Aparato (declarado por la página del participante)")), lista(Object.entries(e).map(([k, v]) => `${k}: ${dato(v)}`))] : []));
      })),
    n("section", n("h2", tx("Limits of this report", "Límites de este informe")), lista(limites())),
  ];
}

const esc = (t: string): string => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const marcado = (x: Nodo | string): string => (typeof x === "string" ? esc(x) : `<${x.tag}>${x.hijos.map(marcado).join("")}</${x.tag}>`);

export const CSS = `div:has(>table){overflow-x:auto}table{border-collapse:collapse;min-width:100%}th,td{min-width:7em;text-align:left;vertical-align:top;border:1px solid var(--n-linea);padding:.35rem .5rem;font-weight:400}thead th{color:var(--n-texto)}section{border-top:1px solid var(--n-linea);padding:.75rem 0}summary{cursor:pointer;min-height:44px;padding:.6rem 0}summary:focus-visible{outline:2px solid var(--n-texto)}`;

/** The file by adventure: verdicts, records and the participants' own data. */
export function htmlAventuras(d: Datos, escala = 1): string {
  const json = { formato: "informe-director-aventuras@1", verificado: false, mundo: d.mundo, fecha: d.fecha, veredictos_humanos: veredictosHumanos(d.jugadores), aventuras: porAventura(d.jugadores), jugadores: d.jugadores, limites: limites() };
  return documento(tx("Results by adventure", "Resultados por aventura"), d, arbol(d), json, "adventure-report", escala);
}

/** A self-contained file of the director's own: no network, its JSON inside. */
export function documento(titulo: string, d: Datos, cuerpo: Nodo[], json: unknown, archivo: string, escala: number): string {
  const datos = JSON.stringify(json, null, 2).replace(/</g, "\\u003c"); // cannot close its own <script>
  return `<!doctype html>
<html lang="${idiomaActivo()}"${escala > 0 && escala !== 1 ? ` style="--escala-texto:${Number(escala)}"` : ""}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<title>${esc(titulo)}</title><style>${papelInforme}${CSS}</style></head><body><main>
<h1>${esc(titulo)}</h1><p>${esc(`${d.mundo} · ${d.fecha} · ${tx("Unverified data", "Datos sin verificar")}`)}</p><button type="button" id="bajar" hidden>${esc(tx("Download data", "Descargar datos"))}</button>
${cuerpo.map(marcado).join("\n")}
</main><script type="application/json" id="datos">${datos}</script>
<script>(function(){var b=document.getElementById("bajar");b.hidden=false;b.onclick=function(){var u=URL.createObjectURL(new Blob([document.getElementById("datos").textContent],{type:"application/json"})),a=document.createElement("a");a.href=u;a.download="${archivo}.json";document.body.append(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(u)},10000)}})()</script>
</body></html>
`;
}
