// Runs the real wiring of autor-pc.ts (resize, selection, focus, keyboard) with the stylesheet stubbed out.
// The DOM is a stand-in without layout: it proves the wiring, not what a browser paints.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({
  load: (url, context, next) => url.endsWith('.css')
    ? { format: 'module', source: '', shortCircuit: true } : next(url, context),
});

class Node_ extends EventTarget {
  parentElement: Node_ | null = null;
  children: Node_[] = [];
  style: Record<string, any> = {
    setProperty() {}, removeProperty() {}, getPropertyValue: () => '', getPropertyPriority: () => '',
  };
  dataset: Record<string, string> = {};
  attributes: Record<string, string> = {};
  textContent = ''; value = ''; className = ''; id = ''; type = '';
  open = false; inert = false; disabled = false; scrollTop = 0; offsetTop = 0; offsetHeight = 0; tabIndex = 0;
  onclick?: (e: unknown) => void;
  onchange?: () => void;
  ontoggle?: () => void;
  onclose?: () => void;
  oncancel?: (e: unknown) => void;
  tag: string;
  constructor(tag = 'div') { super(); this.tag = tag; }
  classList = { add: (c: string) => { this.className += ' ' + c; }, remove() {}, toggle() {}, contains: () => false };
  get options() { return this.children; }
  get selectedOptions() { return this.children.filter(n => n.value === this.value); }
  get text() { return this.textContent; }
  get isConnected(): boolean { return this === doc.body || !!this.parentElement?.isConnected; }
  append(...nodes: Node_[]) { for (const n of nodes) { n.parentElement = this; this.children.push(n); } }
  replaceChildren() { for (const n of [...this.children]) n.remove(); }
  remove() {
    const p = this.parentElement;
    if (!p) return;
    // As in a browser: focus inside a removed subtree falls back to the page.
    if (this.contains(doc.activeElement)) doc.activeElement = doc.body;
    p.children = p.children.filter(n => n !== this);
    this.parentElement = null;
  }
  contains(n: Node_ | null): boolean { for (; n; n = n.parentElement) if (n === this) return true; return false; }
  setAttribute(k: string, v: string) { this.attributes[k] = v; }
  getAttribute(k: string) { return this.attributes[k] ?? null; }
  focus() {
    if (!this.isConnected) return;
    for (let n: Node_ | null = this; n; n = n.parentElement) if (n.inert) return;
    doc.activeElement = this;
  }
  blur() { if (doc.activeElement === this) doc.activeElement = doc.body; }
  matches(selector: string): boolean {
    let rest = selector;
    const tag = /^[a-z]+/.exec(rest)?.[0];
    if (tag) { if (tag !== this.tag) return false; rest = rest.slice(tag.length); }
    for (const [, id, cls, key, value] of rest.matchAll(/#([\w-]+)|\.([\w-]+)|\[data-([\w-]+)(?:="([^"]*)")?\]/g)) {
      if (id && this.id !== id) return false;
      if (cls && !this.className.split(' ').includes(cls)) return false;
      if (key) {
        const v = this.dataset[key.replace(/-(\w)/g, (_, c) => c.toUpperCase())];
        if (v === undefined || value !== undefined && v !== value) return false;
      }
    }
    return true;
  }
  all(): Node_[] { return [this, ...this.children.flatMap(n => n.all())]; }
  querySelectorAll(selector: string) {
    const parts = selector.split(' ');
    return this.all().slice(1).filter(n => {
      if (!n.matches(parts.at(-1)!)) return false;
      let p = n.parentElement;
      for (let i = parts.length - 2; i >= 0; i--) {
        while (p && !p.matches(parts[i])) p = p.parentElement;
        if (!p) return false;
        p = p.parentElement;
      }
      return true;
    });
  }
  querySelector(selector: string) { return this.querySelectorAll(selector)[0] ?? null; }
  showModal() { this.open = true; this.querySelector('button')?.focus(); }
  close() { this.open = false; if (this.contains(doc.activeElement)) doc.activeElement = doc.body; }
  reportValidity() { return true; }
  checkValidity() { return true; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 0, height: 0 }; }
  setPointerCapture() {}
}
class Input extends Node_ {}
class Select extends Node_ {}
class Button extends Node_ {}

