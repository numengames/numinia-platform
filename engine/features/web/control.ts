// web — who drives a shared screen (server only; the page never loads this file). A screen is INDIVIDUAL (each visitor follows their
// own links in their own iframe; nothing is sent) or SHARED: everybody sees the address its operator opens. All of it lives in memory:
// a restart, or going back to individual, leaves the screen with its own address, which this file never writes.
// No new permission: whoever may already edit that screen may drive it (`dirigir`; or the guest who put that link, when the world
// lets everyone share). It is asked again on every order, when roles change and once a second. An operator is a connection AND the
// identity it had: a connection number that is used again never inherits the control.
// Only addresses somebody writes here travel: what a visitor clicks inside a foreign iframe cannot be read and is not looked for.
import type { ServerApi } from "../../packages/feature/src/index.ts";
import { motivoUrl, reproductorDe } from "./feature.ts";

/** No operator: the screen stays shared on its last address and whoever may edit it can take it. */
export const NADIE = -1;

/** The words of this file, in the WORLD's language (an unknown language reads English). */
const TEXTOS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  en: {
    individual: "That screen is in individual mode: share it first.", ya_compartida: "That screen is already shared.", ya_suya: "You already have control of that screen.",
    ocupada: "{nombre} has control of that screen: ask for it.", no_opera: "Only whoever has control of that screen can do that.",
    no_esta: "That person is not in this world now.", no_autorizada: "That person may not use this screen: control only goes to somebody who already may.",
    varias: "Several people here have that name: hand it over from the screen's panel.",
    secreto: "That address carries a key or a session («{campo}»): everybody would receive it. Share the address without it.",
    empieza: "{nombre} shares the browsing of «{titulo}»: everybody sees the same page.", termina: "«{titulo}» is back in individual mode, on its own page.",
    toma: "{nombre} now has control of «{titulo}».", libre: "«{titulo}» has no operator: whoever may use it can take control.", abre: "{nombre} opens {sitio} on «{titulo}».",
    suyo: "You now have control of «{titulo}».", perdido: "You no longer have control of «{titulo}».",
    uso: "Shared browsing: /web share <id> [no], /web take <id>, /web give <id> [name] (no name = leave it free), /web go <id> <address>.", hecho: "Done.",
  },
  es: {
    individual: "Esa pantalla está en modo individual: compártala primero.", ya_compartida: "Esa pantalla ya está compartida.", ya_suya: "Usted ya tiene el control de esa pantalla.",
    ocupada: "{nombre} tiene el control de esa pantalla: pídaselo.", no_opera: "Solo puede hacerlo quien tiene el control de esa pantalla.",
    no_esta: "Esa persona no está ahora en este mundo.", no_autorizada: "Esa persona no puede usar esta pantalla: el control solo se cede a quien ya puede.",
    varias: "Hay varias personas con ese nombre: ceda el control desde el panel de la pantalla.",
    secreto: "Esa dirección lleva una clave o una sesión («{campo}») y la recibirían todos. Comparta la dirección sin ella.",
    empieza: "{nombre} comparte la navegación de «{titulo}»: todos ven la misma página.", termina: "«{titulo}» vuelve al modo individual, con su propia página.",
    toma: "{nombre} tiene ahora el control de «{titulo}».", libre: "«{titulo}» no tiene operador: puede tomar el control quien ya pueda usarla.", abre: "{nombre} abre {sitio} en «{titulo}».",
    suyo: "Usted tiene ahora el control de «{titulo}».", perdido: "Usted ya no tiene el control de «{titulo}».",
    uso: "Navegación compartida: /web compartir <id> [no], /web tomar <id>, /web ceder <id> [nombre] (sin nombre, queda libre), /web ir <id> <dirección>.", hecho: "Hecho.",
  },
};
export function textoControl(idioma: string, clave: string, vars: Readonly<Record<string, string>> = {}): string {
  return (TEXTOS[idioma]?.[clave] ?? TEXTOS.en[clave] ?? clave).replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? "");
}

