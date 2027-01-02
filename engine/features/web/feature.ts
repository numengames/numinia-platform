// web — declaration (N17: «una página web dentro del mundo»). A web screen
// (pantalla web) is a panel of the world that shows a real web page. On a computer and a phone the page draws it as an
// iframe placed in 3D over the panel (CSS3D: the same trick three.js' CSS3DRenderer uses), so it is read,
// scrolled and clicked like any page. Inside VR there is no DOM in the headset's picture (WebXR draws only WebGL), so
// the panel shows a preview (its title, its site and a short text) and a button «Abrir fuera de VR», which leaves VR
// and offers the page in a tab of its own. Nothing pretends: a site that refuses to be framed (X-Frame-Options or CSP
// frame-ancestors, e.g. numinia.org today) is shown as that same card with an «Abrir» link on every device.
// Safety: only sites on the world's allow-list (entorno/web.json `dominios`, travels in the world's zip), https only
// (plain http only for this machine, 127.0.0.1/localhost, for tests), never the engine's own origin; the iframe is
// sandboxed with no camera, microphone, geolocation or top navigation; only owners and the Game Director put or take
// screens (the action `dirigir` = STD-052 manage-rituals, which owners hold too); only who rules the world (`mandar`)
// widens the allow-list, so a borrowed staff does not.
import { encontrado } from "../../packages/core/src/index.ts";
import { defineFeature, explica } from "../../packages/feature/src/index.ts";

/** Longest address a screen takes (bytes). */
export const URL_MAX = 300;
/** Longest title (what a screen reader says) and text of the preview card. */
export const TITULO_MAX = 60;
export const TEXTO_MAX = 200;
/** Most screens one world holds (each page draws an iframe only for the ones near it). */
export const PANTALLAS_MAX = 24;
/** Most domains on a world's allow-list. */
export const DOMINIOS_MAX = 32;
/** Longest one domain of the allow-list takes (host, optional :port). DNS allows up to 253 + a port. */
export const DOMINIO_TXT_MAX = 260;
/** How close to the monitor someone without «dirigir» must be to put or remove their link (the same reach as sharing a screen). */
export const ALCANCE_INVITADO_M = 30;
/** Links someone without «dirigir» may put: this many at once, then one every this many seconds (per identity). */
export const INVITADO_RAFAGA = 3, INVITADO_CADA_S = 5;
/** A screen's size in metres (its width; its height follows `alto`). */
export const ANCHO_M = { min: 0.5, max: 12, defecto: 3.2 } as const;
export const ALTO_M = { min: 0.3, max: 8, defecto: 1.8 } as const;
/** What the server learnt about whether the site lets itself be framed: «?» not checked (or unreachable), «si»
 * nothing forbids it, «no» X-Frame-Options or frame-ancestors forbid it, or the raw frame-ancestors source list (only
 * the page knows its own origin, so the page decides with `dejaEnmarcar`). */
export const MARCO_MAX = 200;

const POS = { kind: "fixed", min: -2000, max: 2000, step: 0.01 } as const;
const Y = { kind: "fixed", min: -100, max: 500, step: 0.01, default: 1.6 } as const;
const GIRO = { kind: "fixed", min: -180, max: 180, step: 0.1, default: 0 } as const;
const ID = { kind: "text", maxBytes: 16 } as const;
const URL_F = { kind: "text", maxBytes: URL_MAX } as const;
const TITULO = { kind: "text", maxBytes: TITULO_MAX } as const;
const TEXTO = { kind: "text", maxBytes: TEXTO_MAX, default: "" } as const;
const ANCHO = { kind: "fixed", min: ANCHO_M.min, max: ANCHO_M.max, step: 0.01, default: ANCHO_M.defecto } as const;
const ALTO = { kind: "fixed", min: ALTO_M.min, max: ALTO_M.max, step: 0.01, default: ALTO_M.defecto } as const;
const DOMINIO = { kind: "text", maxBytes: DOMINIO_TXT_MAX } as const;

