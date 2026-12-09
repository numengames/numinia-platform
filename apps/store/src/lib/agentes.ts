/**
 * «Agentes» of a community (2026-12-05): its digital agents, read from its archive.
 *
 * The archive is the source of truth: each agent is a folder `agents/<id>/` of the
 * community's archive (SOUL, OPERATOR, SOURCES) plus the archive's composed view of
 * it (its role line, its quote, when to call it). The platform only shows them: one
 * card per agent (portrait, name, status) and a detail page with the rest.
 *
 * Pure: the texts come in as strings (components/agentes/agentes-source.ts reads
 * them at build), so the parsing is tested here on the real shapes.
 */

/** An agent's state, as its card says it (`draft`, `designed`, `active`). */
export type EstadoAgente = 'active' | 'designed' | 'draft' | 'retired' | 'unknown';

export const ESTADO_AGENTE: Readonly<Record<EstadoAgente, string>> = {
  active: 'Activo',
  designed: 'Diseñado',
  draft: 'Borrador',
  retired: 'Retirado',
  unknown: 'Sin estado',
};

/** One source the agent reads from: the heading of SOURCES and the pointer under it. */
export interface Fuente {
  readonly title: string;
  readonly text: string;
}

export interface Agente {
  readonly id: string;
  readonly name: string;
  /** The role line (SOUL's `role`, or the view's italic line). */
  readonly role: string;
  readonly estado: EstadoAgente;
  /** The day its SOUL was created (`YYYY-MM-DD`), empty when the file does not say. */
  readonly since: string;
  readonly quote: string;
  /** «Route here when» of the archive's view. */
  readonly routeWhen: string;
  /** The paragraphs of SOUL's «Identity». */
  readonly identity: readonly string[];
  /** The paragraphs of SOUL's «Mission». */
  readonly mission: readonly string[];
  /** The steps listed in SOUL's «Mission». */
  readonly missionSteps: readonly string[];
  /** What it may do (SOUL's «Ambassadorial Function» or the first list of its functions). */
  readonly may: readonly string[];
  /** OPERATOR's «Always escalate». */
  readonly escalate: readonly string[];
  /** OPERATOR's «Allowed without asking», one paragraph. */
  readonly alone: string;
  readonly sources: readonly Fuente[];
}

/** The files of one agent, as text; any may be missing. */
export interface ArchivosAgente {
  readonly soul?: string | undefined;
  readonly operator?: string | undefined;
  readonly sources?: string | undefined;
  readonly view?: string | undefined;
}

