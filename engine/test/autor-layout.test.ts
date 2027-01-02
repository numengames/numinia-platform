import { test } from 'node:test';
import assert from 'node:assert/strict';
import { caja, leer, nuevo } from '../apps/plaza/autor-modelo.ts';
import { grid, origin, shift } from '../apps/plaza/autor-layout.ts';
import { freeCenter, target } from '../apps/plaza/autor-access.ts';

test('central coverage clips and merges nested and overlapping frames',()=>{
  const left={x:0,y:0,w:50,h:100};
  assert.equal(freeCenter([],100,100),100);
  assert.equal(freeCenter([left,left,{x:40,y:25,w:20,h:25}],100,100),40);
  assert.equal(freeCenter([left,{...left,x:50}],100,100),0);
});

test('pointer warnings distinguish missing, thin and usable visible areas',()=>{
  const box={x:100,y:0,w:44,h:44};
  assert.equal(target(box,100,100),'outside');
  assert.equal(target({...box,x:77},100,100),'small');
  assert.equal(target({...box,x:76},100,100),'ok');
});

const bar={id:'barra-pc-1',nombre:'Actions',columnas:3,hueco:44,espacio:8};
function draft(options:object){
  const layout=nuevo('Desktop');
  layout.barras.push({...bar,...options});layout.piezas[bar.id]=caja(.2,.3);
  return layout;
}
const parse=(options:object)=>leer(JSON.stringify(draft(options)),new Set(),new Set());

test('legacy drafts round-trip without adding fields',()=>{
  assert.deepEqual(parse({}),{ok:true,valor:draft({})});
  assert.deepEqual(grid(bar,3,false).cell(3),{x:6,y:58});
  assert.equal(grid(bar,3,true).slots,3);
});
test('optional fields are bounded, strict and round-trip',()=>{
  const options={anchor:'ne',margin:20,vertical:true,slots:8};
  assert.deepEqual(parse(options),{ok:true,valor:draft(options)});
  for(const invalid of [{margin:-1},{margin:201},{vertical:1},{slots:97},{slots:null},{slots:1.2},{anchor:'bad'},{extra:true}])assert.equal(parse(invalid).ok,false);
});
test('column-first wrapping preserves occupied cells and a drop target',()=>{
  const g=grid({...bar,vertical:true,slots:2},6,false);
  assert.deepEqual(g.cell(1),{x:6,y:58});assert.deepEqual(g.cell(3),{x:58,y:6});
  assert.ok(g.slots>6);assert.equal(grid({...bar,slots:8},1,true).slots,8);
});
test('anchors track available space and clamp oversized bars',()=>{
  const c=caja(.5,.2,56,160);
  assert.deepEqual(origin({...bar,anchor:'se'},c,1280,720),{x:1214,y:550});
  assert.deepEqual(origin({...bar,anchor:'n',margin:30},c,1440,720),{x:692,y:30});
  assert.deepEqual(origin({...bar,anchor:'se'},c,40,120),{x:0,y:0});
});
test('groups snap together, respect scale and retain fine steps',()=>{
  const group=[caja(.1,.2),{...caja(.4,.2,50),escala:2}];
  assert.equal(shift(group,[],'x',1000,900,20,false).move,500);
  assert.deepEqual(shift(group,[],'x',1000,-76,20,true),{move:-80,line:20});
  assert.equal(shift(group,[],'x',1000,1,20,false).move,1);
  assert.deepEqual(shift(group,[caja(.7,.3)],'x',1000,198,20,true),{move:200,line:500});
  assert.deepEqual(shift(group,[caja(.75,.3)],'x',1000,248,20,true),{move:250,line:750});
});
