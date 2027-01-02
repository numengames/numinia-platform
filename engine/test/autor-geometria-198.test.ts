import { test } from 'node:test';
import assert from 'node:assert/strict';
import { revisarHud } from '../apps/plaza/autor-oclusion.ts';
import { colocar, comparar } from '../apps/plaza/autor-comparar.ts';
import { freeCenter, target, textCut } from '../apps/plaza/autor-access.ts';
import { caja, nuevo, type Caja } from '../apps/plaza/autor-modelo.ts';

const sizes = [[900, 600], [1280, 720], [1366, 768], [1920, 1080], [2560, 1440], [3840, 2160]] as const;
const scales = [.5, 1, 2];

// Stand-ins for the few browser calls these functions make: no DOM, no layout engine.
type Rect = { x: number; y: number; w: number; h: number };
class Fake {
  parentElement: Fake | null = null;
  children: Fake[] = [];
  childNodes: { nodeType: number; textContent: string; parentElement: Fake; rect: Rect }[] = [];
  isConnected = true;
  style: Record<string, string> = {};
  dataset: Record<string, string> = {};
  attributes: Record<string, string> = {};
  textContent = '';
  value = '';
  css: Record<string, string>;
  tag: string;
  rect: Rect;
  layout?: Rect;
  constructor(tag = 'div', rect: Rect = { x: 0, y: 0, w: 0, h: 0 }, css: Record<string, string> = {}) {
    this.tag = tag; this.rect = rect;
    this.css = { backgroundColor: 'rgba(0, 0, 0, 0)', backgroundImage: 'none', pointerEvents: 'auto', position: 'static',
      overflowX: 'visible', overflowY: 'visible', transform: 'none', translate: 'none', scale: 'none', ...css };
    for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
      this.css[`border${side}Width`] ??= '0px'; this.css[`border${side}Color`] ??= 'rgb(0, 0, 0)';
    }
  }
  get offsetWidth() { return this.layout?.w ?? this.rect.w; }
  get offsetHeight() { return this.layout?.h ?? this.rect.h; }
  append(...nodes: Fake[]) { for (const n of nodes) { n.parentElement = this; this.children.push(n); } }
  replaceChildren() { this.children = []; }
  remove() { const p = this.parentElement; if (p) p.children = p.children.filter(n => n !== this); }
  text(value: string, rect: Rect) { this.childNodes.push({ nodeType: 3, textContent: value, parentElement: this, rect }); }
  setAttribute(k: string, v: string) { this.attributes[k] = v; }
  checkVisibility() { return true; }
  closest() { return null; }
  contains(n: Fake | null): boolean { return !!n && (n === this || this.contains(n.parentElement)); }
  matches(selector: string) { return selector.split(',').includes(this.tag); }
  querySelectorAll(selector: string): Fake[] {
    return this.children.flatMap(n => [...n.matches(selector) ? [n] : [], ...n.querySelectorAll(selector)]);
  }
  getBoundingClientRect() { return box(this.rect); }
}
const box = ({ x, y, w, h }: Rect) => ({ left: x, top: y, right: x + w, bottom: y + h, width: w, height: h, x, y });

// `painted` is the stacking order, bottom first.
function page(width: number, height: number, painted: Fake[]) {
  const head = new Fake('head');
  const inside = (r: Rect, x: number, y: number) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
  Object.assign(globalThis, {
    innerWidth: width, innerHeight: height, Node: { TEXT_NODE: 3 }, NodeFilter: { SHOW_TEXT: 4 },
    getComputedStyle: (n: Fake) => n.css,
    document: {
      head, body: new Fake('body'), documentElement: new Fake('html'),
      createElement: (tag: string) => new Fake(tag),
      createRange: () => {
        let rect: Rect | undefined;
        return { selectNodeContents: (t: { rect: Rect }) => { rect = t.rect; }, getClientRects: () => rect ? [box(rect)] : [] };
      },
      createTreeWalker: (root: Fake) => {
        const all = (n: Fake): Fake['childNodes'] => [...n.childNodes, ...n.children.flatMap(all)];
        const nodes = all(root); let i = 0;
        return { nextNode: () => nodes[i++] ?? null };
      },
      elementsFromPoint: (x: number, y: number) => painted
        .filter(n => inside(n.rect, x, y) && (n.css.pointerEvents !== 'none' || head.children.length > 0)).reverse(),
    },
  });
  return head;
}
const review = (pieces: Record<string, Fake>) =>
  revisarHud(Object.entries(pieces).map(([id, nodo]) => ({ id, nodo: nodo as unknown as HTMLElement })),
    new Set(), new Fake() as unknown as Element);

test('occlusion counts hidden samples at six window sizes and three scales', () => {
  for (const [w, h] of sizes) for (const scale of scales) {
    const side = 48 * scale;
    const button = new Fake('button', { x: w - side, y: h - side, w: side, h: side });
    // Pass-through paint over the right half: hides two corner samples and the centre stays free.
    const veil = new Fake('div', { x: w - side * .4, y: h - side, w: side * .4, h: side },
      { backgroundColor: 'rgb(9, 0, 0)', pointerEvents: 'none' });
    const head = page(w, h, [button, veil]);
    assert.deepEqual(review({ action: button, veil }),
      { controls: 1, found: [{ id: 'action', control: 1, kind: 'covered', by: 'veil', points: 2 }], texts: [] }, `${w}x${h}@${scale}`);
    assert.equal(head.children.length, 0);
    veil.css.pointerEvents = 'auto';
    assert.deepEqual(review({ action: button, veil }).found,
      [{ id: 'action', control: 1, kind: 'blocked', by: 'veil', points: 2 }]);
  }
});

