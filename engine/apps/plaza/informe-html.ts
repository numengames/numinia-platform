// The two results reports as pages: one player's (`html`) and the whole group's (`htmlDirector`). Loaded on demand.
// The group report is always in English; the player's follows the page's language (ES/EN). Each is one self-contained file: no network, inline SVG/CSS charts, its JSON inside.
// Downloads and the sandboxed preview cannot inherit the page's palette. Derive their paper and ink from the reader's system colours.
import type { Informe, Respuesta } from "./informe.ts";
import { idiomaActivo, tx } from "../../packages/feature/src/idioma.ts";

type Aventura = Informe["aventuras"][number];
type Jugador = { nombre: string; informe: Informe };
export type InformeDirector = { mundo: string; fecha: string; jugadores: Jugador[] };

/** World and player text goes into the page only through here. */
const esc = (t: unknown): string => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const pct = (v: number, max: number): number => (max > 0 ? Math.round((Math.min(v, max) / max) * 100) : 0);
const plural = (n: number, uno: string): string => `${n} ${uno}${n === 1 ? "" : "s"}`;
const hecha = (a: Aventura): boolean => a.estado === "hecha";
/** The data arrives as JSON: what is not a number counts as 0, so a total is always a number and never text in the page. */
const suma = (l: readonly number[]): number => l.reduce((a, b) => a + (Number(b) || 0), 0);
/** «not started» arrives in the language of the player's page. */
const SIN_EMPEZAR = new Set(["not started", "sin empezar"]); // i18n-ok: compared with what features/misiones/libro.ts sends, never shown

/** The zone of an adventure: the number + name its title opens with («2 Pesca: el anzuelo» → «2 Pesca»). */
const zona = (titulo: string): string => /^\s*((?:(?:zona|zone)\s+)?\d+(?:\.(?!\s))?[^:·|—–]*?(?:\s*[.·]?\s*[^\s\d:·|—–.-][^:·|—–]*?)?)\s*(?:[:·|—–]|\s-\s|$)/i.exec(titulo)?.[1]?.trim() || "No zone";

const VEREDICTOS = [["pasa", "Pass", "ok"], ["en_parte", "Partial", "med"], ["no_pasa", "Fail", "mal"]] as const;
type Prueba = { id: string; pregunta: string; votos: { quien: string; veredicto: string; respuesta: string }[] };
const votos = (p: Prueba, v: string): number => p.votos.filter((x) => x.veredicto === v).length;

/** QA answers by test, worst first; the last verdict each player gave counts. */
function pruebas(jugadores: readonly Jugador[]): Prueba[] {
  const todas = new Map<string, Prueba>();
  for (const j of jugadores) {
    const ultimas = new Map<string, Respuesta>();
    for (const r of j.informe.respuestas) if (r.veredicto) ultimas.set(r.prueba ?? "", r);
    for (const [id, r] of ultimas) {
      const p = todas.get(id) ?? { id, pregunta: r.pregunta, votos: [] };
      p.votos.push({ quien: j.nombre, veredicto: r.veredicto ?? "", respuesta: r.respuesta });
      todas.set(id, p);
    }
  }
  return [...todas.values()].sort((a, b) => votos(b, "no_pasa") - votos(a, "no_pasa") || votos(b, "en_parte") - votos(a, "en_parte"));
}

type Mision = { id: string; titulo: string; pasos: number; hechos: number; hechas: number; empezadas: number; de: (Aventura | undefined)[] };
/** Every mission somebody started, with each player's copy of it (undefined = that player has not started it). */
function misiones(jugadores: readonly Jugador[]): Mision[] {
  const ids = new Map<string, string>();
  for (const j of jugadores) for (const a of j.informe.aventuras) if (!ids.has(a.id)) ids.set(a.id, a.titulo);
  return [...ids].map(([id, titulo]) => {
    const de = jugadores.map((j) => j.informe.aventuras.find((a) => a.id === id));
    const suyas = de.filter((a): a is Aventura => !!a);
    return { id, titulo, de, pasos: Math.max(...suyas.map((a) => a.pasos)), hechos: suma(suyas.map((a) => a.pasos_hechos)), hechas: suyas.filter(hecha).length, empezadas: suyas.length };
  }).sort((a, b) => a.titulo.localeCompare(b.titulo, undefined, { numeric: true }));
}
/** Missions the world offers that nobody here has started. */
function intactas(jugadores: readonly Jugador[], ms: readonly Mision[]): string[] {
  const vistas = new Set(ms.map((m) => m.titulo));
  return [...new Set(jugadores.flatMap((j) => j.informe.pendientes.filter((p) => SIN_EMPEZAR.has(p.paso) && !vistas.has(p.aventura)).map((p) => p.aventura)))];
}