export const web = defineFeature({
  id: "web",
  entrada: { via: "menu", donde: "Chat (Enter) › /web" },
  encendido: "fija", encendidoMotivo: "it is world content: a screen exists only if somebody puts one",
  version: 4, // v4: a shared screen — the intents compartir, tomar, ceder and navegar and the events control and relevo; what is saved keeps the shape of v3
  level: "base",
  describe: "Pantallas web: un panel del mundo que muestra una página web de verdad. En ordenador y móvil se lee y se pulsa dentro del mundo; en VR muestra una vista previa y un botón para abrirla fuera. Solo sitios de la lista del mundo; los dueños y quien dirige ponen o quitan pantallas y quitan dominios añadidos (si el mundo deja compartir a todos, cualquier persona puede poner un enlace en un monitor libre y quitar el suyo); solo quien manda en el mundo añade dominios.",
  store: { describe: "Dominios añadidos a la lista de sitios permitidos desde dentro del mundo (N17 corte 2): clave = firma del dominio (api.sign), valor = el dominio normalizado. No incluye los de entorno/web.json (esos no se quitan desde aquí). Quién puso cada enlace sin ser quien dirige (`q:<pantalla>` = su id): solo el servidor; al borrar sus datos el enlace queda sin firma.", personas: ["q:*"] },
  state: {
    describe: "Una entrada por pantalla (clave = su id). url = la página (https; sitios de la lista del mundo); titulo = lo que dice el lector de pantalla; texto = la vista previa (VR, o si el sitio no se deja enmarcar); x, y (centro), z en metros y ry en grados (hacia dónde mira); ancho × alto en metros; en = el id del objeto de vídeo (features/objetos) sobre el que se dibuja (vacío = panel propio): entonces sitio y tamaño son los de ese monitor; marco = lo que el servidor sabe de si el sitio se deja mostrar dentro de otra página («?», «si», «no» o la lista frame-ancestors del sitio); fichero = viene de entorno/web.json (no se quita desde el mundo); inicio = si la dirección es un vídeo de YouTube, Twitch o Vimeo, el instante (segundos desde 1970) en que se puso: cada página lo reproduce ya avanzado esos segundos, para que todos vean más o menos lo mismo.",
    fields: { url: URL_F, titulo: TITULO, texto: TEXTO, x: POS, y: Y, z: POS, ry: GIRO, ancho: ANCHO, alto: ALTO, marco: { kind: "text", maxBytes: MARCO_MAX, default: "?" }, fichero: { kind: "bool", default: false }, inicio: { kind: "text", maxBytes: 12, default: "" }, en: { kind: "text", maxBytes: 16, default: "" } },
    card: { role: "pantalla", name: "{titulo}", description: "Pantalla web: {url}", at: ["x", "z"] },
    persist: true,
  },
  intents: {
    poner: {
      describe: "Poner una pantalla web (o cambiar la que tiene ese id): la página (https, de un sitio de la lista del mundo), su título, un texto de vista previa, dónde (x, y del centro, z; ry = hacia dónde mira, grados) y su tamaño (ancho × alto, m). id vacío = una nueva. en = id de un objeto de vídeo: se muestra sobre ese monitor (uno por monitor: sustituye al que hubiera; x, z, ry y tamaño se toman del monitor). Dueños y quien dirige; si el mundo deja compartir a todos, los demás solo con en = un monitor a 30 m o menos, libre o con su propio enlace.",
      spoken: "poner una pantalla web",
      fields: explica({ id: { kind: "text", maxBytes: 16, default: "" }, url: URL_F, titulo: TITULO, texto: TEXTO, x: POS, y: Y, z: POS, ry: GIRO, ancho: ANCHO, alto: ALTO, en: { kind: "text", maxBytes: 16, default: "" } }, { id: "id de la pantalla; vacío = una nueva (su clave en el estado)", url: "página https de un sitio permitido", titulo: "título de la pantalla", texto: "texto de vista previa", x: "centro: x en metros", y: "centro: altura en metros", z: "centro: z en metros", ry: "hacia dónde mira, en grados: 0 = +z, 90 = +x", ancho: "ancho de la pantalla en metros", alto: "alto de la pantalla en metros", en: "id de un objeto de vídeo sobre el que se muestra; vacío = panel propio" }),
      rate: { perSecond: 2, burst: 4 },
    },
    quitar: { describe: "Quitar una pantalla web del mundo (las de entorno/web.json no: se quitan del fichero). Dueños y quien dirige; si el mundo deja compartir a todos, cada cual la suya.", spoken: "quitar una pantalla web", fields: explica({ id: ID }, { id: "id de la pantalla (su clave en el estado)" }), rate: { perSecond: 2, burst: 4 } },
    dominioPoner: {
      describe: "Añadir un dominio a la lista de sitios permitidos de este mundo, en caliente (sin tocar entorno/web.json ni reiniciar el servidor). Hasta DOMINIOS_MAX dominios en total entre el fichero y los añadidos aquí; persiste como las pantallas puestas (S4). Solo quien manda en el mundo (dueños y administración); un báculo prestado no basta.",
      spoken: "añadir un dominio permitido",
      fields: explica({ dominio: DOMINIO }, { dominio: "dominio a permitir, sin https:// (ej. example.org)" }),
      rate: { perSecond: 1, burst: 3 },
    },
    dominioQuitar: {
      describe: "Quitar un dominio añadido en caliente desde el mundo (los de entorno/web.json no se quitan así: se quitan del fichero). Solo dueños y quien dirige.",
      spoken: "quitar un dominio permitido",
      fields: explica({ dominio: DOMINIO }, { dominio: "dominio añadido en caliente que quitar" }),
      rate: { perSecond: 1, burst: 3 },
    },
    // who drives a shared screen (features/web/control.ts, docs/extender/pantallas-compartidas.md)
    compartir: { describe: "Share the browsing of a web screen (activa = true: everybody sees the address its operator opens, and you become the operator) or return it to individual mode (false: its own page, each visitor follows their own links). Whoever may already edit that screen; nothing is saved.", spoken: "share the browsing of a web screen", fields: explica({ id: ID, activa: { kind: "bool", default: true } }, { id: "screen id (its key in the state)", activa: "true = shared, false = individual" }), rate: { perSecond: 1, burst: 3 } },
    tomar: { describe: "Take control of a shared web screen: when it has no operator, when you handed it over yourself, when you rule the world, or when you direct and a guest has it. Whoever may already edit that screen.", spoken: "take control of a shared screen", fields: explica({ id: ID }, { id: "screen id (its key in the state)" }), rate: { perSecond: 1, burst: 3 } },
    ceder: { describe: "Hand over control of a shared web screen you operate to a person who may already edit it (a = their connection number), or leave it without operator (a = -1). It gives no permission and never control of a computer.", spoken: "hand over control of a shared screen", fields: explica({ id: ID, a: { kind: "int", min: -1, max: 1_000_000, default: -1 } }, { id: "screen id (its key in the state)", a: "connection number of the person; -1 = nobody" }), rate: { perSecond: 1, burst: 3 } },
    navegar: { describe: "Open an address on the shared web screen you operate: everybody sees it (https, a site on the world's list, no key or session in it). The links pressed inside a page are not followed: the address is written here.", spoken: "open an address on a shared screen", fields: explica({ id: ID, url: URL_F }, { id: "screen id (its key in the state)", url: "https page of an allowed site" }), rate: { perSecond: 1, burst: 3 } },
  },
  events: {
    permiso: { describe: "Qué puedes hacer con las pantallas web: poner = todo; monitores = poner un enlace en un monitor (si el mundo deja compartir a todos); mias = ids (separados por comas) de los enlaces que pusiste y puedes quitar. Llega al entrar, al identificarte y cuando cambian tus roles, el ajuste del mundo o las pantallas.", fields: { poner: { kind: "bool" }, monitores: { kind: "bool" }, mias: { kind: "text", maxBytes: 240, default: "" } }, announce: "silent" },
    hecho: { describe: "Tu pantalla se puso o se quitó.", fields: { id: ID, accion: { kind: "enum", values: ["poner", "quitar"] } }, announce: { text: "Pantalla web: hecho", sound: "suave", importance: 1 } },
    rechazado: { describe: "Lo que pediste con las pantallas web no se hizo, y por qué.", fields: { motivo: { kind: "text", maxBytes: 200 }, sitio: { kind: "text", maxBytes: DOMINIO_TXT_MAX, default: "" } }, announce: { text: "{motivo}", sound: "error", importance: 1 } },
    aviso: { describe: "Para el chat (solo en el servidor): la respuesta a una orden /web, solo para quien la escribió.", fields: { quien: { kind: "int", min: 0, max: 1_000_000 }, texto: { kind: "text", maxBytes: 300 } }, announce: "silent" },
    dominioHecho: { describe: "Un dominio se añadió o se quitó de la lista de sitios permitidos, en caliente.", fields: { dominio: DOMINIO, accion: { kind: "enum", values: ["poner", "quitar"] } }, announce: { text: "Dominio permitido: {accion} {dominio}", sound: "suave", importance: 1 } },
    control: { describe: "How a web screen is being used now: compartida = shared; url (empty = the screen's own page), marco and inicio as in the state; serie grows with each navigation; operador = connection number (-1 = nobody) and nombre; mando = what YOU may do: mio (you operate it), puede (you may take it), no. Arrives on entering, for each shared screen, and at every change.", fields: { id: ID, compartida: { kind: "bool" }, url: { kind: "text", maxBytes: URL_MAX, default: "" }, marco: { kind: "text", maxBytes: MARCO_MAX, default: "" }, inicio: { kind: "text", maxBytes: 12, default: "" }, serie: { kind: "int", min: 0, max: 1_000_000_000, default: 0 }, operador: { kind: "int", min: -1, max: 1_000_000, default: -1 }, nombre: { kind: "text", maxBytes: 40, default: "" }, mando: { kind: "enum", values: ["no", "puede", "mio"], default: "no" } }, announce: "silent" },
    relevo: { describe: "What happened to a shared screen near you, or to your control of it, in the world's language.", fields: { id: ID, texto: { kind: "text", maxBytes: 200 } }, announce: { text: "{texto}", sound: "suave", importance: 1 } },
  },
});

