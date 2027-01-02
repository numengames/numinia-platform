// capsulas — the page's box (CAP1), on the page's runtime with NO client part. The piece is server-only in the first load: its cards, its
// announcements and its verbs come from the server's catalog, so a world with the capsules off never pays for a byte of page code (the door,
// apps/plaza/capsulas-puerta.ts, is the only part in the first load). This controller is imported by the lazy chunk (apps/plaza/capsulas.ts)
// and by the tests. It listens through `tap`, reads the shared state through `stateOf` and sends through `send`; it decides nothing: the server
// picks the spot, says no with the reason and folds the kit when its owner leaves.
import type { Msg } from "../../packages/feature/src/index.ts";

export type Res = { ok: true } | { ok: false; why: string };
/** The part of the page's runtime (`session.features`) this controller needs. */
export type Rt = { tap(fn: (feature: string, event: string, msg: Msg) => void): void; send(feature: string, intent: string, msg: Msg): Res; stateOf(feature: string): ReadonlyMap<string, Msg> };
/** A capsule that flew: where the thrower stood (`ox`, `oz`), where it landed (`x`, `y`, `z`, metres); `mia` = it is this person's own. */
export type Lanzada = { id: string; tipo: string; ox: number; oz: number; x: number; y: number; z: number; mia: boolean; /** who threw it (the entity), when the server says */ quien?: number; nombre: string; texto: string };
/** A capsule that folded: where it stood; `mia` = it was this person's own. */
export type Plegada = { id: string; tipo: string; x: number; y: number; z: number; mia: boolean; motivo: string; texto: string };
/** An unfolded capsule as the shared state has it. */
export type Desplegada = { id: string; dueno: string; tipo: string; x: number; y: number; z: number };
export type Que = "caja" | "lanzada" | "plegada" | "rechazado";

const num = (v: unknown): number => (Number.isFinite(Number(v)) ? Number(v) : 0);
const grados = (v: number): number => Math.round((((((num(v) + 180) % 360) + 360) % 360) - 180) * 10) / 10; // wrapped into [-180, 180): the field's range

export function crearCaja(rt: Rt) {
  let tipos: string[] = [], fuera: { id: string; tipo: string } | null = null, afuera: { id: string; tipo: string }[] = [], max = 1, ultimoRechazo = "";
  const oyentes = new Set<(q: Que, dato?: unknown) => void>();
  const avisar = (q: Que, dato?: unknown) => { for (const f of oyentes) { try { f(q, dato); } catch { /* a listener of the page must not stop the rest */ } } };
  rt.tap((f, e, m) => {
    if (f !== "capsulas") return;
    if (e === "caja") {
      tipos = String(m.tipos ?? "").split(",").filter(Boolean);
      fuera = m.fuera ? { id: String(m.id ?? ""), tipo: String(m.fuera) } : null;
      afuera = typeof m.afuera === "string" && m.afuera ? String(m.afuera).split(",").flatMap((x) => { const [id, tipo] = x.split(":"); return id && tipo ? [{ id, tipo }] : []; }) : fuera ? [fuera] : []; // an older server says only the last one
      max = Math.max(1, Math.floor(num(m.max)) || 1);
      avisar("caja");
    } else if (e === "desplegada" || e === "lanza") {
      avisar("lanzada", { id: String(m.id), tipo: String(m.tipo), ox: num(m.ox), oz: num(m.oz), x: num(m.x), y: num(m.y), z: num(m.z), mia: e === "desplegada", ...(e === "lanza" && Number.isInteger(m.quien) ? { quien: m.quien as number } : {}), nombre: String(m.nombre ?? ""), texto: String(m.texto ?? "") } satisfies Lanzada);
    } else if (e === "plegada" || e === "pliega") {
      avisar("plegada", { id: String(m.id), tipo: String(m.tipo), x: num(m.x), y: num(m.y), z: num(m.z), mia: e === "plegada", motivo: String(m.motivo ?? ""), texto: String(m.texto ?? "") } satisfies Plegada);
    } else if (e === "rechazado" && m.interruptor !== true) { // the switch's own refusals belong to the Features row (the door)
      ultimoRechazo = String(m.motivo ?? ""); avisar("rechazado", ultimoRechazo);
    }
  });
  return {
    /** The kinds of capsule this world's box offers right now (empty = none, or the piece is off). */
    tipos: (): readonly string[] => tipos,
    /** The capsule this person has out (its key and kind), or null. */
    fuera: (): { id: string; tipo: string } | null => fuera,
    /** Every capsule this person has out (CAP2: a world may allow several), oldest first. */
    afuera: (): readonly { id: string; tipo: string }[] => afuera,
    /** How many capsules this person may have out at once in this world. */
    max: (): number => max,
    /** Pick up every capsule this person has out (never anybody else's). */
    recogerTodas: (): Res => rt.send("capsulas", "recogerTodas", {}),
    /** The last refusal of a throw or a pickup, in words. */
    ultimoRechazo: (): string => ultimoRechazo,
    /** The capsules unfolded within this page's reach (every person's), by key. */
    desplegadas: (): Desplegada[] => [...rt.stateOf("capsulas").keys()].sort().map((k) => { const v = rt.stateOf("capsulas").get(k) as Msg; return { id: k, dueno: String(v.dueno ?? ""), tipo: String(v.tipo ?? ""), x: num(v.x), y: num(v.y), z: num(v.z) }; }),
    /** Throw one: the server picks the spot 5 m ahead in the direction `mira` (degrees; 0 looks to +z, 90 to +x). Refused with the reason, in words, when it cannot. */
    lanzar: (tipo: string, mira = 0): Res => rt.send("capsulas", "lanzar", { tipo, mira: grados(mira) }),
    /** Pick up this person's capsule (or, with its key, another's: only who directs here or rules may). */
    recoger: (id = ""): Res => rt.send("capsulas", "recoger", id ? { id } : {}),
    /** Ask for the box again: the page that loads late (this chunk is lazy) calls it once, the server answers with `caja`. */
    pedirCaja: (): Res => rt.send("capsulas", "caja", {}),
    alCambiar: (f: (q: Que, dato?: unknown) => void) => { oyentes.add(f); return () => oyentes.delete(f); },
  };
}
export type Caja = ReturnType<typeof crearCaja>;