// ---- pieces ----
type Parte = readonly [clase: string, cantidad: number, nombre: string];
const vacio = (t: string): string => `<p class="vacio">${esc(t)}</p>`;
const seccion = (t: string, sub: string, cuerpo: string): string => `<section><h2>${esc(t)}</h2>${sub ? `<p class="sub">${esc(sub)}</p>` : ""}${cuerpo}</section>\n`;
const leyenda = (l: readonly (readonly [string, string])[]): string => `<ul class="ley">${l.map(([c, t]) => `<li><i class="${c}"></i>${esc(t)}</li>`).join("")}</ul>`;

/** A ring with its percentage in the middle. */
function anillo(v: number, clase = ""): string {
  const vuelta = 263.9;
  const arco = v > 0 ? `<circle cx="50" cy="50" r="42" class="${v === 100 ? "lleno" : "arco"}" stroke-dasharray="${(vuelta * v) / 100} ${vuelta}" transform="rotate(-90 50 50)"/>` : "";
  return `<svg class="anillo ${clase}" viewBox="0 0 100 100" role="img" aria-label="${v}% complete"><circle cx="50" cy="50" r="42" class="pista"/>${arco}<text x="50" y="52" text-anchor="middle" dominant-baseline="middle">${v}%</text></svg>`;
}
/** One stacked bar over `total`; what is left stays as the empty track. */
function pila(partes: readonly Parte[], total: number): string {
  const nombre = partes.map(([, n, t]) => `${t}: ${n} of ${total}`).join(", ");
  return `<div class="pila" role="img" aria-label="${esc(nombre)}">${partes.filter(([, n]) => n > 0).map(([c, n]) => `<i class="${c}" style="width:${pct(n, total)}%"></i>`).join("")}</div>`;
}
const fila = (nombre: string, dato: string, barra: string, nota = ""): string => `<div class="fila"><span>${esc(nombre)}</span><b class="dato">${esc(dato)}</b>${barra}${nota ? `<small>${esc(nota)}</small>` : ""}</div>`;
const cifra = (n: string, t: string, nota: string, clase = ""): string => `<div class="kpi ${clase}"><span class="et">${esc(t)}</span><b>${esc(n)}</b><small>${esc(nota)}</small></div>`;
const chip = (v: string): string => { const x = VEREDICTOS.find((y) => y[0] === v); return `<span class="chip ${x?.[2] ?? ""}">${esc(x?.[1] ?? v)}</span>`; };