/** Loopback hosts: the only ones plain http is allowed for (a page served on this machine, e.g. in tests). */
const LOCAL = new Set(["127.0.0.1", "localhost", "[::1]"]);

/** A domain of the allow-list, normalised: lowercase host, optional port («127.0.0.1:8123»), no scheme, no path.
 * «*.ejemplo.org» is not a thing: a domain covers its subdomains already. null = not a domain. */
export function normalizarDominio(d: unknown): string | null {
  const s = String(d ?? "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  return /^(\[::1\]|[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*)(:[0-9]{1,5})?$/.test(s) ? s : null;
}

// i18n (5/5): the words a player READS from the web screens, in English (the fallback) and Spanish. Same convention as
// misiones/formato.ts: a catalogue of our own (features may not import the client's t()); the language is the WORLD's
// (`idioma` of its ficha.json). An omitted language is Spanish (what every call said before); an unknown language, or a
// key missing in one language, reads the English text, never an empty one. `{x}` is filled from `vars`. The messages for
// whoever writes entorno/web.json (leerWebMundo `problemas`) are not here yet: they stay in Spanish.
export const IDIOMA_WEB = "es";
export const TEXTOS_WEB: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  en: {
    url_incompleta: "That address is not a full URL (it starts with https://).", url_larga: "The address is too long (more than {max} characters).",
    url_usuario: "The address cannot carry a user name or password.", url_https: "Only https pages (http only for this same machine, for tests).",
    fuera_lista: "{host} is not on this world's list of sites ({lista}). It is added in entorno/web.json.",
    sin_lista: "This world has no list of web sites: whoever runs it sets it in entorno/web.json («dominios»).",
    no_puedes: "Putting up or taking down web screens belongs to the world's owners and whoever directs (permission «Manage rituals»).",
    no_puedes_dominio: "Only whoever rules this world (owners and administration) adds sites to its list. Screens of the listed sites are fine.",
    no_pantalla: "There is no screen «{id}».", de_fichero_cambiar: "That screen comes from entorno/web.json: change it in the file.",
    de_fichero_quitar: "That screen comes from entorno/web.json: remove it from the file.", max_pantallas: "This world already has {max} web screens: remove one first.",
    no_dominio: "«{crudo}» is not a domain (like this: numinia.org, or 127.0.0.1:8123 for tests).", dominio_ya: "{d} is already on this world's list of sites.",
    max_dominios: "This world already has {max} allowed domains (the maximum): remove one first.", dominio_fichero: "{d} comes from entorno/web.json: remove it from the file.",
    dominio_no_esta: "«{crudo}» is not in the list of domains added from the world.",
    invitado_monitor: "You can only put a link on a monitor of this world.", ajena: "That screen is not yours: only who put it, the world's owners or whoever directs can change it.",
    lejos: "You are too far from that screen (more than {max} m).", despacio: "Too many links in a row: wait a few seconds.",
    no_monitor: "There is no video screen «{id}» in this world.",
    video_uso: "Put up a YouTube, Twitch or Vimeo video with /video <address> [title]. Remove it with /web quitar <id>.", video_no: "That does not look like a video of YouTube, Twitch or Vimeo (youtube.com/watch?v=…, twitch.tv/…, vimeo.com/…).",
    video_puesto: "Video {id} put up in front of you (to the north). It starts muted: tap the player to turn the sound on. Remove it with /web quitar {id}.",
    lista_pantallas: "Web screens: {lista}.", sin_pantallas: "There are no web screens.{sitios} Put one up with /web <address> [title].", sitios_permitidos: " Allowed sites: {dominios}.",
    dominios_permitidos: "Allowed domains: {dominios}.", sin_dominios: "This world has no allowed domains. Add one with /web dominio <domain>.",
    dominio_quitado: "Domain {d} removed from the list.", dominio_anadido: "Domain {d} added to the list of sites. Put up a screen with /web <address> [title].",
    pantalla_quitada: "Screen {id} removed.", pantalla_puesta: "Screen {id} put up in front of you (to the north). Remove it with /web quitar {id}.",
  },
  es: {
    url_incompleta: "Esa dirección no es una URL completa (empieza por https://).", url_larga: "La dirección es demasiado larga (más de {max} caracteres).",
    url_usuario: "La dirección no puede llevar usuario ni contraseña.", url_https: "Solo páginas https (http solo para esta misma máquina, en pruebas).",
    fuera_lista: "{host} no está en la lista de sitios de este mundo ({lista}). Se añade en entorno/web.json.",
    sin_lista: "Este mundo no tiene lista de sitios web: quien lo administra la pone en entorno/web.json («dominios»).",
    no_puedes: "Poner o quitar pantallas web es cosa de los dueños del mundo y de quien dirige (permiso «Gestionar rituales»).",
    no_puedes_dominio: "Solo quien manda en este mundo (dueños y administración) añade sitios a la lista. Puedes poner pantallas de los ya admitidos.",
    no_pantalla: "No hay ninguna pantalla «{id}».", de_fichero_cambiar: "Esa pantalla viene de entorno/web.json: se cambia en el fichero.",
    de_fichero_quitar: "Esa pantalla viene de entorno/web.json: se quita del fichero.", max_pantallas: "Este mundo ya tiene {max} pantallas web: quita alguna antes.",
    no_dominio: "«{crudo}» no es un dominio (así: numinia.org, o 127.0.0.1:8123 para pruebas).", dominio_ya: "{d} ya está en la lista de sitios de este mundo.",
    max_dominios: "Este mundo ya tiene {max} dominios permitidos (el máximo): quita alguno antes.", dominio_fichero: "{d} viene de entorno/web.json: se quita del fichero.",
    dominio_no_esta: "«{crudo}» no está en la lista de dominios añadidos desde el mundo.",
    invitado_monitor: "Solo puedes poner un enlace en un monitor de este mundo.", ajena: "Esa pantalla no es tuya: solo la cambian quien la puso, los dueños del mundo o quien dirige.",
    lejos: "Estás demasiado lejos de esa pantalla (más de {max} m).", despacio: "Demasiados enlaces seguidos: espera unos segundos.",
    no_monitor: "No hay ninguna pantalla de vídeo «{id}» en este mundo.",
    video_uso: "Pon un vídeo de YouTube, Twitch o Vimeo con /video <dirección> [título]. Se quita con /web quitar <id>.", video_no: "Eso no parece un vídeo de YouTube, Twitch ni Vimeo (youtube.com/watch?v=…, twitch.tv/…, vimeo.com/…).",
    video_puesto: "Vídeo {id} puesto delante (al norte). Empieza sin sonido: toca el reproductor para activarlo. Quítalo con /web quitar {id}.",
    lista_pantallas: "Pantallas web: {lista}.", sin_pantallas: "No hay pantallas web.{sitios} Pon una con /web <dirección> [título].", sitios_permitidos: " Sitios permitidos: {dominios}.",
    dominios_permitidos: "Dominios permitidos: {dominios}.", sin_dominios: "Este mundo no tiene dominios permitidos. Añade uno con /web dominio <dominio>.",
    dominio_quitado: "Dominio {d} quitado de la lista.", dominio_anadido: "Dominio {d} añadido a la lista de sitios. Pon una pantalla con /web <dirección> [título].",
    pantalla_quitada: "Pantalla {id} quitada.", pantalla_puesta: "Pantalla {id} puesta delante (al norte). Quítala con /web quitar {id}.",
  },
};
/** The text for `clave` in `idioma` (fallback: English), with `{x}` filled from `vars`. Pure; never throws, never empty for a known key. */
export function textoWeb(idioma: string, clave: string, vars: Readonly<Record<string, string | number>> = {}): string {
  const t = TEXTOS_WEB[idioma]?.[clave] ?? TEXTOS_WEB.en[clave] ?? clave;
  return t.replace(/\{(\w+)\}/g, (_, k: string) => (Object.hasOwn(vars, k) ? String(vars[k]) : `{${k}}`));
}

