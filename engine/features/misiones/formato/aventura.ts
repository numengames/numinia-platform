// The whole adventure: each file read, then the references between them checked.
import type { Issue, Result } from "../../../packages/core/src/index.ts";
import biblioteca from "../../objetos/biblioteca.json" with { type: "json" };
import { parse } from "./comprobaciones.ts";
import type { Condicion, Fichero } from "./comun.ts";
import { leerCosa } from "./cosa.ts";
import type { Cosa } from "./cosa.ts";
import { cosasDe, leerMision } from "./mision.ts";
import type { Mision } from "./mision.ts";
import { leerPnj } from "./pnj.ts";
import type { Dialogo, Pnj } from "./pnj.ts";
import { leerSecuencia } from "./secuencia.ts";
import type { Secuencia } from "./secuencia.ts";
import { IDIOMA_MISIONES } from "./textos.ts";

export type Aventura = {
  misiones: Map<string, Mision>; pnjs: Map<string, Pnj>; cosas: Map<string, Cosa>;
  /** U14 (5): the scripted moments its steps may play (secuencia@1). */
  secuencias: Map<string, Secuencia>;
  /** Who offers each quest (people whose tree has dar_mision for it). */
  dadores: Map<string, string[]>;
  /** Per person, the quests whose habla_con / recibe / entrega step completes only through an explicit option
   * (avanzar_paso / entregar); for any other quest, talking to that person completes those steps by itself. */
  explicitos: Map<string, { avanza: Set<string>; entrega: Set<string> }>;
  /** entorno/misiones.json `todas_al_entrar`: every quest is in the book from the moment you come in, without talking to anybody. */
  todasAlEntrar?: boolean;
};


// ---------- the whole adventure: each file, then the references between them ----------
const conFichero = (f: string, is: Issue[]) => is.map((i) => ({ path: i.path ? `${f}: ${i.path}` : f, message: i.message }));

/** P3: does some option of this thing's conversation advance that quest (the way a `usa` step on it is done)? */
const avanzaDeCosa = (c: Cosa, mision: string): boolean =>
  !!c.dialogo && Object.values(c.dialogo.nodos).some((nodo) => nodo.opciones.some((op) => op.accion?.tipo === "avanzar_paso" && op.accion.mision === mision));

/** A conversation (a person's, or, P3, a thing's) against the quests and things that exist: every condition names a real quest,
 * step and thing; every action a real quest. `dueño` = the person's or thing's id: an avanzar_paso needs a step that is
 * said to that person (habla_con, recibe) or uses that thing (usa); an entregar, a step that delivers to that person. */
function revisaDialogo(d: Dialogo, base: string, dueño: string, cosa: boolean, misiones: Map<string, Mision>, cosas: Map<string, Cosa>, is: Issue[], hay: (m: Map<string, unknown>) => string): void {
  const revisa = (cs: Condicion[], at: string) => cs.forEach((c, i) => {
    const m = misiones.get(c.mision), p = cs.length > 1 ? `${at}[${i}]` : at;
    if (!m) { is.push({ path: `${p}.mision`, message: `no hay ninguna misión «${c.mision}» (hay: ${hay(misiones)})` }); return; }
    if (c.paso && !m.pasos.some((s) => s.id === c.paso)) is.push({ path: `${p}.paso`, message: `la misión «${m.id}» no tiene ningún paso «${c.paso}» (tiene: ${m.pasos.map((s) => s.id).join(", ")})` });
    if (c.tiene && !cosas.has(c.tiene)) is.push({ path: `${p}.tiene`, message: `no hay ninguna cosa «${c.tiene}»` });
  });
  d.entradas.forEach((e, i) => revisa(e.si, `${base}.entradas[${i}].si`));
  for (const [k, nodo] of Object.entries(d.nodos)) nodo.opciones.forEach((op, i) => {
    const at = `${base}.nodos.${k}.opciones[${i}]`;
    revisa(op.si, `${at}.si`);
    const ac = op.accion;
    if (!ac || ac.tipo === "despedir") return;
    const m = misiones.get(ac.mision);
    if (!m) return void is.push({ path: `${at}.accion.mision`, message: `no hay ninguna misión «${ac.mision}» (hay: ${hay(misiones)})` });
    if (ac.tipo === "avanzar_paso" && cosa && !m.pasos.some((s) => s.tipo === "usa" && s.cosa === dueño)) is.push({ path: `${at}.accion`, message: `la misión «${m.id}» no tiene ningún paso usa con «${dueño}» (una opción de una cosa solo cuenta el paso que la usa)` });
    if (ac.tipo === "avanzar_paso" && !cosa && !m.pasos.some((s) => (s.tipo === "habla_con" || s.tipo === "recibe") && s.pnj === dueño)) is.push({ path: `${at}.accion`, message: `la misión «${m.id}» no tiene ningún paso habla_con ni recibe con «${dueño}»` });
    if (ac.tipo === "entregar" && !m.pasos.some((s) => s.tipo === "entrega" && s.pnj === dueño)) is.push({ path: `${at}.accion`, message: `la misión «${m.id}» no tiene ningún paso entrega a «${dueño}»` });
  });
}