// ---- what to improve ----
type Mejora = { peso: number; clase: "mal" | "med" | "info"; marca: string; titulo: string; texto: string };
/** Read from the data alone: failed tests first, then the step where people stop, then what nobody opened. */
function mejoras(jugadores: readonly Jugador[], ps: readonly Prueba[], ms: readonly Mision[], sinTocar: readonly string[]): Mejora[] {
  const l: Mejora[] = [];
  for (const p of ps) {
    const mal = votos(p, "no_pasa"), med = votos(p, "en_parte");
    if (!mal && !med) continue;
    const quien = p.votos.filter((v) => v.veredicto !== "pasa").map((v) => v.quien).join(", ");
    const cuenta = [mal ? `${mal} fail` : "", med ? `${med} partial` : ""].filter(Boolean).join(", ");
    l.push({ peso: mal ? 1000 + mal * 10 + med : 500 + med, clase: mal ? "mal" : "med", marca: mal ? "Fail" : "Partial", titulo: p.pregunta || p.id, texto: `Test ${p.id}: ${cuenta} of ${plural(p.votos.length, "answer")} (${quien})` });
  }
  for (const m of ms) {
    const parados = m.de.filter((a) => a && !hecha(a)).length;
    if (!parados) continue;
    const pasos = new Map<string, number>();
    jugadores.forEach((j, n) => {
      const suya = m.de[n];
      if (!suya || hecha(suya)) return;
      const paso = j.informe.pendientes.find((p) => p.aventura === suya.titulo)?.paso;
      if (paso) pasos.set(paso, (pasos.get(paso) ?? 0) + 1);
    });
    const peor = [...pasos].sort((a, b) => b[1] - a[1])[0]?.[0];
    const donde = peor ? `Most common stopping point: “${peor}”` : "";
    l.push({ peso: 50 + (parados / m.empezadas) * 40, clase: "med", marca: "Unfinished", titulo: m.titulo, texto: `${parados} of ${plural(m.empezadas, "player")} who started did not finish. ${donde}` });
  }
  if (sinTocar.length) l.push({ peso: 10, clase: "info", marca: "Not started", titulo: `${plural(sinTocar.length, "mission")} nobody started`, texto: sinTocar.slice(0, 6).join(" · ") + (sinTocar.length > 6 ? ` · and ${sinTocar.length - 6} more` : "") });
  return l.sort((a, b) => b.peso - a.peso);
}

function bloqueMejoras(l: readonly Mejora[], hayDatos: boolean): string {
  const TOPE = 5;
  const li = (m: Mejora): string => `<li><span class="chip ${m.clase}">${esc(m.marca)}</span><div><b>${esc(m.titulo)}</b><p>${esc(m.texto)}</p></div></li>`;
  const resto = l.length > TOPE ? `<details><summary>${l.length - TOPE} more</summary><ol>${l.slice(TOPE).map(li).join("")}</ol></details>` : "";
  const cuerpo = l.length ? `<p class="sub">Most urgent first.</p><ol>${l.slice(0, TOPE).map(li).join("")}</ol>${resto}` : vacio(hayDatos ? "No failed tests and no unfinished missions." : "Nobody has played yet.");
  return `<section class="mejora"><h2>What to improve</h2>${cuerpo}</section>\n`;
}

// ---- charts ----
function porZona(ms: readonly Mision[], n: number): string {
  const zonas = new Map<string, Mision[]>();
  for (const m of ms) zonas.set(zona(m.titulo), [...(zonas.get(zona(m.titulo)) ?? []), m]);
  return [...zonas].map(([z, l]) => {
    const h = suma(l.map((m) => m.hechos)), t = suma(l.map((m) => m.pasos * n)), p = pct(h, t);
    return fila(z, `${p}%`, pila([[p === 100 ? "ok" : "cur", h, "steps done"]], t), `${h} of ${t} steps · ${plural(l.length, "mission")}`);
  }).join("") || vacio("No missions started yet.");
}
function porMision(ms: readonly Mision[], n: number): string {
  if (!ms.length) return vacio("No missions started yet.");
  return leyenda([["ok", "Finished"], ["cur", "In progress"], ["nada", "Not started"]])
    + ms.map((m) => fila(m.titulo, `${m.hechas}/${n}`, pila([["ok", m.hechas, "finished"], ["cur", m.empezadas - m.hechas, "in progress"]], n))).join("");
}
function matriz(ms: readonly Mision[], jugadores: readonly Jugador[]): string {
  if (!ms.length || jugadores.length < 2) return "";
  const celda = (a: Aventura | undefined): string => {
    if (!a) return `<td><span class="cel">–</span></td>`;
    const p = hecha(a) ? 100 : pct(a.pasos_hechos, a.pasos);
    return `<td><span class="cel ${p === 100 ? "ok" : p >= 50 ? "alto" : "bajo"}">${p}%</span></td>`;
  };
  const cabeza = jugadores.map((j) => `<th scope="col">${esc(j.nombre)}</th>`).join("");
  const filas = ms.map((m) => `<tr><th scope="row">${esc(m.titulo)}</th>${m.de.map(celda).join("")}</tr>`).join("");
  return seccion("Mission by player", "Share of steps each player has done. A dash means not started.",
    `<div class="rueda" tabindex="0" role="region" aria-label="Mission by player"><table><thead><tr><th scope="col">Mission</th>${cabeza}</tr></thead><tbody>${filas}</tbody></table></div>`);
}
function bloquePruebas(ps: readonly Prueba[]): string {
  if (!ps.length) return seccion("QA tests", "", vacio("No QA tests answered yet."));
  const total = suma(ps.map((p) => p.votos.length)), cuenta = (v: string): number => suma(ps.map((p) => votos(p, v)));
  const una = (p: Prueba): string => `<div class="prueba"><div><b>${esc(p.pregunta || p.id)}</b><small>${esc(p.id)}</small></div><ul>${p.votos.map((v) => `<li>${chip(v.veredicto)}<span><b>${esc(v.quien)}</b> ${esc(v.respuesta)}</span></li>`).join("")}</ul></div>`;
  const malas = ps.filter((p) => p.votos.some((v) => v.veredicto !== "pasa")), buenas = ps.filter((p) => !malas.includes(p));
  return seccion("QA tests", `${plural(ps.length, "test")}, ${plural(total, "answer")}`,
    pila(VEREDICTOS.map(([v, t, c]): Parte => [c, cuenta(v), t]), total)
    + leyenda(VEREDICTOS.map(([v, t, c]) => [c, `${t} ${cuenta(v)}`] as const))
    + malas.map(una).join("")
    + (buenas.length ? `<details><summary>${plural(buenas.length, "test")} passed</summary>${buenas.map(una).join("")}</details>` : ""));
}