/** Is this address allowed on a screen of a world with this allow-list? Returns the reason it is not, or "" when it
 * is. https only (http only for loopback hosts); no user:password; the host must be a listed domain or a subdomain
 * of one (a listed entry without a port covers https on its normal port only; one with a port, that host and port). */
export function motivoUrl(url: string, dominios: readonly string[], idioma: string = IDIOMA_WEB): string {
  const tx = (clave: string, vars?: Record<string, string | number>) => textoWeb(idioma, clave, vars);
  let u: URL;
  try { u = new URL(url); } catch { return tx("url_incompleta"); }
  if (url.length > URL_MAX) return tx("url_larga", { max: URL_MAX });
  if (u.username || u.password) return tx("url_usuario");
  const host = u.hostname.toLowerCase(), local = LOCAL.has(host);
  if (u.protocol !== "https:" && !(u.protocol === "http:" && local)) return tx("url_https");
  const conPuerto = u.port ? `${host}:${u.port}` : host;
  const puerto = `${host}:${u.port || (u.protocol === "https:" ? 443 : 80)}`, normal = u.protocol === "https:" && !u.port;
  // the youtube family counts as one site: «youtube.com» on the list also lets youtu.be and the no-cookie player (what the page really embeds)
  const familia = normal && VIDEO_HOSTS.includes(host) && dominios.some((d) => d === "youtube.com");
  const ok = familia || dominios.some((d) => CON_PUERTO.test(d) ? d === puerto : normal && (host === d || host.endsWith(`.${d}`)));
  if (!ok) return dominios.length ? tx("fuera_lista", { host: conPuerto, lista: `${dominios.slice(0, 6).join(", ")}${dominios.length > 6 ? "…" : ""}` }) : tx("sin_lista");
  return "";
}

