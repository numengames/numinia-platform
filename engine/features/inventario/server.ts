// inventario — server part (Y1). Per guest, on S4: the Reserva lives in `api.store` under `i:<quien.id>` and is sent
// whole to its owner (every tab of the same guest) on identify and after each change. Objects enter through one
// door: any feature emits its own `otorga` event with scope "server" ({ quien: entity, tipo, clase, nombre, color?,
// icono?, valor?, n? }) and this part hears it (`api.listen`) — misiones does it when a quest's reward is a
// Semilla, pesca when a fish is landed (tipo «captura»). Deterministic: no clock, no randomness; ids come from a per-person counter (reglas.ts).
import { serverPart } from "../../packages/feature/src/index.ts";
import type { Msg, ServerApi, WorldPart } from "../../packages/feature/src/index.ts";
import { STORE_VALUE_MAX } from "../../packages/feature/src/index.ts";
import { inventario } from "./feature.ts";
import { comoEntrega, leerCatalogo } from "./objeto.ts";
import { claveArma, claveReliquia, lineaCarta } from "./ficha.ts";
import { cargaDe, entradaDe, entradaValida, escribirHuecos, indice, leerBarra, leerHuecos, barraVacia, poner } from "./barra.ts";
import type { Barra, CargaBarra } from "./barra.ts";
import { BOLSA_HUECOS, COLORES, LIM, PAGINAS_MAX, apila, armaEnMano, dar, mover, ocupados, mundoDefineGraboso, desequipar, equipar, juntar, leerInventario, leerPremios, nuevoInventario, quitar, trocear, textoLlenaEn } from "./reglas.ts";
import type { Color, Entrega, Inventario, Objeto, Tipo } from "./reglas.ts";

/** Who hands objects over today. A feature not on this server is logged by `listen` and simply never heard. */
export const DONANTES: [feature: string, event: string][] = [["misiones", "otorga"], ["pesca", "otorga"], ["jetpack", "otorga"], ["sucesos", "otorga"]];

const enMundo: WorldPart = {
  files: [],
  load: (w) => (w.language !== undefined && w.language !== "es" ? crearInventario({ idioma: w.language }) : undefined),
};