/** Everything one player did: missions, answers and what is left. */
function detalle(i: Informe): string {
  const libres = i.respuestas.filter((r) => !r.veredicto);
  const notas = (a: Aventura): string => [a.puntos === undefined ? "" : `${a.puntos}/${a.base} points`, ...Object.entries(a.contadores ?? {}).map(([k, v]) => `${k}: ${v}`), ...(a.filas ?? []).map((f) => `${f.etiqueta}: ${f.texto || f.valor}`)].filter(Boolean).join(" · ");
  const quedan = new Map<string, string[]>();
  for (const p of i.pendientes) quedan.set(p.aventura, [...(quedan.get(p.aventura) ?? []), SIN_EMPEZAR.has(p.paso) ? "Not started" : p.paso]);
  const hechas = i.aventuras.map((a) => fila(a.titulo, `${a.pasos_hechos}/${a.pasos}`, pila([[hecha(a) ? "ok" : "cur", a.pasos_hechos, "steps done"]], a.pasos), notas(a))).join("");
  return `<h3>Missions</h3>${hechas || vacio("No missions started yet.")}`
    + (libres.length ? `<h3>Answers</h3>${libres.map((r) => `<div class="resp"><small>${esc(r.persona)} · ${esc(r.utc.slice(11, 16))} UTC</small><p>${esc(r.pregunta)}</p><b>${esc(r.respuesta)}</b></div>`).join("")}` : "")
    + (quedan.size ? `<h3>Still to do</h3><ul class="quedan">${[...quedan].map(([t, l]) => `<li><b>${esc(t)}</b><small>${esc(l.join(" · "))}</small></li>`).join("")}</ul>` : "");
}
function porJugador(jugadores: readonly Jugador[], ms: readonly Mision[]): string {
  const total = suma(ms.map((m) => m.pasos));
  return jugadores.map((j) => {
    const i = j.informe, h = suma(i.aventuras.map((a) => a.pasos_hechos)), qa = pruebas([j]);
    const chips = VEREDICTOS.map(([v, t, c]): Parte => [c, suma(qa.map((p) => votos(p, v))), t]).filter((x) => x[1] > 0).map(([c, n, t]) => `<span class="chip ${c}">${n} ${t}</span>`).join("");
    return `<details class="jug"><summary>${anillo(pct(h, total), "chico")}<span class="quien"><b>${esc(j.nombre)}</b><small>${i.aventuras.filter(hecha).length} of ${plural(ms.length, "mission")} · ${h} of ${total} steps · ${plural(i.respuestas.length, "answer")}</small><span class="chips">${chips}</span></span></summary>${detalle(i)}</details>`;
  }).join("");
}

