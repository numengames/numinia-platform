// espacios — server part (v1, Y50+Y51). The server owns every space: who owns it, who may be inside, what stands in it.
// Everything is kept in the feature's store (`e:<id>`), so ownership and placed things survive a restart. Once a second
// (PASO_TICKS) anyone inside an owned space who is not the owner, a guest or someone who directs is put back outside its
// edge with the reason. The placement rules are the pure functions of esquema.ts (integers, centimetres). A feature never
// touches the simulation: the only door into it is `api.ordenar` / `api.teletransportar`, which the instance applies.
import { serverPart } from "../../packages/feature/src/index.ts";
import type { Msg, ServerApi } from "../../packages/feature/src/index.ts";
import { guardarEnMundo, puedeInterruptor, vigilarPermiso, conDeshacer } from "../interruptor.ts";
import type { EntornoMundo } from "../interruptor.ts";
import { espacios, ESPACIO_INVITADOS_MAX, PASO_TICKS } from "./feature.ts";
import { textoEspacios } from "./textos.ts";
import { cortar, leerEspacios, leerGuardado, puedeColocar, puedeRetirar, TIPOS_DEFECTO } from "./esquema.ts";
import type { EspacioFichero, Guardado, Tipo } from "./esquema.ts";
import type { WorldPart } from "../../packages/feature/src/index.ts";

export const FICHERO = "espacios.json", ESQUEMA = "numinia-engine/espacios@1";
const cm = (m: number) => Math.round(m * 100);
const redondo = (n: number) => Math.round(n * 100) / 100;