const body = new Node_('body');
const doc: any = Object.assign(new EventTarget(), {
  body, head: new Node_('head'), elementsFromPoint: () => [], activeElement: body, hidden: false, documentElement: new Node_('html'),
  createElement: (tag: string) => tag === 'input' ? new Input(tag) : tag === 'select' ? new Select(tag)
    : tag === 'button' ? new Button(tag) : new Node_(tag),
  getElementById: (id: string) => body.querySelector('#' + id),
  querySelector: (s: string) => s.startsWith('#mundo-lleno') ? null : body.querySelector(s),
  querySelectorAll: () => [],
});
const win = Object.assign(new EventTarget(), {
  matchMedia: () => Object.assign(new EventTarget(), { matches: false }),
  setTimeout: () => 0,
});
const storage = () => ({ getItem: () => null, setItem() {} });
Object.assign(globalThis, {
  window: win, document: doc, CSS: { escape: (s: string) => s }, innerWidth: 1280, innerHeight: 720,
  HTMLElement: Node_, HTMLInputElement: Input, HTMLSelectElement: Select, HTMLButtonElement: Button,
  MutationObserver: class { observe() {} disconnect() {} },
  getComputedStyle: () => ({ getPropertyValue: () => '1' }),
  sessionStorage: storage(), localStorage: storage(),
});

const { abrirAutor } = await import('../apps/plaza/autor-pc.ts');

function resize(width: number, height: number) {
  Object.assign(globalThis, { innerWidth: width, innerHeight: height });
  win.dispatchEvent(new Event('resize'));
}
function key(name: string) {
  const e = Object.assign(new Event('keydown', { cancelable: true }), { key: name, code: name, repeat: false });
  win.dispatchEvent(e);
  // Escape left unprevented reaches the modal dialog as the browser's cancel.
  if (name === 'Escape' && !e.defaultPrevented) dialog()?.oncancel!(new Event('cancel', { cancelable: true }));
  return e;
}
const dialog = () => doc.getElementById('autor-pc') as Node_ | null;
const all = () => dialog()!.all();
const host = () => doc.getElementById('autor-planos') as Node_ | null;
const focused = () => doc.activeElement as Node_;
const byId = (id: string) => dialog()!.querySelector('#' + id)!;
const click = (n: Node_) => { n.focus(); n.onclick!({ detail: 0 }); };
const piece = (plan: string | undefined) => all().find(n => n.dataset.component === 'hud.personaje' && n.dataset.plano === plan)!;
const back = () => host()!.children.at(-1)!;
const field = (cmp: string) => all().find(n => n.dataset.cmp === cmp)!;

// An editor with one sample piece on screen, ready to compare.
function open(t: { after(fn: () => void): void }) {
  Object.assign(globalThis, { innerWidth: 1280, innerHeight: 720 });
  body.replaceChildren();
  const view = { cam: { estado: () => ({ yaw: 0, bloqueada: false }), previewOrbit() {}, bloquear() {} } };
  abrirAutor(view as never);
  t.after(() => { win.dispatchEvent(new Event('pagehide')); });
  click(all().find(n => n.dataset.foco === 'Combate')!);
  click(byId('autor-comparar'));
  assert.ok(host(), 'the comparison opens');
  assert.equal(focused(), back());
}