/** Load an adventure from its files. What has problems is left out (and said, with its file and path); the rest loads.
 * U14 (5): `secuencias` (secuencia@1, optional) and `o.modelo`, when the caller can tell whether this server has a .glb
 * (the server: api.activo; tools/aventura.ts: the library and the world's datos/activos/): a sequence whose model is
 * not there does not load. Y3: `o.objetos` = the ids of the valid objeto@1 the adventure defines (inventario's leerCatalogo): a
 * `coge` whose `otorga` names another one does not load; without it (tests, tools that cannot read the catalogue) that is not checked. */
export function cargarAventura(f: { misiones: Fichero[]; pnj: Fichero[]; cosas: Fichero[]; secuencias?: Fichero[] }, o: { modelo?: (sha256: string) => boolean; objetos?: ReadonlySet<string>; idioma?: string } = {}): { aventura: Aventura; issues: Issue[] } {
  const issues: Issue[] = [];
  const leer = <T extends { id: string }>(fs: Fichero[], fn: (v: unknown) => Result<T>, into: Map<string, T>) => {
    for (const x of fs) {
      if (!x.fichero.endsWith(".json")) continue; // notes (.md, .txt) live next to the data and are not read
      const is: Issue[] = [];
      const v = parse(x, is);
      const r = is.length ? null : fn(v);
      if (!r) { issues.push(...conFichero(x.fichero, is)); continue; }
      if (!r.ok) { issues.push(...conFichero(x.fichero, r.issues)); continue; }
      if (into.has(r.value.id)) { issues.push({ path: `${x.fichero}: id`, message: `«${r.value.id}» ya está en otro fichero; uso el primero` }); continue; }
      into.set(r.value.id, r.value);
    }
  };
  const misiones = new Map<string, Mision>(), pnjs = new Map<string, Pnj>(), cosas = new Map<string, Cosa>();
  const idioma = o.idioma ?? IDIOMA_MISIONES; // the world's language (the defaults the files do not say); omitted = Spanish
  leer(f.misiones, (v) => leerMision(v, idioma), misiones);
  leer(f.pnj, leerPnj, pnjs);
  leer(f.cosas, (v) => leerCosa(v, idioma), cosas);
  const hay = (m: Map<string, unknown>) => [...m.keys()].join(", ") || "ninguna";
  // U14 (5): the scripted moments, and the models they show (only this server's: a page would load nothing)
  const secuencias = new Map<string, Secuencia>();
  leer(f.secuencias ?? [], leerSecuencia, secuencias);
  const casa = biblioteca.modelos.map((m) => m.id).join(", ");
  if (o.modelo) for (const s of [...secuencias.values()]) {
    const is: Issue[] = [];
    s.pistas.forEach((p, i) => { if (p.tipo === "muestra" && !o.modelo!(p.modelo)) is.push({ path: `pistas[${i}].modelo`, message: `el servidor no tiene ningún .glb con ese sha256: súbelo (arrástralo al mundo, con permiso de construir) o cópialo como datos/activos/<sha256>.glb; los de la casa (${casa}) tienen su sha256 en features/objetos/biblioteca.json` }); });
    if (is.length) { issues.push(...conFichero(`secuencias/${s.id}`, is)); secuencias.delete(s.id); }
  }
  // references, until nothing more falls (a dropped person can make a quest impossible, and the other way round)
  for (let vuelta = 0; vuelta < 4; vuelta++) {
    let cae = false;
    for (const s of [...secuencias.values()]) { // U14 (5): the people a sequence moves or follows
      const is: Issue[] = [];
      s.pistas.forEach((p, i) => { if ((p.tipo === "mueve" || (p.tipo === "muestra" && p.pnj)) && !pnjs.has(p.pnj)) is.push({ path: `pistas[${i}].pnj`, message: `no hay ningún pnj «${p.pnj}» (hay: ${hay(pnjs)})` }); });
      if (is.length) { issues.push(...conFichero(`secuencias/${s.id}`, is)); secuencias.delete(s.id); cae = true; }
    }
    for (const m of [...misiones.values()]) {
      const is: Issue[] = [];
      for (const r of m.requisitos.misiones) if (!misiones.has(r)) is.push({ path: "requisitos.misiones", message: `no hay ninguna misión «${r}» (hay: ${hay(misiones)})` });
      m.pasos.forEach((p, i) => {
        const at = `pasos[${i}]`;
        if ((p.tipo === "habla_con" || p.tipo === "recibe" || p.tipo === "entrega") && !pnjs.has(p.pnj)) is.push({ path: `${at}.pnj`, message: `no hay ningún pnj «${p.pnj}» (hay: ${hay(pnjs)})` });
        cosasDe(p).forEach((c, j) => {
          const donde = "cosas" in p ? `${at}.cosas[${j}]` : `${at}.cosa`;
          if (!cosas.has(c)) is.push({ path: donde, message: `no hay ninguna cosa «${c}» (hay: ${hay(cosas)})` });
          else if (p.tipo === "entrega" && !m.pasos.slice(0, i).some((q) => (q.tipo === "coge" || q.tipo === "recibe") && q.cosa === c)) is.push({ path: donde, message: `para entregar «${c}» antes hay que tenerla: pon delante un paso coge (la coge) o recibe (alguien se la da) con esa cosa` });
          else if (p.tipo === "marca" && !cosas.get(c)?.marcable) is.push({ path: donde, message: `«${c}» no se puede marcar: añada "marcable": true a cosas/${c}.json (o quítela de la lista de este paso)` });
        });
        if (p.tipo === "usa" && cosas.get(p.cosa)?.dialogo && !avanzaDeCosa(cosas.get(p.cosa)!, m.id)) is.push({ path: `${at}.cosa`, message: `«${p.cosa}» se inspecciona (tiene diálogo) y un paso usa se cumple con una opción {"accion": {"tipo": "avanzar_paso", "mision": "${m.id}"}} de ese diálogo: añádala a algún nodo de cosas/${p.cosa}.json` });
        if (p.tipo === "coge" && p.otorga !== undefined && o.objetos && !o.objetos.has(p.otorga)) is.push({ path: `${at}.otorga`, message: `la aventura no define ningún objeto «${p.otorga}» (hay: ${[...o.objetos].join(", ") || "ninguno"}; van en objetos/<id>.json, formato objeto@1, y tienen que ser válidos)` });
        if (p.secuencia && !secuencias.has(p.secuencia)) is.push({ path: `${at}.secuencia`, message: `no hay ninguna secuencia «${p.secuencia}» (hay: ${hay(secuencias)}; van en secuencias/<id>.json)` });
      });
      if (is.length) { issues.push(...conFichero(`misiones/${m.id}`, is)); misiones.delete(m.id); cae = true; }
    }
    for (const c of [...cosas.values()]) { // P3: a thing's conversation is checked like a person's, with the actions a thing can have
      if (!c.dialogo) continue;
      const is: Issue[] = [];
      if (pnjs.has(c.id)) is.push({ path: "id", message: `«${c.id}» ya es una persona: la cosa con diálogo y la persona no pueden llamarse igual (hablan por el mismo canal)` });
      if (c.marcable) for (const [k, nodo] of Object.entries(c.dialogo.nodos)) if (nodo.opciones.length > 2) is.push({ path: `dialogo.nodos.${k}.opciones`, message: `una cosa marcable añade a cada nodo sus dos botones («${c.marcable.marcar}» / «${c.marcable.desechar}») y caben 4 en total: deje en este nodo 2 opciones como mucho (hoy ${nodo.opciones.length})` }); // P4
      revisaDialogo(c.dialogo, "dialogo", c.id, true, misiones, cosas, is, hay);
      if (is.length) { issues.push(...conFichero(`cosas/${c.id}`, is)); cosas.delete(c.id); cae = true; }
    }
    for (const n of [...pnjs.values()]) {
      const is: Issue[] = [];
      revisaDialogo(n.dialogo, "dialogo", n.id, false, misiones, cosas, is, hay);
      const revisa = (cs: Condicion[], at: string) => cs.forEach((c, i) => {
        const m = misiones.get(c.mision), p = cs.length > 1 ? `${at}[${i}]` : at;
        if (!m) { is.push({ path: `${p}.mision`, message: `no hay ninguna misión «${c.mision}» (hay: ${hay(misiones)})` }); return; }
        if (c.paso && !m.pasos.some((s) => s.id === c.paso)) is.push({ path: `${p}.paso`, message: `la misión «${m.id}» no tiene ningún paso «${c.paso}» (tiene: ${m.pasos.map((s) => s.id).join(", ")})` });
        if (c.tiene && !cosas.has(c.tiene)) is.push({ path: `${p}.tiene`, message: `no hay ninguna cosa «${c.tiene}»` });
      });
      n.posiciones.forEach((l, i) => revisa(l.si, `posiciones[${i}].si`)); // P2: where it stands, by quests
      if (is.length) { issues.push(...conFichero(`pnj/${n.id}`, is)); pnjs.delete(n.id); cae = true; }
    }
    if (!cae) break;
  }
  // derived: who gives which quest, and which steps complete only through an explicit option
  const dadores = new Map<string, string[]>(), explicitos = new Map<string, { avanza: Set<string>; entrega: Set<string> }>();
  for (const n of pnjs.values()) {
    const x = { avanza: new Set<string>(), entrega: new Set<string>() };
    for (const nodo of Object.values(n.dialogo.nodos)) for (const op of nodo.opciones) {
      const ac = op.accion;
      if (!ac || ac.tipo === "despedir") continue;
      if (ac.tipo === "dar_mision") { const l = dadores.get(ac.mision) ?? []; if (!l.includes(n.id)) l.push(n.id); dadores.set(ac.mision, l); }
      if (ac.tipo === "avanzar_paso") x.avanza.add(ac.mision);
      if (ac.tipo === "entregar") x.entrega.add(ac.mision);
    }
    explicitos.set(n.id, x);
  }
  return { aventura: { misiones, pnjs, cosas, secuencias, dadores, explicitos }, issues };
}