export const papelInforme = `:root{--n-sup:Canvas;--n-texto:CanvasText;--n-accion:var(--n-texto);--n-accion-tinta:var(--n-sup);--n-linea:color-mix(in srgb,CanvasText 22%,Canvas);--n-elev:color-mix(in srgb,CanvasText 7%,Canvas);--n-texto2:color-mix(in srgb,CanvasText 72%,Canvas)}
*{box-sizing:border-box}body{margin:0;background:var(--n-sup);color:var(--n-texto);font:calc(16px * var(--escala-texto, 1))/1.5 system-ui,sans-serif;overflow-wrap:anywhere}
main{max-width:64rem;margin:0 auto;padding:clamp(1rem,4vw,2.5rem)}h1{font:500 calc(32px * var(--escala-texto, 1))/1.1 Georgia,serif;margin:0 0 .5rem}
button{font:inherit;min-height:44px;background:var(--n-accion);color:var(--n-accion-tinta);border:0;border-radius:4px;padding:.5rem 1rem;cursor:pointer}button:hover{text-decoration:underline}:focus-visible{outline:2px solid var(--n-accion);outline-offset:2px}`;
const CSS = `${papelInforme}
p{margin:0}small,header p,.et,.ley,th{font-size:calc(14px * var(--escala-texto, 1));color:var(--n-texto2)}h2{font-size:calc(22px * var(--escala-texto, 1));line-height:1.25;margin:0}h3{font-size:inherit;margin:1.5rem 0 .5rem}
header{display:flex;flex-wrap:wrap;gap:1rem 2rem;align-items:end;justify-content:space-between;margin-bottom:1.5rem}
section,.kpis>*{border:1px solid var(--n-linea);border-radius:6px;padding:1rem}section{margin-bottom:1rem}.sub{margin:.25rem 0 1rem}.vacio{margin-top:.5rem}
.ej{background:var(--n-elev);font-weight:600;text-align:center;padding:.5rem 1rem}
.kpis{display:grid;grid-template-columns:auto repeat(4,minmax(0,1fr));gap:1rem;margin-bottom:1rem}
.heroe{display:flex;align-items:center;gap:1rem}.heroe small{max-width:9rem}.kpi{display:flex;flex-direction:column}.kpi b{font:500 calc(32px * var(--escala-texto, 1))/1.15 ui-monospace,monospace;letter-spacing:-.04em;margin:.25rem 0 auto}
.anillo{width:8em;max-width:50%;flex:none}.anillo circle{fill:none;stroke-width:10}.pista{stroke:var(--n-linea)}.arco,.lleno{stroke:currentColor}.anillo text{fill:currentColor;font:500 min(27px,calc(22px * var(--escala-texto, 1))) ui-monospace,monospace}.anillo.chico{width:4em}
.mejora ol,.ley,.prueba ul,.quedan{list-style:none;margin:0;padding:0}.mejora ol>li,.prueba li{display:grid;grid-template-columns:6.5em minmax(0,1fr);gap:1rem;padding:.875rem 0}
.chip{justify-self:start;align-self:start;border:1px solid currentColor;border-radius:4px;padding:.05rem .5rem;font-size:calc(13px * var(--escala-texto, 1));font-weight:600}.chip.mal{border-style:double;border-width:3px}.chip.med{border-style:dashed}
.dos,.prueba{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1rem}
.fila{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:.375rem 1rem;align-items:baseline;margin-top:1rem}.fila .pila,.fila small{grid-column:1/-1}.dato,.cel{font-family:ui-monospace,monospace}
.pila{display:flex;height:12px;border-radius:6px;overflow:hidden;background:var(--n-linea)}i.ok{background:var(--n-accion)}i.cur{background:var(--n-texto2)}i.med{background:color-mix(in srgb,CanvasText 45%,Canvas)}i.mal{background:var(--n-elev);border:3px double currentColor}i.nada{background:var(--n-linea)}
.ley{display:flex;flex-wrap:wrap;gap:.25rem 1rem}.pila+.ley{margin-top:.75rem}.ley li{display:flex;align-items:center;gap:.5rem}.ley i{width:.75rem;height:.75rem;flex:none}
.rueda{overflow-x:auto}table{border-spacing:4px;min-width:100%}th{text-align:left;font-weight:400;min-width:5.5rem;padding:.25rem .5rem .25rem 0;vertical-align:bottom}tbody th{min-width:8rem;max-width:18rem;position:sticky;left:0;background:var(--n-sup);vertical-align:middle}td{padding:0}
.cel{display:block;text-align:center;border-radius:4px;padding:.5rem;background:var(--n-elev)}.cel.ok{background:var(--n-accion);color:var(--n-accion-tinta)}.cel.alto{background:var(--n-linea)}.cel.bajo{border:1px solid var(--n-linea)}
.prueba,.resp,.quedan li,.mejora ol>li,details{border-top:1px solid var(--n-linea)}.prueba,.resp,.quedan li{padding:.75rem 0}.prueba small,.quedan small,.quien>b,.quien>small{display:block}.prueba li{grid-template-columns:4.5em minmax(0,1fr);padding:.2rem 0}
summary{cursor:pointer;padding:.875rem 0;font-weight:600}.jug summary{display:flex;align-items:center;gap:1rem;font-weight:400;list-style:none}.jug summary::-webkit-details-marker{display:none}.jug summary::after{content:"+";margin-left:auto;font-size:calc(24px * var(--escala-texto, 1))}.jug[open] summary::after{content:"–"}.jug[open]{padding-bottom:1rem}.quien{min-width:0}.chips{display:flex;flex-wrap:wrap;gap:.375rem;margin-top:.375rem}
@media(max-width:56rem){.kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.heroe{grid-column:1/-1}.heroe small{max-width:none}}
@media(max-width:44rem){.dos,.prueba{grid-template-columns:minmax(0,1fr)}.dos{gap:0}.mejora ol>li{grid-template-columns:minmax(0,1fr);gap:.375rem}.kpis{gap:.75rem}}
@media print{*{print-color-adjust:exact;-webkit-print-color-adjust:exact}button{display:none}section{break-inside:avoid}}`;

