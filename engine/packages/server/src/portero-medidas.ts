// H5: the gatekeeper's counters (portero-medidas). Pure bookkeeping: no sockets, no ports, no timers that keep the process alive.
//   medidas(archivo, ahora?) -> { registrar(evento, id), resumen(), cerrar() }
//   · registrar: the gatekeeper's events (wake / sleep / full / recycle / failure) for a world's technical id.
//   · resumen:   a plain JSON object for the parent to serve (a separate loopback port is the parent's business).
//   · cerrar:    closes the open sessions, writes once synchronously, stops. Safe to call twice.
//   vista() -> the one HTML page that reads /resumen from its own origin (no third parties, no refresh loop).
// What is kept: counts, UTC time of the last full, hours on, the peak of worlds awake at once. Per world, by technical id.
// What is NEVER kept: visits, people, IPs, passes, routes, file paths. The file is a whitelist rebuilt on every write.
// Hours on count only time the gatekeeper SAW a world awake: an open session is never written down, so a restart (or a crash)
// does not turn the time it was down into activity; a clean close first adds the sessions it closes. One writer per file.
// The counters cannot be made again: every write is forced to disk (fsync of the file, then of its folder).
// Disk trouble never blocks the door: writes are in the background and every failure is swallowed into `almacenamiento`.
import { readFileSync, renameSync, writeFile, unlink } from "node:fs";
import { dirname } from "node:path";
import { escribirDuraderoSync } from "../../agent/src/duradero-sync.ts";
import { syncDir } from "./duradero.ts";

export type EventoMedida = "despertar" | "dormir" | "lleno" | "reciclar" | "fallo";

type Cuenta = { despertares: number; dormires: number; encendidoMs: number; llenos: number; ultimoLleno: string | null; reciclajes: number; fallos: number };
type Totales = Cuenta & { pico: number };
type Estado = { desde: number; totales: Totales; mundos: Map<string, Cuenta> };

export type FilaMedida = {
  id: string; activo: boolean; despertares: number; dormires: number; encendidoMs: number; horasEncendido: number;
  llenos: number; ultimoLleno: string | null; reciclajes: number; fallos: number;
};
export type ResumenMedidas = {
  version: 1;
  desde: string;
  ahora: string;
  activos: { n: number; mundos: string[] };
  totales: Omit<FilaMedida, "id" | "activo"> & { pico: number };
  mundos: FilaMedida[];
  almacenamiento: { ok: boolean; errores: number };
};

const VERSION = 1;
const MAX_MUNDOS = 200;      // distinct named worlds kept; the rest fall into OTROS
const MAX_ACTIVOS = 1000;    // open sessions tracked at once
const OTROS = "otros";
const ID_OK = /^[a-z0-9][a-z0-9_-]{0,63}$/i; // technical ids only: no dots (no IPs, hosts or paths), no spaces, no slashes
const ISO_UTC = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/;
const TOPE = 2 ** 50;
const RETARDO_MS = 200;
const EVENTOS = new Set<string>(["despertar", "dormir", "lleno", "reciclar", "fallo"]);

const cuentaNueva = (): Cuenta => ({ despertares: 0, dormires: 0, encendidoMs: 0, llenos: 0, ultimoLleno: null, reciclajes: 0, fallos: 0 });
const entero = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.min(Math.floor(v), TOPE) : 0);
const fecha = (v: unknown): string | null => (typeof v === "string" && ISO_UTC.test(v) && Number.isFinite(Date.parse(v)) ? v : null);
const horas = (ms: number) => Math.round((ms / 3_600_000) * 100) / 100;
const esObjeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function leerCuenta(v: unknown): Cuenta {
  const o = esObjeto(v) ? v : {};
  return {
    despertares: entero(o.despertares), dormires: entero(o.dormires), encendidoMs: entero(o.encendidoMs), llenos: entero(o.llenos),
    ultimoLleno: fecha(o.ultimoLleno), reciclajes: entero(o.reciclajes), fallos: entero(o.fallos),
  };
}

