import { test } from 'node:test';
import assert from 'node:assert/strict';
import { caja, leer, nuevo } from '../apps/plaza/autor-modelo.ts';
import { asignar, meterEnBarra } from '../apps/plaza/autor-funciones.ts';
import { emptySlot, moveButton, occupants, placeAt, routeFunction } from '../apps/plaza/autor-slots.ts';
import { grid } from '../apps/plaza/autor-layout.ts';

const camera = 'camara-abrir', notices = 'avisos-abrir';
const buttons = new Set([camera, notices]);
const first = 'barra-pc-1', second = 'barra-pc-2';
function setup() {
  const plan = nuevo('Draft');
  for (const id of [first, second]) {
    plan.barras.push({id,nombre:id,columnas:3,hueco:44,espacio:8});
    plan.piezas[id] = caja();
  }
  const ref = (id: string) => plan.piezas[id] ?? caja();
  const read = () => leer(JSON.stringify(plan),buttons,buttons);
  return {plan,ref,read};
}

test('a drop targets the exact slot and a same-bar move does not pack its neighbours', () => {
  const {plan,ref,read} = setup();
  assert.ok(meterEnBarra(plan,first,camera,buttons,ref,5));
  assert.ok(meterEnBarra(plan,first,notices,buttons,ref));
  assert.equal(ref(notices).slot,0);
  assert.ok(meterEnBarra(plan,first,notices,buttons,ref,2));
  assert.equal(ref(camera).slot,5);
  const result = read(); assert.ok(result.ok);
  assert.deepEqual([...occupants(result.valor,first,buttons)], [undefined,undefined,notices,undefined,undefined,camera]);
});

test('an old draft keeps its order and an absent button keeps its reserved cell', () => {
  const {plan,ref,read} = setup();
  plan.piezas[camera] = {...caja(),barra:first,orden:-5};
  plan.piezas[notices] = {...caja(),barra:first,orden:4};
  assert.ok(read().ok);
  assert.ok(moveButton(plan,camera,second,[camera],ref,1));
  assert.equal(ref(notices).slot,1);
  assert.equal(moveButton(plan,camera,first,[camera],ref,1),false);
  assert.ok(moveButton(plan,camera,'',buttons,ref));
  assert.equal('slot' in ref(camera),false);
  assert.ok(read().ok);
});

test('swap only exchanges actions, transfer frees the source and reveals the target', () => {
  const {plan,ref,read} = setup();
  moveButton(plan,camera,first,buttons,ref,3);
  moveButton(plan,notices,second,buttons,ref,4);
  assert.ok(routeFunction(plan,camera,notices,true,buttons,ref));
  assert.deepEqual([ref(camera).funcion,ref(notices).funcion],[notices,camera]);
  assert.deepEqual([ref(camera).slot,ref(notices).slot],[3,4]);
  ref(notices).regla='Oculto';
  assert.ok(routeFunction(plan,camera,notices,false,buttons,ref));
  assert.equal(ref(camera).regla,'Oculto');
  assert.equal(ref(camera).barra,'');
  assert.equal(ref(notices).regla,'Base');
  assert.equal(ref(notices).slot,4);
  assert.ok(read().ok);
});

test('locked bars and buttons reject all binding changes without writing a partial draft', () => {
  const {plan,ref} = setup();
  moveButton(plan,camera,first,buttons,ref,0);
  for (const key of [camera,first]) {
    ref(key).fija=true;
    const before=JSON.stringify(plan);
    assert.equal(asignar(plan,camera,notices,ref),false);
    assert.equal(meterEnBarra(plan,second,camera,buttons,ref),false);
    assert.equal(routeFunction(plan,notices,camera,true,buttons,ref),false);
    assert.equal(routeFunction(plan,camera,notices,false,buttons,ref),false);
    assert.equal(JSON.stringify(plan),before);
    ref(key).fija=false;
  }
});

test('clearing the last slot keeps its address after reload and restores the same binding on reuse', () => {
  const {plan,ref,read} = setup();
  asignar(plan,camera,notices,ref);
  assert.equal(placeAt(plan,camera,first,95,buttons,ref),camera);
  assert.ok(emptySlot(plan,camera,buttons,ref));
  const result=read();assert.ok(result.ok);
  assert.equal(grid(result.valor.barras[0],0,true).slots,96);
  assert.equal(ref(camera).regla,'Oculto');
  assert.equal(placeAt(plan,camera,first,95,buttons,ref),camera);
  assert.deepEqual([ref(camera).funcion,ref(camera).slot,ref(camera).regla],[notices,95,'Base']);
});

test('replacing a legacy destination preserves its physical button and the trailing source gap', () => {
  const {plan,ref,read}=setup();
  plan.piezas[notices]={...caja(.2,.3),barra:second};
  placeAt(plan,camera,first,7,buttons,ref);
  const before=JSON.stringify(plan);
  assert.equal(placeAt(plan,camera,second,0,new Set([camera]),ref),false);
  assert.equal(placeAt(plan,camera,second,96,buttons,ref),false);
  assert.equal(JSON.stringify(plan),before);
  ref(second).fija=true;
  assert.equal(placeAt(plan,camera,second,0,buttons,ref),false);
  ref(second).fija=false;
  assert.equal(JSON.stringify(plan),before);
  assert.equal(placeAt(plan,camera,second,0,buttons,ref),notices);
  assert.deepEqual(ref(notices),{...caja(.2,.3),barra:second,funcion:camera});
  assert.equal(plan.barras[0].slots,8);
  assert.equal(ref(camera).barra,'');assert.ok(read().ok);
});

test('import refuses duplicate, fractional, out-of-range and orphan slots', () => {
  const {plan,read} = setup();
  plan.piezas[camera]={...caja(),barra:first,slot:0};
  for (const slot of [0,1.5,-1,96]) {
    plan.piezas[notices]={...caja(),barra:first,slot};
    assert.equal(read().ok,false);
  }
  plan.piezas[notices]={...caja(),slot:1};
  assert.equal(read().ok,false);
});
