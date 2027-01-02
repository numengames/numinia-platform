import { test } from 'node:test';
import assert from 'node:assert/strict';
import { caja, leer, nuevo } from '../apps/plaza/autor-modelo.ts';
import { chain, dissolve, lift, prune, units, wrap } from '../apps/plaza/autor-grupos.ts';
import { align } from '../apps/plaza/autor-layout.ts';

const ids = new Set(['a', 'b', 'c', 'd']);
const read = (plan: object) => leer(JSON.stringify(plan), ids, ids);
function setup() {
  const plan = nuevo('Draft');
  for (const id of ids) plan.piezas[id] = caja();
  const ref = (id: string) => plan.piezas[id];
  const group = (members: string[], name: string) => wrap(plan, members, name, () => true, ref);
  return { plan, ref, group };
}

test('flat drafts read and write unchanged', () => {
  const { plan, group } = setup();
  plan.piezas.a.grupo = plan.piezas.b.grupo = 'constructor / a';
  assert.deepEqual(read(plan), { ok: true, valor: plan });
  assert.ok(group(['c', 'd'], 'G'));
  assert.equal('grupos' in plan, false);
});

test('groups nest, detach and dissolve one level at a time', () => {
  const { plan, ref, group } = setup();
  assert.ok(group(['a', 'b'], 'in'));
  assert.ok(group(['a', 'b', 'c'], 'out'));
  assert.deepEqual(plan.grupos, { in: 'out' });
  assert.deepEqual(chain(plan, ref('a').grupo), ['in', 'out']);
  assert.deepEqual(units(plan, ['a', 'b', 'c'], () => true, ref), { groups: ['out'], pieces: [] });
  assert.equal(group(['a', 'b', 'c'], 'same'), false);
  assert.ok(group(['a', 'd'], 'mixed'));
  assert.deepEqual([ref('a').grupo, ref('d').grupo, ref('b').grupo], ['mixed', 'mixed', 'in']);
  assert.deepEqual(read(plan), { ok: true, valor: plan });
  lift(plan, 'in');
  assert.equal('grupos' in plan, false);
  assert.ok(group(['b', 'c'], 'top'));
  assert.ok(group(['a', 'b', 'c', 'd'], 'all'));
  assert.deepEqual(plan.grupos, { top: 'all', mixed: 'all', in: 'top', out: 'top' });
  dissolve(plan, 'all');
  assert.deepEqual(plan.grupos, { in: 'top', out: 'top' });
  assert.deepEqual([ref('a').grupo, ref('b').grupo], ['mixed', 'in']);
});

test('a subgroup made inside a group stays inside it; empty links are pruned', () => {
  const { plan, ref, group } = setup();
  assert.ok(group(['a', 'b', 'c'], 'out'));
  assert.ok(group(['a', 'b'], 'in'));
  assert.deepEqual(plan.grupos, { in: 'out' });
  dissolve(plan, 'in');
  assert.deepEqual([ref('a').grupo, 'grupos' in plan], ['out', false]);
  plan.grupos = { gone: 'out' };
  prune(plan);
  assert.equal('grupos' in plan, false);
});

test('cycles, depth, size and reserved names are refused', () => {
  const { plan, group } = setup();
  const levels = (n: number) => Object.fromEntries(Array.from({ length: n - 1 }, (_, i) => [`g${i}`, `g${i + 1}`]));
  assert.equal(read({ ...plan, grupos: levels(8) }).ok, true);
  for (const grupos of [levels(9), { a: 'a' }, { a: 'b', b: 'c', c: 'a' }, { a: '' }, { a: 1 }, { ' ': 'a' },
    { constructor: 'a' }, [], null, Object.fromEntries(Array.from({ length: 257 }, (_, i) => [`g${i}`, 'root']))])
    assert.deepEqual(read({ ...plan, grupos }), { ok: false, ruta: 'grupos' });
  assert.equal(leer('{"formato":"interfaz-pc@1","nombre":"x","piezas":{},"barras":[],"grupos":{"__proto__":"a"}}', ids, ids).ok, false);
  plan.grupos = levels(8);
  plan.piezas.a.grupo = plan.piezas.b.grupo = plan.piezas.c.grupo = 'g0';
  const before = JSON.stringify(plan);
  assert.equal(group(['a', 'b'], 'ninth'), false);
  assert.equal(JSON.stringify(plan), before);
});

test('right, bottom and centers use scaled sizes and stay on screen', () => {
  const ref = caja(.5, .5, 100, 60), other = { ...caja(0, 0, 40, 40), escala: 2 };
  assert.deepEqual(align([ref, other], ref, 'x', 1, 1000), [.5, .52]);
  assert.deepEqual(align([ref, other], ref, 'x', .5, 1000), [.5, .51]);
  assert.deepEqual(align([ref, other], ref, 'y', 1, 1000), [.5, .48]);
  assert.deepEqual(align([ref, other], ref, 'y', .5, 1000), [.5, .49]);
  assert.deepEqual(align([caja(0, 0, 500, 16)], caja(.9, 0, 16, 16), 'x', 0, 1000), [.5]);
});
