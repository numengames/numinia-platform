// disparadores — live editing of the cable: the verbs that create, edit, switch, lock and delete a trigger, and the
// undo step each accepted change leaves on its author's pile (`conPaso`).
import type { Msg, Paso, ServerApi } from "../../packages/feature/src/index.ts";
import { DISPARADORES_MAX, RECEPTORES_JSON_MAX_BYTES, RECEPTORES_MAX } from "./feature.ts";
import { ID_RE, leerDisparador, leerReceptor, serializarDisparador, sinEsperaInicial } from "./esquema.ts";
import type { Disparador, Receptor } from "./esquema.ts";
import type { Autoria } from "./autoria.ts";
import { cortar } from "../valores.ts";

/** What the editing verbs take from the running cable (server.ts): its tables and the ways to change them. */
export type ContextoEdicion = {
  api: ServerApi; lang: string; candado: string; autoria: Autoria;
  tx: (clave: string, vars?: Record<string, string | number>) => string;
  opts: { escribir?: (disparadores: Disparador[]) => void };
  lista: Map<string, Disparador>; agotados: Set<string>; dentro: Map<string, Set<number>>;
  montar: (d: Disparador) => boolean; desmontar: (d: Disparador) => void;
  poner: (d: Disparador, cambio: Msg) => void; cancelarPendientes: (id: string) => void;
  guardar: (id: string) => void; nombreDe: (e: number) => string;
};