test('only samples inside the window are tested', () => {
  for (const [w, h] of sizes) {
    const button = new Fake('button', { x: w - 20, y: 0, w: 48, h: 48 });
    const wall = new Fake('div', { x: w - 20, y: 0, w: 48, h: 48 });
    page(w, h, [button, wall]);
    assert.equal(review({ action: button, wall }).found[0].points, 2);
    button.rect = { ...button.rect, x: w }; wall.rect = button.rect;
    assert.deepEqual(review({ action: button, wall }).found, []);
  }
});

test('a see-through frame hides only what its border strip crosses', () => {
  const border: Record<string, string> = {};
  for (const side of ['Top', 'Right', 'Bottom', 'Left']) border[`border${side}Width`] = '4px';
  for (const scale of scales) {
    const button = new Fake('button', { x: 100, y: 100, w: 50, h: 50 });
    const frame = new Fake('div', { x: 0, y: 0, w: 400 * scale, h: 400 * scale }, { ...border, pointerEvents: 'none' });
    frame.layout = { x: 0, y: 0, w: 400, h: 400 };
    page(1280, 720, [button, frame]);
    assert.deepEqual(review({ action: button, frame }).found, [], `inside the frame @${scale}`);
    // The left strip, 4 layout px wide, lies on the two left samples of the control.
    frame.rect = { ...frame.rect, x: 110 - 2 * scale };
    assert.deepEqual(review({ action: button, frame }).found,
      [{ id: 'action', control: 1, kind: 'covered', by: 'frame', points: 2 }], `strip @${scale}`);
  }
});

test('text is clipped past one pixel of the window or of a hidden box', () => {
  for (const [w, h] of sizes) {
    const label = new Fake('div', { x: 0, y: 0, w: 100, h: 20 });
    const line = (x: number, y: number) => { label.childNodes = []; label.rect = { x, y, w: 100, h: 20 }; label.text('a', label.rect); };
    page(w, h, [label]);
    for (const [x, y, cut] of [[-1, -1, false], [w - 99, h - 19, false], [-2, 0, true], [0, h - 18, true], [w - 98, 0, true]] as const) {
      line(x, y);
      assert.deepEqual(review({ label }).texts, cut ? ['label'] : [], `${w}x${h} ${x},${y}`);
    }
    line(0, 0);
    label.css.overflowX = 'hidden'; label.rect = { x: 0, y: 0, w: 98, h: 20 };
    assert.deepEqual(review({ label }).texts, ['label']);
    label.css.overflowX = 'auto';
    assert.deepEqual(review({ label }).texts, []);
  }
});

const at = (x: number, y: number, w: number, h: number, width: number, height: number): Caja =>
  ({ ...caja(x / width, y / height, w, h) });

test('placed boxes keep scale and one-pixel edge tolerance', () => {
  for (const [w, h] of sizes) for (const scale of scales) {
    const side = 48 * scale;
    const place = (x: number) => colocar(new Map([['a', at(x, h - side, 48, 48, w, h)]]), w, h, scale, new Set()).get('a')!;
    const inside = place(w - side + .9), outside = place(w - side + 1.1);
    assert.deepEqual([inside.w, inside.h, inside.recorte, outside.recorte], [side, side, false, true], `${w}x${h}@${scale}`);
  }
});

test('usable control area, central room and clipped glyphs at the edges', () => {
  for (const [w, h] of sizes) {
    const b = { x: w - 24, y: h - 24, w: 48, h: 48 };
    assert.equal(target(b, w, h), 'ok');
    assert.equal(target({ ...b, x: w - 23 }, w, h), 'small');
    assert.equal(target({ ...b, y: h }, w, h), 'outside');
    assert.equal(freeCenter([{ x: 0, y: 0, w: w / 2, h }, { x: 0, y: 0, w: w / 4, h }], w, h), 50);
    const glyphs = { left: 0, top: 0, right: 1, bottom: 1, cut: false };
    assert.equal(textCut(glyphs, { x: w - 47, y: 0, w: 48, h: 48 }, w, h), false);
    assert.equal(textCut(glyphs, { x: w - 46, y: 0, w: 48, h: 48 }, w, h), true);
  }
});

test('the comparison counts only new overlaps deeper than one pixel', () => {
  for (const [w, h] of sizes) for (const scale of scales) {
    const side = 48 * scale;
    const report = (gap: number, before: number, related = false) => {
      page(w, h, []);
      const pair = (x: number) => new Map([['a', at(100, 100, 48, 48, w, h)], ['b', at(100 + x, 100, 48, 48, w, h)]]);
      const root = new Fake();
      comparar(root as unknown as HTMLElement, pair(before), pair(gap), id => id, () => related, () => false,
        nuevo('Desktop'), new Set(), () => new Map(), new Set(), new Map(), () => {}, { width: w, height: h, scale });
      const find = (n: Fake): Fake | undefined => n.attributes.role === 'status' ? n : n.children.map(find).find(Boolean);
      return find(root)!.textContent.split('\n')[0];
    };
    const none = 'No new overlaps at this size.';
    assert.equal(report(side - .9, side * 2), none, `${w}x${h}@${scale}`);
    assert.equal(report(side - 1.1, side * 2), 'New overlaps (see list): 1', `${w}x${h}@${scale}`);
    assert.equal(report(0, 0), none);
    assert.equal(report(0, side * 2, true), none);
  }
});