function sumar(a: Cuenta, b: Cuenta): void {
  a.despertares += b.despertares; a.dormires += b.dormires; a.encendidoMs += b.encendidoMs; a.llenos += b.llenos;
  a.reciclajes += b.reciclajes; a.fallos += b.fallos;
  if (b.ultimoLleno !== null && (a.ultimoLleno === null || b.ultimoLleno > a.ultimoLleno)) a.ultimoLleno = b.ultimoLleno;
}

/** Whitelist parse: anything not listed here is dropped, bad numbers become 0, bad ids fold into OTROS. */
function leerEstado(texto: string, ahora: number): Estado | null {
  let j: unknown;
  try { j = JSON.parse(texto); } catch { return null; }
  if (!esObjeto(j)) return null;
  const t = esObjeto(j.totales) ? j.totales : {};
  const estado: Estado = {
    desde: Number.isFinite(Date.parse(String(j.desde))) ? Date.parse(String(j.desde)) : ahora,
    totales: { ...leerCuenta(t), pico: entero(t.pico) },
    mundos: new Map(),
  };
  if (esObjeto(j.mundos)) {
    for (const [id, c] of Object.entries(j.mundos)) {
      const clave = ID_OK.test(id) && (estado.mundos.size < MAX_MUNDOS || estado.mundos.has(id)) ? id : OTROS;
      const destino = estado.mundos.get(clave) ?? cuentaNueva();
      sumar(destino, leerCuenta(c));
      estado.mundos.set(clave, destino);
    }
  }
  return estado;
}