/** An entry of the allow-list that writes its port («host:8123»; «[::1]» alone does not). */
const CON_PUERTO = /:[0-9]+$/;
/** A refused address that a list without ports used to admit on any port: it is only the port that is missing. Screens
 * already saved like that are kept (never asked for by the server), with a line in the log. */
export function dependiaDelPuerto(url: string, dominios: readonly string[]): boolean {
  if (!motivoUrl(url, dominios)) return false;
  let u: URL;
  try { u = new URL(url); } catch { return false; }
  if (u.protocol !== "https:" && !(u.protocol === "http:" && LOCAL.has(u.hostname.toLowerCase()))) return false;
  u.protocol = "https:"; u.port = "";
  return !motivoUrl(u.toString(), dominios.filter((d) => !CON_PUERTO.test(d)));
}

/** Video screens (22-10, «la pieza de compartir vídeo en un espacio»): a screen whose address is a YouTube video.
 * The server stamps `inicio` (epoch seconds) when the video is put; every page draws the player already that many
 * seconds in, so everybody sees about the same moment (as close as their clocks agree: seconds, not frames).
 * Muted at the start (browsers only autoplay muted); the person unmutes with a tap on the player. */
export const VIDEO_HOSTS = ["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com", "youtu.be"];
/** The 11-character id of a YouTube video address (watch?v=, youtu.be/, /embed/, /shorts/, /live/), or null. */
export function videoDe(url: string): string | null {
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  const host = u.hostname.toLowerCase();
  if (u.protocol !== "https:" || !VIDEO_HOSTS.includes(host)) return null;
  const id = host === "youtu.be" ? u.pathname.split("/")[1] : u.pathname === "/watch" ? u.searchParams.get("v") : /^\/(embed|shorts|live)\/([^/]+)/.exec(u.pathname)?.[2];
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}
/** The player's address for a video that started `inicio` (epoch s) and is now `ahora` (epoch s): muted autoplay, no related videos. */
export function urlVideo(id: string, inicio: number, ahora: number): string {
  const start = Math.max(0, Math.min(86400, Math.floor(ahora - inicio)));
  return `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&mute=1&playsinline=1&rel=0&modestbranding=1&start=${start}`;
}

