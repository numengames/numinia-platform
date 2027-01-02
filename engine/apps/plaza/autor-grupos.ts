// Nested groups of a draft. A box names its innermost group; `grupos` maps a group to its parent.
// Flat drafts have no `grupos` and read as before.
import type { Caja, Plano } from './autor-modelo.ts';

export const maxDepth = 8, maxNested = 256;
type Lookup = (id: string) => Caja;

export const groupName = (s: unknown): s is string => typeof s === 'string' && s.trim() !== '' &&
  s.length <= 80 && !/[\u0000-\u001f]/.test(s) && !Object.hasOwn(Object.prototype, s);
export const parentOf = (plan: Plano, g: string) => plan.grupos && Object.hasOwn(plan.grupos, g) ? plan.grupos[g] : '';
/** From a group to its outermost ancestor. Stops on a repeat, so it ends on any input. */
export function chain(plan: Plano, g: string) {
  const seen = new Set<string>();
  while (g && !seen.has(g)) { seen.add(g); g = parentOf(plan, g); }
  return [...seen];
}
export const inside = (plan: Plano, own: string, g: string) => chain(plan, own).includes(g);

/** No cycles, at most `maxDepth` levels and `maxNested` child groups. */
export function validGroups(map: unknown) {
  if (!map || typeof map !== 'object' || Array.isArray(map)) return false;
  const entries = Object.entries(map);
  return entries.length <= maxNested && entries.every(([child, parent]) => {
    if (!groupName(child) || !groupName(parent)) return false;
    const seen = new Set([child]);
    for (let g: string = parent; g; g = Object.hasOwn(map, g) ? (map as Record<string, string>)[g] : '') {
      if (seen.has(g) || seen.size >= maxDepth) return false;
      seen.add(g);
    }
    return true;
  });
}

// Forget links of groups that no longer hold any piece; a flat draft goes back to its old shape.
export function prune(plan: Plano) {
  if (!plan.grupos) return;
  const used = new Set(Object.values(plan.piezas).flatMap(c => chain(plan, c.grupo)));
  for (const g of Object.keys(plan.grupos)) if (!used.has(g)) delete plan.grupos[g];
  if (!Object.keys(plan.grupos).length) delete plan.grupos;
}

function link(plan: Plano, child: string, parent: string) {
  if (parent) (plan.grupos ??= {})[child] = parent;
  else if (plan.grupos) delete plan.grupos[child];
}

/** What a selection holds: whole groups (the outermost fully selected) and loose pieces. */
export function units(plan: Plano, members: readonly string[], counts: (id: string) => boolean, ref: Lookup) {
  const chosen = new Set(members), groups = new Set<string>(), pieces: string[] = [];
  const pool = Object.keys(plan.piezas).filter(counts);
  for (const id of members) {
    const whole = chain(plan, ref(id).grupo).reverse()
      .find(g => pool.every(other => chosen.has(other) || !inside(plan, plan.piezas[other].grupo, g)));
    if (whole) groups.add(whole); else pieces.push(id);
  }
  return { groups: [...groups], pieces };
}

/** Wrap the selection in a new group, under the parent all its units share. False leaves the draft alone. */
export function wrap(plan: Plano, members: readonly string[], name: string, counts: (id: string) => boolean, ref: Lookup) {
  const { groups, pieces } = units(plan, members, counts, ref);
  if (groups.length + pieces.length < 2 || !groupName(name)) return false;
  const parents = new Set([...groups.map(g => parentOf(plan, g)), ...pieces.map(id => ref(id).grupo)]);
  const parent = parents.size === 1 ? [...parents][0] : '';
  const next: Plano = structuredClone(plan);
  link(next, name, parent);
  for (const g of groups) link(next, g, name);
  for (const id of pieces) (next.piezas[id] ??= { ...ref(id) }).grupo = name;
  prune(next);
  // Depth is checked on the result, before touching the draft.
  if (next.grupos && !validGroups(next.grupos)) return false;
  plan.piezas = next.piezas;
  if (next.grupos) plan.grupos = next.grupos; else delete plan.grupos;
  return true;
}

/** Remove one level: pieces and subgroups move to its parent. */
export function dissolve(plan: Plano, g: string) {
  if (!g) return;
  const parent = parentOf(plan, g);
  for (const c of Object.values(plan.piezas)) if (c.grupo === g) c.grupo = parent;
  for (const [child, p] of Object.entries(plan.grupos ?? {})) if (p === g) link(plan, child, parent);
  link(plan, g, '');
  prune(plan);
}

/** Move a subgroup one level out, keeping its contents. */
export function lift(plan: Plano, g: string) {
  link(plan, g, parentOf(plan, parentOf(plan, g)));
  prune(plan);
}
