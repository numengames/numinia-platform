import { test } from 'node:test';
import assert from 'node:assert/strict';
import { caja, leer, nuevo, type Barra } from '../apps/plaza/autor-modelo.ts';
import { barLayout, grid } from '../apps/plaza/autor-layout.ts';

const bar={id:'barra-pc-1',nombre:'Actions',columnas:3,hueco:44,espacio:8};
function draft(options:Partial<Barra>){
  const plan=nuevo('Desktop');
  plan.barras.push({...bar,...options});plan.piezas[bar.id]=caja(.2,.3);
  return plan;
}

test('individual sides and independent gaps reserve tracks even for hidden buttons',()=>{
  const plan=draft({minLines:2,rowGap:12,columnas:2});
  plan.piezas.a={...caja(),barra:bar.id,buttonSize:72,slot:0,regla:'Oculto'};
  plan.piezas.b={...caja(),barra:bar.id,buttonSize:32,slot:1};
  const ids=new Set(['a','b']);
  const read=()=>leer(JSON.stringify(plan),ids,ids);
  assert.deepEqual(read(),{ok:true,valor:plan});
  const {layout,boxes}=barLayout(plan,plan.barras[0],ids,1280,720,true);
  assert.deepEqual([layout.w,layout.h,layout.rows,layout.columns],[136,140,2,2]);
  assert.deepEqual(layout.cell(1),{x:92,y:26});
  assert.deepEqual(layout.cell(2),{x:20,y:90});
  assert.equal(boxes.get('b')?.w,32);
  for(const size of [31,97,36.5]){plan.piezas.a.buttonSize=size;assert.equal(read().ok,false)}
  for(const invalid of [{rowGap:-1},{rowGap:41},{minLines:33},{minLines:0},{minLines:1.2}]){
    assert.equal(leer(JSON.stringify(draft(invalid)),ids,ids).ok,false);
  }
});
test('anchored sparse bars reflow and return without editing the saved wrap or slot',()=>{
  const ids=new Set(['last']);
  for(const vertical of [false,true]){
    const plan=draft({vertical,columnas:24,anchor:'se',margin:17,rowGap:4});
    plan.piezas.last={...caja(),barra:bar.id,slot:23,buttonSize:64};
    const saved=JSON.stringify(plan);
    for(const [w,h,zoom] of [[2560,1440,1],[900,600,1.5],[1280,720,1],[1440,900,1],[1920,1080,1],[3440,1440,1]]){
      const {layout,boxes}=barLayout(plan,plan.barras[0],ids,w,h,true,zoom);
      const frame=boxes.get(bar.id)!,last=boxes.get('last')!;
      assert.equal(last.slot,23);
      assert.ok(Math.abs(frame.x*w+frame.w*zoom-w+17)<1e-6);
      assert.ok(Math.abs(frame.y*h+frame.h*zoom-h+17)<1e-6);
      assert.ok(last.x*w+last.w*zoom<=w-17&&last.y*h+last.h*zoom<=h-17);
      if(w===900)assert.ok((vertical?layout.rows:layout.columns)<24);
      if(w>=2560)assert.equal(vertical?layout.rows:layout.columns,24);
      assert.equal(JSON.stringify(plan),saved);
    }
  }
});
test('free bars keep their flow and a full editor grid has no phantom drop row',()=>{
  const full=grid({...bar,columnas:24},96,false,[],900,600);
  assert.deepEqual([full.columns,full.rows,full.slots],[24,4,96]);
  const vertical=grid({...bar,vertical:true,minLines:2,rowGap:0},1,true);
  assert.deepEqual([vertical.rows,vertical.columns,vertical.slots],[3,2,6]);
  assert.deepEqual(vertical.cell(1),{x:6,y:50});
});