/** Register the editing verbs. Returns `conPaso`, for the other ways a cable gets made (decir.ts). */
export const montarEdicion = ({ api, lang, candado, autoria, tx, opts, lista, agotados, dentro, montar, desmontar, poner, cancelarPendientes, guardar, nombreDe }: ContextoEdicion) => {
  const { ajeno, firmaDe, dejarFirma, firmar, deOtro, olvidados } = autoria;

  // ---- A07-M11: every live change of a cable goes on its author's undo pile --------------------------------------
  const marcas = new Map<string, object>(); // cable → the change it carries now: tells «somebody changed it since»
  const foto = (id: string): Disparador | undefined => structuredClone(lista.get(id));
  const escrito = (d: Disparador | undefined) => (d ? JSON.stringify(serializarDisparador(d)) : "");
  /** Put the cables back in the order the file had (re-mounting moves one to the end). */
  const ordenar = (orden: readonly string[]) => {
    const todos = [...lista], sitio = (id: string) => (orden.indexOf(id) + 1 || orden.length + 1);
    todos.sort((a, b) => sitio(a[0]) - sitio(b[0]));
    lista.clear(); for (const [k, v] of todos) lista.set(k, v);
  };
  /** Turn the cable into `destino` (undefined = gone). "" = done; else why not, and nothing changed. */
  const poneComo = (e: number, id: string, destino: Disparador | undefined, orden: readonly string[]): string => {
    if (!api.puede(e, "construir")) return tx("no_construye_editar");
    const d = lista.get(id);
    if (d?.bloqueada && !(destino && !destino.bloqueada)) return candado;
    if (d && deOtro(e, id)) return tx("cable_de_otro");
    if (ajeno(e, ...[d, destino].flatMap((x) => (x ? [x.receptores, x.alSalir] : [])))) return tx("cable_ajeno");
    if (!d && lista.size >= DISPARADORES_MAX) return tx("cables_tope", { max: DISPARADORES_MAX });
    const usos = Number(api.state.get(id)?.usos ?? 0), gastado = agotados.has(id);
    const sinBanderas = (x: Disparador) => escrito({ ...x, activa: true, bloqueada: false });
    const soloBanderas = !!d && !!destino && sinBanderas(d) === sinBanderas(destino);
    if (d) desmontar(d);
    if (destino) {
      const nuevo = structuredClone(destino);
      if (!montar(nuevo)) { if (d) montar(d); ordenar(orden); return tx("no_pude_cambiar", { id }); }
      if (soloBanderas && gastado) agotados.add(id);
      poner(nuevo, { usos, agotado: agotados.has(id), alcance: nuevo.activa === false || agotados.has(id) ? 0 : nuevo.alcance });
    } else api.state.delete(id);
    cancelarPendientes(id);
    ordenar(orden);
    guardar(id);
    return "";
  };
  /** Run one of the cable verbs and, if it changed the cable, leave the step on the person's pile. */
  const conPaso = (idDe: (m: Msg) => string, verbo: (e: number, m: Msg) => unknown) => (e: number, m: Msg) => {
    const id = idDe(m), antes = foto(id), firmaAntes = firmaDe(id), ordenAntes = [...lista.keys()];
    verbo(e, m);
    const despues = foto(id), firmaDespues = firmaDe(id), ordenDespues = [...lista.keys()];
    if (escrito(antes) === escrito(despues)) return;
    const previa = marcas.get(id), mia = {};
    marcas.set(id, mia);
    const paso: Paso = {
      volver: (quien, rehacer) => {
        const esperado = rehacer ? antes : despues, destino = rehacer ? despues : antes;
        if (marcas.get(id) !== (rehacer ? previa : mia) || escrito(lista.get(id)) !== escrito(esperado)) {
          paso.porQue = tx(rehacer ? "no_rehago" : "no_deshago", { id });
          api.rechazar(quien, paso.porQue);
          return "caducado";
        }
        const motivo = poneComo(quien, id, destino, rehacer ? ordenDespues : ordenAntes);
        if (motivo) { paso.porQue = motivo; api.rechazar(quien, motivo); return "no"; }
        const f = destino ? (rehacer ? firmaDespues : firmaAntes) : undefined; // a cable that comes back comes back with its author
        dejarFirma(id, f?.autor && olvidados.has(f.autor) ? { ...f, autor: null } : f);
        const m2 = rehacer ? mia : previa;
        if (m2) marcas.set(id, m2); else marcas.delete(id);
        return "hecho";
      },
    };
    api.apuntarPaso(e, paso);
  };
  const elCable = (m: Msg) => String(m.disparador ?? "");

  // D-041 historias 5-6 (edición viva del cable): quien tiene permiso de construir reemplaza en vivo los receptores
  // de un disparador que ya existe. Cada receptor se valida igual que al leer disparadores.json (leerReceptor); un
  // cambio aceptado actualiza el estado (lo ve todo el mundo, igual que la lista de la vista de constructor) y, si
  // el mundo trae un escritor de ficheros, reescribe disparadores.json para que sobreviva a un reinicio.
  api.on("editarReceptores", conPaso(elCable, (e, m) => {
    if (!api.puede(e, "construir")) return api.rechazar(e, tx("no_construye_editar_receptores"));
    const id = String(m.disparador ?? ""), d = lista.get(id);
    if (!d) return api.rechazar(e, tx("no_hay_editar", { id: cortar(id, 16) }));
    if (d.bloqueada) return api.rechazar(e, candado);
    if (deOtro(e, id)) return api.rechazar(e, tx("cable_de_otro"));
    let crudo: unknown;
    try { crudo = JSON.parse(String(m.receptores ?? "")); }
    catch { return api.rechazar(e, tx("receptores_json")); }
    if (!Array.isArray(crudo) || crudo.length === 0) return api.rechazar(e, tx("receptores_lista"));
    if (crudo.length > RECEPTORES_MAX) return api.rechazar(e, tx("receptores_mas", { max: RECEPTORES_MAX }));
    const receptores: Receptor[] = [];
    for (const [i, r] of crudo.entries()) {
      const leido = leerReceptor(r, lang);
      if (typeof leido === "string") return api.rechazar(e, tx("receptor_n_corto", { n: i + 1, motivo: leido }));
      receptores.push(leido);
    }
    receptores.splice(0, receptores.length, ...sinEsperaInicial(receptores));
    if (ajeno(e, receptores, d.alSalir)) return api.rechazar(e, tx("cable_ajeno"));
    const codificado = JSON.stringify(receptores);
    if (new TextEncoder().encode(codificado).length > RECEPTORES_JSON_MAX_BYTES) return api.rechazar(e, tx("receptores_grande", { max: RECEPTORES_JSON_MAX_BYTES }));
    d.receptores = receptores;
    cancelarPendientes(d.id);   // the old chain's waiting steps do not survive its rewrite
    poner(d, { receptores: codificado });
    api.emit("editado", { disparador: d.id }, { to: e }); api.emit("hizo", { quien: e, disparador: d.id, accion: "editado" }, "server");
    api.log(`«${d.id}»: ${nombreDe(e)} edita sus receptores en vivo (${receptores.length})`);
    try { opts.escribir?.(Array.from(lista.values())); }
    catch (err) { api.log(`«${d.id}»: el cambio se aplicó pero no pude escribir disparadores.json: ${(err as Error).message}`); }
  }));

  // Change only the requested flag. Do not remount: uses, cooldowns and spent buttons survive a switch.
  for (const verbo of ["bloquear", "activar"] as const) api.on(verbo, conPaso(elCable, (e, m) => {
    if (!api.puede(e, "construir")) return api.rechazar(e, tx("no_construye_editar"));
    const id = String(m.disparador), d = lista.get(id);
    if (!d) return api.rechazar(e, tx("no_hay_cable_editar", { id: cortar(id, 16) }));
    if (d.bloqueada && verbo !== "bloquear") return api.rechazar(e, candado);
    const campo = verbo === "bloquear" ? "bloqueada" : "activa";
    const si = m.si === true;
    if ((d[campo] ?? (campo === "activa")) === si) return;
    if (deOtro(e, id)) return api.rechazar(e, tx("cable_de_otro"));
    if (ajeno(e, d.receptores, d.alSalir)) return api.rechazar(e, tx("cable_ajeno"));
    d[campo] = si;
    if (campo === "activa" && d.tipo === "zona") {
      if (si) dentro.set(id, new Set());
      else dentro.delete(id); // no delayed al_salir on leave, disconnect or re-enable
    }
    poner(d, { [campo]: si, alcance: d.activa === false || agotados.has(id) ? 0 : d.alcance });
    guardar(id);
  }));

  // Historia A (cable sin JSON): crear y borrar disparadores enteros en vivo. Solo con permiso de construir. El
  // servidor decide: la línea nueva pasa por el MISMO lector que lee disparadores.json (leerDisparador), así que
  // vale exactamente lo que valdría escrito a mano; aquí solo se añaden los topes del mundo (64, id único).
  api.on("crearDisparador", conPaso(elCable, (e, m) => {
    if (!api.puede(e, "construir")) return api.rechazar(e, tx("no_construye_crear"));
    const id = String(m.disparador ?? "");
    if (!ID_RE.test(id)) return api.rechazar(e, tx("id_uso", { id: cortar(id, 16) }));
    if (lista.get(id)?.bloqueada) return api.rechazar(e, candado);
    if (lista.has(id)) return api.rechazar(e, tx("cable_ya", { id }));
    if (lista.size >= DISPARADORES_MAX) return api.rechazar(e, tx("cables_tope", { max: DISPARADORES_MAX }));
    let crudo: unknown;
    try { crudo = JSON.parse(String(m.receptores ?? "")); }
    catch { return api.rechazar(e, tx("receptores_json")); }
    if (Array.isArray(crudo) && crudo.length > RECEPTORES_MAX) return api.rechazar(e, tx("receptores_tope", { max: RECEPTORES_MAX }));
    const leido = leerDisparador({ id, nombre: m.nombre, tipo: m.tipo, x: m.x, y: m.y, z: m.z, radio: m.radio, frase: m.frase, senal: m.senal, cooldown: m.cooldown, un_solo_uso: m.unSoloUso === true, invisible: m.invisible === true, receptores: crudo }, lang);
    if (typeof leido === "string") return api.rechazar(e, leido);
    if (new TextEncoder().encode(JSON.stringify(leido.receptores)).length > RECEPTORES_JSON_MAX_BYTES) return api.rechazar(e, tx("receptores_grande", { max: RECEPTORES_JSON_MAX_BYTES }));
    if (ajeno(e, leido.receptores, leido.alSalir)) return api.rechazar(e, tx("cable_ajeno"));
    if (!montar(leido)) return api.rechazar(e, tx("no_pude_crear", { id }));
    firmar(e, id);
    api.emit("creado", { disparador: id }, { to: e }); api.emit("hizo", { quien: e, disparador: id, accion: "creado" }, "server");
    api.log(`«${id}»: ${nombreDe(e)} crea un cable en vivo (${lista.size}/${DISPARADORES_MAX})`);
    guardar(id);
  }));

  api.on("borrarDisparador", conPaso(elCable, (e, m) => {
    if (!api.puede(e, "construir")) return api.rechazar(e, tx("no_construye_borrar"));
    const id = String(m.disparador ?? ""), d = lista.get(id);
    if (!d) return api.rechazar(e, tx("no_hay_cable_borrar", { id: cortar(id, 16) }));
    if (d.bloqueada) return api.rechazar(e, candado);
    if (deOtro(e, id)) return api.rechazar(e, tx("cable_de_otro"));
    desmontar(d); cancelarPendientes(id);
    api.state.delete(id);
    dejarFirma(id, undefined);
    api.emit("borrado", { disparador: id }, { to: e }); api.emit("hizo", { quien: e, disparador: id, accion: "borrado" }, "server");
    api.log(`«${id}»: ${nombreDe(e)} borra un cable en vivo (${lista.size}/${DISPARADORES_MAX})`);
    guardar(id);
  }));

  // Historia C (cable sin JSON): the sentence with blanks saves here, in ONE intent, so a cable is never half-edited.
  // The merged line goes through the same reader as the file (leerDisparador): the page holds no rules. The id, and
  // where the cable stands (unless `mover`), stay; the count of uses stays; cooldown/spent start fresh.
  api.on("editarDisparador", conPaso(elCable, (e, m) => {
    if (!api.puede(e, "construir")) return api.rechazar(e, tx("no_construye_editar"));
    const id = String(m.disparador ?? ""), d = lista.get(id);
    if (!d) return api.rechazar(e, tx("no_hay_cable_editar", { id: cortar(id, 16) }));
    if (d.bloqueada) return api.rechazar(e, candado);
    if (deOtro(e, id)) return api.rechazar(e, tx("cable_de_otro"));
    let crudo: unknown;
    try { crudo = JSON.parse(String(m.receptores ?? "")); }
    catch { return api.rechazar(e, tx("receptores_json")); }
    if (Array.isArray(crudo) && crudo.length > RECEPTORES_MAX) return api.rechazar(e, tx("receptores_tope", { max: RECEPTORES_MAX }));
    const tipo = String(m.tipo ?? "");
    const mover = m.mover === true;
    const radio = tipo === "zona" ? (d.tipo === "zona" ? d.radio : 3) : (d.tipo === "boton" ? d.alcance : 2);
    const leido = leerDisparador({
      id, nombre: m.nombre, tipo, x: mover ? m.x : d.x, y: mover ? m.y : d.y, z: mover ? m.z : d.z, radio,
      frase: d.frase, senal: m.senal, activa: d.activa, cooldown: m.cooldown, un_solo_uso: m.unSoloUso === true, invisible: m.invisible === true, receptores: crudo,
      al_salir: tipo === "zona" && d.alSalir.length ? d.alSalir : undefined, // the page cannot edit what runs on the way out yet: an edit keeps it (a zone turned into a button loses it)
    }, lang);
    if (typeof leido === "string") return api.rechazar(e, leido);
    if (new TextEncoder().encode(JSON.stringify(leido.receptores)).length > RECEPTORES_JSON_MAX_BYTES) return api.rechazar(e, tx("receptores_grande", { max: RECEPTORES_JSON_MAX_BYTES }));
    if (ajeno(e, leido.receptores, leido.alSalir)) return api.rechazar(e, tx("cable_ajeno"));
    const usos = Number(api.state.get(id)?.usos ?? 0);
    desmontar(d);
    if (!montar(leido)) { montar(d); return api.rechazar(e, tx("no_pude_cambiar", { id })); }
    cancelarPendientes(id);   // only once the edit is accepted: a refused edit keeps what was waiting
    if (usos > 0) poner(leido, { usos });
    api.emit("cableEditado", { disparador: id }, { to: e }); api.emit("hizo", { quien: e, disparador: id, accion: "editado" }, "server"); // T4: the sentence's «Guardar» is an edit too (a mission step `edita_cable` listens to `hizo`)
    api.log(`«${id}»: ${nombreDe(e)} edita el cable en vivo`);
    guardar(id);
  }));

  return { conPaso };
};