/** An online video whose service has an official embeddable player. Nothing is extracted or proxied: the visitor's
 * browser loads the service's own player. `vivo` = a live address (never started at an offset). */
export type Video = { servicio: "youtube" | "twitch" | "vimeo"; id: string; vivo: boolean; canal?: boolean; hash?: string };
const TWITCH_HOSTS = ["twitch.tv", "www.twitch.tv", "m.twitch.tv"];
const TWITCH_NO_CANAL = new Set(["directory", "videos", "settings", "downloads", "search", "subscriptions", "inventory", "wallet", "drops", "jobs", "turbo"]);
/** The player behind an address (YouTube video/short/live, Twitch channel or recorded video, Vimeo video), or null. */
export function reproductorDe(url: string): Video | null {
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== "https:") return null;
  const host = u.hostname.toLowerCase(), partes = u.pathname.split("/").filter(Boolean);
  const yt = videoDe(url);
  if (yt) return { servicio: "youtube", id: yt, vivo: partes[0] === "live" };
  if (TWITCH_HOSTS.includes(host)) {
    if (partes[0] === "videos" && /^\d{1,19}$/.test(partes[1] ?? "") && partes.length === 2) return { servicio: "twitch", id: partes[1], vivo: false };
    if (partes.length === 1 && /^[A-Za-z0-9_]{3,25}$/.test(partes[0]) && !TWITCH_NO_CANAL.has(partes[0].toLowerCase())) return { servicio: "twitch", id: partes[0].toLowerCase(), vivo: true, canal: true };
    return null;
  }
  if (host === "vimeo.com" || host === "www.vimeo.com" || host === "player.vimeo.com") {
    const p = host === "player.vimeo.com" ? (partes[0] === "video" ? partes.slice(1) : []) : partes;
    if (!/^\d{6,12}$/.test(p[0] ?? "") || p.length > 2) return null;
    const hash = p[1] ?? u.searchParams.get("h") ?? "";
    if (hash && !/^[0-9a-f]{6,20}$/i.test(hash)) return null;
    return { servicio: "vimeo", id: p[0], vivo: false, ...(hash ? { hash } : {}) };
  }
  return null;
}
/** The address of that player for a video put at `inicio` (epoch s), seen at `ahora`; `anfitrion` = this page's host
 * name, which Twitch requires as `parent`. */