const enMundo: WorldPart = {
  files: ["espacios.json"],
  load: (w) => {
    const crudo = w.read("espacios.json"), leido = crudo === undefined ? null : leerEspacios(crudo);
    for (const pr of leido?.problemas ?? []) w.log(`[mundo] espacios.json: ${pr.path}: ${pr.message} (esa línea no se usa)`);
    return crearEspacios({ espacios: leido?.valor, tipos: leido?.tipos, activa: leido?.activa ?? false, io: w.io, idioma: w.language });
  },
};
/** `idioma`: the world's, for the refusals (omitted = Spanish). `activa`: the switch (absent = on when `espacios` is given, off otherwise). `io`: the world's folder, where the switch keeps espacios.json (none = it lasts in the server's store). */
export const crearEspacios = (opts: { espacios?: EspacioFichero[]; tipos?: Record<string, Tipo>; activa?: boolean; io?: EntornoMundo; idioma?: string } = {}) => serverPart(espacios, (api: ServerApi) => {
  // Without a folder to write, what the switch changed (on/off and the list it made) lives in the server's store, so it survives a restart.
  const guardadoEstado = opts.io?.escribir ? undefined : api.store.get("estado") as { activa?: boolean; espacios?: unknown } | undefined;
  let encendido = typeof guardadoEstado?.activa === "boolean" ? guardadoEstado.activa : (opts.activa ?? opts.espacios !== undefined);
  let lista: EspacioFichero[] = guardadoEstado?.espacios !== undefined ? leerEspacios({ espacios: guardadoEstado.espacios }).valor : opts.espacios ?? [];
  const tipos = opts.tipos ?? { ...TIPOS_DEFECTO };
  const datos = new Map<string, Guardado>();
  const tx = (clave: Parameters<typeof textoEspacios>[1], vars?: Record<string, string | number>) => textoEspacios(opts.idioma, clave, vars);
  const fichero = (id: string) => lista.find((f) => f.id === id);
  const guardado = (f: EspacioFichero): Guardado => {
    let g = datos.get(f.id);
    if (!g) { g = leerGuardado(api.store.get(`e:${f.id}`), f.nombre); datos.set(f.id, g); }
    return g;
  };
  const tope = (f: EspacioFichero) => f.tope;
  const publicar = (f: EspacioFichero) => {
    const g = guardado(f);
    const ok = api.state.set(f.id, { nombre: cortar(g.nom || f.nombre, 40), x: f.x, y: f.y ?? 0, z: f.z, radio: f.radio, estado: g.d ? "privado" : "libre", duenoNombre: g.d ? cortar(g.dn, 48) : "", cosas: g.c.length, tope: tope(f), invitados: g.inv.length }, { at: { x: f.x, z: f.z } });
    if (!ok) api.log(`espacios: «${f.id}» no cabe en el esquema`);
  };
  const guardar = (f: EspacioFichero) => { if (!api.store.set(`e:${f.id}`, guardado(f))) api.log(`espacios: no pude guardar «${f.id}»`); publicar(f); avisarDueno(guardado(f).d); };
  const montar = () => { for (const f of lista) publicar(f); };
  const desmontar = () => { for (const f of lista) api.state.delete(f.id); };
  /** Keep the switch: in espacios.json (every other key kept as it is), else in the server's store. */
  const guardarInterruptor = (cambios: Record<string, unknown>): string => {
    const r = guardarEnMundo(opts.io, FICHERO, ESQUEMA, cambios, api.log);
    if (r === "sin carpeta") { api.store.set("estado", { activa: encendido, espacios: lista, ...cambios }); return ""; }
    return r;
  };
  if (encendido) montar();
  // the space and what was built in it stay, with no owner; its guest list was the owner's and goes with them
  api.onPersona({ olvidar: (id) => {
    for (const k of api.store.keys()) {
      if (!k.startsWith("e:")) continue;
      const f = fichero(k.slice(2)), g = f ? guardado(f) : leerGuardado(api.store.get(k), ""), suyo = g.d === id, inv = suyo ? [] : g.inv.filter(([i]) => i !== id);
      if (!suyo && inv.length === g.inv.length) continue;
      if (suyo) { g.d = ""; g.dn = ""; }
      g.inv = inv;
      api.store.set(k, g);
      if (f && encendido) publicar(f);
    }
  } });
  const rechazar = (e: number, motivo: string) => { api.emit("rechazado", { motivo: cortar(motivo, 200) }, { to: e }); };
  const aviso = (e: number, id: string, texto: string) => { api.emit("aviso", { id, texto: cortar(texto, 160) }, { to: e }); };
  const quienEs = (e: number) => api.who(e);
  const esDueno = (e: number, g: Guardado) => { const w = quienEs(e); return !!w && !!g.d && w.id === g.d; };
  const dirige = (e: number) => puedeInterruptor(api, e);
  const permitido = (e: number, g: Guardado) => !g.d || esDueno(e, g) || dirige(e) || (() => { const w = quienEs(e); return !!w && g.inv.some(([i]) => i === w.id); })();
  const cambio = (f: EspacioFichero, que: string) => { api.emit("cambio", { id: f.id, que, dueno: guardado(f).d }, "server"); };
  /** Every order but the switch needs the piece on; off, the server says so and does nothing. */
  const on = (intent: string, fn: (e: number, m: Msg) => void) => api.on(intent, (e, m) => { if (!encendido) return rechazar(e, tx("apagado")); fn(e, m); });

  /** Tell a person which space is theirs (id "" = none) and who is on its guest list: only to them, the names as untrusted text (never a control character, so one per line). */
  const decirTuyo = (e: number) => {
    const w = quienEs(e), f = encendido && w ? lista.find((x) => guardado(x).d === w.id) : undefined;
    api.emit("tuyo", { id: f?.id ?? "", nombre: f ? cortar(guardado(f).nom || f.nombre, 40) : "", invitados: f ? cortar(guardado(f).inv.map(([, n]) => n.replace(/\n/g, " ")).join("\n"), 500) : "" }, { to: e });
  };
  const avisarDueno = (id: string) => { if (id) for (const e of api.players()) if (quienEs(e)?.id === id) decirTuyo(e); };
  api.onJoin((e) => { api.emit("encendido", { activa: encendido }, { to: e }); decirTuyo(e); });
  api.onIdentify((e) => { decirTuyo(e); });
  vigilarPermiso(api);

  /** The switch: who directs or rules turns the spaces on or off for the whole world. Owners, guests and things are kept either way. */
  api.on("encender", conDeshacer(api, "espacios", () => encendido, (e, m) => {
    if (!puedeInterruptor(api, e)) return rechazar(e, tx("no_puede"));
    const activa = m.activa === true, quien = cortar(quienEs(e)?.nombre ?? `Persona ${e}`, 40);
    if (activa === encendido) return rechazar(e, tx(activa ? "ya_encendidos" : "ya_apagados"));
    if (activa) {
      let nuevos = lista, cambios: Record<string, unknown> = { activa: true };
      if (!nuevos.length) { // first time, no space defined: one a few metres from who turns it on (radius 6, room for 20 things), kept in espacios.json
        const escrito = (opts.io?.leer?.(FICHERO) as { espacios?: unknown } | undefined)?.espacios;
        if (Array.isArray(escrito) && escrito.length) return rechazar(e, tx("ninguno_vale"));
        const p = api.position(e);
        if (!p) return;
        nuevos = [{ id: "rincon-1", nombre: "Rincón", x: redondo(p.x + 10), z: redondo(p.z), y: redondo(p.y), radio: 6, tope: 20 }];
        cambios = { activa: true, espacios: nuevos.map((f) => ({ id: f.id, nombre: f.nombre, x: f.x, z: f.z, y: f.y, radio: f.radio, tope: f.tope })) };
      }
      const fallo = guardarInterruptor(cambios);
      if (fallo) return rechazar(e, fallo);
      lista = nuevos; encendido = true; montar();
      api.emit("encendido", { activa: true }, "all");
      for (const p of api.players()) decirTuyo(p);
      api.log(`[espacios] ${quien} enciende los espacios (${lista.length})`);
    } else {
      const fallo = guardarInterruptor({ activa: false });
      if (fallo) return rechazar(e, fallo);
      encendido = false; desmontar();
      api.emit("encendido", { activa: false }, "all");
      for (const p of api.players()) decirTuyo(p);
      api.log(`[espacios] ${quien} apaga los espacios (dueños, invitados y cosas se guardan)`);
    }
  }));

  /** The space `id` as the caller's order needs it: it exists, or the reason it does not. */
  const buscar = (e: number, id: string): EspacioFichero | null => {
    const f = fichero(id);
    if (!f) rechazar(e, tx("no_hay", { id: cortar(id, 16), resto: lista.length ? tx("los_hay", { ids: lista.map((x) => x.id).join(", ") }) : tx("sin_espacios") }));
    return f ?? null;
  };
  /** The space `id` when the caller is its owner, else null (and the reason told). */
  const propio = (e: number, id: string): { f: EspacioFichero; g: Guardado } | null => {
    const f = buscar(e, id); if (!f) return null;
    const g = guardado(f);
    if (!g.d) { rechazar(e, tx("sin_dueno", { id: f.id })); return null; }
    if (!esDueno(e, g)) { rechazar(e, tx("no_es_tuyo", { id: f.id })); return null; }
    return { f, g };
  };
  const dentroDe = (e: number, f: EspacioFichero) => { const p = api.position(e); return !!p && Math.hypot(p.x - f.x, p.z - f.z) <= f.radio; };

  on("asignar", (e, m) => {
    if (!dirige(e)) return rechazar(e, tx("no_dirige"));
    const f = buscar(e, String(m.id ?? "")); if (!f) return;
    const dest = Number(m.quien), w = quienEs(dest);
    if (!api.players().includes(dest) || !w) return rechazar(e, tx("no_conectada"));
    const g = guardado(f);
    if (g.d) return rechazar(e, tx("ya_tiene_dueno", { id: f.id }));
    const otro = lista.find((x) => guardado(x).d === w.id);
    if (otro) return rechazar(e, tx("ya_tiene_espacio", { id: otro.id }));
    g.d = w.id; g.dn = cortar(w.nombre, 48); g.inv = []; g.c = []; g.sig = 1; g.nom = f.nombre;
    guardar(f); cambio(f, "asignado");
    api.emit("concedido", { id: f.id, texto: cortar(`Te han dado un espacio propio: ${f.id}. Es privado. Puedes ponerle nombre, invitar a gente y colocar cosas.`, 160) }, { to: dest });
    if (dest !== e) aviso(e, f.id, `${f.id} es ahora de ${cortar(w.nombre, 48)}.`);
    api.log(`${f.id} asignado`);
  });
  on("liberar", (e, m) => {
    if (!dirige(e)) return rechazar(e, tx("no_dirige"));
    const f = buscar(e, String(m.id ?? "")); if (!f) return;
    const g = guardado(f);
    if (!g.d) return rechazar(e, tx("ya_libre", { id: f.id }));
    const hubo = g.c.length, antes = g.d;
    datos.set(f.id, leerGuardado(undefined, f.nombre));
    guardar(f); cambio(f, "liberado"); avisarDueno(antes);
    aviso(e, f.id, `${f.id} vuelve a estar libre${hubo ? ` y se vaciaron ${hubo} objetos` : ""}.`);
    api.log(`${f.id} liberado`);
  });
  const nombrar = (e: number, id: string, texto: unknown) => {
    const p = propio(e, id); if (!p) return;
    const nombre = cortar(texto, 40);
    if (!nombre) return rechazar(e, tx("pide_nombre"));
    p.g.nom = nombre; guardar(p.f);
    aviso(e, p.f.id, `Tu espacio se llama ahora ${nombre}.`);
  };
  const invitar = (e: number, id: string, dest: number) => {
    const p = propio(e, id); if (!p) return;
    const w = quienEs(dest);
    if (!api.players().includes(dest) || !w) return rechazar(e, tx("invitar_no_conectada"));
    if (w.id === p.g.d) return rechazar(e, tx("eres_el_dueno"));
    if (p.g.inv.some(([i]) => i === w.id)) return rechazar(e, tx("ya_invitada", { nombre: cortar(w.nombre, 48) }));
    if (p.g.inv.length >= ESPACIO_INVITADOS_MAX) return rechazar(e, tx("lista_llena", { max: ESPACIO_INVITADOS_MAX }));
    p.g.inv.push([w.id, cortar(w.nombre, 48)]); guardar(p.f); cambio(p.f, "invitado");
    aviso(e, p.f.id, `${cortar(w.nombre, 48)} puede entrar en tu espacio.`);
    api.emit("concedido", { id: p.f.id, texto: cortar(`${cortar(p.g.dn, 48)} te ha invitado a su espacio ${p.f.id}. Entra con la orden entrar.`, 160) }, { to: dest });
  };
  const quitar = (e: number, id: string, texto: unknown) => {
    const p = propio(e, id); if (!p) return;
    const n = cortar(texto, 48).toLowerCase(), antes = p.g.inv.length;
    p.g.inv = p.g.inv.filter(([, nombre]) => nombre.toLowerCase() !== n);
    if (p.g.inv.length === antes) return rechazar(e, tx("no_invitado", { nombre: cortar(texto, 48) }));
    guardar(p.f); cambio(p.f, "invitado");
    aviso(e, p.f.id, `${cortar(texto, 48)} ya no está en la lista de invitados.`);
  };
  on("nombrar", (e, m) => nombrar(e, String(m.id ?? ""), m.nombre));
  on("invitar", (e, m) => invitar(e, String(m.id ?? ""), Number(m.quien)));
  on("quitar", (e, m) => quitar(e, String(m.id ?? ""), m.nombre));
  const entrar = (e: number, id: string) => {
    const f = buscar(e, id); if (!f) return;
    const g = guardado(f);
    if (!permitido(e, g)) return rechazar(e, tx("privado", { id: f.id }));
    const p = api.teletransportar(e, { x: f.x, y: f.y ?? 0, z: f.z });
    if (!p) return rechazar(e, tx("sin_sitio"));
    aviso(e, f.id, `Has entrado en ${cortar(g.nom || f.nombre, 40)}.`);
  };
  on("entrar", (e, m) => entrar(e, String(m.id ?? "")));
  on("colocar", (e, m) => {
    const p = propio(e, String(m.id ?? "")); if (!p) return;
    if (!dentroDe(e, p.f)) return rechazar(e, tx("colocar_dentro"));
    const tipo = String(m.tipo ?? "");
    const r = puedeColocar({ cx: cm(p.f.x), cz: cm(p.f.z), radio: cm(p.f.radio), tope: tope(p.f) }, p.g.c, tipos, tipo, cm(Number(m.x)), cm(Number(m.z)), Number(m.sobre));
    if (!r.ok) return rechazar(e, r.motivo);
    const n = p.g.sig++;
    p.g.c.push({ n, t: tipo, x: cm(Number(m.x)), z: cm(Number(m.z)), y: r.y, s: Number(m.sobre) });
    guardar(p.f); cambio(p.f, "colocado");
    aviso(e, p.f.id, `Has colocado ${tipo} número ${n} (${p.g.c.length} de ${tope(p.f)}).`);
  });
  on("retirar", (e, m) => {
    const p = propio(e, String(m.id ?? "")); if (!p) return;
    const n = Number(m.n), r = puedeRetirar(p.g.c, n);
    if (!r.ok) return rechazar(e, r.motivo);
    p.g.c = p.g.c.filter((c) => c.n !== n);
    guardar(p.f); cambio(p.f, "retirado");
    aviso(e, p.f.id, `Has retirado la cosa número ${n} (${p.g.c.length} de ${tope(p.f)}).`);
  });
  const mirar = (e: number, id: string) => {
    const f = buscar(e, id); if (!f) return;
    const g = guardado(f);
    if (!g.d) return aviso(e, f.id, `${f.id} está libre: sin dueño, invitados ni cosas.`);
    if (!esDueno(e, g) && !dirige(e)) return rechazar(e, tx("mirar_privado", { id: f.id }));
    const inv = g.inv.length ? g.inv.map(([, n]) => n).join(", ") : "nadie";
    const cosas = g.c.length ? g.c.map((c) => `${c.n} ${c.t}${c.s ? ` sobre ${c.s}` : ""}`).join("; ") : "nada";
    aviso(e, f.id, `${cortar(g.nom, 40)}. Invitados: ${inv}. Cosas (${g.c.length} de ${tope(f)}): ${cosas}.`);
  };
  on("mirar", (e, m) => mirar(e, String(m.id ?? "")));

  // Privacy: once a second, whoever is inside an owned space without the right is put back just outside its edge.
  api.onTick((t) => {
    if (!encendido || t % PASO_TICKS !== 0) return;
    for (const f of lista) {
      const g = guardado(f);
      if (!g.d) continue;
      for (const e of api.overlapSphere(f.x, f.y ?? 0, f.z, f.radio)) {
        if (permitido(e, g)) continue;
        const p = api.position(e); if (!p) continue;
        let dx = p.x - f.x, dz = p.z - f.z; const d = Math.hypot(dx, dz);
        if (d < 0.01) { dx = 1; dz = 0; } else { dx /= d; dz /= d; }
        const fuera = f.radio + 1.5;
        api.ordenar(e, { cerca: { x: f.x + dx * fuera, y: p.y, z: f.z + dz * fuera } });
        rechazar(e, tx("privado", { id: f.id }));
      }
    }
  });

  // The chat (a keyboard, VR included): /espacio · /espacio <id> entrar|mirar|nombre <texto>|invitar <persona>|quitar <nombre>
  api.listen("chat", "orden", (m) => {
    const t = String(m.texto ?? "").trim().split(/\s+/), from = Number(m.quien);
    if ((t[0] ?? "").toLowerCase() !== "espacio") return false;
    if (!encendido) { rechazar(from, tx("apagado")); return true; }
    const w = quienEs(from);
    const mio = lista.find((f) => w && guardado(f).d === w.id);
    const id = (t[1] ?? "").toLowerCase() || mio?.id || "";
    if (!id) { rechazar(from, tx("escribe_espacio", { ids: lista.map((f) => f.id).join(", ") || tx("ninguno_aqui") })); return true; }
    const verbo = (t[2] ?? "mirar").toLowerCase(), resto = t.slice(3).join(" ");
    if (verbo === "entrar") entrar(from, id);
    else if (verbo === "mirar") mirar(from, id);
    else if (verbo === "nombre") nombrar(from, id, resto);
    else if (verbo === "quitar") quitar(from, id, resto);
    else if (verbo === "invitar") {
      const q = resto.toLowerCase();
      const cerca = api.players().filter((e2) => e2 !== from && quienEs(e2)?.nombre.toLowerCase().startsWith(q));
      if (!q) rechazar(from, tx("escribe_invitar", { id }));
      else if (cerca.length !== 1) rechazar(from, cerca.length ? tx("varias") : tx("nadie_llamado", { nombre: cortar(resto, 48) }));
      else invitar(from, id, cerca[0]);
    } else rechazar(from, tx("ordenes"));
    return true;
  });
}, enMundo);

export default crearEspacios();