/** The shell both reports share. The button needs the script, so it only shows where scripts run (the saved file, not the panel). */
function pagina(titulo: string, rotulo: string, nota: string, cuerpo: string, json: unknown, archivo: string, escala = 1, idioma = "en", bajar = "Download data"): string {
  const datos = JSON.stringify(json, null, 2).replace(/</g, "\\u003c"); // cannot close its own <script>
  return `<!doctype html>
<html lang="${esc(idioma)}"${escala > 0 && escala !== 1 ? ` style="--escala-texto:${Number(escala)}"` : ""}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<title>${esc(titulo)}</title><style>
${CSS}
</style></head><body>${rotulo ? `<p class="ej">${esc(rotulo)}</p>` : ""}<main>
<header><div><h1>${esc(titulo)}</h1><p>${esc(nota)}</p></div><button type="button" id="bajar" hidden>${esc(bajar)}</button></header>
${cuerpo}</main><script type="application/json" id="datos">${datos}</script>
<script>(function(){var b=document.getElementById("bajar");b.hidden=false;b.onclick=function(){var u=URL.createObjectURL(new Blob([document.getElementById("datos").textContent],{type:"application/json"})),a=document.createElement("a");a.href=u;a.download="${archivo.replace(/[^\w-]/g, "")}.json";document.body.append(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(u)},10000)}})()</script>
</body></html>
`;
}
const sello = (fecha: string): string => fecha.slice(0, 19).replace(/:/g, "");
const cuando = (fecha: string): string => `${fecha.slice(0, 10)} ${fecha.slice(11, 16)} UTC`;