/** The `key: value` lines of a front matter, quotes taken off. */
export function frontmatter(text: string): Readonly<Record<string, string>> {
  const m = /^---\n([\s\S]*?)\n---/.exec(text);
  if (!m) return {};
  const out: Record<string, string> = {};
  for (const line of (m[1] as string).split('\n')) {
    const kv = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line);
    if (kv) out[kv[1] as string] = (kv[2] as string).replace(/^["']|["']$/g, '').trim();
  }
  return out;
}

/** Replace until nothing is left to match: removals cannot knit a new match together. */
const dropAll = (text: string, re: RegExp, by = ''): string => {
  let out = text;
  for (let prev = ''; prev !== out;) {
    prev = out;
    out = out.replace(re, by);
  }
  return out;
};

/** The body without its front matter and without HTML comments. */
export function cuerpo(text: string): string {
  return dropAll(text.replace(/^---\n[\s\S]*?\n---\n?/, ''), /<!--[\s\S]*?-->/g);
}

/** The `## ` sections of a body, by heading. */
export function secciones(text: string): ReadonlyMap<string, string> {
  const out = new Map<string, string>();
  const parts = cuerpo(text).split(/^## /m).slice(1);
  for (const part of parts) {
    const nl = part.indexOf('\n');
    const head = (nl === -1 ? part : part.slice(0, nl)).trim();
    out.set(head, nl === -1 ? '' : part.slice(nl + 1));
  }
  return out;
}

/** The bullets of a section (`- x`, `-   x`, wrapped lines joined). */
export function vinetas(text: string): readonly string[] {
  const out: string[] = [];
  let open = false;
  for (const line of text.split('\n')) {
    const b = /^\s*-\s+(.*)$/.exec(line);
    if (b) {
      out.push((b[1] as string).trim());
      open = true;
    } else if (open && /^\s+\S/.test(line)) {
      out[out.length - 1] = `${out[out.length - 1] as string} ${line.trim()}`;
    } else {
      open = false;
    }
  }
  return out.map((v) => v.replace(/[;.]$/, ''));
}

/** The plain paragraphs of a section (no bullets, no headings, no rules), wrapped lines joined. */
export function parrafos(text: string): readonly string[] {
  return text
    .split(/\n\s*\n/)
    .map((p) =>
      p
        .split('\n')
        .map((l) => l.trim())
        .join(' ')
        .trim(),
    )
    .filter((p) => p !== '' && !/^(-|#+|>|\d+\.)\s/.test(p) && p !== '---');
}

/** A state word as one of the known ones. */
export function estadoDe(word: string | undefined): EstadoAgente {
  const w = (word ?? '').toLowerCase();
  return w === 'active' || w === 'designed' || w === 'draft' || w === 'retired' ? w : 'unknown';
}

/** The `### `/`## ` headings of SOURCES with the first line under each. */
export function fuentesDe(text: string): readonly Fuente[] {
  const out: Fuente[] = [];
  for (const [title, body] of secciones(text)) {
    const first = body
      .split('\n')
      .map((l) => l.trim())
      .find((l) => l !== '' && l !== '---');
    out.push({ title, text: first ?? '' });
  }
  return out;
}

/** The agent's whole sheet from its files; null when it has no SOUL. */
export function agenteDe(id: string, files: ArchivosAgente): Agente | null {
  if (files.soul === undefined) return null;
  const fm = frontmatter(files.soul);
  const soul = secciones(files.soul);
  const op = secciones(files.operator ?? '');
  const view = cuerpo(files.view ?? '');
  const h1 = /^# (.+)$/m.exec(cuerpo(files.soul))?.[1]?.trim() ?? id;
  const name = h1.charAt(0).toUpperCase() + h1.slice(1).toLowerCase();
  const viewRole = /^\*([^*].*?)\*\s*$/m.exec(view)?.[1] ?? '';
  const may = [...soul.entries()].find(([h]) => / Function$/.test(h))?.[1] ?? '';
  return {
    id,
    name,
    role: fm['role'] ?? viewRole,
    estado: estadoDe(fm['status']),
    since: (fm['created'] ?? '').slice(0, 10),
    quote: /^> (?!Generated)(.+)$/m.exec(view)?.[1]?.trim() ?? '',
    routeWhen: /\*\*Route here when:\*\*\s*(.+)$/m.exec(view)?.[1]?.trim() ?? '',
    identity: parrafos(soul.get('Identity') ?? ''),
    mission: parrafos(soul.get('Mission') ?? ''),
    missionSteps: vinetas(soul.get('Mission') ?? ''),
    may: vinetas(may),
    escalate: vinetas(op.get('Always escalate') ?? ''),
    alone: parrafos(op.get('Allowed without asking') ?? '').join(' '),
    sources: fuentesDe(files.sources ?? ''),
  };
}

/** The agents of a community from its files keyed `<id>/<file>` (`procyon/soul`, `procyon/view`), by name. */
export function agentesDe(files: Readonly<Record<string, string>>): readonly Agente[] {
  const byId = new Map<string, Record<string, string>>();
  for (const [key, text] of Object.entries(files)) {
    const [id, file] = key.split('/') as [string, string];
    // `_template` and the like are the archive's moulds, not agents.
    if (id.startsWith('_')) continue;
    const got = byId.get(id) ?? {};
    got[file] = text;
    byId.set(id, got);
  }
  return [...byId]
    .map(([id, f]) => agenteDe(id, f))
    .filter((a): a is Agente => a !== null)
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** The agents with a portrait first (their cards are finished), each part kept in its order. */
export function conRetratoPrimero<T extends { readonly id: string }>(
  agentes: readonly T[],
  tiene: (id: string) => boolean,
): readonly T[] {
  return [...agentes.filter((a) => tiene(a.id)), ...agentes.filter((a) => !tiene(a.id))];
}