export function urlReproductor(v: Video, inicio: number, ahora: number, anfitrion: string): string {
  const s = v.vivo ? 0 : Math.max(0, Math.min(86400, Math.floor(ahora - inicio)));
  if (v.servicio === "youtube") return v.vivo ? urlVideo(v.id, ahora, ahora).replace("&start=0", "") : urlVideo(v.id, inicio, ahora);
  if (v.servicio === "twitch") {
    const que = v.canal ? `channel=${v.id}` : `video=${v.id}&time=${Math.floor(s / 3600)}h${Math.floor(s / 60) % 60}m${s % 60}s`;
    return `https://player.twitch.tv/?${que}&parent=${encodeURIComponent(anfitrion)}&autoplay=true&muted=true`;
  }
  return `https://player.vimeo.com/video/${v.id}?autoplay=1&muted=1&playsinline=1&dnt=1${v.hash ? `&h=${v.hash}` : ""}#t=${s}s`;
}

/** The domain to list so that this address is allowed (the YouTube family is listed as youtube.com), or null. */
export function dominioDe(url: string): string | null {
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  const host = u.hostname.toLowerCase();
  if (VIDEO_HOSTS.includes(host)) return "youtube.com";
  return normalizarDominio(`${host.replace(/^www\./, "")}${u.port ? `:${u.port}` : ""}`);
}

/** What the server keeps of a site's answer about framing (see MARCO_MAX). `xfo` = X-Frame-Options, `csp` =
 * Content-Security-Policy (both may be null). */
export function resumirMarco(xfo: string | null, csp: string | null): string {
  const x = (xfo ?? "").trim().toLowerCase();
  if (x === "deny" || x === "sameorigin" || x.startsWith("allow-from")) return "no"; // allow-from is obsolete: browsers treat it as a refusal or ignore it — refuse
  const fa = (csp ?? "").split(",").flatMap((p) => p.split(";")).map((d) => d.trim()).find((d) => /^frame-ancestors(\s|$)/i.test(d));
  if (!fa) return "si";
  const fuentes = fa.split(/\s+/).slice(1).filter(Boolean);
  if (!fuentes.length || fuentes.includes("'none'")) return "no";
  if (fuentes.includes("*")) return "si";
  const ajenas = fuentes.filter((f) => f !== "'self'");
  if (!ajenas.length) return "no"; // only itself
  return ajenas.join(" ").slice(0, MARCO_MAX);
}

/** May a page at `origen` (e.g. «https://mundo.ejemplo.org») show the site inside an iframe, given `marco`? «?» = we
 * do not know: try (if the site refuses, the browser shows its own error inside the panel, and «Abrir» stays). */
export function dejaEnmarcar(marco: string, origen: string): boolean {
  if (marco === "si" || marco === "?" || marco === "") return true;
  if (marco === "no") return false;
  let o: URL;
  try { o = new URL(origen); } catch { return false; }
  return marco.split(/\s+/).some((f) => {
    const m = /^(?:(https?):\/\/)?(\*\.)?([a-z0-9.-]+|\[::1\])(?::(\d+|\*))?\/?$/i.exec(f);
    if (!m) return f === `${o.protocol.replace(":", "")}:` || f === o.protocol; // «https:» = any https origin
    const [, esquema, comodin, host, puerto] = m;
    if (esquema && `${esquema}:` !== o.protocol) return false;
    if (!esquema && o.protocol !== "https:" && o.protocol !== "http:") return false;
    const h = o.hostname.toLowerCase(), hh = host.toLowerCase();
    if (comodin ? !h.endsWith(`.${hh}`) : h !== hh) return false;
    if (puerto && puerto !== "*" && puerto !== (o.port || (o.protocol === "https:" ? "443" : "80"))) return false;
    return true;
  });
}

