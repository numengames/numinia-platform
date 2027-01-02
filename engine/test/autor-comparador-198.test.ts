import { test } from 'node:test';
import assert from 'node:assert/strict';
import { barLines, reassignedLine, unmeasuredLine, projectedLine } from '../apps/plaza/autor-comparar-informe.ts';
import { comparar } from '../apps/plaza/autor-comparar.ts';
import { caja, nuevo, type Caja } from '../apps/plaza/autor-modelo.ts';

// Stand-in for the few DOM calls the comparer makes: no layout engine.
class Fake {
  children: Fake[] = [];
  style: Record<string, string> = {};
  dataset: Record<string, string> = {};
  attributes: Record<string, string> = {};
  textContent = '';
  value = '';
  open = false;
  ontoggle?: () => void;
  tag: string;
  constructor(tag = 'div') { this.tag = tag; }
  append(...nodes: Fake[]) { this.children.push(...nodes); }
  replaceChildren() { this.children = []; }
  remove() {}
  setAttribute(k: string, v: string) { this.attributes[k] = v; }
  all(): Fake[] { return [this, ...this.children.flatMap(n => n.all())]; }
}

function open(original: Map<string, Caja>, draft: Map<string, Caja>, plan = nuevo('Draft'), buttons = new Set<string>()) {
  Object.assign(globalThis, {
    getComputedStyle: () => ({ getPropertyValue: () => '1.25' }),
    document: { createElement: (tag: string) => new Fake(tag) },
  });
  const root = new Fake();
  comparar(root as unknown as HTMLElement, original, draft, id => id, () => false, () => false,
    plan, buttons, () => new Map(), new Set(), new Map(), () => {}, { width: 1280, height: 720, scale: 1 });
  const all = () => root.all();
  return { all, status: () => all().find(n => n.attributes.role === 'status')!.textContent };
}

test('bars, reassigned functions and unmeasured text are reported, never guessed', () => {
  const plan = nuevo('Draft');
  plan.barras.push({ id: 'barra-pc-1', nombre: 'A', columnas: 2, hueco: 44, espacio: 8 });
  plan.piezas['barra-pc-1'] = caja(.2, .2);
  plan.piezas['camara-abrir'] = { ...caja(), barra: 'barra-pc-1', slot: 0, funcion: 'avisos-abrir' };
  const view = open(new Map([['camara-abrir', caja(.1, .1, 44, 44)]]), new Map(Object.entries(plan.piezas)), plan,
    new Set(['camara-abrir']));
  const text = view.status();
  assert.match(text, /Draft bar · barra-pc-1: \d+ × \d+ \(rows × columns\).*buttons: 1 · clipped: 0/);
  assert.match(text, /Reassigned functions \(1\): camara-abrir → avisos-abrir/);
  assert.match(text, /Draft · Text not measured \(drawn by the editor\) \(\d\): .*camara-abrir/);
});

test('empty findings produce no lines', () => {
  assert.equal(reassignedLine(nuevo('Draft'), ['a'], id => id), '');
  assert.equal(unmeasuredLine('Draft', [], id => id), '');
  assert.equal(projectedLine(0), '');
  assert.deepEqual(barLines(nuevo('Draft'), new Set(), new Map(), id => id, 1280, 720, 1), []);
});

test('text size is shown apart from piece zoom and both plans share one inert reference', () => {
  const boxes = new Map([['a', caja(.1, .1, 44, 44)]]);
  const all = open(boxes, new Map(boxes)).all();
  assert.ok(all.some(n => n.textContent.startsWith('Text size (from settings, not changed here): 125%')));
  assert.ok(all.some(n => n.textContent === 'Piece zoom (%)'));
  const scenes = all.filter(n => 'referencia' in n.dataset);
  assert.equal(scenes.length, 2);
  for (const scene of scenes) {
    assert.match(scene.style.cssText, /pointer-events:none/);
    assert.equal(scene.attributes['aria-hidden'], 'true');
  }
});

test('clipping and overlaps by size are computed only when the section is opened', () => {
  const original = new Map([['a', caja(.1, .1, 44, 44)], ['b', caja(.5, .5, 44, 44)]]);
  const draft = new Map([['a', caja(.97, .1, 100, 44)], ['b', caja(.97, .1, 100, 44)]]);
  const all = open(original, draft).all();
  const section = all.find(n => n.tag === 'details')!;
  const body = section.children[1];
  assert.equal(body.textContent, '');
  section.open = true; section.ontoggle!();
  const lines = body.textContent.split('\n');
  assert.equal(lines.length, 10);
  assert.equal(lines[1], '1280 × 720 · clipped original / draft: 0 / 2 · new overlaps: 1');
});
