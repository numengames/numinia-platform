import { test } from 'node:test';
import assert from 'node:assert/strict';
import { comparar } from '../apps/plaza/autor-comparar.ts';
import { caja, nuevo, type Caja } from '../apps/plaza/autor-modelo.ts';

// Stand-in DOM without layout: only what the comparison writes and reads back.
class Fake {
  parentElement: Fake | null = null;
  children: Fake[] = [];
  style: Record<string, any> = { setProperty() {} };
  dataset: Record<string, string> = {};
  attributes: Record<string, string> = {};
  textContent = '';
  value = '';
  open = false;
  onchange?: () => void;
  onclick?: () => void;
  ontoggle?: () => void;
  tag: string;
  constructor(tag = 'div') { this.tag = tag; }
  append(...nodes: Fake[]) { for (const n of nodes) { n.parentElement = this; this.children.push(n); } }
  replaceChildren() { this.children = []; }
  remove() { const p = this.parentElement; if (p) p.children = p.children.filter(n => n !== this); }
  setAttribute(k: string, v: string) { this.attributes[k] = v; }
  reportValidity() { return true; }
  scrollIntoView() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 0, height: 0 }; }
  all(): Fake[] { return [this, ...this.children.flatMap(n => n.all())]; }
}

function open(original: Map<string, Caja>, draft: Map<string, Caja>, plan = nuevo('Draft'), hidden = new Set<string>(), buttons = new Set<string>()) {
  Object.assign(globalThis, { document: { createElement: (tag: string) => new Fake(tag) } });
  const root = new Fake(), sizes: string[] = [];
  comparar(root as unknown as HTMLElement, original, draft, id => id, () => false, id => hidden.has(id), plan, buttons,
    (w, h) => { sizes.push(`${w}x${h}`); return new Map(); }, new Set(), new Map(), () => {}, { width: 1280, height: 720, scale: 1 });
  const all = () => root.all();
  const field = (i: number) => all().filter(n => n.tag === 'input')[i];
  const set = (i: number, value: number) => { field(i).value = String(value); field(i).onchange!(); };
  const table = () => all().find(n => n.tag === 'details')!;
  const toggle = (value: boolean) => { table().open = value; table().ontoggle!(); };
  const rows = () => table().children[1].textContent;
  return { all, set, toggle, rows, sizes };
}

const one = () => new Map<string, Caja>([['live', caja(.5, .5, 100, 44)]]);

test('the ten-size table is computed on demand and again only when the zoom changes', () => {
  const view = open(one(), one());
  assert.equal(view.sizes.length, 1, 'a closed table costs nothing');
  view.toggle(true);
  assert.equal(view.sizes.length, 11);
  const rows = view.rows();
  assert.equal(rows.split('\n').length, 10);
  view.toggle(false);
  view.toggle(true);
  assert.equal(view.sizes.length, 11, 'reopening reuses the table');
  view.set(0, 1920);
  view.set(3, 150);
  assert.equal(view.sizes.length, 13, 'another size or text size only lays out the view');
  assert.equal(view.rows(), rows);
  view.toggle(false);
  view.set(2, 200);
  assert.equal(view.sizes.length, 14, 'a closed table ignores the zoom');
  view.toggle(true);
  assert.equal(view.sizes.length, 24);
  assert.equal(view.sizes.at(-1), '1920x1080', 'ten presets are laid out at half size for 200 % zoom');
});

test('a piece the current state does not draw is never reported as clipped', () => {
  // Outside the right edge in both plans; the draft does not draw it in this state.
  const outside = () => new Map<string, Caja>([['live', caja(.99, .5, 100, 44)]]);
  const view = open(new Map(), outside(), nuevo('Draft'), new Set(['live']));
  const item = () => view.all().find(n => n.tag === 'button' && n.dataset.component === 'live')!;
  assert.doesNotMatch(item().textContent, /⚠/);
  item().onclick!();
  assert.ok(!view.all().some(n => n.textContent.includes('CLIPPED')));
  const shown = open(new Map(), outside());
  assert.match(shown.all().find(n => n.tag === 'button' && n.dataset.component === 'live' && !n.dataset.plano)!.textContent, /⚠/);
});

test('the bar line does not count a button the state does not draw', () => {
  const plan = nuevo('Draft');
  plan.barras.push({ id: 'barra-pc-1', nombre: 'Bar', columnas: 1, hueco: 2000, espacio: 8 });
  plan.piezas['barra-pc-1'] = caja(.99, .5);
  plan.piezas.act = { ...caja(.99, .5, 44, 44), barra: 'barra-pc-1' }; // A slot larger than the screen cannot fit.
  const draft = () => new Map<string, Caja>([['barra-pc-1', plan.piezas['barra-pc-1']], ['act', plan.piezas.act]]);
  const line = (hidden: Set<string>) => open(new Map(), draft(), plan, hidden, new Set(['act'])).all().find(n => n.attributes.role === 'status')!.textContent
    .split('\n').find(l => l.startsWith('Draft bar'))!;
  assert.match(line(new Set()), /buttons: 1 · clipped: 1/);
  assert.match(line(new Set(['act'])), /clipped: 0/);
});
