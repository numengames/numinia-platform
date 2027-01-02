// web — server part (N17). The server decides everything: who may put or take a screen (api.puede "dirigir": owners
// and the Game Director), whether its address is allowed (the world's allow-list, https), and what the site says about
// being framed (it asks the site once — X-Frame-Options and CSP frame-ancestors — so every page knows whether to draw
// the iframe or the card, instead of each guessing). The screens of entorno/web.json are put at every start; the ones
// put live persist (S4) and are dropped at start if their site left the list.
// N17 corte 2: the allow-list itself also grows/shrinks in hot, from inside the world (/web dominio <dominio>, /web
// dominio quitar <dominio>; removing asks `dirigir`, adding asks `mandar`: a borrowed staff never widens the list). It never touches entorno/web.json nor restarts the server:
// the domains added this way live in api.store (S4, server-only) and are merged with the file's at every check.
import { serverPart } from "../../packages/feature/src/index.ts";
import type { Msg } from "../../packages/feature/src/index.ts";
import { AJUSTES_ESTADO, compartirDe } from "../../packages/feature/src/index.ts";
import { web, motivoUrl, textoWeb, IDIOMA_WEB, reproductorDe, dominioDe, resumirMarco, normalizarDominio, PANTALLAS_MAX, DOMINIOS_MAX, dependiaDelPuerto, ALCANCE_INVITADO_M, INVITADO_RAFAGA, INVITADO_CADA_S, TITULO_MAX, TEXTO_MAX, ANCHO_M, ALTO_M } from "./feature.ts";
import type { WebMundo } from "./feature.ts";
import type { WorldPart } from "../../packages/feature/src/index.ts";
import { leerWebMundo } from "./feature.ts";
import { crearControl } from "./control.ts";
import { unaLinea } from "../../packages/feature/src/plano.ts";

/** What a site answers about framing: its two headers (null = not sent), or null when it could not be reached. */
export type Cabeceras = { xfo: string | null; csp: string | null } | null;
export type Probar = (url: string) => Promise<Cabeceras>;
/** How long the server waits for a site's answer, and how many redirects it follows (each one must be allowed too). */
export const PROBAR_MS = 4000;
export const REDIRECCIONES_MAX = 3;

/** How the server asks outside (packages/server/src/pedir-fuera.ts, handed in by the composition root: a feature opens no
 * connection of its own). It refuses every address that is not public, on each hop. */
export type PedirWeb = (url: string, o: { accept: string; ms: number; saltos: number; valida(url: string): string }) =>
  Promise<{ ok: true; cabecera(nombre: string): string | null } | { ok: false; por: "salto" | "red" }>;

/** The house prober: GET, headers only, each redirect's host must be on the list too. An error, a time-out or an address
 * that is not public = null («?»: the page tries the iframe and keeps «Abrir»; the three look the same from the world).
 * `obtenerDominios` is read fresh on every hop (N17 corte 2: the list can grow/shrink while the server runs). */
export const probarCon = (pedir: PedirWeb, obtenerDominios: () => readonly string[]): Probar => async (url) => {
  const r = await pedir(url, { accept: "text/html", ms: PROBAR_MS, saltos: REDIRECCIONES_MAX, valida: (u) => motivoUrl(u, obtenerDominios()) });
  if (r.ok) return { xfo: r.cabecera("x-frame-options"), csp: r.cabecera("content-security-policy") };
  return r.por === "salto" ? { xfo: "deny", csp: null } : null; // redirects off the list: treat as refused
};

/** Cut a text by UTF-8 bytes (never inside a character), invisible characters out. */
export function limpiar(t: string, max: number): string {
  const s = unaLinea(t);
  const enc = new TextEncoder();
  if (enc.encode(s).length <= max) return s;
  let out = "";
  for (const ch of s) { if (enc.encode(out + ch).length > max) break; out += ch; }
  return out;
}
const q = (v: unknown, paso: number, min: number, max: number, defecto: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Number((Math.round(Math.max(min, Math.min(max, n)) / paso) * paso).toFixed(2)) : defecto;
};
const giro = (g: unknown) => q(((((Number(g) || 0) + 180) % 360) + 360) % 360 - 180, 0.1, -180, 180, 0);

/** N17 corte 2: a domain added in hot (chat/intent) lives in `api.store` under this prefix + a signature of the
 * domain (api.sign: 24 hex chars), not the domain itself — a store key is at most STATE_KEY_BYTES (64) bytes, too
 * short for some domains (DOMINIO_TXT_MAX 260). The value is the domain, in the clear (store is server-only). */