export function medidas(archivo: string, ahoraFn: () => number = Date.now): {
  registrar: (evento: EventoMedida, id: string) => void;
  resumen: () => ResumenMedidas;
  cerrar: () => void;
} {
  let ultima = 0;
  const reloj = (): number => {
    let t: number;
    try { t = ahoraFn(); } catch { t = ultima; }
    if (!Number.isFinite(t)) t = ultima;
    ultima = t;
    return t;
  };
  const inicio = reloj();
  const tmp = `${archivo}.tmp`;
  let errores = 0;
  let discoOk = true;

  let estado: Estado = { desde: inicio, totales: { ...cuentaNueva(), pico: 0 }, mundos: new Map() };
  try {
    const leido = leerEstado(readFileSync(archivo, "utf8"), inicio);
    if (leido) estado = leido; else { errores++; discoOk = false; }
  } catch (e) {
    if ((e as NodeJS.ErrnoException)?.code !== "ENOENT") { errores++; discoOk = false; }
  }

  // Sessions in progress: raw id -> start. Memory only, on purpose (see header).
  const abiertas = new Map<string, number>();
  const claveDe = (id: unknown): string => {
    if (typeof id !== "string" || !ID_OK.test(id)) return OTROS;
    if (estado.mundos.has(id) || estado.mundos.size < MAX_MUNDOS) return id;
    return OTROS;
  };
  const cuentaDe = (clave: string): Cuenta => {
    let c = estado.mundos.get(clave);
    if (!c) { c = cuentaNueva(); estado.mundos.set(clave, c); }
    return c;
  };
  const cerrarSesion = (id: string, ahora: number): void => {
    const inicioSesion = abiertas.get(id);
    if (inicioSesion === undefined) return;
    abiertas.delete(id);
    const ms = Math.max(0, ahora - inicioSesion);
    estado.totales.encendidoMs = Math.min(TOPE, estado.totales.encendidoMs + ms);
    const c = cuentaDe(claveDe(id));
    c.encendidoMs = Math.min(TOPE, c.encendidoMs + ms);
  };

  const serializar = (ahora: number): string => {
    const mundos: Record<string, Cuenta> = {};
    for (const id of [...estado.mundos.keys()].sort()) mundos[id] = estado.mundos.get(id)!;
    const { pico, ...resto } = estado.totales;
    return JSON.stringify({
      version: VERSION,
      desde: new Date(estado.desde).toISOString(),
      guardado: new Date(ahora).toISOString(),
      totales: { ...resto, pico },
      mundos,
    });
  };

  let cerrado = false;
  let temporizador: ReturnType<typeof setTimeout> | undefined;
  let escribiendo = false;
  let sucio = false;

  const planear = (): void => {
    sucio = true;
    if (cerrado || escribiendo || temporizador) return;
    temporizador = setTimeout(volcar, RETARDO_MS);
    temporizador.unref?.();
  };
  function volcar(): void {
    temporizador = undefined;
    if (cerrado) return;
    sucio = false;
    escribiendo = true;
    let texto: string;
    try { texto = serializar(reloj()); } catch { errores++; discoOk = false; escribiendo = false; return; }
    const fin = (): void => { escribiendo = false; if (sucio) planear(); };
    try {
      writeFile(tmp, texto, { flush: true }, (err) => {
        if (err) { errores++; discoOk = false; unlink(tmp, () => {}); return fin(); }
        if (cerrado) { unlink(tmp, () => {}); return fin(); } // the final synchronous write wins; never rename an older one over it
        try { renameSync(tmp, archivo); } catch { errores++; discoOk = false; return fin(); }
        void syncDir(dirname(archivo)).then(() => { discoOk = true; }, () => { errores++; discoOk = false; }).then(fin);
      });
    } catch { errores++; discoOk = false; escribiendo = false; }
  }

  const registrar = (evento: EventoMedida, id: string): void => {
    try {
      if (!EVENTOS.has(evento as string)) return;
      const ahora = reloj();
      const clave = claveDe(id);
      const c = cuentaDe(clave);
      const t = estado.totales;
      const raw = typeof id === "string" ? id.slice(0, 80) : "";
      if (evento === "despertar") {
        c.despertares++; t.despertares++;
        if (!abiertas.has(raw) && abiertas.size < MAX_ACTIVOS) abiertas.set(raw, ahora);
        t.pico = Math.max(t.pico, abiertas.size);
      } else if (evento === "dormir") {
        c.dormires++; t.dormires++;
        cerrarSesion(raw, ahora);
      } else if (evento === "lleno") {
        const iso = new Date(ahora).toISOString();
        c.llenos++; t.llenos++; c.ultimoLleno = iso; t.ultimoLleno = iso;
      } else if (evento === "reciclar") {
        c.reciclajes++; t.reciclajes++;
      } else {
        c.fallos++; t.fallos++;
      }
      planear();
    } catch {
      // counters must never break the door
    }
  };

  const resumen = (): ResumenMedidas => {
    const ahora = reloj();
    let abiertoTotal = 0;
    const abiertoPorClave = new Map<string, number>();
    for (const [raw, desde] of abiertas) {
      const ms = Math.max(0, ahora - desde);
      abiertoTotal += ms;
      const k = claveDe(raw);
      abiertoPorClave.set(k, (abiertoPorClave.get(k) ?? 0) + ms);
    }
    const claves = new Set(estado.mundos.keys());
    for (const k of abiertoPorClave.keys()) claves.add(k);
    const mundos: FilaMedida[] = [...claves].sort().map((id) => {
      const c = estado.mundos.get(id) ?? cuentaNueva();
      const ms = c.encendidoMs + (abiertoPorClave.get(id) ?? 0);
      return {
        id, activo: abiertoPorClave.has(id), despertares: c.despertares, dormires: c.dormires, encendidoMs: ms, horasEncendido: horas(ms),
        llenos: c.llenos, ultimoLleno: c.ultimoLleno, reciclajes: c.reciclajes, fallos: c.fallos,
      };
    });
    const t = estado.totales;
    const msTotal = t.encendidoMs + abiertoTotal;
    return {
      version: VERSION,
      desde: new Date(estado.desde).toISOString(),
      ahora: new Date(ahora).toISOString(),
      activos: { n: abiertas.size, mundos: [...abiertoPorClave.keys()].sort() },
      totales: {
        despertares: t.despertares, dormires: t.dormires, encendidoMs: msTotal, horasEncendido: horas(msTotal),
        llenos: t.llenos, ultimoLleno: t.ultimoLleno, reciclajes: t.reciclajes, fallos: t.fallos, pico: t.pico,
      },
      mundos,
      almacenamiento: { ok: discoOk, errores },
    };
  };

  const cerrar = (): void => {
    if (cerrado) return;
    cerrado = true;
    if (temporizador) { clearTimeout(temporizador); temporizador = undefined; }
    try {
      const ahora = reloj();
      for (const raw of [...abiertas.keys()]) cerrarSesion(raw, ahora);
      escribirDuraderoSync(tmp, archivo, serializar(ahora));
      discoOk = true;
    } catch {
      errores++; discoOk = false;
    }
  };

  return { registrar, resumen, cerrar };
}

