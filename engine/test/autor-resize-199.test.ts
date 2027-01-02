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
  focus() { (globalThis as any).document.activeElement = this; }
  reportValidity() { return true; }
  scrollIntoView() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 0, height: 0 }; }
  all(): Fake[] { return [this, ...this.children.flatMap(n => n.all())]; }
}

// The same host element is mounted again after a window resize, as the editor does.
function open() {
  Object.assign(globalThis, { document: { createElement: (tag: string) => new Fake(tag), activeElement: null } });
  const root = new Fake(), viewport = { width: 1280, height: 720, scale: 1 };
  const boxes = () => new Map<string, Caja>([['one', caja(.5, .5, 100, 44)], ['two', caja(.5, .5, 100, 44)]]);
  const mount = (width: number, height: number) => comparar(root as unknown as HTMLElement, boxes(), boxes(), id => id, () => false,
    () => false, nuevo('Draft'), new Set(), () => new Map(), new Set(), new Map(), () => {}, viewport, { width, height, lines: [] });
  const all = () => root.all();
  const field = (i: number) => all().filter(n => n.tag === 'input')[i];
  const set = (i: number, value: number) => { field(i).value = String(value); field(i).onchange!(); };
  const size = () => [Number(field(0).value), Number(field(1).value)];
  const piece = (plan: string | undefined) => all().find(n => n.dataset.component === 'two' && n.dataset.plano === plan)!;
  const focused = () => (globalThis as any).document.activeElement as Fake;
  return { all, mount, viewport, field, set, size, piece, focused };
}

test('without a chosen resolution the comparison follows the window and keeps zoom and text size', () => {
  const view = open();
  view.mount(1280, 720);
  view.set(2, 150);
  view.set(3, 130);
  view.mount(1500, 800);
  assert.deepEqual(view.size(), [1500, 800]);
  assert.equal(view.field(2).value, '150');
  assert.equal(view.field(3).value, '130');
});

test('an explicit resolution, preset or typed, survives a window resize', () => {
  const preset = open();
  preset.mount(1280, 720);
  const list = preset.all().find(n => n.tag === 'select')!;
  list.value = '1920x1080';
  list.onchange!();
  preset.mount(1500, 800);
  assert.deepEqual(preset.size(), [1920, 1080]);
  for (const [i, expected] of [[0, [1000, 720]], [1, [1280, 1000]]] as const) {
    const typed = open();
    typed.mount(1280, 720);
    typed.set(i, 1000);
    typed.mount(1500, 800);
    assert.deepEqual(typed.size(), expected);
  }
});

test('selection, open section and focus survive a window resize', () => {
  const view = open();
  const first = view.mount(1280, 720);
  view.piece('1').onclick!();
  view.piece('1').focus();
  const section = view.all().find(n => n.tag === 'details')!;
  section.open = true;
  section.ontoggle!();
  const saved = first.save();
  const second = view.mount(1500, 800);
  assert.equal(second.restore(saved), true);
  assert.equal(view.focused(), view.piece('1'));
  assert.equal(view.piece('1').attributes['aria-pressed'], 'true');
  const table = view.all().find(n => n.tag === 'details')!;
  assert.equal(table.open, true);
  assert.equal(table.children[1].textContent.split('\n').length, 10);
});

test('controls, list items, overlap pairs and edit actions get the focus back', () => {
  const pick: ((v: ReturnType<typeof open>) => Fake)[] = [
    v => v.field(2),
    v => v.all().find(n => n.tag === 'select')!,
    v => v.all().find(n => n.tag === 'summary')!,
    v => v.piece(undefined),
    v => v.all().find(n => n.dataset.pair !== undefined)!,
    v => v.all().find(n => n.dataset.edit === 'two')!,
  ];
  for (const target of pick) {
    const view = open();
    const first = view.mount(1280, 720);
    view.all().find(n => n.dataset.pair !== undefined)!.onclick!();
    target(view).focus();
    const saved = first.save();
    assert.equal(view.mount(1500, 800).restore(saved), true);
    assert.equal(view.focused(), target(view));
    assert.equal(view.all().find(n => n.dataset.pair !== undefined)!.attributes['aria-pressed'], 'true');
  }
});

test('focus outside the comparison body is left to the caller', () => {
  const view = open();
  const saved = view.mount(1280, 720).save();
  assert.equal(view.mount(1500, 800).restore(saved), false);
});
