// objetos — M22, the undo and redo piles of each builder: what goes on them, and the way back.
import type { Msg, Paso } from "../../packages/feature/src/index.ts";
import { SIN_EMISOR, SIN_SUPERFICIE, DESHACER_MAX } from "./feature.ts";
import { emisorDe, mismoSitio } from "./emisor.ts";
import type { Emisores, Suelto } from "./emisor.ts";
import { esHueco } from "./huecos.ts";
import type { Autor, Obra } from "./obra.ts";
import type { escucharFuentes } from "./fuentes-video.ts";

/** M22c: one object's half of a change (what it was before, and who had touched it when it is a delete; `sueltos` = the sounds that came out of it then). */
type Item = { id: string; antes: Msg | null; autor?: Autor; sueltos?: Suelto[]; video?: { archivo: string; sx: number } };
/** M22: a step on the undo stack. M22c: `items` can hold more than one object — a group action (move several,
 * delete several) tagged with the same `lote` folds into ONE entry, so deshacer/rehacer treats it as one step. */
type Cambio = { items: Item[]; tick: number; mover?: boolean; lote?: string; via?: string; paso?: Paso };
const TICK_HZ = 20;
type Quien = { quien: (from: number) => string; viaDe: (from: number) => string | undefined };
/** What the way back needs besides what every verb is handed. */
type Vuelta = Obra & Quien & {
  emisores: Emisores;
  fuentes: ReturnType<typeof escucharFuentes>;
  efectivo: (from: number) => number;
  pilas: Map<string, Cambio[]>;
  rehechos: Map<string, Cambio[]>;
  autorDe: (id: string) => Autor | undefined;
  guardar: (id: string, o: Msg) => void;
  decirTuyos: (e: number, ids: readonly string[]) => void;
  /** Why a video may not be drawn on the mesh it names, or "" (server.ts). */
  mallaNo: (from: number, id: string, o: Msg, vuelve?: boolean) => string;
};
const mismaMalla = (a: Msg, b: Msg | undefined): boolean => !!b && a.superficie === b.superficie && a.superficieDestino === b.superficieDestino && a.superficieMalla === b.superficieMalla;
/** Two states of a sound that hangs from the same point of the same thing: if its place differs, the thing moved, not the sound. */
const mismoEmisor = (a: Msg, b: Msg): boolean => emisorDe(a) !== "" && emisorDe(a) === emisorDe(b) && ["emisorX", "emisorY", "emisorZ"].every((k) => Number(a[k]) === Number(b[k]));

/** The piles, empty, and how a change goes on them. */
export function crearPilas({ api, quien, viaDe }: Quien & Pick<Obra, "api">) {
  const pilas = new Map<string, Cambio[]>();
  const rehechos = new Map<string, Cambio[]>(); // M22: what each builder undid, ready to redo; a new change of theirs empties it
  const apuntar = (from: number, item: Item, opts: { mover?: boolean; lote?: string } = {}) => {
    rehechos.delete(quien(from)); // M22: a new change ends what could be redone
    const pila = pilas.get(quien(from)) ?? [];
    const ultimo = pila[pila.length - 1], ahora = api.tick();
    // M22c: a group action (move/delete/pin several at once) tags every message with the same `lote`; while the
    // tag is fresh (within a second) they all land on the one entry that started it, so undo takes them back together.
    // Lote4: a thing sent again with the same tag (the primary of a group drag sends every 125 ms) keeps its FIRST
    // `antes`, so one undo takes it back to before the whole drag, not to the previous step of the drag.
    if (opts.lote && ultimo?.lote === opts.lote && ahora - ultimo.tick <= TICK_HZ) {
      if (!ultimo.items.some((it) => it.id === item.id)) ultimo.items.push(item);
      ultimo.tick = ahora; return;
    }
    // a drag sends many moves: within a second they are one change (undo goes back to before the drag)
    if (opts.mover && !opts.lote && ultimo?.mover && !ultimo.lote && ultimo.items.length === 1 && ultimo.items[0].id === item.id && ahora - ultimo.tick <= TICK_HZ) { ultimo.tick = ahora; return; }
    pila.push({ items: [item], tick: ahora, mover: opts.mover, lote: opts.lote, via: viaDe(from) });
    if (pila.length > DESHACER_MAX) pila.shift();
    pilas.set(quien(from), pila);
  };
  // A07-M11: what other pieces did for this person (a cable, a switch) goes on the same pile, so one undo follows the real order.
  api.onPaso((from, paso) => {
    const k = quien(from), pila = pilas.get(k) ?? [];
    rehechos.delete(k);
    pila.push({ items: [], tick: api.tick(), paso, via: viaDe(from) });
    if (pila.length > DESHACER_MAX) pila.shift();
    pilas.set(k, pila);
  });
  /** The things the group action `lote` of `from`, still open, has touched already. */
  const enLote = (from: number, lote?: string): ReadonlySet<string> | undefined => {
    const ultimo = lote ? pilas.get(quien(from))?.at(-1) : undefined;
    return ultimo?.lote === lote && ultimo ? new Set(ultimo.items.map((it) => it.id)) : undefined;
  };
  return { pilas, rehechos, apuntar, enLote };
}