/** What entorno/web.json says (numinia-engine/web@1): the allow-list and the screens the world ships. */
export type PantallaFichero = { id: string; url: string; titulo: string; texto?: string; x: number; y?: number; z: number; ry?: number; ancho?: number; alto?: number };
export type WebMundo = { dominios: string[]; pantallas: PantallaFichero[] };
export type Problema = { path: string; message: string };

/** Read entorno/web.json. Wrong entries are left out and said (path + how to fix); the rest is used. */
export function leerWebMundo(crudo: unknown): { valor: WebMundo; problemas: Problema[] } {
  const problemas: Problema[] = [], valor: WebMundo = { dominios: [], pantallas: [] };
  if (crudo === undefined || crudo === null) return { valor, problemas };
  const o = crudo as { schema?: unknown; dominios?: unknown; pantallas?: unknown };
  if (typeof crudo !== "object" || Array.isArray(crudo)) return { valor, problemas: [{ path: "web", message: "web.json es un objeto: { \"schema\": \"numinia-engine/web@1\", \"dominios\": [\"numinia.org\"], \"pantallas\": [] }" }] };
  if (o.schema !== undefined && o.schema !== "numinia-engine/web@1") problemas.push({ path: "web.schema", message: `el esquema es "numinia-engine/web@1"${encontrado(o.schema)}` });
  if (o.dominios !== undefined && !Array.isArray(o.dominios)) problemas.push({ path: "web.dominios", message: "una lista de dominios: [\"numinia.org\"]" });
  for (const [i, d] of (Array.isArray(o.dominios) ? o.dominios : []).entries()) {
    const n = normalizarDominio(d);
    if (!n) problemas.push({ path: `web.dominios[${i}]`, message: `«${String(d).slice(0, 60)}» no es un dominio (así: numinia.org, o 127.0.0.1:8123 para pruebas)` });
    else if (valor.dominios.length >= DOMINIOS_MAX) { problemas.push({ path: `web.dominios[${i}]`, message: `como mucho ${DOMINIOS_MAX} dominios` }); break; }
    else if (!valor.dominios.includes(n)) valor.dominios.push(n);
  }
  if (o.pantallas !== undefined && !Array.isArray(o.pantallas)) problemas.push({ path: "web.pantallas", message: "una lista de pantallas: [{ \"id\", \"url\", \"titulo\", \"x\", \"z\" }]" });
  const vistos = new Set<string>();
  for (const [i, p] of (Array.isArray(o.pantallas) ? o.pantallas : []).entries()) {
    const path = `web.pantallas[${i}]`, e = p as Record<string, unknown>;
    if (!e || typeof e !== "object") { problemas.push({ path, message: `cada pantalla es un objeto { id, url, titulo, x, z }${encontrado(e)}` }); continue; }
    const id = String(e.id ?? "");
    if (!/^[a-z0-9-]{1,16}$/.test(id) || vistos.has(id)) { problemas.push({ path: `${path}.id`, message: "un id único de 1 a 16 letras minúsculas, cifras o guiones" }); continue; }
    const url = String(e.url ?? ""), motivo = motivoUrl(url, valor.dominios);
    if (motivo && !dependiaDelPuerto(url, valor.dominios)) { problemas.push({ path: `${path}.url`, message: motivo }); continue; }
    const titulo = String(e.titulo ?? "").trim();
    if (!titulo || new TextEncoder().encode(titulo).length > TITULO_MAX) { problemas.push({ path: `${path}.titulo`, message: `un título de 1 a ${TITULO_MAX} bytes (lo que dice el lector de pantalla)` }); continue; }
    const num = (k: string) => typeof e[k] === "number" && Number.isFinite(e[k]);
    if (!num("x") || !num("z")) { const k = !num("x") ? "x" : "z"; problemas.push({ path: `${path}.${k}`, message: `x y z en metros (números): falta «${k}» o no es un número${encontrado(e[k])}` }); continue; }
    vistos.add(id);
    valor.pantallas.push({ id, url, titulo, texto: typeof e.texto === "string" ? e.texto : "", x: Number(e.x), y: num("y") ? Number(e.y) : undefined, z: Number(e.z), ry: num("ry") ? Number(e.ry) : undefined, ancho: num("ancho") ? Number(e.ancho) : undefined, alto: num("alto") ? Number(e.alto) : undefined });
    if (valor.pantallas.length >= PANTALLAS_MAX) break;
  }
  return { valor, problemas };
}
