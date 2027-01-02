// Absolute poses make reset idempotent and safe across restarts. The world supplies both endpoints.
import { fnv1a } from "../../packages/core/src/index.ts";
import { STORE_KEYS_MAX, type Msg } from "../../packages/feature/src/index.ts";
import type { PrepareSwitch, ScenarioSwitches } from "../scenario-switches.ts";
import { apagadaEn } from "../interruptor.ts";
import { defineSchema, validate } from "../../packages/schema/src/index.ts";
import type { Obra } from "./obra.ts";
import { objetos } from "./feature.ts";
import { textoObjetos } from "./textos.ts";
export const EXPERIMENTOS = "experimentos.json";
const schema = defineSchema("objetos.state", objetos.version, objetos.state!.fields);
const columnas = ["x", "y", "z", "rx", "ry", "rz", "sx", "sy", "sz", "oculto", "volumen", "animar", "solido", "giraEje", "giraVpm"];
const clave = (s: unknown): s is string => typeof s === "string" && /^[a-z0-9_-]{1,16}$/.test(s);
const mandos = ["iniciar", "pausar", "reiniciar", "cerrar"] as const;
type Mando = typeof mandos[number];
export function conectarExperimentos(raw: unknown, { api, puede, suyo, conCaja, idioma, rechazar }: Obra, guardar: (id: string, v: Msg) => void, tras: (id: string) => void, switches?: ScenarioSwitches) {
  if (raw === undefined) return;
  // A block body: this returns nothing whatever `log` returns, so a refused file never leaves a value to be called.
  const error = (path: string): void => { api.log(`${EXPERIMENTOS}${path}: invalid or unavailable group. See docs/extender/experimentos.md`); };
  if (!Array.isArray(raw) || raw.length > 16) return error("");
  const timers = new Set<() => void>();
  const restore: (() => void)[] = [], linked: (() => void)[] = [];
  const waiting = new Set<() => void>();
  const resets: (() => void)[] = [];
  const switchIds = new Set<string>();
  let prepareSwitch: PrepareSwitch | undefined;
  const departures: ((e: number) => void)[] = [];
  const readers = new Set<number>();
  const snapshots: ((e: number) => void)[] = [];
  const usados = new Set<string>(), cables = new Map<string, (e: number) => void>();
  for (const [i, g] of raw.entries()) {
    if (!g || !clave(g.id) || usados.has(g.id) || !Array.isArray(g.piezas) || !g.piezas.length || g.piezas.length > 32 ||
        !mandos.every(k => clave(g[k]) && !cables.has(g[k])) || new Set(mandos.map(k => g[k])).size !== 4) return error(`[${i}]`);
    usados.add(g.id);
    const links = g.movedores === undefined ? [] : g.movedores;
    if (!Array.isArray(links) || links.length > 32) return error(`[${i}].movedores`);
    for (const link of links) {
      if (!link || !clave(link.id) || switchIds.has(link.id) || ![link.base, link.activo].every(s => s === "a" || s === "b")) return error(`[${i}].movedores`);
      switchIds.add(link.id);
    }
    const ids = new Set<string>();
    for (const p of g.piezas) {
      if (!p || !clave(p.id) || ids.has(p.id) || !p.base || !p.activo ||
          ![p.base,p.activo].every(a => typeof a === "object" && !Array.isArray(a) && Object.keys(a).every(k => columnas.includes(k))) ||
          Object.keys(p.base).sort().join() !== Object.keys(p.activo).sort().join()) return error(`[${i}].piezas`);
      ids.add(p.id);
    }
    if (g.duracion !== undefined && (!Number.isInteger(g.duracion) || g.duracion < 1 || g.duracion > 86400)) return error(`[${i}].duracion`);
    const marca = `exp:${g.id}`;
    const config = fnv1a(new TextEncoder().encode(JSON.stringify(g)));
    let phase: Mando | undefined;
    // `remaining`: ticks left when the count last started or stopped. It outlives the operator's session; the operator does not.
    let remaining = 0, owner = -1, started = 0, noted = 0;
    const full = (g.duracion ?? 0) * 20;
    // `resta` is optional and additive: a mark without it, or a server that does not know it, just means a whole new count.
    const note = (mando: Mando, pending: boolean, rest: number) => {
      noted = rest;
      return api.store.set(marca, { config, mando, pending, ...(rest > 0 ? { resta: rest } : {}) });
    };
    function snapshot(e: number) {
      if (!api.puede(e, "construir")) return;
      const { id, iniciar, pausar, reiniciar, cerrar } = g;
      const sinReloj = !!g.duracion && owner === -1 && (phase === "iniciar" || phase === "pausar");
      api.emit("experimento", { id, iniciar, pausar, reiniciar, cerrar, fase: phase ?? "sinDatos", sinReloj }, { to: e });
    }
    snapshots.push(snapshot);
    const publish = () => readers.forEach(snapshot);
    const elapsed = () => (api.tick() - started) >>> 0;
    const left = () => owner !== -1 && phase === "iniciar" ? Math.max(1, remaining - elapsed()) : remaining;
    // Drop the session reference before trying a close. A failed close must not
    // retry every tick or inherit the privileges of a later occupant of this seat.
    function disarm() {
      timers.delete(expire);
      owner = -1;
      remaining = 0;
    }
    function expire() {
      if (elapsed() < remaining) {
        // For a crash: at most 20 notes per count, never more than one per second.
        if (noted - left() >= Math.max(20, g.duracion)) note("iniciar", false, left());
        return;
      }
      const e = owner;
      disarm();
      aplicar(e, "cerrar");
      if (phase === "iniciar") { note("iniciar", false, 0); publish(); } // failed close: the timer is no longer armed
    }
    // An orderly stop closes every session first, so leaving must keep what was left too. Nobody's permission is kept:
    // the count stands still until someone allowed presses start.
    if (g.duracion) departures.push(e => {
      if (owner !== e) return;
      const rest = left();
      if (phase === "iniciar" && rest !== noted) note("iniciar", false, rest);
      disarm();
      remaining = rest;
      publish();
    });

    function endpoint(id: string, current: Msg, pose: Msg) {
      const v = { ...current, ...pose };
      if (pose.solido !== undefined) v.colision = pose.solido ? "caja" : "ninguna";
      if (v.solido && (v.tipo === "sonido" || v.tipo === "trazo" || !api.store.get(`c:${id}`))) return;
      if (pose.solido === false) Object.assign(v, { bx0: 0, by0: 0, bz0: 0, bx1: 0, by1: 0, bz1: 0 });
      const r = validate(schema, conCaja(id, v));
      return r.ok ? r.value : undefined;
    }
    function plan(mando: Mando, e?: number) {
      const moves: (() => void)[] = [];
      for (const link of links) {
        if (e !== undefined && !suyo(e, link.id)) return;
        const move = prepareSwitch?.(link.id, mando === "iniciar" || mando === "pausar" ? link.activo : link.base);
        if (!move) return;
        if (move.changed) moves.push(move.commit);
      }
      const cambios: [string, Msg][] = [];
      for (const p of g.piezas) {
        const o = api.state.get(p.id);
        if (!o || o.fijado || o.emisorObjeto || o.colision === "malla") return;
        if (e !== undefined && (!suyo(e, p.id) || (o.superficieDestino && !suyo(e, String(o.superficieDestino))))) return;
        // Never start a group with an invalid return path. Reset remains usable
        // even if the active endpoint is broken. Pause only owns declared motion.
        const base = endpoint(p.id, o, p.base);
        if (!base) return;
        let next = base;
        if (mando === "iniciar") {
          const active = endpoint(p.id, o, p.activo);
          if (!active) return;
          next = active;
        } else if (mando === "pausar") {
          next = { ...o };
          if (p.activo.animar !== undefined) next.animar = false;
          if (p.activo.giraVpm !== undefined) next.giraVpm = 0;
        }
        // A torn journal may contain the pose but not its height above ground.
        if (e === undefined || Object.keys(next).some(k => next[k] !== o[k])) cambios.push([p.id, next]);
      }
      const missing = cambios.filter(([id]) => api.store.get(`s:${id}`) === undefined).length;
      if (missing && api.store.keys().length + missing + Number(api.store.get(marca) === undefined) > STORE_KEYS_MAX) return;
      return { changed: !!(cambios.length || moves.length), commit(objects: boolean) {
        if (objects) {
          for (const [id,v] of cambios) guardar(id,v);
          for (const [id] of cambios) tras(id);
        }
        for (const move of moves) move();
      } };
    }

    // «Restore the world»: no phase, no clock, linked switches back where they start. Pieces are not written.
    resets.push(() => {
      disarm();
      phase = undefined;
      for (const link of links) prepareSwitch?.(link.id)?.commit();
      publish();
    });

    // The intent precedes all object journal lines. Finish interrupted writes only
    // against the same declaration. Never recreate the operator or replay a button.
    (links.length ? linked : restore).push(function recover() {
      if (phase !== undefined) return; // a newer command replaced the saved one while it waited
      const saved = api.store.get(marca);
      const legacy = typeof saved === "string";
      if (legacy && links.length) return;
      const record = (legacy ? { config, mando: saved, pending: false } : saved) as { config: number; mando: unknown; pending: boolean; resta?: unknown } | undefined;
      if (!record || record.config !== config || typeof record.pending !== "boolean") return;
      const mando = mandos.find(k => k === record.mando);
      if (!mando) return;
      const { resta } = record;
      const rest = (mando === "iniciar" || mando === "pausar") && typeof resta === "number" && Number.isInteger(resta) && resta > 0 && resta <= full ? resta : 0;
      if (record.pending || links.length) {
        const change = plan(mando);
        // Movers switched off is temporary: keep the saved command until they are back.
        if (!change) return links.length && apagadaEn(api, "movedores") ? void waiting.add(recover) : error(`[${i}]`);
        change.commit(record.pending);
        if (record.pending) note(mando, false, rest);
      }
      remaining = noted = rest;
      phase = mando;
      publish();
    });

    function aplicar(e: number, mando: Mando) {
      if (!api.puede(e, "construir") || !puede(e)) return;
      if (mando === "pausar" && phase !== "iniciar") return;
      const text = (key: string) => textoObjetos(api.idiomaDe(e) ?? idioma, `experiment_${key}`, { id: g.id });
      const change = plan(mando, e);
      const rearm = mando === "iniciar" && g.duracion && owner === -1;
      if (change && phase === mando && !change.changed && !rearm) return;
      const rest = mando === "iniciar" ? left() || full : mando === "pausar" ? left() : 0;
      if (!change || !note(mando, true, rest)) {
        error(`[${i}]`);
        rechazar(e, text("unavailable"));
        return;
      }
      change.commit(true);
      if (mando === "iniciar" && g.duracion) {
        if (rearm || phase === "pausar") {
          remaining = rest;
          started = api.tick();
          owner = e;
          timers.add(expire);
        }
      } else if (mando === "pausar") {
        remaining = rest;
        timers.delete(expire);
        if (owner !== -1) owner = e;
      } else disarm();
      phase = mando;
      note(mando, false, rest);
      publish();
      api.emit("aviso", { motivo: text(mando) }, { to: e });
    }
    for (const mando of mandos) cables.set(g[mando], e => aplicar(e,mando));
  }
  api.onLeave(e => { readers.delete(e); for (const leave of departures) leave(e); });
  for (const recover of restore) recover();
  if (linked.length) switches?.connect(prepare => {
    prepareSwitch = prepare;
    for (const recover of linked) recover();
  });
  if (linked.length) api.onTick(() => {
    if (!waiting.size || apagadaEn(api, "movedores")) return;
    for (const recover of waiting) { waiting.delete(recover); recover(); }
  });
  if (departures.length) {
    api.onTick(() => { if (timers.size) for (const tick of timers) tick(); });
  }
  api.listen("disparadores", "senal", m => {
    if (m.persona === true) cables.get(String(m.disparador))?.(Number(m.quien));
  });
  return {
    reader(e: number, allowed: boolean) {
      if (!allowed) { readers.delete(e); return; }
      readers.add(e);
      for (const send of snapshots) send(e);
    },
    /** Only for `reiniciar` (restore the world), after its permission checks. */
    restore() {
      waiting.clear();
      for (const reset of resets) reset();
    },
  };
}
