// datos (S4): what the game features keep across restarts, as plain files an agent can read.
// Per feature: <dir>/<feature>.json (snapshot) + <dir>/<feature>.jsonl (changes since the snapshot, one per line).
// Loading = snapshot, then replay the journal (a torn last line from a crash is skipped). Changes are buffered
// and appended once a second (the server's sampler) and on close. A failed write waits for the next flush.
// At COMPACT_AT lines a fresh snapshot is written to .tmp and renamed before clearing the journal.
// Durable order: write, fsync, rename, fsync the folder, only then empty the journal. All of it is asynchronous (never
// on the tick's thread). `sondear` writes a probe file, so a folder that stopped taking writes shows with nothing to save.
// The simulation is never saved: avatars are ephemeral; only the features' state and store live here.
// The fold itself (leerFoto, repetirDiario) is pure, so read-only tools read a world the same way (concesiones.ts).
import { existsSync, mkdirSync, readFileSync, renameSync } from "node:fs";
import { appendFile, mkdir, rename, unlink, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import type { Result } from "../../core/src/index.ts";
import { buildCatalog, type FeatureStorage, type Saved, type ServerPart, type StorageOp } from "../../feature/src/index.ts";
import { defineSchema, validate } from "../../schema/src/index.ts";
import { separadorJsonl } from "./diario-jsonl.ts";
import { syncDir } from "./duradero.ts";

export const COMPACT_AT = 1000;
/** The format of datos/<piece>.json. A snapshot that names another one is refused at start-up, before anything is written. */
export const ESQUEMA_DATOS = "numinia-engine/datos@1";
const TRAMO = 500; // state entries checked before the thread is handed back (about 1.5 ms at 10 000 objects)
/** What one feature keeps, folded: its version, state entries and store entries. */
export type Plegado = { version: number; state: Map<string, { value: Record<string, unknown>; at?: { x: number; z: number } }>; store: Map<string, unknown> };
const snapshotKeys = (m: Plegado) => ({ state: [...m.state.keys()], store: [...m.store.keys()] });
type Mirror = Plegado & {
  lines: number; schema?: unknown; aligned?: boolean; folded?: boolean; base?: ReturnType<typeof snapshotKeys>;
  damaged?: boolean; strict?: boolean;
  emptyDelete?: Extract<StorageOp, { op: "sd" | "kd" }>;
};

/** Apply one recorded change. A set updates in place; only a delete followed by a set moves a key. */
export function aplicar(m: Plegado, op: StorageOp): void {
  if (op.op === "s") m.state.set(op.key, op.at ? { value: op.value, at: op.at } : { value: op.value });
  else if (op.op === "sd") m.state.delete(op.key);
  else if (op.op === "k") m.store.set(op.key, op.value);
  else if (op.op === "kd") m.store.delete(op.key);
}
/** A snapshot's text over `m`. Throws when it does not read (FileStorage.load sets such a file aside). */
export function leerFoto(texto: string, m: Plegado): void {
  plegarFoto(JSON.parse(texto), m);
}
/** An already parsed snapshot over `m`. */
function plegarFoto(s: any, m: Plegado): void {
  m.version = Number(s.version) || 0;
  for (const [k, v] of s.state ?? []) m.state.set(k, v);
  for (const [k, v] of s.store ?? []) m.store.set(k, v);
}
/** Check the operation envelope, not the current feature schema: older values may need migration. */
function isRecord(op: unknown): op is StorageOp & { v?: number } {
  if (!op || typeof op !== "object" || !("key" in op) || typeof op.key !== "string" || !("op" in op)) return false;
  if ("v" in op && !Number.isSafeInteger(op.v)) return false;
  if (op.op === "sd" || op.op === "kd") return true;
  if (!("value" in op)) return false;
  if (op.op === "k") return true;
  if (op.op !== "s" || !op.value || typeof op.value !== "object" || Array.isArray(op.value)) return false;
  return !("at" in op) || (!!op.at && typeof op.at === "object" && "x" in op.at && "z" in op.at &&
    Number.isFinite(op.at.x) && Number.isFinite(op.at.z));
}

/** Read-only callers can still inspect surviving rows. Writers must check damagedLine before saving. */
export function repetirDiario(texto: string, m: Plegado): { lineas: number; rotas: number; damagedLine?: number } {
  let lineas = 0, rotas = 0, damagedLine: number | undefined;
  const rows = texto.split("\n");
  for (const [i, line] of rows.entries()) {
    if (!line.trim()) continue;
    let op: unknown;
    try { op = JSON.parse(line); } catch {
      rotas++;
      // The writer only appends objects. A terminated row or unrelated bytes are not a crash prefix.
      if (i !== rows.length - 1 || !line.trimStart().startsWith("{")) damagedLine ??= i + 1;
      continue;
    }
    if (!isRecord(op)) { rotas++; damagedLine ??= i + 1; continue; }
    if (op.v) m.version = op.v;
    aplicar(m, op); lineas++;
  }
  return damagedLine ? { lineas, rotas, damagedLine } : { lineas, rotas };
}

export class FileStorage implements FeatureStorage {
  readonly dir: string;
  readonly stats = { cargadas: 0, lineasRotas: 0, escritas: 0, compactadas: 0, fallos: 0 };
  private readonly log: (l: string) => void;
  private readonly mirrors = new Map<string, Mirror>();
  private readonly prepared = new Map<string, Saved | null>();
  private readonly pending = new Map<string, string[]>();
  private readonly purgas = new Set<string>();
  private writing?: Promise<void>;
  private queued?: Promise<void>;
  private readonly sinGuardar = new Set<string>(); // writes that failed and have not succeeded since
  private sondaMal = false;
  private sondeo?: Promise<void>;

  constructor(dir: string, log: (l: string) => void = () => {}) {
    this.dir = dir;
    // A throwing observer must never turn a confirmed write into a retry.
    this.log = line => { try { log(line); } catch { /* diagnostics are best effort */ } };
  }

  private file(feature: string, ext: "json" | "jsonl") { return join(this.dir, `${feature}.${ext}`); }

  /** Active blockers by operation, not records or retries. Keep the healthy response unchanged. */
  salud(): { ok: boolean; fallos: number; active?: { probe: boolean; journal: number; snapshot: number; integrity: number } } {
    const fallos = this.stats.fallos;
    if (!this.sondaMal && !this.sinGuardar.size) return { ok: true, fallos };
    const active = { probe: this.sondaMal, journal: 0, snapshot: 0, integrity: 0 };
    for (const key of this.sinGuardar) {
      if (key.startsWith("diario:")) active.journal++;
      else if (key.startsWith("foto:")) active.snapshot++;
      else active.integrity++;
    }
    return { ok: false, fallos, active };
  }

  private resolved(key: string): void {
    if (this.sinGuardar.delete(key) && !this.sinGuardar.size && !this.sondaMal) this.log("[datos] storage=recovered");
  }

  /** Write, fsync and remove a probe file. One at a time; never throws. */
  sondear(): Promise<void> {
    return this.sondeo ??= (async () => {
      const probe = join(this.dir, ".sonda");
      try {
        await mkdir(this.dir, { recursive: true });
        await writeFile(probe, "ok", { flush: true });
        await unlink(probe);
        const recovered = this.sondaMal && !this.sinGuardar.size;
        this.sondaMal = false;
        if (recovered) this.log("[datos] storage=recovered");
      } catch (e) {
        if (this.sondaMal) this.stats.fallos++; // counted, not logged again every second
        else this.fail("probe", e);
        this.sondaMal = true;
      }
    })().finally(() => { this.sondeo = undefined; });
  }

  /** Resolves when no probe is in flight (before the folder is swapped or the server leaves). */
  quieto(): Promise<void> { return this.sondeo ?? Promise.resolve(); }

  /** Check the folded state of every active piece before any setup can write. Consume these exact reads at startup. */
  preparar(parts: readonly ServerPart[]): Result<void> {
    const it = this.pasos(parts);
    for (let r = it.next(); ; r = it.next()) if (r.done) return r.value;
  }

  /** Same decision as `preparar`, in slices: the thread is handed back between slices (`ceder`, default setImmediate) so a
   *  live server keeps ticking while a big world is checked. Nothing here writes; the answer is the same `Result`. */
  async prepararPorTramos(parts: readonly ServerPart[], ceder: () => Promise<void> = () => new Promise<void>((ok) => setImmediate(ok))): Promise<Result<void>> {
    const it = this.pasos(parts);
    for (let r = it.next(); ; r = it.next()) {
      if (r.done) return r.value;
      await ceder();
    }
  }

  /** The check as steps: each `yield` is a place where the thread may be given back. One step = reading one piece's snapshot
   *  file, parsing it (the longest: one JSON.parse cannot be cut), folding it, or checking TRAMO entries. */
  private *pasos(parts: readonly ServerPart[]): Generator<void, Result<void>, void> {
    const { used } = buildCatalog(parts.map((p) => p.feature));
    for (const f of used) {
      // An active piece may have stopped keeping data since the previous release.
      const keeps = !!f.state?.persist || !!f.store;
      if (!keeps && !existsSync(this.file(f.id, "json")) && !existsSync(this.file(f.id, "jsonl"))) continue;
      const path = `datos/${f.id}`;
      try {
        const saved = yield* this.lectura(f.id, true);
        // Data of a later format or piece version is not ours to rewrite.
        const esquema = this.mirrors.get(f.id)!.schema;
        const ajeno = esquema !== undefined && esquema !== ESQUEMA_DATOS ? `esquema ${JSON.stringify(esquema)}, este motor lee ${ESQUEMA_DATOS}`
          : saved && saved.version > f.version ? `versión ${saved.version} de la pieza, este motor tiene la ${f.version}` : null;
        if (ajeno) return { ok: false, issues: [{ path, message: `datos de otra versión (${ajeno}): no se toca nada; actualiza el motor al que los guardó o restaura la copia de antes de actualizar` }] };
        if (keeps) this.prepared.set(f.id, saved);
        else this.mirrors.delete(f.id);
        if (!saved) continue;
        const schema = f.state?.persist ? defineSchema(`${f.id}.state`, f.version, f.state.fields) : null;
        let invalid = false;
        for (let i = 0; i < saved.state.length && !invalid; i++) {
          if (i > 0 && i % TRAMO === 0) yield;
          // A tolerant piece decides entry by entry when it loads (clip or hide); the saved data stays as it is.
          invalid = !schema || (!f.state?.tolerant && !validate(schema, saved.state[i][1].value).ok);
        }
        if (invalid || (!f.store && saved.store.length)) {
          return { ok: false, issues: [{ path, message: `datos incompatibles (${saved.version} → ${f.version}): vuelve a la versión anterior o haz una copia para migrar los datos` }] };
        }
      } catch (e) {
        return { ok: false, issues: [{ path, message: `no se puede leer el guardado (${(e as Error)?.message ?? e}): revisa los permisos y verifica la copia antes de restaurar` }] };
      }
      yield;
    }
    return { ok: true, value: undefined };
  }

  /** Called once per feature at startup (synchronous: before anyone joins). */
  load(feature: string): Saved | null {
    if (!this.prepared.has(feature)) return this.read(feature, false);
    const saved = this.prepared.get(feature)!;
    this.prepared.delete(feature);
    return saved;
  }

  private read(feature: string, strict: boolean): Saved | null {
    const it = this.lectura(feature, strict);
    for (let r = it.next(); ; r = it.next()) if (r.done) return r.value;
  }

  /** `read` as steps: it yields after reading the snapshot's text and after parsing it. */
  private *lectura(feature: string, strict: boolean): Generator<void, Saved | null, void> {
    const m: Mirror = { version: 0, state: new Map(), store: new Map(), lines: 0, strict };
    this.mirrors.set(feature, m);
    try { mkdirSync(this.dir, { recursive: true }); } catch (e) {
      if (strict) throw e;
      this.fail("mkdir", e); return null;
    }
    const snap = this.file(feature, "json");
    if (existsSync(snap)) {
      try {
        const texto = readFileSync(snap, "utf8");
        yield;
        const foto = JSON.parse(texto);
        yield;
        plegarFoto(foto, m);
        m.schema = foto?.schema; // checked by `pasos`; a snapshot without one is read as before
        m.base = snapshotKeys(m);
      } catch (e) {
        if (strict) throw new Error(`${basename(snap)}: ${(e as Error)?.message ?? e}`);
        const aside = `${snap}.roto-${Date.now()}`;
        try { renameSync(snap, aside); } catch { /* keep going */ }
        this.fail("read-snapshot", e);
      }
    }
    const journal = this.file(feature, "jsonl");
    if (existsSync(journal)) {
      let texto: string;
      try { texto = readFileSync(journal, "utf8"); } catch (e) { throw strict ? new Error(`${basename(journal)}: ${(e as Error)?.message ?? e}`) : e; }
      const r = repetirDiario(texto, m);
      m.lines += r.lineas; this.stats.lineasRotas += r.rotas;
      if (r.damagedLine) {
        m.damaged = true;
        this.sinGuardar.add(`integrity:${feature}`);
        const error = new Error(`diario dañado en la línea ${r.damagedLine}; revisa el original antes de reiniciar / damaged journal at line ${r.damagedLine}; check the original before restarting`);
        if (strict) throw error;
        this.stats.fallos++;
        this.log(`[datos] solo lectura / read only: ${error.message}`);
      } else {
        this.resolved(`integrity:${feature}`);
        // A strict restart must not turn a crash fragment into a broken interior row on its next save.
        if (strict && r.rotas) m.folded = true;
      }
    }
    if (!existsSync(snap) && !existsSync(journal)) return null;
    this.stats.cargadas++;
    return { version: m.version, state: [...m.state], store: [...m.store] };
  }

  /** A change, kept in memory until the next flush. */
  record(feature: string, version: number, op: StorageOp): void {
    if (!this.mirrors.has(feature)) {
      // Direct writers may bypass load. Never build an empty replacement over an existing journal.
      if (existsSync(this.file(feature, "jsonl")) || existsSync(this.file(feature, "json"))) this.read(feature, false);
      else this.mirrors.set(feature, { version, state: new Map(), store: new Map(), lines: 0 });
    }
    const m = this.mirrors.get(feature)!;
    if (m.damaged) return;
    m.version = version;
    aplicar(m, op);
    m.emptyDelete = !m.state.size && !m.store.size && (op.op === "sd" || op.op === "kd")
      ? { op: op.op, key: op.key } : undefined;
    if (m.folded) { this.purgas.add(feature); return; }
    const lines = this.pending.get(feature) ?? [];
    lines.push(JSON.stringify({ t: new Date().toISOString(), v: version, ...op }));
    this.pending.set(feature, lines);
  }

  /** Fold `feature`'s journal into a fresh snapshot at the next flush, so no replaced or deleted value stays in the files. */
  purgar(feature: string): void { this.purgas.add(feature); }

  /** The mirror already has the latest state. Keep one snapshot request, not a growing outage log. */
  private foldPending(feature: string): void {
    this.pending.delete(feature);
    this.mirrors.get(feature)!.folded = true;
    this.purgas.add(feature);
  }

  /** Append what is waiting; fold long journals into a snapshot. Never throws. */
  flush(): Promise<void> {
    // At most one waiting flush. Take its batch only after the previous writer has put any failed lines back.
    if (this.queued) {
      for (const [feature, lines] of this.pending) if (lines.length >= COMPACT_AT) this.foldPending(feature);
      return this.queued;
    }
    if (this.writing) {
      this.queued = this.writing.then(() => {
        this.queued = undefined;
        return this.flush();
      });
      return this.queued;
    }
    if (this.pending.size === 0 && this.purgas.size === 0) return Promise.resolve();
    // A folded batch needs a replacement journal, not just the lines received since the fold.
    const batch = [...this.pending].filter(([feature]) => !this.mirrors.get(feature)!.folded); this.pending.clear();
    const purgar = new Set(this.purgas); this.purgas.clear();
    this.writing = Promise.resolve().then(async () => {
      for (const [feature, lines] of batch) {
        const m = this.mirrors.get(feature)!;
        if (m.damaged) continue;
        const journal = this.file(feature, "jsonl");
        try {
          const prefix = m.aligned ? "" : await separadorJsonl(journal);
          await appendFile(journal, prefix + lines.join("\n") + "\n", { flush: true });
          if (!m.aligned) await syncDir(this.dir); // the journal may be new in the folder
          m.aligned = true;
          this.resolved(`diario:${feature}`);
          this.stats.escritas += lines.length;
          m.lines += lines.length;
          if (m.lines >= COMPACT_AT) purgar.add(feature);
        } catch (e) {
          m.aligned = false; // a partial append may have left a torn line
          const newer = this.pending.get(feature) ?? [];
          const fold = purgar.delete(feature); // defer this purge too; do not retry in the same flush
          if (m.strict || fold || this.purgas.has(feature) || lines.length + newer.length >= COMPACT_AT) this.foldPending(feature);
          else this.pending.set(feature, newer.length ? lines.concat(newer) : lines);
          this.fail("journal", e, `diario:${feature}`);
        }
      }
      for (const feature of purgar) {
        const m = this.mirrors.get(feature);
        if (!m || m.damaged) continue;
        try {
          await this.compact(feature, m);
          this.resolved(`diario:${feature}`); this.resolved(`foto:${feature}`);
        } catch (e) {
          this.purgas.add(feature);
          this.fail("snapshot", e, `foto:${feature}`);
        }
      }
    }).finally(() => { this.writing = undefined; });
    return this.writing;
  }

  private async compact(feature: string, m: Mirror): Promise<void> {
    const snap = this.file(feature, "json"), tmp = `${snap}.tmp`, journal = this.file(feature, "jsonl");
    const savedAt = new Date().toISOString(), keys = snapshotKeys(m);
    const text = JSON.stringify({ schema: ESQUEMA_DATOS, feature, version: m.version, savedAt, state: [...m.state], store: [...m.store] });
    // Even an ordinary journal can move a reinserted key past a later addition when replayed
    // over the new snapshot after a failed truncate. A single key or an unchanged prefix is safe.
    const changed = (next: string[], base?: string[]) => next.length > 1 && next.some((key, i) => key !== base?.[i]);
    const reorderState = changed(keys.state, m.base?.state), reorderStore = changed(keys.store, m.base?.store);
    if (m.folded || this.pending.has(feature) || reorderState || reorderStore) {
      // Remove missing keys and clear the affected maps on BOTH snapshots, then restore in mirror order.
      const lines: string[] = [];
      const add = (op: StorageOp) => lines.push(JSON.stringify({ t: savedAt, v: m.version, ...op }) + "\n");
      for (const key of m.base?.state ?? []) if (!m.state.has(key)) add({ op: "sd", key });
      for (const key of m.base?.store ?? []) if (!m.store.has(key)) add({ op: "kd", key });
      if (reorderState) for (const key of keys.state) add({ op: "sd", key });
      if (reorderStore) for (const key of keys.store) add({ op: "kd", key });
      for (const [key, { value, at }] of m.state) add({ op: "s", key, value, at });
      for (const [key, value] of m.store) add({ op: "k", key, value });
      // With both snapshots empty, replay one real delete to carry the version until the new snapshot lands.
      if (!lines.length && m.emptyDelete) add(m.emptyDelete);
      // Detach before yielding: later records and folds belong to the next flush.
      this.pending.delete(feature); m.folded = false;
      try {
        await writeFile(`${journal}.tmp`, lines.join(""), { flush: true });
        await rename(`${journal}.tmp`, journal);
        await syncDir(this.dir);
      } catch (e) { m.folded = true; throw e; }
      m.aligned = true; m.lines = lines.length; this.stats.escritas += lines.length;
    }
    await writeFile(tmp, text, { flush: true });
    await rename(tmp, snap);
    m.base = keys;
    await syncDir(this.dir); // the new name must be on disk before the journal goes
    if (!m.folded && !this.pending.has(feature)) m.emptyDelete = undefined;
    await writeFile(journal, "", { flush: true });
    m.lines = 0; this.stats.compactadas++;
  }

  private fail(operation: "mkdir" | "read-snapshot" | "probe" | "journal" | "snapshot", e: unknown, key?: string): void {
    this.stats.fallos++;
    if (key && this.sinGuardar.has(key)) return; // count every retry, log only the first failure
    if (key) this.sinGuardar.add(key);
    // Raw filesystem and parser messages may contain paths or saved values.
    const code = (e as NodeJS.ErrnoException)?.code;
    const reason = code && ["ENOENT", "ENOTDIR", "EISDIR", "EACCES", "EPERM", "ENOSPC", "EDQUOT", "EROFS", "EIO", "EMFILE", "ENFILE"].includes(code) ? code : "OTHER";
    this.log(`[datos] operation=${operation} error=${reason}`);
  }
}