const SECRETO = /(^|[_.-])(token|jwt|password|passwd|pwd|secret|session|session_?id|sid|api_?key|sig|signature|auth|credential)$/i;
/** The first parameter of an address (query or fragment) whose name says it is a key or a session; "" = none. By name only: it is a net, not a proof. */
export function secretoEn(url: string): string {
  let u: URL;
  try { u = new URL(url); } catch { return ""; }
  for (const parte of [u.search, u.hash.replace(/^#[^?=&]*\?/, "").replace(/^#/, "")]) {
    for (const k of new URLSearchParams(parte).keys()) if (SECRETO.test(k.replace(/([a-z])([A-Z])/g, "$1_$2"))) return k.slice(0, 40);
  }
  return "";
}

/** `url` "" = the screen's own address (nobody has navigated yet). `cedieron`: who handed it over and may take it back, with the identity they had. */
type Compartida = { url: string; marco: string; inicio: string; serie: number; operador: number; quien: string; cedieron: Map<number, string> };

export type Dependencias = {
  idioma: string;
  /** May this person edit this screen today (whatever the distance)? The piece's own rule, not a new one. */
  autorizado(e: number, id: string): boolean;
  /** Why they cannot do it right now ("" = they can): the piece's own refusals, distance of a guest included. */
  motivo(e: number, id: string): string;
  /** A guest's allowance of links; false = too many in a row. */
  gasta(e: number): boolean;
  despacio: string;
  dominios(): readonly string[];
  marcoDe(url: string): Promise<string>;
  ahoraS(): number;
  rechazar(e: number, motivo: string, porChat: boolean): void;
};

export function crearControl(api: ServerApi, d: Dependencias) {
  const compartidas = new Map<string, Compartida>();
  const tx = (clave: string, vars?: Record<string, string>) => textoControl(d.idioma, clave, vars);
  const quienEs = (e: number) => api.who(e)?.id ?? "";
  const titulo = (id: string) => String(api.state.get(id)?.titulo ?? id);
  const opera = (e: number, c: Compartida) => c.operador === e && c.quien === quienEs(e);
  /** Free, handed over by you, you rule the world, or you direct and a guest has it. */
  const puedeTomar = (e: number, id: string, c: Compartida): boolean =>
    d.autorizado(e, id) && (c.operador === NADIE || c.cedieron.get(e) === quienEs(e) || api.puede(e, "mandar") || (api.puede(e, "dirigir") && !api.puede(c.operador, "dirigir")));
  const mando = (e: number, id: string, c: Compartida) => (opera(e, c) ? "mio" : puedeTomar(e, id, c) ? "puede" : "no");

  /** What everybody (or only `a`) must know of a screen; each one also reads what they may do with it. */
  const publicar = (id: string, a: readonly number[] = api.players()) => {
    const c = compartidas.get(id);
    if (!c) { api.emit("control", { id, compartida: false, url: "", marco: "", inicio: "", serie: 0, operador: NADIE, nombre: "", mando: "no" }, { only: a }); return; }
    const grupos = new Map<string, number[]>();
    for (const e of a) { const m = mando(e, id, c); grupos.set(m, [...(grupos.get(m) ?? []), e]); }
    const comun = { id, compartida: true, url: c.url, marco: c.marco, inicio: c.inicio, serie: c.serie, operador: c.operador, nombre: c.operador === NADIE ? "" : api.nombreDe(c.operador) };
    for (const [m, only] of grupos) api.emit("control", { ...comun, mando: m }, { only });
  };
  /** Said (text and sound) to whoever is near the screen, except the ones told in their own words. */
  const decir = (id: string, clave: string, vars: Record<string, string> = {}, except: number[] = []) => {
    const p = api.state.get(id);
    if (p) api.emit("relevo", { id, texto: recorta(tx(clave, { titulo: titulo(id), ...vars })) }, { near: { x: Number(p.x), z: Number(p.z) }, except });
  };
  const decirA = (e: number, id: string, clave: string) => { api.emit("relevo", { id, texto: recorta(tx(clave, { titulo: titulo(id) })) }, { to: e }); };

  const poner = (id: string, c: Compartida, e: number) => { c.operador = e; c.quien = e === NADIE ? "" : quienEs(e); };
  /** The operator left, lost the role, changed identity or the screen is no longer theirs. */
  const soltar = (id: string, c: Compartida) => {
    const antes = c.operador;
    poner(id, c, NADIE); c.cedieron.clear();
    publicar(id);
    if (api.players().includes(antes)) decirA(antes, id, "perdido");
    decir(id, "libre", {}, [antes]);
  };
  const quitada = (id: string) => { if (compartidas.delete(id)) publicar(id); };
  const revisar = () => {
    for (const [id, c] of compartidas) {
      if (!api.state.get(id)) { quitada(id); continue; }
      if (c.url && motivoUrl(c.url, d.dominios())) { c.url = c.marco = c.inicio = ""; c.serie++; publicar(id); } // its site left the list
      if (c.operador !== NADIE && !(api.players().includes(c.operador) && opera(c.operador, c) && d.autorizado(c.operador, id))) soltar(id, c);
    }
  };

  /** The common door: the screen exists and this person may edit it. */
  const puerta = (from: number, id: string, porChat: boolean): boolean => {
    const motivo = d.motivo(from, id);
    if (motivo) d.rechazar(from, motivo, porChat);
    return !motivo;
  };
  const no = (from: number, porChat: boolean, clave: string, vars?: Record<string, string>): false => { d.rechazar(from, tx(clave, vars), porChat); return false; };

  const compartir = (from: number, id: string, activa: boolean, porChat = false): boolean => {
    if (!puerta(from, id, porChat)) return false;
    const c = compartidas.get(id);
    if (activa) {
      if (c) return no(from, porChat, "ya_compartida");
      const nueva: Compartida = { url: "", marco: "", inicio: "", serie: 0, operador: from, quien: quienEs(from), cedieron: new Map() };
      compartidas.set(id, nueva);
      publicar(id); decir(id, "empieza", { nombre: api.nombreDe(from) });
      return true;
    }
    if (!c) return no(from, porChat, "individual");
    if (!opera(from, c) && !puedeTomar(from, id, c)) return no(from, porChat, "ocupada", { nombre: api.nombreDe(c.operador) });
    quitada(id); decir(id, "termina");
    return true;
  };
  const tomar = (from: number, id: string, porChat = false): boolean => {
    if (!puerta(from, id, porChat)) return false;
    const c = compartidas.get(id);
    if (!c) return no(from, porChat, "individual");
    if (opera(from, c)) return no(from, porChat, "ya_suya");
    if (!puedeTomar(from, id, c)) return no(from, porChat, "ocupada", { nombre: api.nombreDe(c.operador) });
    const antes = c.operador;
    poner(id, c, from); c.cedieron.clear();
    publicar(id);
    if (antes !== NADIE) decirA(antes, id, "perdido");
    decirA(from, id, "suyo"); decir(id, "toma", { nombre: api.nombreDe(from) }, [from, antes]);
    return true;
  };
  /** Hand it to `a`, who must already be allowed to edit this screen; NADIE leaves it free. */
  const ceder = (from: number, id: string, a: number, porChat = false): boolean => {
    if (!api.state.get(id)) return puerta(from, id, porChat);
    const c = compartidas.get(id);
    if (!c) return no(from, porChat, "individual");
    if (!opera(from, c)) return no(from, porChat, "no_opera");
    if (a === from) return no(from, porChat, "ya_suya");
    if (a === NADIE) { soltar(id, c); return true; }
    if (!api.players().includes(a)) return no(from, porChat, "no_esta");
    if (!d.autorizado(a, id)) return no(from, porChat, "no_autorizada");
    c.cedieron.set(from, c.quien); c.cedieron.delete(a);
    poner(id, c, a);
    publicar(id);
    decirA(a, id, "suyo"); decir(id, "toma", { nombre: api.nombreDe(a) }, [a]);
    return true;
  };
  const navegar = (from: number, id: string, cruda: string, porChat = false): boolean => {
    if (!puerta(from, id, porChat)) return false;
    const c = compartidas.get(id), url = cruda.trim();
    if (!c) return no(from, porChat, "individual");
    if (!opera(from, c)) return no(from, porChat, "no_opera");
    const motivo = motivoUrl(url, d.dominios(), d.idioma);
    if (motivo) { d.rechazar(from, motivo, porChat); return false; }
    const campo = secretoEn(url);
    if (campo) return no(from, porChat, "secreto", { campo });
    if (!d.gasta(from)) { d.rechazar(from, d.despacio, porChat); return false; }
    const video = !!reproductorDe(url), serie = ++c.serie, host = new URL(url).host;
    c.url = url; c.marco = video ? "si" : "?"; c.inicio = video ? String(d.ahoraS()) : "";
    publicar(id); decir(id, "abre", { nombre: api.nombreDe(from), sitio: host });
    api.log(`[web] ${api.nombreDe(from)} navega en la pantalla compartida ${id}: ${host}`); // the host only: a path may say more than the log needs
    // the same question as for any screen; an answer about an address already left behind is thrown away
    if (!video) void d.marcoDe(url).then((marco) => { if (compartidas.get(id) === c && c.serie === serie && c.marco !== marco) { c.marco = marco; publicar(id); } }).catch(() => {});
    return true;
  };

  api.on("compartir", (from, m) => { compartir(from, String(m.id), m.activa === true); });
  api.on("tomar", (from, m) => { tomar(from, String(m.id)); });
  api.on("ceder", (from, m) => { ceder(from, String(m.id), Number(m.a)); });
  api.on("navegar", (from, m) => { navegar(from, String(m.id), String(m.url)); });
  // the hook runs before the number can be somebody else's
  api.onLeave((e) => { for (const [id, c] of compartidas) { c.cedieron.delete(e); if (c.operador === e) soltar(id, c); } });

  return {
    revisar, quitada,
    /** Everything a person must know when they come in, or when what they may do changed. */
    contar: (e: number) => { for (const id of compartidas.keys()) publicar(id, [e]); },
    /** The screen was edited; with another address of its own, the shared one starts from it. */
    editada: (id: string, otraUrl: boolean) => {
      const c = compartidas.get(id);
      if (!c) return;
      if (otraUrl) { c.url = c.marco = c.inicio = ""; c.serie++; }
      revisar(); publicar(id);
    },
    /** `/web compartir|tomar|ceder|ir` (and their English): the answer to write, "" = already answered, null = not one of these. */
    orden: (from: number, partes: readonly string[]): string | null => {
      const verbo = partes[1].toLowerCase(), id = partes[2] ?? "", resto = partes.slice(3).join(" ").trim();
      const que = ORDENES[verbo];
      if (!que) return null;
      if (!id || (que === "ir" && !resto)) return tx("uso");
      let bien: boolean;
      if (que === "compartir") bien = compartir(from, id, !/^(no|off)$/i.test(resto), true);
      else if (que === "tomar") bien = tomar(from, id, true);
      else if (que === "ir") bien = navegar(from, id, resto, true);
      else {
        const con = resto ? api.players().filter((e) => api.nombreDe(e).toLowerCase() === resto.toLowerCase()) : [NADIE];
        bien = con.length === 1 ? ceder(from, id, con[0], true) : no(from, true, con.length ? "varias" : "no_esta");
      }
      return bien ? tx("hecho") : "";
    },
  };
}
const ORDENES: Readonly<Record<string, "compartir" | "tomar" | "ceder" | "ir" | undefined>> = Object.assign(Object.create(null) as object, { compartir: "compartir", share: "compartir", tomar: "tomar", take: "tomar", ceder: "ceder", give: "ceder", ir: "ir", go: "ir" } as const);
/** At most 200 bytes, whole characters (the event's limit). */
const recorta = (t: string): string => { const enc = new TextEncoder(); let s = t; while (enc.encode(s).length > 200) s = [...s].slice(0, -1).join(""); return s; };
export type Control = ReturnType<typeof crearControl>;
