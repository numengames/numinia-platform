// What the group overview adds to the charted report of informe-html.ts (English only): the game's automatic checks set apart
// from human verdicts, and a plain overview in Spanish. Both are trees of text, never markup from the data.
import { idiomaActivo, tx } from "../../packages/client/src/idioma.ts";
import { documento, estado, lista, marcado, n, porAventura, resultado, tabla, veredictosHumanos } from "./informe-director-aventuras.ts";
import type { Datos, Nodo } from "./informe-director-aventuras.ts";

const HUMANOS = ["pasa", "en_parte", "no_pasa"];

/** Per participant: what the game checked on its own and what a person judged, never added together. */
function automaticoYHumano(d: Datos): Nodo {
  const humanos = veredictosHumanos(d.jugadores);
  return n("section", n("h2", tx("Automatic checks and human verdicts", "Comprobaciones automáticas y veredictos humanos")),
    n("p", tx("An automatic check is the game comparing an answer. It is not a verdict.", "Una comprobación automática es el juego comparando una respuesta. No es un veredicto.")),
    tabla([tx("Participant", "Participante"), tx("Automatic: right", "Automático: aciertos"), tx("Automatic: wrong", "Automático: fallos"), ...HUMANOS.map((v) => `${tx("Human", "Humano")}: ${resultado(v)}`)],
      d.jugadores.map((j, i) => {
        const cuantas = (c: string) => String(j.informe.respuestas.filter((r) => r.comprobacion === c).length);
        return [j.nombre, cuantas("acierto"), cuantas("fallo"), ...HUMANOS.map((v) => String(humanos.filter((p) => p.participantes[i]!.veredicto === v).length))];
      })));
}

function enEspanol(d: Datos): Nodo[] {
  if (!d.jugadores.length) return [n("p", tx("Nobody has played yet.", "Todavía no ha jugado nadie."))];
  const aventuras = porAventura(d.jugadores);
  const mejorar = [
    ...veredictosHumanos(d.jugadores).flatMap((p) => p.participantes.filter((x) => x.veredicto === "no_pasa" || x.veredicto === "en_parte").map((x) => `${p.prueba} · ${x.jugador}: ${resultado(x.veredicto)}`)),
    ...aventuras.flatMap((a) => a.participantes.filter((p) => p.estado === "activa" || p.estado === "abandonada").map((p) => `${a.titulo} · ${p.jugador}: ${estado(p.estado)}${p.pendientes[0] ? ` · ${p.pendientes[0]}` : ""}`)),
  ];
  return [
    n("section", n("h2", tx("What to improve", "Qué mejorar")), mejorar.length ? lista(mejorar) : n("p", tx("No failed tests and no unfinished adventures.", "Ni pruebas fallidas ni aventuras a medias."))),
    automaticoYHumano(d),
    n("section", n("h2", tx("Progress by participant", "Progreso por participante")), aventuras.length
      ? tabla([tx("Adventure", "Aventura"), ...d.jugadores.map((j) => j.nombre)], aventuras.map((a) => [a.titulo, ...a.participantes.map((p) => (p.registro ? `${estado(p.estado)} · ${p.registro.pasos_hechos}/${p.registro.pasos}` : estado(p.estado)))]))
      : n("p", tx("No adventures started.", "Ninguna aventura empezada."))),
  ];
}

/** What the panel draws as elements: the whole overview in Spanish; in English, only what the charted report lacks. */
export function resumen(d: Datos): Nodo[] {
  if (idiomaActivo() === "es") return enEspanol(d);
  return d.jugadores.some((j) => j.informe.respuestas.some((r) => r.comprobacion)) ? [automaticoYHumano(d)] : [];
}

/** The overview's download. `graficas` is the charted page: kept in English, with the added section appended. */
export function descargaResumen(d: Datos, graficas: string, escala = 1): string {
  if (idiomaActivo() === "es") return documento(tx("Group results", "Resultados del grupo"), d, enEspanol(d), d, "group-report", escala);
  const extra = resumen(d).map(marcado).join("");
  return extra ? graficas.replace("</main>", () => `${extra}</main>`) : graficas;
}