/** Figures, what to improve, charts and detail of the group. */
function cuerpo(jugadores: readonly Jugador[]): string {
  const n = jugadores.length, ms = misiones(jugadores), ps = pruebas(jugadores), sinTocar = intactas(jugadores, ms);
  const h = suma(ms.map((m) => m.hechos)), t = suma(ms.map((m) => m.pasos * n));
  const total = suma(ps.map((x) => x.votos.length)), bien = suma(ps.map((x) => votos(x, "pasa"))), mal = suma(ps.map((x) => votos(x, "no_pasa")));
  const ofrecidas = ms.length + sinTocar.length, activos = jugadores.filter((j) => j.informe.aventuras.length > 0).length;
  const cifras = `<div class="kpis"><div class="heroe">${anillo(pct(h, t))}<div><span class="et">Steps done</span><p>${h} of ${t}</p><small>in the missions the group started</small></div></div>`
    + cifra(String(n), "Players", `${activos} started a mission`)
    + cifra(String(suma(ms.map((m) => m.hechas))), "Missions finished", `of ${ofrecidas * n} possible`)
    + cifra(total ? `${pct(bien, total)}%` : "–", "QA pass rate", total ? `${bien} of ${plural(total, "answer")}` : "no tests answered", !total ? "" : mal ? "mal" : bien < total ? "med" : "ok")
    + cifra(String(suma(jugadores.map((j) => j.informe.respuestas.length))), "Answers given", "in conversations") + "</div>\n";
  return cifras + bloqueMejoras(mejoras(jugadores, ps, ms, sinTocar), ms.length + total > 0)
    + `<div class="dos">${seccion("Progress by zone", "Steps done by the whole group.", porZona(ms, n))}${seccion("Progress by mission", "Players who finished each mission.", porMision(ms, n))}</div>`
    + matriz(ms, jugadores)
    + bloquePruebas(ps)
    + seccion("Players", "Open a player to see their missions, answers and what is left.", n ? porJugador(jugadores, ms) : vacio("Nobody has played yet."));
}

// ---- the player's report: plain lines, shared by the file and the panel inside the page ----
export const tituloJugador = (): string => tx("Your results", "Tus resultados");
const hora = (utc: string): string => `${utc.slice(11, 19)} UTC`;
const estadoDe = (e: string): string => e === "hecha" ? tx("Completed (this does not mean passed)", "Completada (no significa superada)") : e === "abandonada" ? tx("Abandoned", "Abandonada") : tx("In progress", "En curso");
const contador = (k: string): string => ({
  marcas: tx("Marks", "Marcas"), marcas_erroneas: tx("Wrong marks", "Marcas erróneas"), desmarcados: tx("Unmarked", "Desmarcados"), fotos_erroneas: tx("Missed photos", "Fotos falladas"),
  preguntas: tx("Questions answered", "Preguntas respondidas"), aciertos_primera: tx("Right at first try", "Aciertos a la primera"), respuestas_erroneas: tx("Wrong answers", "Respuestas erróneas"),
})[k] ?? k;
const veredicto = (v: string): string => ({ pasa: tx("Passed", "Superada"), en_parte: tx("Partial", "Parcial"), no_pasa: tx("Failed", "Fallida"), no_realizada: tx("Not done", "No realizada") })[v] ?? v;