/** `donantes` and `objetos` are for tests: the world's object files default to `<aventura>/objetos/` (api.aventura). */
export const crearInventario = (opts: { donantes?: [string, string][]; objetos?: () => { fichero: string; texto: string }[]; /** the WORLD's language (ficha.json `idioma`); omitted = Spanish */ idioma?: string } = {}) => serverPart(inventario, (api: ServerApi) => {
  const tx = (es: string, en: string): string => (opts.idioma === undefined || opts.idioma === "es" ? es : en); // refusals follow the WORLD's language (omitted = Spanish, unknown = English)
  const ficherosObjetos = () => (opts.objetos ?? (() => api.aventura("objetos")))();
  const ficheros = ficherosObjetos();
  const exigeGraboso = mundoDefineGraboso(ficheros); // t_f87ffb93: read once, the world's files do not change under a running server
  // Y3: the weapons and relics this adventure defines (objeto@1); a broken file is said once, in the log, and skipped
  const catalogo = leerCatalogo(ficheros);
  for (const p of catalogo.problemas) api.log(`inventario: objeto@1 inválido — ${p}`);
  for (const a of catalogo.avisos) api.log(`inventario: objeto@1 — ${a}`);
  const cache = new Map<string, Inventario>();   // "g:<guest>" (saved) or "e<entity>" (no identity: memory only)
  const claveDe = new Map<number, string>();      // entity -> its key (who() is gone by onLeave)
  let adoptarBarra: (invitado: string, sub: string) => void = () => {}; // set with the action bar below (a feature has ONE onAdoptar)

  const llave = (id: string, j: number) => (j ? `i:${id}:${j}` : `i:${id}`);
  const leerGuardado = (id: string): Inventario => {
    const i = juntar((j) => api.store.get(llave(id, j))), aparte = leerPremios(api.store.get(`m:${id}`));
    if (aparte) i.premios = { ...i.premios, ...aparte };
    return i;
  };
  /** The Bolsa is stored in pages (reglas.ts: PAGINA) because S4 keeps 4,096 bytes per key; the pages that are no longer needed go away. */
  const escribir = (id: string, i: Inventario): boolean => {
    const paginas = trocear(i);
    // the reward marks travel in the first page, with what was given; a page with no room left for them puts them in their own key
    if (i.premios && new TextEncoder().encode(JSON.stringify(paginas[0])).length > STORE_VALUE_MAX) {
      delete (paginas[0] as { premios?: unknown }).premios;
      if (!api.store.set(`m:${id}`, i.premios)) return false;
    } else if (api.store.get(`m:${id}`) !== undefined) api.store.delete(`m:${id}`);
    for (let j = 0; j < paginas.length; j++) if (!api.store.set(llave(id, j), paginas[j])) return false;
    for (let j = paginas.length; j < PAGINAS_MAX; j++) if (api.store.get(llave(id, j)) !== undefined) api.store.delete(llave(id, j));
    return true;
  };
  const borrar = (id: string) => { api.store.delete(`m:${id}`); for (let j = 0; j < PAGINAS_MAX; j++) api.store.delete(llave(id, j)); };

  const clave = (e: number) => { const w = api.who(e); const k = w ? `g:${w.id}` : `e${e}`; claveDe.set(e, k); return k; };
  const inv = (e: number): Inventario => {
    const k = clave(e);
    let i = cache.get(k);
    if (!i) { i = k.startsWith("g:") ? leerGuardado(k.slice(2)) : nuevoInventario(); cache.set(k, i); }
    return i;
  };
  const guardar = (e: number, i: Inventario) => { const w = api.who(e); if (w && !escribir(w.id, i)) api.log(`inventario: no pude guardar el de ${w.id}`); };
  /** Every connection of the same guest (two tabs share the Reserva); just this one without identity. */
  const suyos = (e: number): number[] => { const k = claveDe.get(e) ?? clave(e); return k.startsWith("g:") ? api.players().filter((x) => claveDe.get(x) === k) : [e]; };

  /** Y2 part 2: what the adventure defined for this object (matched by type, class and name: the stored object keeps no reference, S4 pages are tight), or null for one given without an objeto@1. */
  const definicion = (o: Objeto) => { for (const d of catalogo.objetos.values()) if (d.tipo === o.tipo && d.clase === o.clase && d.nombre === o.nombre) return d; return null; };
  const objetoMsg = (o: Objeto): Msg => {
    const d = definicion(o);
    return { id: o.id, tipo: o.tipo, clase: o.clase, nombre: o.nombre, icono: o.icono, color: o.color, valor: o.valor, n: o.n, portado: o.portado, modelo: o.modelo, competencia: o.competencia, riesgo: o.riesgo,
      propiedad: d?.propiedad ?? "", descripcion: d?.descripcion ?? "", consecuencia: d?.factorRiesgo?.consecuencia ?? "", hueco: o.hueco };
  };
  /** t_31e1f7ea + Y2 part 2: what this guest carries in plain view, in the shared state — the weapon in the hand (`a:<entity>`, drawn by every page, only with a model this server holds)
   * and each carried relic as a card (`r:<entity>:<id>`, unless its objeto@1 says `visible: false`). Rebuilt from the Reserva on every change; what is no longer carried is taken off. */
  const publicados = new Map<number, Set<string>>();
  const armarMano = (e: number) => {
    const i = inv(e), arma = armaEnMano(i);
    const reliquias = i.objetos.filter((o) => o.tipo === "reliquia" && o.portado && definicion(o)?.visible !== false);
    for (const x of suyos(e)) {
      const ahora = new Map<string, Msg>();
      if (arma && api.activo(arma.modelo)) ahora.set(claveArma(x), { ent: x, modelo: arma.modelo, nombre: arma.nombre, tipo: "arma", linea: lineaCarta({ tipo: "arma", competencia: arma.competencia, propiedad: definicion(arma)?.propiedad ?? "", riesgo: arma.riesgo }) });
      for (const o of reliquias) ahora.set(claveReliquia(x, o.id), { ent: x, modelo: "", nombre: o.nombre, tipo: "reliquia", linea: lineaCarta({ tipo: "reliquia", competencia: o.competencia, propiedad: definicion(o)?.propiedad ?? "", riesgo: o.riesgo }) });
      const antes = publicados.get(x) ?? new Set<string>();
      for (const k of antes) if (!ahora.has(k)) api.state.delete(k);
      for (const [k, v] of ahora) { const ya = api.state.get(k); if (!ya || JSON.stringify(ya) !== JSON.stringify(v)) api.state.set(k, v); } // unchanged: nothing is sent again
      if (ahora.size) publicados.set(x, new Set(ahora.keys())); else publicados.delete(x);
    }
  };
  const enviar = (e: number) => {
    const i = inv(e);
    for (const x of suyos(e)) {
      api.emit("lista", { total: i.objetos.length, huecos: BOLSA_HUECOS, graboso: exigeGraboso }, { to: x });
      for (const o of i.objetos) api.emit("objeto", objetoMsg(o), { to: x });
    }
    armarMano(e);
  };
  /** Tell the other pieces (server only) that this thing is carried or put away: the jetpack hears it and puts itself on or off. */
  const avisarPortado = (e: number, o: Objeto, portado: boolean) => { if (o.tipo !== "token" && o.tipo !== "captura") api.emit("portado", { quien: e, id: o.id, tipo: o.tipo, clase: o.clase, nombre: o.nombre, portado }, "server"); };
  const rechazar = (e: number, motivo: string, llena = false) => api.emit("rechazado", { motivo, llena }, { to: e });
  const tras = (e: number, i: Inventario) => { guardar(e, i); enviar(e); };

  /** The door: give `entrega` to the person behind `e`. Returns what happened (tests and other donors read it). */
  const otorgar = (e: number, entrega: Entrega) => {
    const i = inv(e), r = dar(i, entrega, opts.idioma);
    if (!r.ok) { api.log(`inventario: no pude dar ${entrega.nombre}: ${r.motivo}`); rechazar(e, r.motivo, r.llena === true); return r; }
    guardar(e, i);
    for (const x of suyos(e)) api.emit("recibido", { id: r.objeto.id, nombre: r.objeto.nombre, n: r.objeto.n }, { to: x });
    enviar(e);
    return r;
  };

  /** A world event's reward (`cosa`, `cuanto`): an objeto@1 of this adventure, or a Semilla («semilla-verde»…). All of it or nothing, and the reason is said. */
  const premiar = (e: number, cosa: string, cuanto: number, suceso: string, vez: number, atrasado: boolean): boolean => {
    // already written down: this celebration (or, for one handed over late, a newer one) is in the bag
    const apuntada = vez ? inv(e).premios?.[suceso] : undefined;
    if (apuntada !== undefined && (apuntada === vez || (atrasado && apuntada > vez))) { api.log(`inventario: el premio de «${suceso}» (celebración ${vez}) ya está en la Bolsa: no se da otra vez`); return true; }
    const no = (motivo: string, llena = false) => { api.log(`inventario: no pude dar el premio «${cosa}» ×${cuanto}: ${motivo}`); rechazar(e, tx(`No recibes el premio: ${motivo}`, `You do not get the reward: ${motivo}`), llena); return false; };
    const color = COLORES.find((c) => c && cosa === `semilla-${c}`), d = catalogo.objetos.get(cosa);
    const entrega: Entrega | null = color ? { tipo: "token", clase: "semilla", nombre: `Semilla ${color}`, color, n: cuanto } : d ? comoEntrega(d) : null;
    if (!entrega) return no(tx(`«${cosa}» no existe en este mundo.`, `«${cosa}» does not exist in this world.`));
    if (cuanto > LIM.pila) return no(tx(`No caben ${cuanto}: el máximo es ${LIM.pila}.`, `${cuanto} do not fit: the maximum is ${LIM.pila}.`));
    const i = inv(e), veces = apila(entrega.tipo) ? 1 : cuanto;
    if (!apila(entrega.tipo) && ocupados(i) + veces > BOLSA_HUECOS) return no(`${textoLlenaEn(opts.idioma)}.`, true);
    let ultimo: Objeto | undefined;
    for (let j = 0; j < veces; j++) { const r = dar(i, entrega, opts.idioma); if (!r.ok) return no(r.motivo, r.llena === true); ultimo = r.objeto; }
    if (!ultimo) return false;
    if (vez) (i.premios ??= {})[suceso] = vez;
    guardar(e, i);
    for (const x of suyos(e)) api.emit("recibido", { id: ultimo.id, nombre: ultimo.nombre, n: ultimo.n }, { to: x });
    enviar(e);
    return true;
  };

  for (const [f, ev] of opts.donantes ?? DONANTES) {
    api.listen(f, ev, (m) => {
      const e = Number(m.quien);
      if (!Number.isInteger(e) || !api.players().includes(e)) return;
      if (f === "sucesos") return premiar(e, String(m.cosa ?? ""), Number(m.cuanto) || 0, String(m.id ?? ""), Number(m.vez) || 0, m.atrasado === true);
      // Y3: `objeto` = the id of an objeto@1 of this adventure → what the adventure defined is what is handed over (the rest of the event is ignored)
      if (m.unico === true && inv(e).objetos.some((o) => o.tipo === m.tipo && o.clase === String(m.clase ?? ""))) { rechazar(e, tx(`Ya tienes ${String(m.nombre ?? "eso")}.`, `You already have ${String(m.nombre ?? "that")}.`)); return false; } // a thing a world hands to everyone, once each
      const idObjeto = typeof m.objeto === "string" ? m.objeto : "";
      if (idObjeto) {
        const d = catalogo.objetos.get(idObjeto);
        if (!d) { api.log(`inventario: ${f}.${ev} pide el objeto «${idObjeto}», que esta aventura no define (o es inválido)`); return false; }
        return otorgar(e, comoEntrega(d)).ok;
      }
      const r = otorgar(e, { tipo: String(m.tipo) as Tipo, clase: String(m.clase ?? ""), nombre: String(m.nombre ?? ""), icono: typeof m.icono === "string" ? m.icono : "", color: (typeof m.color === "string" ? m.color : "") as Color, valor: typeof m.valor === "number" ? m.valor : undefined, n: typeof m.n === "number" ? m.n : 1, modelo: typeof m.modelo === "string" ? m.modelo : "" });
      return r.ok; // «handled» = it is in the Reserva (a full Bolsa says no: the donor can tell its player)
    });
  }

  api.onIdentify((e) => { clave(e); enviar(e); for (const o of inv(e).objetos) if (o.portado) avisarPortado(e, o, true); }); // what they already carry is told again: a piece that dresses people puts itself on
  // identidad/i1: a guest's first pass. The two Reservas join: the guest's objects come after sub's, renumbered (ids are
  // o<serie> per person, so they would collide); the memory cache follows so an open tab of `sub` does not undo it.
  api.onPersona({ olvidar: (id) => { cache.delete(`g:${id}`); barras.delete(`g:${id}`); } }); // the copies in memory; the keys go by the declaration
  api.onAdoptar((invitado, sub) => {
    adoptarBarra(invitado, sub);
    const mio = leerGuardado(invitado), suyo = cache.get(`g:${sub}`) ?? leerGuardado(sub);
    if (!mio.objetos.length && !mio.premios) { borrar(invitado); return; }
    for (const [ev, vez] of Object.entries(mio.premios ?? {})) (suyo.premios ??= {})[ev] = Math.max(vez, suyo.premios[ev] ?? 0);
    for (const o of mio.objetos) suyo.objetos.push({ ...o, id: `o${++suyo.serie}` });
    const antes = suyo.objetos.length, junto = leerInventario(suyo);
    if (junto.objetos.length < antes) api.log(`inventario: la Bolsa de ${sub} no tiene hueco para ${antes - junto.objetos.length} objeto(s) de ${invitado}`); // the limits hold (an over-full Bolsa keeps the oldest; a stack keeps its size)
    if (!escribir(sub, junto)) { api.log(`inventario: no pude juntar la Reserva de ${invitado} en ${sub}`); return; }
    cache.set(`g:${sub}`, junto); cache.delete(`g:${invitado}`); borrar(invitado);
    for (const x of api.players()) if (claveDe.get(x) === `g:${sub}`) enviar(x);
  });
  api.onLeave((e) => { for (const k of publicados.get(e) ?? []) api.state.delete(k); publicados.delete(e); if (api.state.get(claveArma(e)) !== undefined) api.state.delete(claveArma(e)); const k = claveDe.get(e); claveDe.delete(e); if (k && !k.startsWith("g:")) cache.delete(k); else if (k && ![...claveDe.values()].includes(k)) cache.delete(k); if (k && ![...claveDe.values()].includes(k)) barras.delete(k); });

  api.on("equipar", (e, m) => { const i = inv(e), r = equipar(i, String(m.id), opts.idioma); if (!r.ok) return rechazar(e, r.motivo); tras(e, i); avisarPortado(e, r.objeto, true); return undefined; });
  api.on("desequipar", (e, m) => { const i = inv(e), r = desequipar(i, String(m.id), opts.idioma); if (!r.ok) return rechazar(e, r.motivo, r.llena === true); tras(e, i); avisarPortado(e, r.objeto, false); return undefined; });
  api.on("soltar", (e, m) => { const i = inv(e), antes = i.objetos.find((x) => x.id === String(m.id)), llevaba = !!antes?.portado, r = quitar(i, String(m.id), Number(m.n) || undefined, opts.idioma); if (!r.ok) return rechazar(e, r.motivo); tras(e, i); if (antes && llevaba) avisarPortado(e, antes, false); return undefined; });
  // another piece took something off by itself (the jetpack's button or /quitar): it is no longer carried here either (it does not say it back: it already knows)
  api.listen("jetpack", "guardada", (m) => {
    const e = Number(m.quien), clase = String(m.clase ?? "");
    if (!Number.isInteger(e) || !api.players().includes(e)) return;
    const i = inv(e);
    for (const o of i.objetos) if (o.portado && o.clase === clase) { const r = desequipar(i, o.id); if (!r.ok) api.log(`inventario: no pude guardar ${o.nombre}: ${r.motivo}`); }
    tras(e, i);
  });
  api.on("mover", (e, m) => { const i = inv(e), r = mover(i, String(m.id), Number(m.hueco), opts.idioma); if (!r.ok) return rechazar(e, r.motivo); tras(e, i); return undefined; }); // Y2 part 3: the server decides the slot (free: it goes; held: the two swap)
  // the jetpack asks to put on a relic of its class (its intent `equipar`): the same «Carry» the Bag has, decided here
  api.listen("jetpack", "llevar", (m) => {
    const e = Number(m.quien), clase = String(m.clase ?? "");
    if (!Number.isInteger(e) || !api.players().includes(e)) return false;
    const i = inv(e), o = i.objetos.find((x) => x.tipo === "reliquia" && x.clase === clase);
    if (!o) { rechazar(e, tx(`No tienes ${String(m.nombre ?? "eso")} en tu Bolsa.`, `You do not have ${String(m.nombre ?? "that")} in your Bag.`)); return false; }
    const r = equipar(i, o.id, opts.idioma);
    if (!r.ok) { rechazar(e, r.motivo); return false; }
    tras(e, i); avisarPortado(e, r.objeto, true);
    return true;
  });

  // ── the action bar (v8): per guest, `b:<id>` in the store; told to its owner (every tab) on entering and after each change ──
  const barras = new Map<string, Barra | null>(); // the key of the person (as `inv` uses) → their saved bar, null = never touched
  const barraDe = (e: number): Barra | null => {
    const k = clave(e);
    if (!barras.has(k)) barras.set(k, k.startsWith("g:") ? leerBarra(api.store.get(`b:${k.slice(2)}`)) : null);
    return barras.get(k) ?? null;
  };
  const enviarBarra = (e: number) => {
    const b = barraDe(e);
    for (const x of suyos(e)) api.emit("barra", { guardada: b !== null, segunda: b?.segunda === true, huecos: b ? escribirHuecos(b.huecos) : "" }, { to: x });
  };
  /** Keep a bar: an object entry that is not a weapon or a relic of this person is dropped (the bar never points at nothing). */
  const guardarBarra = (e: number, b: Barra) => {
    const i = inv(e), bien = (x: string): boolean => { const c = cargaDe(x); return !c || c.tipo !== "objeto" || i.objetos.some((o) => o.id === c.id && (o.tipo === "arma" || o.tipo === "reliquia")); };
    const limpia: Barra = { huecos: b.huecos.map((x) => (bien(x) ? x : "")), segunda: b.segunda };
    const k = clave(e), w = api.who(e);
    barras.set(k, limpia);
    if (w && !api.store.set(`b:${w.id}`, { huecos: escribirHuecos(limpia.huecos), segunda: limpia.segunda })) api.log(`inventario: no pude guardar la barra de ${w.id}`);
    enviarBarra(e);
  };
  api.onIdentify((e) => { enviarBarra(e); });
  api.on("barra", (e, m) => { guardarBarra(e, { huecos: leerHuecos(m.huecos), segunda: m.segunda === true }); });
  api.on("hueco", (e, m) => {
    const fila = Number(m.fila), hueco = Number(m.hueco), tipo = String(m.tipo), id = String(m.id ?? "");
    if (indice(fila, hueco) === null) return rechazar(e, tx("Ese hueco de la barra no existe: hay 2 filas de 10 huecos.", "There is no such bar slot: there are 2 rows of 10."));
    const antes = barraDe(e) ?? barraVacia();
    if (tipo === "nada") { const b = poner(antes, fila, hueco, null); if (b) guardarBarra(e, b); return; }
    if (tipo !== "accion" && tipo !== "objeto") return rechazar(e, tx("En la barra va una acción o un objeto de tu Bolsa.", "The bar takes an action or an object from your Bag."));
    const carga: CargaBarra = { tipo, id };
    if (!entradaValida(entradaDe(carga))) return rechazar(e, tx("Ese identificador no sirve para la barra.", "That identifier does not work in the bar."));
    if (tipo === "objeto") { const o = inv(e).objetos.find((x) => x.id === id); if (!o) return rechazar(e, tx("No tienes eso.", "You do not have that.")); if (o.tipo !== "arma" && o.tipo !== "reliquia") return rechazar(e, tx("Solo un arma o una reliquia se puede poner en la barra.", "Only a weapon or a relic can go in the bar.")); }
    const b = poner(antes, fila, hueco, carga); if (b) guardarBarra(e, b);
    return undefined;
  });
  // another guest's first pass (identidad/i1): a bar the guest set is kept when the account has none yet (called from the one `onAdoptar` above)
  adoptarBarra = (invitado, sub) => {
    const mio = leerBarra(api.store.get(`b:${invitado}`)), suyo = leerBarra(api.store.get(`b:${sub}`));
    if (mio && !suyo) { api.store.set(`b:${sub}`, { huecos: escribirHuecos(mio.huecos), segunda: mio.segunda }); barras.delete(`g:${sub}`); }
    api.store.delete(`b:${invitado}`); barras.delete(`g:${invitado}`);
    for (const x of api.players()) if (claveDe.get(x) === `g:${sub}`) enviarBarra(x);
  };
}, enMundo);

export default crearInventario();