const PAGINA = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'">
<meta name="color-scheme" content="light dark">
<title>Gatekeeper measures · Medidas del portero</title>
<style>
:root{color-scheme:light dark;--fg:#1b1b1b;--bg:#fafafa;--mut:#555;--line:#c8c8c8;--acc:#0b5cad}
@media (prefers-color-scheme:dark){:root{--fg:#ececec;--bg:#161616;--mut:#b0b0b0;--line:#444;--acc:#7db8f5}}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}}
body{margin:0;font:16px/1.5 system-ui,sans-serif;color:var(--fg);background:var(--bg)}
main{max-width:64rem;margin:0 auto;padding:1rem}
h1{font-size:1.4rem;margin:.2rem 0}
h2{font-size:1.1rem;margin:1.2rem 0 .4rem}
p,.nota{color:var(--mut);margin:.3rem 0}
.barra{display:flex;flex-wrap:wrap;gap:.5rem;margin:.8rem 0}
button{font:inherit;padding:.45rem .9rem;min-height:2.75rem;color:var(--fg);background:transparent;border:2px solid var(--acc);border-radius:.4rem;cursor:pointer}
button:focus-visible{outline:3px solid var(--acc);outline-offset:2px}
dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(10rem,1fr));gap:.6rem;margin:0}
dl div{border:1px solid var(--line);border-radius:.4rem;padding:.5rem .7rem}
dt{color:var(--mut);font-size:.85rem}
dd{margin:0;font-size:1.3rem;font-weight:600}
.tabla{overflow-x:auto}
table{border-collapse:collapse;width:100%}
caption{text-align:left;color:var(--mut);padding:.3rem 0}
th,td{border-bottom:1px solid var(--line);padding:.35rem .5rem;text-align:right;white-space:nowrap}
th:first-child,td:first-child{text-align:left}
tfoot th,tfoot td{font-weight:700}
</style>
</head>
<body>
<main>
<h1 id="t" data-k="titulo">Gatekeeper measures</h1>
<p id="sub" data-k="sub">What the door has done since the counters began. Read once; press the button to read again.</p>
<div class="barra">
<button type="button" id="recargar" data-k="recargar">Refresh</button>
<button type="button" id="idioma" lang="es">Español</button>
</div>
<p id="estado" role="status" aria-live="polite">Loading… / Cargando…</p>
<noscript><p>This page needs JavaScript to show the numbers. Esta página necesita JavaScript para mostrar las cifras.</p></noscript>
<h2 data-k="resumen">Summary</h2>
<dl id="resumen"></dl>
<h2 data-k="porMundo">By world</h2>
<div class="tabla" tabindex="0" role="region" aria-labelledby="t">
<table>
<caption data-k="caption">One row per world (technical id), plus the totals.</caption>
<thead><tr>
<th scope="col" data-k="mundo">World</th>
<th scope="col" data-k="despertares">Wakes</th>
<th scope="col" data-k="horas">Hours on</th>
<th scope="col" data-k="llenos">Fulls</th>
<th scope="col" data-k="ultimoLleno">Last full (UTC)</th>
<th scope="col" data-k="reciclajes">Recycles</th>
<th scope="col" data-k="fallos">Failures</th>
<th scope="col" data-k="activo">Active</th>
</tr></thead>
<tbody id="filas"></tbody>
<tfoot id="pie"></tfoot>
</table>
</div>
<p class="nota" id="disco" role="status"></p>
</main>
<script>
(function () {
  "use strict";
  var D = {
    en: { titulo: "Gatekeeper measures", sub: "What the door has done since the counters began. Read once; press the button to read again.",
      recargar: "Refresh", resumen: "Summary", porMundo: "By world", caption: "One row per world (technical id), plus the totals.",
      mundo: "World", despertares: "Wakes", horas: "Hours on", llenos: "Fulls", ultimoLleno: "Last full (UTC)", reciclajes: "Recycles",
      fallos: "Failures", activo: "Active", activos: "Active now", pico: "Peak at once", desde: "Counting since (UTC)", total: "Total",
      si: "yes", no: "no", nunca: "never", cargando: "Loading…", listo: "Updated", error: "Could not read /resumen. Press Refresh to try again.",
      discoMal: "Warning: the counters could not be saved to disk (errors: ", discoBien: "Counters saved to disk.", otro: "Español", noHay: "No worlds yet.", lang: "en" },
    es: { titulo: "Medidas del portero", sub: "Lo que ha hecho la puerta desde que empezaron los contadores. Se lee una vez; pulsa el botón para leer de nuevo.",
      recargar: "Actualizar", resumen: "Resumen", porMundo: "Por mundo", caption: "Una fila por mundo (id técnico), más los totales.",
      mundo: "Mundo", despertares: "Despertares", horas: "Horas encendido", llenos: "Llenos", ultimoLleno: "Último lleno (UTC)", reciclajes: "Reciclajes",
      fallos: "Fallos", activo: "Activo", activos: "Activos ahora", pico: "Pico simultáneo", desde: "Contando desde (UTC)", total: "Total",
      si: "sí", no: "no", nunca: "nunca", cargando: "Cargando…", listo: "Actualizado", error: "No se pudo leer /resumen. Pulsa Actualizar para reintentar.",
      discoMal: "Aviso: los contadores no se pudieron guardar en disco (errores: ", discoBien: "Contadores guardados en disco.", otro: "English", noHay: "Aún no hay mundos.", lang: "es" }
  };
  var url = new URL(location.href);
  var pedido = url.searchParams.get("lang");
  var lang = pedido === "es" || pedido === "en" ? pedido : ((navigator.language || "en").slice(0, 2) === "es" ? "es" : "en");
  var datos = null, fallo = false, cargando = true;
  var $ = function (id) { return document.getElementById(id); };
  function num(v) { return typeof v === "number" && isFinite(v) ? v.toLocaleString(D[lang].lang, { maximumFractionDigits: 2 }) : "–"; }
  function utc(v) {
    var m = typeof v === "string" ? /^(\\d{4}-\\d\\d-\\d\\d)T(\\d\\d:\\d\\d)/.exec(v) : null;
    return m ? m[1] + " " + m[2] : "–";
  }
  function el(tag, texto, attrs) {
    var e = document.createElement(tag);
    e.textContent = texto;
    if (attrs) for (var k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  }
  function vaciar(n) { while (n.firstChild) n.removeChild(n.firstChild); }
  function celdas(tr, f, rowHeader) {
    var t = D[lang];
    tr.appendChild(el("th", f.id === null ? t.total : String(f.id), { scope: "row" }));
    tr.appendChild(el("td", num(f.despertares)));
    tr.appendChild(el("td", num(f.horasEncendido)));
    tr.appendChild(el("td", num(f.llenos)));
    var u = el("td", "");
    if (typeof f.ultimoLleno === "string" && utc(f.ultimoLleno) !== "–") {
      var tm = el("time", utc(f.ultimoLleno) + " UTC", { datetime: f.ultimoLleno });
      u.appendChild(tm);
    } else u.textContent = t.nunca;
    tr.appendChild(u);
    tr.appendChild(el("td", num(f.reciclajes)));
    tr.appendChild(el("td", num(f.fallos)));
    tr.appendChild(el("td", rowHeader ? "" : (f.activo ? t.si : t.no)));
  }
  function pintar() {
    var t = D[lang];
    document.documentElement.lang = t.lang;
    var ks = document.querySelectorAll("[data-k]");
    for (var i = 0; i < ks.length; i++) { var k = ks[i].getAttribute("data-k"); if (t[k] !== undefined) ks[i].textContent = t[k]; }
    $("idioma").textContent = t.otro;
    $("idioma").setAttribute("lang", lang === "es" ? "en" : "es");
    document.title = t.titulo;
    var est = $("estado");
    est.textContent = cargando ? t.cargando : (fallo ? t.error : t.listo);
    var res = $("resumen"), filas = $("filas"), pie = $("pie"), disco = $("disco");
    vaciar(res); vaciar(filas); vaciar(pie); disco.textContent = "";
    if (!datos) return;
    var tot = datos.totales || {};
    var pares = [[t.activos, num(datos.activos && datos.activos.n)], [t.pico, num(tot.pico)], [t.despertares, num(tot.despertares)],
      [t.horas, num(tot.horasEncendido)], [t.llenos, num(tot.llenos)], [t.ultimoLleno, tot.ultimoLleno ? utc(tot.ultimoLleno) : t.nunca],
      [t.reciclajes, num(tot.reciclajes)], [t.fallos, num(tot.fallos)], [t.desde, utc(datos.desde)]];
    for (var j = 0; j < pares.length; j++) {
      var d = document.createElement("div");
      d.appendChild(el("dt", pares[j][0]));
      d.appendChild(el("dd", pares[j][1]));
      res.appendChild(d);
    }
    var ms = Array.isArray(datos.mundos) ? datos.mundos : [];
    if (!ms.length) { var tr0 = document.createElement("tr"); var c0 = el("td", t.noHay, { colspan: "8" }); tr0.appendChild(c0); filas.appendChild(tr0); }
    for (var n = 0; n < ms.length; n++) { var tr = document.createElement("tr"); celdas(tr, ms[n], false); filas.appendChild(tr); }
    var trp = document.createElement("tr");
    celdas(trp, { id: null, despertares: tot.despertares, horasEncendido: tot.horasEncendido, llenos: tot.llenos, ultimoLleno: tot.ultimoLleno,
      reciclajes: tot.reciclajes, fallos: tot.fallos }, true);
    pie.appendChild(trp);
    var alm = datos.almacenamiento || {};
    disco.textContent = alm.ok === false ? t.discoMal + num(alm.errores) + ")" : t.discoBien;
  }
  function leer() {
    cargando = true; fallo = false; pintar();
    fetch("/resumen", { headers: { accept: "application/json" }, cache: "no-store", credentials: "omit" })
      .then(function (r) { if (!r.ok) throw new Error("http"); return r.json(); })
      .then(function (j) { datos = j; cargando = false; pintar(); })
      .catch(function () { cargando = false; fallo = true; pintar(); });
  }
  $("recargar").addEventListener("click", leer);
  $("idioma").addEventListener("click", function () { lang = lang === "es" ? "en" : "es"; pintar(); });
  pintar();
  leer();
})();
</script>
</body>
</html>
`;

/** The measures page. A constant: it holds no data; the numbers arrive from /resumen of the same origin, once per press of the button. */
export function vista(): string {
  return PAGINA;
}