export function escucharDeshacer({ api, tx, rechazar, puede, hecho, esIA, suyo, efectivo, quien, viaDe, pilas, rehechos, autorDe, guardar, decirTuyos, mallaNo, emisores, fuentes }: Vuelta): void {
  // M22: undo and redo put a thing back as it was (or take it away) and leave the opposite on the other stack.
  // A pinned thing stays put for them too, unless what is undone or redone is the pin itself (or its name). A pinned
  // hole's scale is its picture's fit, not a move: undoing a fill or an emptying is allowed (U12).
  const DONDE_CAMPOS = ["x", "y", "z", "rx", "ry", "rz", "sx", "sy", "sz"], SITIO = DONDE_CAMPOS.slice(0, 6);
  // EDI1: a pinned thing keeps its spot (x, y, z); turning and scaling it are allowed, so undoing them is too. A hole keeps its turn as well.
  const SOLO_POS = SITIO.slice(0, 3);
  const fijadoImpide = (ahora: Msg | undefined, destino: Msg | null) => !!ahora?.fijado && !(destino && mismoEmisor(ahora, destino)) && (destino === null || (esHueco(ahora) ? (esHueco(destino) ? SITIO : DONDE_CAMPOS) : SOLO_POS).some((k) => ahora[k] !== destino[k]));
  const volver = (from: number, de: Map<string, Cambio[]>, a: Map<string, Cambio[]>, accion: "deshacer" | "rehacer") => {
    const k = quien(from), pila = de.get(k), via = viaDe(from);
    // A07-M11: a cable or a switch checks its own permission (whoever directs may flip switches without building)
    // A07-M11B: an AI acting for a person is always checked here too: its request must be open and the person still allowed to build
    if ((via !== undefined || !pila?.[pila.length - 1]?.paso) && !puede(from)) return;
    // IA4: an AI acting for a person only takes back what IT placed for them, never the person's own work
    if (via !== undefined && pila && pila.length > 0 && pila[pila.length - 1].via !== via) return void rechazar(from, tx("nada_del_encargo"));
    const c = pila?.pop();
    if (!c) return void rechazar(from, tx(via !== undefined ? "nada_del_encargo" : accion === "deshacer" ? "nada_tuyo_deshacer" : "nada_tuyo_rehacer"));
    if (c.paso) {
      if (via !== undefined && c.paso.puede && !c.paso.puede(efectivo(from))) { pila!.push(c); return void rechazar(from, tx("persona_no_enciende")); }
      c.paso.porQue = undefined;
      const r = c.paso.volver(from, accion === "rehacer");
      if (r === "no") pila!.push(c);
      // the piece already told whoever asked; an AI only hears this piece, so it gets its receipt or the reason here too
      if (r !== "hecho") return void (esIA(from) && rechazar(from, c.paso.porQue ?? tx("paso_no")));
      if (esIA(from)) api.emit("hecho", { id: "", accion }, { to: from });
      const otra = a.get(k) ?? [];
      otra.push({ ...c, tick: api.tick() });
      if (otra.length > DESHACER_MAX) otra.shift();
      a.set(k, otra);
      return;
    }
    const ahoras = c.items.map((it) => api.state.get(it.id));
    // File edits are single steps. Keep other builders' intervening changes and
    // recheck the file, mesh and links in both directions before touching state.
    const item = c.items[0], actual = ahoras[0];
    if (item?.video && item.antes) {
      const { modelo, ext, sx } = item.antes;
      const no = fuentes.reemplazo(from, item.id, actual, item.video.archivo, { tipo: "video", modelo, ext, sx });
      if (no || !actual || actual.sx !== item.video.sx) { pila!.push(c); return void rechazar(from, no || tx("video_cambio")); }
      const reverse = a.get(k) ?? [];
      reverse.push({ items: [{ id: item.id, antes: actual, video: { archivo: `${modelo}.${ext}`, sx: Number(sx) } }], tick: api.tick(), via: c.via });
      if (reverse.length > DESHACER_MAX) reverse.shift();
      a.set(k, reverse);
      api.state.set(item.id, { ...actual, modelo, ext, sx });
      hecho(from, item.id, accion);
      return;
    }
    for (let i = 0; i < c.items.length; i++) {
      if (fijadoImpide(ahoras[i], c.items[i].antes)) { pila!.push(c); return void rechazar(from, tx(accion === "deshacer" ? "fijado_deshacer" : "fijado_rehacer")); }
    }
    if (c.items.some((it, i) => ahoras[i] && !suyo(from, it.id))) { pila!.push(c); return void rechazar(from, tx("ajeno")); } // A06-M8 (bringing back a deleted thing is fine)
    // History is not a grant. A restored screen comes back independent; a missing source stays disconnected.
    for (const [i, it] of c.items.entries()) {
      const v = it.antes, actual = ahoras[i];
      if (v?.tipo === "video" && actual && (v.modelo !== actual.modelo || v.ext !== actual.ext)) {
        pila!.push(c); return void rechazar(from, tx("video_cambio"));
      }
      if (v?.tipo !== "video" || v.fuenteVideo === actual?.fuenteVideo) continue;
      if (!actual || (v.fuenteVideo && !api.state.get(String(v.fuenteVideo)))) it.antes = { ...v, fuenteVideo: "" };
      if (!actual) continue;
      const no = fuentes.admite(from, it.id, actual, String(it.antes?.fuenteVideo || ""));
      if (no) { pila!.push(c); return void rechazar(from, no); }
    }
    // a video goes back onto another thing's mesh only if this person may still change that thing and no other video took the mesh meanwhile
    const planos = new Set<string>(); // the model is gone for good: the video comes back flat, and the pile is not stuck on this step
    for (let i = 0; i < c.items.length; i++) {
      const id = c.items[i].id, v = c.items[i].antes;
      if (v?.superficie !== "malla" || mismaMalla(v, ahoras[i])) continue;
      const vuelve = c.items.some((it) => it.id === v.superficieDestino && it.antes !== null);
      if (!vuelve && !api.state.get(String(v.superficieDestino))) { planos.add(id); continue; }
      const no = mallaNo(from, id, v, vuelve);
      if (no) { pila!.push(c); return void rechazar(from, no); }
    }
    // the same for a sound that goes back to coming out of a thing: this person must still have a say over that thing (gone = the sound comes back loose).
    // A deleted sound of theirs comes back loose too: whoever hung it from a thing of their own must not keep its author from getting it back.
    const sueltas = new Set<string>();
    for (let i = 0; i < c.items.length; i++) {
      const cosa = emisorDe(c.items[i].antes ?? undefined);
      if (cosa === "" || cosa === emisorDe(ahoras[i]) || !api.state.get(cosa) || suyo(from, cosa)) continue;
      if (ahoras[i]) { pila!.push(c); return void rechazar(from, tx("ajeno")); }
      sueltas.add(c.items[i].id);
    }
    // where a linked sound comes back: at its old point on the thing, except when it has to stay still
    const quietos = new Set<string>();
    const deVuelta = (id: string, antes: Msg, ahora: Msg | undefined): Msg => {
      const o = planos.has(id) ? { ...antes, ...SIN_SUPERFICIE } : sueltas.has(id) ? { ...antes, ...SIN_EMISOR } : antes, cosa = emisorDe(o);
      if (!cosa) return o;
      // this step did not move the sound (its thing did, or moved away from under it), or it is pinned now: it stays where it is
      const sinMover = !!ahora && emisorDe(ahora) === cosa && (mismoSitio(ahora, o) || mismoEmisor(ahora, o)) && !c.items.some((it) => it.id === cosa);
      if (ahora && (ahora.fijado || sinMover)) { quietos.add(id); return { ...o, x: ahora.x, y: ahora.y, z: ahora.z }; }
      if (o.fijado) quietos.add(id); // it comes back pinned: its saved place is the one that counts
      return o;
    };
    const otra = a.get(k) ?? [];
    // M22c: whole group goes back on the other stack as ONE entry too, so redo/undo keeps moving them together
    otra.push({ items: c.items.map((it, i) => ({ id: it.id, antes: ahoras[i] ?? null, autor: ahoras[i] ? autorDe(it.id) : undefined, sueltos: it.antes === null ? emisores.sueltos(it.id) : undefined })), tick: api.tick(), lote: c.lote, via: c.via });
    if (otra.length > DESHACER_MAX) otra.shift();
    a.set(k, otra);
    for (const [i, it] of c.items.entries()) {
      if (it.antes === null) { api.state.delete(it.id); api.store.delete(`a:${it.id}`); }
      else { guardar(it.id, deVuelta(it.id, it.antes, ahoras[i])); if (it.autor) api.store.set(`a:${it.id}`, it.autor); if (esIA(from) && it.autor?.autor === api.who(from)?.id) decirTuyos(from, [it.id]); }
    }
    for (const [i, it] of c.items.entries()) if (ahoras[i]?.tipo === "video") {
      if (!it.antes) fuentes.baja(it.id, ahoras[i]?.fuenteVideo);
      else if (it.antes.fuenteVideo !== ahoras[i]?.fuenteVideo) fuentes.revisar(ahoras[i]?.fuenteVideo);
    }
    // a linked sound's point on its thing is what is restored; its place follows from it (the saved one may already include the thing's move)
    for (const it of c.items) emisores.tras(it.id, from, quietos);
    for (const it of c.items) {
      if (it.sueltos && api.state.get(it.id)) emisores.reatar(it.id, it.sueltos, from);
      hecho(from, it.id, accion);
    }
  };
  api.on("deshacer", (from) => volver(from, pilas, rehechos, "deshacer"));
  api.on("rehacer", (from) => volver(from, rehechos, pilas, "rehacer"));
}