test('a resize rebuilds the comparison in place, keeping selection, open section and focus', t => {
  open(t);
  const first = host()!;
  click(piece('1'));
  const section = all().find(n => n.tag === 'details' && n.children[0]?.dataset.cmp === 'sizes')!;
  section.open = true; section.ontoggle!();
  for (const [width, height] of [[1500, 800], [1000, 700]]) {
    resize(width, height);
    assert.equal(host(), first);
    assert.equal(all().filter(n => n.id === 'autor-planos').length, 1);
    assert.equal(focused(), piece('1'));
    assert.equal(piece('1').attributes['aria-pressed'], 'true');
    assert.equal(all().find(n => n.tag === 'details' && n.children[0]?.dataset.cmp === 'sizes')!.open, true);
    assert.equal(field('width').value, String(width));
    assert.equal(field('height').value, String(height));
    assert.equal(dialog()!.open, true);
    // The editor behind stays out of reach.
    assert.deepEqual(dialog()!.children.filter(n => n !== host()).map(n => n.inert), [true, true, true, true]);
  }
});

test('a resize keeps the focus on Back, and a typed resolution stays', t => {
  open(t);
  resize(1500, 800);
  assert.equal(focused(), back());
  field('width').value = '1920'; field('width').onchange!();
  field('zoom').focus();
  resize(1400, 750);
  assert.equal(focused(), field('zoom'));
  assert.equal(field('width').value, '1920');
});

test('keyboard after a resize: arrows edit nothing and Escape returns to Compare, then leaves', t => {
  open(t);
  click(piece('1'));
  resize(1500, 800);
  key('ArrowLeft');
  assert.equal(byId('autor-comparar').parentElement!.children.find(n => n.textContent === 'Undo')!.disabled, true);
  key('Escape');
  assert.equal(host(), null);
  assert.equal(focused(), byId('autor-comparar'));
  assert.ok(dialog()!.children.every(n => !n.inert));
  key('Escape');
  assert.equal(dialog(), null);
});

test('editing from the comparison lands on the inspector of that piece, and a later resize does not reopen it', t => {
  open(t);
  click(piece('1'));
  click(all().find(n => n.dataset.edit === 'hud.personaje')!);
  assert.equal(host(), null);
  assert.equal(focused().tag, 'summary');
  assert.equal(focused().parentElement!.dataset.inspector, 'hud.personaje');
  resize(1500, 800);
  assert.equal(host(), null);
});

test('a window too narrow for the editor closes it', t => {
  open(t);
  resize(800, 700);
  assert.equal(dialog(), null);
});

test('reopening the editor and saving updates the same draft, but never a copy that differs', t => {
  const map = () => {
    const data: Record<string, string> = {};
    return { data, getItem: (k: string) => data[k] ?? null, setItem(k: string, v: string) { data[k] = v; } };
  };
  const local = map(), before = { localStorage: globalThis.localStorage, sessionStorage: globalThis.sessionStorage };
  Object.assign(globalThis, { localStorage: local, sessionStorage: map(), innerWidth: 1280, innerHeight: 720 });
  t.after(() => Object.assign(globalThis, before));
  const button = (label: string) => all().find(n => n.tag === 'button' && n.textContent === label)!;
  const keys = () => Object.keys(local.data).filter(k => !k.includes('/~')).sort();
  const view = { cam: { estado: () => ({ yaw: 0, bloqueada: false }), previewOrbit() {}, bloquear() {} } };
  const reopen = () => { if (dialog()) click(button('Exit')); body.replaceChildren(); abrirAutor(view as never); click(all().find(n => n.dataset.foco === 'Combate')!); };
  const toggleLock = () => {
    const select = all().find(n => n.tag === 'select' && n.children.some(o => o.value === 'hud.personaje'))!;
    select.value = 'hud.personaje'; select.onchange!();
    click(button('Lock') ?? button('Unlock'));
  };
  t.after(() => { win.dispatchEvent(new Event('pagehide')); });
  reopen();
  click(button('Save draft'));
  const [first] = keys();
  for (let i = 0; i < 2; i++) {
    reopen();
    toggleLock();
    click(button('Save draft'));
    assert.deepEqual(keys(), [first]);
  }
  // Another tab changed the stored draft: the recovered one must not replace it.
  const other = JSON.stringify({ ...JSON.parse(local.data[first]), piezas: {} });
  local.data[first] = other;
  reopen();
  click(button('Save draft'));
  assert.equal(local.data[first], other);
  assert.equal(keys().length, 2);
});