/** How often (ticks, 20 Hz) a content on a monitor is checked against its monitor. */
export const MONITOR_CADA_TICKS = 20;
const PREFIJO_DOMINIO = "d:";
/** Who put a screen without «dirigir» (the identity the server gave them): server only, key = prefix + screen id. */
const PREFIJO_DUENO = "q:";
/** Where a content put on a monitor stands, from the object's own state (the page draws it exactly over the picture). */
const sitioDe = (o: Msg) => ({
  x: q(o.x, 0.01, -2000, 2000, 0), y: q(o.y, 0.01, -100, 500, 1.6), z: q(o.z, 0.01, -2000, 2000, 0), ry: giro(o.ry),
  ancho: q((Number(o.sx) || 1) * 16 / 9, 0.01, ANCHO_M.min, ANCHO_M.max, ANCHO_M.defecto), alto: q(o.sy ?? 1, 0.01, ALTO_M.min, ALTO_M.max, 1),
});
const claveDominio = (api: { sign(t: string): string }, d: string) => PREFIJO_DOMINIO + api.sign(d);

const enMundo: WorldPart = {
  files: ["web.json"],
  load: (w) => {
    // web.json: the sites this world's screens may show and the screens it ships; none = no web screens at all (N17)
    const crudo = w.read("web.json"), leido = crudo === undefined ? null : leerWebMundo(crudo), pedir = w.services.pedir as PedirWeb | undefined;
    for (const pr of leido?.problemas ?? []) w.log(`[mundo] web.json: ${pr.path}: ${pr.message} (esa parte no se usa)`);
    return leido || pedir || w.language !== undefined ? crearWeb({ ...leido?.valor, pedir, idioma: w.language }) : undefined;
  },
};
export function crearWeb(o: Partial<WebMundo> & { probar?: Probar; /** omitted = no site is asked (every answer is «?») */ pedir?: PedirWeb; reloj?: () => number; /** the WORLD's language (ficha.json `idioma`); omitted = Spanish */ idioma?: string } = {}) {
  const ahoraS = () => Math.floor((o.reloj ? o.reloj() : Date.now()) / 1000);
  const dominiosArchivo = o.dominios ?? [], deFichero = o.pantallas ?? [];
  const extra: string[] = []; // N17 corte 2: dominios añadidos en caliente desde el mundo (api.store, no el fichero)
  const dominios = (): readonly string[] => dominiosArchivo.length || extra.length ? [...dominiosArchivo, ...extra] : dominiosArchivo;
  const probar = o.probar ?? (o.pedir ? probarCon(o.pedir, dominios) : async () => null);
  return serverPart(web, (api) => {
    const idioma = o.idioma ?? IDIOMA_WEB;
    const tx = (clave: string, vars?: Record<string, string | number>) => textoWeb(idioma, clave, vars);
    const puede = (e: number) => api.puede(e, "dirigir");
    const NO_PUEDES = tx("no_puedes");
    const rechazar = (e: number, motivo: string, porChat: boolean, sitio = "") => {
      if (porChat) api.emit("aviso", { quien: e, texto: limpiar(motivo, 300) }, "server");
      else api.emit("rechazado", { motivo: limpiar(motivo, 200), sitio }, { to: e });
    };
    const marcoDe = async (url: string) => { const c = await probar(url); return c ? resumirMarco(c.xfo, c.csp) : "?"; };
    /** Ask the site about framing and write the answer, unless the screen changed address meanwhile. */
    const comprobar = (id: string) => {
      const p = api.state.get(id), url = String(p?.url ?? "");
      if (!url) return;
      if (dependiaDelPuerto(url, dominios())) { api.log(`[web] ${id}: ${new URL(url).host} usa un puerto que la lista no escribe; la pantalla se conserva y el servidor no pide la página. Escribe «host:puerto» en la lista de sitios`); return; }
      if (reproductorDe(url)) { if (p!.marco !== "si") api.state.set(id, { ...p!, marco: "si" }); return; } // the player is made to be embedded: no need to ask
      void marcoDe(url).then((marco) => {
        const ahora = api.state.get(id);
        if (!ahora || ahora.url !== url) return;
        if (ahora.marco !== marco) api.state.set(id, { ...ahora, marco });
        api.log(`[web] ${id} ${new URL(url).host}: ${marco === "si" ? "se deja mostrar dentro del mundo" : marco === "no" ? "no se deja enmarcar (se verá como tarjeta con «Abrir»)" : marco === "?" ? "no contesta (la página lo intentará)" : `solo deja enmarcarse en: ${marco}`}`);
      }).catch(() => {});
    };

    // N17 corte 2: carga los dominios añadidos en caliente en una vida anterior del servidor (api.store, clave =
    // firma del dominio). Un sobrante por encima de DOMINIOS_MAX (p. ej. el fichero creció después) se descarta.
    for (const k of api.store.keys()) {
      if (!k.startsWith(PREFIJO_DOMINIO)) continue;
      const v = api.store.get(k);
      const d = typeof v === "string" ? normalizarDominio(v) : null;
      if (!d || dominiosArchivo.includes(d) || extra.includes(d)) { if (!d) api.store.delete(k); continue; }
      if (dominiosArchivo.length + extra.length >= DOMINIOS_MAX) { api.log(`[web] dominio ${d} guardado de más: ya hay ${DOMINIOS_MAX}`); continue; }
      extra.push(d);
    }

    // at start: drop what left the list (or the file), then put the file's screens
    for (const k of api.state.keys()) {
      const p = api.state.get(k)!, motivo = motivoUrl(String(p.url), dominios());
      if (p.fichero === true && !deFichero.some((f) => f.id === k)) api.state.delete(k);
      else if (motivo && !dependiaDelPuerto(String(p.url), dominios())) { api.log(`[web] quito la pantalla ${k}: ${motivo}`); api.state.delete(k); }
    }
    for (const k of api.store.keys()) if (k.startsWith(PREFIJO_DUENO) && !api.state.get(k.slice(PREFIJO_DUENO.length))) api.store.delete(k);
    for (const f of deFichero) {
      api.state.set(f.id, {
        url: f.url, titulo: limpiar(f.titulo, TITULO_MAX), texto: limpiar(f.texto ?? "", TEXTO_MAX),
        x: q(f.x, 0.01, -2000, 2000, 0), y: q(f.y ?? 1.6, 0.01, -100, 500, 1.6), z: q(f.z, 0.01, -2000, 2000, 0), ry: giro(f.ry ?? 0),
        ancho: q(f.ancho ?? ANCHO_M.defecto, 0.01, ANCHO_M.min, ANCHO_M.max, ANCHO_M.defecto), alto: q(f.alto ?? ALTO_M.defecto, 0.01, ALTO_M.min, ALTO_M.max, ALTO_M.defecto),
        marco: "?", fichero: true,
      });
    }
    if (deFichero.length || dominios().length) api.log(`[web] ${dominios().length} sitio(s) en la lista (${dominios().join(", ")}); ${deFichero.length} pantalla(s) de web.json`);
    for (const k of api.state.keys()) comprobar(k);

    const todos = () => compartirDe(api.estadoDe(AJUSTES_ESTADO.feature).get(AJUSTES_ESTADO.clave)?.compartir) === "todos";
    /** The world lets everyone share, and this is a person: an AI needs `dirigir`, whatever the world's setting says. */
    const invitado = (e: number) => { const q = api.who(e); return todos() && q && !q.id.startsWith("ia-") ? q : null; };
    /** Did this person put that screen? By the identity the server gave the connection, never by anything a message says. */
    const mia = (e: number, k: string) => { const q = api.who(e); return !!q && api.store.get(PREFIJO_DUENO + k) === q.id; };
    const cerca = (e: number, monitor: Msg) => { const p = api.position(e); return !!p && Math.hypot(p.x - Number(monitor.x), p.z - Number(monitor.z)) <= ALCANCE_INVITADO_M; };
    const cubos = new Map<string, { quedan: number; desde: number }>();
    const gasta = (quien: string): boolean => {
      const ahora = o.reloj ? o.reloj() : Date.now(), c = cubos.get(quien) ?? { quedan: INVITADO_RAFAGA, desde: ahora };
      c.quedan = Math.min(INVITADO_RAFAGA, c.quedan + (ahora - c.desde) / (INVITADO_CADA_S * 1000)); c.desde = ahora;
      cubos.set(quien, c);
      if (c.quedan < 1) return false;
      c.quedan--; return true;
    };
    /** May this person edit this screen today (`monitorDe` says where a guest must stand)? The rule of `quitar`, for the shared control too. */
    const monitorDe = (k: string) => { const en = api.state.get(k)?.en; return en ? api.estadoDe("objetos").get(String(en)) : undefined; };
    const autorizado = (e: number, k: string) => puede(e) || (!!invitado(e) && mia(e, k) && !!monitorDe(k));
    const control = crearControl(api, {
      idioma, autorizado, dominios, marcoDe, ahoraS, rechazar, despacio: tx("despacio"),
      motivo: (e, k) => {
        if (!puede(e) && !invitado(e)) return NO_PUEDES;
        if (!api.state.get(k)) return tx("no_pantalla", { id: limpiar(k, 16) });
        if (!autorizado(e, k)) return tx("ajena");
        return puede(e) || cerca(e, monitorDe(k)!) ? "" : tx("lejos", { max: ALCANCE_INVITADO_M });
      },
      gasta: (e) => puede(e) || gasta(api.who(e)!.id),
    });
    const borrar = (k: string) => { api.state.delete(k); api.store.delete(PREFIJO_DUENO + k); control.quitada(k); };
    const avisar = (e: number) => {
      const total = puede(e), monitores = total || !!invitado(e);
      const mias = !total && monitores ? api.state.keys().filter((k) => mia(e, k)).join(",") : "";
      api.emit("permiso", { poner: total, monitores, mias: limpiar(mias, 240) }, { to: e });
      control.contar(e);
    };
    const avisarTodos = () => { for (const e of api.players()) avisar(e); };
    api.onPersona({ olvidar: (id) => { cubos.delete(id); for (const k of api.store.keys()) if (k.startsWith(PREFIJO_DUENO) && api.store.get(k) === id) api.store.delete(k); } }); // the link stays, unsigned
    let abierto = todos();
    // a content put on a monitor goes with it: moved with it, taken down when the monitor is deleted
    api.onTick((t) => {
      if (t % MONITOR_CADA_TICKS) return;
      if (todos() !== abierto) { abierto = todos(); control.revisar(); avisarTodos(); } // the world's setting changed
      for (const k of api.state.keys()) {
        const p = api.state.get(k)!;
        if (!p.en) continue;
        const o = api.estadoDe("objetos").get(String(p.en));
        if (o?.tipo !== "video") { borrar(k); avisarTodos(); continue; }
        const s = sitioDe(o);
        if (Object.entries(s).some(([c, v]) => Math.abs(Number(p[c]) - v) > 0.005)) api.state.set(k, { ...p, ...s });
      }
      control.revisar();
    });
    api.onJoin(avisar);
    api.onIdentify((e) => { control.revisar(); avisar(e); });
    api.listen("roles", "cambio", (m) => { control.revisar(); avisar(Number(m.quien)); return true; });

    const nuevoId = () => {
      let n = 1;
      for (const k of api.state.keys()) { const m = /^w(\d+)$/.exec(k); if (m) n = Math.max(n, Number(m[1]) + 1); }
      return `w${n}`;
    };
    const poner = (from: number, m: Msg, porChat: boolean): string | null => {
      const total = puede(from), quien = api.who(from);
      if (!total && !invitado(from)) { rechazar(from, NO_PUEDES, porChat); return null; }
      const url = String(m.url ?? "").trim(), motivo = motivoUrl(url, dominios(), idioma);
      if (motivo) {
        // when the only thing wrong is that the site is not listed, say which domain would allow it (the page asks before adding it)
        const d = dominioDe(url);
        rechazar(from, motivo, porChat, api.puede(from, "mandar") && d && !motivoUrl(url, [d]) ? d : ""); // only who may extend the list is offered to
        return null;
      }
      const en = String(m.en ?? "").trim(), monitor = en ? api.estadoDe("objetos").get(en) : undefined;
      if (en && monitor?.tipo !== "video") { rechazar(from, tx("no_monitor", { id: limpiar(en, 16) }), porChat); return null; }
      const titulo = limpiar(String(m.titulo ?? ""), TITULO_MAX) || limpiar(new URL(url).host, TITULO_MAX);
      let id = String(m.id ?? "").trim();
      const enEse = en ? api.state.keys().find((k) => api.state.get(k)!.en === en) : undefined; // one content per monitor
      if (!id && enEse) id = enEse;
      const antes = id ? api.state.get(id) : undefined;
      if (id && !antes) { rechazar(from, tx("no_pantalla", { id: limpiar(id, 16) }), porChat); return null; }
      if (antes?.fichero === true) { rechazar(from, tx("de_fichero_cambiar"), porChat); return null; }
      if (!total) { // the world lets everyone share: only a monitor in reach that is free or holds their own link
        if (!monitor) { rechazar(from, tx("invitado_monitor"), porChat); return null; }
        if ((id && !mia(from, id)) || (enEse && !mia(from, enEse))) { rechazar(from, tx("ajena"), porChat); return null; }
        if (!cerca(from, monitor)) { rechazar(from, tx("lejos", { max: ALCANCE_INVITADO_M }), porChat); return null; }
      }
      if (!id && api.state.keys().length >= PANTALLAS_MAX) { rechazar(from, tx("max_pantallas", { max: PANTALLAS_MAX }), porChat); return null; }
      if (!total && !gasta(quien!.id)) { rechazar(from, tx("despacio"), porChat); return null; }
      if (enEse && enEse !== id) borrar(enEse);
      id ||= nuevoId();
      if (total) api.store.delete(PREFIJO_DUENO + id); else api.store.set(PREFIJO_DUENO + id, quien!.id);
      api.state.set(id, {
        url, titulo, texto: limpiar(String(m.texto ?? ""), TEXTO_MAX),
        x: q(m.x, 0.01, -2000, 2000, 0), y: q(m.y, 0.01, -100, 500, 1.6), z: q(m.z, 0.01, -2000, 2000, 0), ry: giro(m.ry),
        ancho: q(m.ancho, 0.01, ANCHO_M.min, ANCHO_M.max, ANCHO_M.defecto), alto: q(m.alto, 0.01, ALTO_M.min, ALTO_M.max, ALTO_M.defecto),
        marco: antes?.url === url ? String(antes.marco) : "?", fichero: false,
        en, ...(monitor ? sitioDe(monitor) : {}),
        inicio: !reproductorDe(url) ? "" : antes?.url === url && antes.inicio ? String(antes.inicio) : String(ahoraS()), // same video put again keeps its clock
      });
      api.log(`[web] ${api.who(from)?.nombre ?? `e${from}`} pone la pantalla ${id}: ${url}`);
      if (antes?.url !== url) comprobar(id);
      if (antes) control.editada(id, antes.url !== url);
      api.emit("hecho", { id, accion: "poner" }, { to: from });
      avisarTodos();
      return id;
    };
    const quitar = (from: number, id: string, porChat: boolean): boolean => {
      const total = puede(from);
      if (!total && !invitado(from)) { rechazar(from, NO_PUEDES, porChat); return false; }
      const p = api.state.get(id);
      if (!p) { rechazar(from, tx("no_pantalla", { id: limpiar(id, 16) }), porChat); return false; }
      if (p.fichero === true) { rechazar(from, tx("de_fichero_quitar"), porChat); return false; }
      if (!total) {
        const monitor = p.en ? api.estadoDe("objetos").get(String(p.en)) : undefined;
        if (!monitor || !mia(from, id)) { rechazar(from, tx("ajena"), porChat); return false; }
        if (!cerca(from, monitor)) { rechazar(from, tx("lejos", { max: ALCANCE_INVITADO_M }), porChat); return false; }
      }
      borrar(id);
      api.emit("hecho", { id, accion: "quitar" }, { to: from });
      avisarTodos();
      return true;
    };
    api.on("poner", (from, m) => { poner(from, m, false); });
    api.on("quitar", (from, m) => { quitar(from, String(m.id), false); });

    // N17 corte 2: domain añadido/quitado en caliente — nunca toca entorno/web.json ni el fichero del disco.
    const dominioPoner = (from: number, crudo: string, porChat: boolean): string | null => {
      if (!api.puede(from, "mandar")) { rechazar(from, tx("no_puedes_dominio"), porChat); return null; }
      const d = normalizarDominio(crudo);
      if (!d) { rechazar(from, tx("no_dominio", { crudo: limpiar(crudo, 60) }), porChat); return null; }
      if (dominiosArchivo.includes(d) || extra.includes(d)) { rechazar(from, tx("dominio_ya", { d }), porChat); return null; }
      if (dominiosArchivo.length + extra.length >= DOMINIOS_MAX) { rechazar(from, tx("max_dominios", { max: DOMINIOS_MAX }), porChat); return null; }
      extra.push(d);
      api.store.set(claveDominio(api, d), d);
      api.log(`[web] ${api.who(from)?.nombre ?? `e${from}`} añade el dominio ${d} a la lista de sitios`);
      api.emit("dominioHecho", { dominio: d, accion: "poner" }, { to: from });
      return d;
    };
    const dominioQuitar = (from: number, crudo: string, porChat: boolean): boolean => {
      if (!puede(from)) { rechazar(from, NO_PUEDES, porChat); return false; }
      const d = normalizarDominio(crudo);
      if (d && dominiosArchivo.includes(d)) { rechazar(from, tx("dominio_fichero", { d }), porChat); return false; }
      if (!d || !extra.includes(d)) { rechazar(from, tx("dominio_no_esta", { crudo: limpiar(crudo, 60) }), porChat); return false; }
      extra.splice(extra.indexOf(d), 1);
      control.revisar(); // a shared address of that site goes back to the screen's own
      api.store.delete(claveDominio(api, d));
      api.log(`[web] ${api.who(from)?.nombre ?? `e${from}`} quita el dominio ${d} de la lista de sitios`);
      api.emit("dominioHecho", { dominio: d, accion: "quitar" }, { to: from });
      return true;
    };
    api.on("dominioPoner", (from, m) => { dominioPoner(from, String(m.dominio), false); });
    api.on("dominioQuitar", (from, m) => { dominioQuitar(from, String(m.dominio), false); });

    // the chat: /video <url> [título] (a video screen 3 m north of you: the same moment for everybody), /web (the list), /web <url> [título] (a screen 3 m north of you, facing you), /web quitar <id>,
    // /web dominio (list), /web dominio <dominio> (add in hot), /web dominio quitar <dominio>; /web compartir|tomar|ceder|ir <id> … (control.ts)
    api.ordenDeChat(["video", "web"], (from, partes, palabra) => {
      if (palabra === "video") {
        const p = api.position(from);
        const aviso = (t: string) => api.emit("aviso", { quien: from, texto: limpiar(t, 300) }, "server");
        if (!partes[1]) { aviso(tx("video_uso")); return true; }
        if (!reproductorDe(partes[1])) { aviso(tx("video_no")); return true; }
        if (!p) return true;
        const id = poner(from, { url: partes[1], titulo: partes.slice(2).join(" "), texto: "", x: p.x, y: p.y + 1.6, z: p.z - 3, ry: 0, ancho: 4.8, alto: 2.7 }, true);
        if (id) aviso(tx("video_puesto", { id }));
        return true;
      }
      const aviso = (t: string) => api.emit("aviso", { quien: from, texto: limpiar(t, 300) }, "server");
      if (partes.length === 1) {
        const lista = api.state.keys().map((k) => `${k}: ${String(api.state.get(k)!.titulo)} (${new URL(String(api.state.get(k)!.url)).host})`);
        aviso(lista.length ? tx("lista_pantallas", { lista: lista.join(" · ") }) : tx("sin_pantallas", { sitios: dominios().length ? tx("sitios_permitidos", { dominios: dominios().join(", ") }) : "" }));
        return true;
      }
      if (partes[1].toLowerCase() === "dominio") {
        if (partes[2]?.toLowerCase() === "quitar") { if (dominioQuitar(from, partes[3] ?? "", true)) aviso(tx("dominio_quitado", { d: partes[3] })); return true; }
        if (!partes[2]) { aviso(dominios().length ? tx("dominios_permitidos", { dominios: dominios().join(", ") }) : tx("sin_dominios")); return true; }
        const d = dominioPoner(from, partes[2], true);
        if (d) aviso(tx("dominio_anadido", { d }));
        return true;
      }
      if (partes[1].toLowerCase() === "quitar") { if (quitar(from, partes[2] ?? "", true)) aviso(tx("pantalla_quitada", { id: partes[2] })); return true; }
      const respuesta = control.orden(from, partes);
      if (respuesta !== null) { if (respuesta) aviso(respuesta); return true; }
      const p = api.position(from);
      if (!p) return true;
      const id = poner(from, { url: partes[1], titulo: partes.slice(2).join(" "), texto: "", x: p.x, y: p.y + 1.6, z: p.z - 3, ry: 0, ancho: ANCHO_M.defecto, alto: ALTO_M.defecto }, true);
      if (id) aviso(tx("pantalla_puesta", { id }));
      return true;
    });
  }, enMundo);
}

export default crearWeb();