export function secciones(i: Informe): { titulo: string; lineas: string[] }[] {
  const o: { titulo: string; lineas: string[] }[] = [];
  const poner = (titulo: string, lineas: string[], vacia: string) => o.push({ titulo, lineas: lineas.length ? lineas : [vacia] });
  for (const a of i.aventuras) {
    const l = [estadoDe(a.estado), tx(`Steps: ${a.pasos_hechos} of ${a.pasos}`, `Pasos: ${a.pasos_hechos} de ${a.pasos}`)];
    if (a.intento) l.push(tx(`Attempt ${a.intento} seen in this visit`, `Intento ${a.intento} visto en esta visita`));
    if (a.visto_desde) l.push(tx(`Seen from ${hora(a.visto_desde)}`, `Visto desde las ${hora(a.visto_desde)}`));
    if (a.duracion_observada_s !== undefined) l.push(tx(`Time seen by this page: ${a.duracion_observada_s} s`, `Tiempo visto por esta página: ${a.duracion_observada_s} s`));
    for (const s of a.pasos_detalle ?? []) l.push(`${s.hecho ? tx("Done", "Hecho") : tx("Pending", "Pendiente")}: ${s.texto}${s.hecho_utc ? ` · ${hora(s.hecho_utc)}` : ""}`);
    for (const [k, v] of Object.entries(a.contadores ?? {})) l.push(`${contador(k)}: ${v}`);
    if (a.puntos !== undefined) l.push(tx(`Points: ${a.puntos} of ${a.base}`, `Puntos: ${a.puntos} de ${a.base}`));
    for (const f of a.filas ?? []) l.push(`${f.etiqueta}: ${f.texto || f.valor}`);
    if (a.pasos_practicados?.length) l.push(tx(`Practised steps ${a.pasos_practicados.join(", ")} (practice, not help; never counts against you)`, `Pasos practicados ${a.pasos_practicados.join(", ")} (práctica, no ayuda; nunca penaliza)`));
    o.push({ titulo: a.titulo, lineas: l });
  }
  if (!i.aventuras.length) poner(tx("Adventures", "Aventuras"), [], tx("No adventures started.", "Ninguna aventura empezada."));
  const sinLista = (i.pruebas_sin_lista ?? []).map((a) => tx(`Data missing: the list of tests of «${a}» is too long to send, so none of them is called «not done».`, `Faltan datos: la lista de pruebas de «${a}» es demasiado larga para enviarla; ninguna se da por «no realizada».`));
  poner(tx("Test verdicts (given by the tester)", "Veredictos de las pruebas (los da quien prueba)"), [...(i.pruebas ?? []).map((p) => `${p.id}: ${veredicto(p.veredicto)}`), ...sinLista],
    tx("No verdicts recorded. Tests without one are not failed.", "Sin veredictos registrados. Las pruebas sin veredicto no están fallidas."));
  if (i.discoveries?.length) poner(tx("Discoveries in this visit (no penalty)", "Descubrimientos de esta visita (sin penalización)"), i.discoveries.map(d => {
    const mode = d.mode === "guided" ? tx("Guided", "Guiado") : d.mode === "assisted" ? tx("Assisted", "Asistido") : tx("Spontaneous", "Espontáneo");
    const step = tx(`Attempt ${d.attempt} · Step ${d.step + 1}`, `Intento ${d.attempt} · Paso ${d.step + 1}`);
    return `${hora(d.utc)} · ${d.title} · ${step}: ${mode}`;
  }), "");
  poner(tx("Help you asked for", "Ayuda que pidió"), (i.ayuda ?? []).map((x) => {
    const prefix = `${hora(x.utc)} · ${x.aventura}: `;
    if (!x.hint) return prefix + tx("show me the way", "enséñeme el camino");
    const n = x.hint.step + 1;
    return prefix + (x.hint.level === 1 ? tx(`Step ${n} · Assisted (hint)`, `Paso ${n} · Asistido (pista)`)
      : tx(`Step ${n} · Guided (instructions)`, `Paso ${n} · Guiado (instrucciones)`));
  }), tx("None recorded by this page.", "Esta página no registró ninguna."));
  poner(tx("Answers", "Respuestas"), i.respuestas.map((r) => `${hora(r.utc)} · ${r.persona}: ${r.pregunta} → ${r.respuesta}`), tx("No answers recorded.", "Sin respuestas registradas."));
  poner(tx("Still to do", "Pendiente"), i.pendientes.map((p) => `${p.aventura}: ${SIN_EMPEZAR.has(p.paso) ? tx("not started", "sin empezar") : p.paso}`), tx("Nothing pending.", "Nada pendiente."));
  return o;
}

/** One player's report. */
export function html(i: Informe, rotulo = ""): string {
  const cuerpoJugador = secciones(i).map((s) => seccion(s.titulo, "", `<ul>${s.lineas.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>`)).join("");
  return pagina(tituloJugador(), rotulo, `${cuando(i.generado)} · ${tx("Unverified: built in your browser and editable. Times are what this page saw.", "Sin verificar: hecho en su navegador y editable. Los tiempos son los que vio esta página.")}`,
    cuerpoJugador, i, `report-${sello(i.generado)}`, 1, idiomaActivo(), tx("Download data", "Descargar datos"));
}
/** The whole group, for whoever runs the session. */
/** `escala`: the reader's «text size», for a frame that does not inherit it. */
export function htmlDirector(d: InformeDirector, rotulo = "", escala = 1): string {
  return pagina("Group results", rotulo, `${d.mundo ? `${d.mundo} · ` : ""}${cuando(d.fecha)} · Unverified data`, cuerpo(d.jugadores), d, `group-report-${sello(d.fecha)}`, escala);
}
