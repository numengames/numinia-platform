// Sparse draft slots. Reserve unmounted and conditional controls too: a redraw must never move a neighbour.
import { maxSlots, type Caja, type Plano } from './autor-modelo.ts';

type Lookup = (id: string) => Caja;
export function occupants(plan: Plano, bar: string, buttons: Iterable<string>) {
  const cells: string[] = [];
  if (!bar) return cells;
  const ids = [...new Set([...buttons, ...Object.keys(plan.piezas)])]
    .filter(id => plan.piezas[id]?.barra === bar);
  // Old drafts only carry a stable sort key. Keep their order until the first explicit placement.
  const pending: string[] = [];
  for (const id of ids) {
    const index = plan.piezas[id].slot;
    if (index === undefined) pending.push(id); else cells[index] = id;
  }
  let next = 0;
  for (const id of pending.sort((a,b) => plan.piezas[a].orden - plan.piezas[b].orden)) {
    while (cells[next]) next++;
    cells[next++] = id;
  }
  return cells;
}

export function moveButton(plan: Plano, id: string, bar: string, buttons: Iterable<string>, ref: Lookup, slot?: number) {
  const source = ref(id), from = source.barra;
  if (source.fija || from && ref(from).fija || bar && (ref(bar).fija || !plan.barras.some(b => b.id === bar))) return false;
  if (from === bar && slot === undefined) return false;
  const ids = [...buttons];
  const target = occupants(plan, bar, ids);
  let index = slot ?? 0;
  if (slot === undefined) while (target[index]) index++;
  if (!Number.isInteger(index) || index < 0 || index >= maxSlots || target[index]) return false;
  // Freeze both sides before freeing a cell, so an old dense bar does not collapse into the gap.
  const pin = (cells: string[]) => cells.forEach((key, i) => { if (i < maxSlots) plan.piezas[key].slot = i; });
  if (from) {
    const owner = plan.barras.find(b => b.id === from);
    if (!owner) return false;
    const previous = from === bar ? target : occupants(plan, from, ids);
    // Keep trailing holes after a rebuild, even if the last button leaves the bar.
    const extent = previous.indexOf(id) + 1;
    if (extent > (owner.slots ?? 0) && extent <= maxSlots) owner.slots = extent;
    if (from !== bar) pin(previous);
  }
  pin(target);
  const box = plan.piezas[id] ??= { ...source };
  box.barra = bar;
  if (bar) { box.slot = index; box.grupo = ''; } else delete box.slot;
  return true;
}

export function emptySlot(plan: Plano, id: string, buttons: Set<string>, ref: Lookup) {
  if (!buttons.has(id) || !ref(id).barra || !moveButton(plan,id,'',buttons,ref)) return false;
  plan.piezas[id].regla = 'Oculto';
  return true;
}

// An empty address takes the physical control. An occupied one keeps its own geometry
// and takes the incoming binding. Never fall back to another slot or evict an absent control.
export function placeAt(plan: Plano, id: string, bar: string, slot: number, buttons: Set<string>, ref: Lookup) {
  if (!buttons.has(id) || !bar || !Number.isInteger(slot) || slot < 0 || slot >= maxSlots) return false;
  const target = occupants(plan,bar,buttons)[slot];
  if (target) return routeFunction(plan,id,target,false,buttons,ref) ? target : false;
  if (!moveButton(plan,id,bar,buttons,ref,slot)) return false;
  if (plan.piezas[id].regla === 'Oculto') plan.piezas[id].regla = 'Base';
  return id;
}

// Change bindings, not button geometry. A transfer releases its source cell and reveals the destination.
export function routeFunction(plan: Plano, from: string, to: string, swap: boolean, buttons: Set<string>, ref: Lookup) {
  if (from === to || !buttons.has(from) || !buttons.has(to)) return false;
  const a = ref(from), b = ref(to);
  if (a.fija || b.fija || a.barra && ref(a.barra).fija || b.barra && ref(b.barra).fija) return false;
  const source = a.funcion || from, destination = b.funcion || to;
  if (!swap && a.barra && !moveButton(plan, from, '', buttons, ref)) return false;
  const left = plan.piezas[from] ??= {...a}, right = plan.piezas[to] ??= {...b};
  right.funcion = source === to ? '' : source;
  if (swap) left.funcion = destination === from ? '' : destination;
  else {
    left.regla = 'Oculto';
    if (right.regla === 'Oculto') right.regla = 'Base';
  }
  return true;
}
