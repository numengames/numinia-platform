import { test } from 'node:test';
import assert from 'node:assert/strict';
import { comparar } from '../apps/plaza/autor-comparar.ts';
import { caja, nuevo, type Caja } from '../apps/plaza/autor-modelo.ts';

type Rect = { left: number; top: number; right: number; bottom: number; width: number; height: number };
const rect = (width: number, height: number): Rect => ({ left: 0, top: 0, right: width, bottom: height, width, height });
const px = (v?: string) => Number.parseFloat(v ?? '0');

// Stand-in DOM. Its only "layout" is one unwrapped line: 10 px per character and 20 px tall, times the inherited text size.
class Fake {
  parentElement: Fake | null = null;
  children: Fake[] = [];
  style: Record<string, any> = { setProperty(this: Record<string, string>, k: string, v: string) { this[k] = v; } };
  dataset: Record<string, string> = {};
  attributes: Record<string, string> = {};
  textContent = '';
  className = '';
  value = '';
  onchange?: () => void;
  tag: string;
  constructor(tag = 'div') { this.tag = tag; }
  append(...nodes: Fake[]) { for (const n of nodes) { n.parentElement = this; this.children.push(n); } }
  replaceChildren() { this.children = []; }
  remove() { const p = this.parentElement; if (p) p.children = p.children.filter(n => n !== this); }
  setAttribute(k: string, v: string) { this.attributes[k] = v; }
  closest() { return null; }
  reportValidity() { return true; }
  all(): Fake[] { return [this, ...this.children.flatMap(n => n.all())]; }
  scale(): number { return Number(this.style['--escala-texto'] ?? this.parentElement?.scale() ?? 1.25); }
  getBoundingClientRect() { return rect(px(this.style.width), px(this.style.height)); }
}

const measured: string[] = [];
function install() {
  Object.assign(globalThis, {
    NodeFilter: { SHOW_TEXT: 4 },
    getComputedStyle: () => ({ getPropertyValue: () => '1.25', overflowX: 'hidden', overflowY: 'hidden' }),
    document: {
      createElement: (tag: string) => new Fake(tag),
      createTreeWalker: (root: Fake) => {
        const nodes = [root, ...root.all().slice(1)].filter(n => n.textContent).map(n => ({ parentElement: n }));
        let i = 0;
        return { nextNode: () => nodes[i++] ?? null };
      },
      createRange: () => {
        let line: Fake;
        return {
          selectNodeContents: (t: { parentElement: Fake }) => { line = t.parentElement; measured.push(line.textContent); },
          getClientRects: () => [rect(line.textContent.length * 10 * line.scale(), 20 * line.scale())],
        };
      },
    },
  });
}

function open(drawn: Record<string, string | null>, labels = new Map(), viewport: { width: number; height: number; scale: number; text?: number } = { width: 1280, height: 720, scale: 1 }) {
  install();
  const plan = nuevo('Draft');
  const original = new Map<string, Caja>([['live', caja(.5, .5, 100, 44)]]);
  const draft = new Map<string, Caja>([['live', caja(.5, .5, 100, 44)]]);
  Object.keys(drawn).forEach((id, i) => draft.set(id, plan.piezas[id] = { ...caja(.1, .1 + i * .2, 100, 44), funcion: 'x' }));
  const dialog = new Fake(), root = new Fake();
  dialog.append(root);
  comparar(root as unknown as HTMLElement, original, draft, id => id, () => false, () => false, plan, new Set(),
    () => new Map(), new Set(), labels, () => {}, viewport,
    { width: 1280, height: 720, lines: ['REAL CHECK'] }, id => drawn[id]);
  const all = () => root.all();
  const status = () => all().find(n => n.attributes.role === 'status')!.textContent;
  const field = () => all().filter(n => n.tag === 'input')[3];
  const setText = (percent: number) => { field().value = String(percent); field().onchange!(); };
  return { all, status, field, setText, viewport, root };
}

test('stand-in text is measured off screen and clipping follows the comparison text size', () => {
  // 7 characters: 70 px at 100 %, 105 px at 150 %, in a 100 px box.
  const view = open({ binding: 'Camera!' });
  assert.equal(view.field().value, '125');
  assert.doesNotMatch(view.status(), /stand-in text|not measured/);
  measured.length = 0;
  view.setText(150);
  assert.ok(measured.includes('Camera!'));
  assert.match(view.status(), /Draft · Clipped editor stand-in text \(1\): binding/);
  view.setText(100);
  assert.doesNotMatch(view.status(), /stand-in text/);
  assert.ok(!view.all().some(n => n.className === 'pieza silueta'), 'measuring nodes are removed');
});

test('icons are reported as unchecked and empty bars make no claim', () => {
  const view = open({ icon: null, frame: '' });
  const text = view.status();
  assert.match(text, /Draft · Icon only: no text to measure, legibility not checked \(1\): icon\n?/);
  assert.doesNotMatch(text, /(checked|measured|text) .*frame|not measured|stand-in text/);
});

test('the text size is local to the view, survives reopening and voids live measurements', () => {
  const labels = new Map([['live', { left: 0, top: 0, right: .5, bottom: .5, cut: false }]]);
  const view = open({}, labels);
  assert.match(view.status(), /REAL CHECK/);
  assert.doesNotMatch(view.status(), /not measured/);
  view.setText(200);
  assert.match(view.status(), /Original · Live button text not measured at this text size \(1\): live/);
  assert.match(view.status(), /Draft · Live button text not measured/);
  assert.doesNotMatch(view.status(), /REAL CHECK/);
  assert.ok(view.all().some(n => n.textContent.startsWith('Text size (from settings, not changed here): 125%')));
  assert.equal(view.viewport.text, 2);
  assert.equal(view.root.style['--escala-texto'], undefined, 'nothing is written outside the view');
  assert.equal(open({}, labels, view.viewport).field().value, '200');
});
