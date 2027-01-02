// Exercise the real editor in isolation, without starting a world or reading a player's storage.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import { chromium } from 'playwright-core';
import { resolveChrome } from './e2e-chrome.mjs';

const browser=await chromium.launch({executablePath:resolveChrome()});
try {
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  page.setDefaultTimeout(3000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('requestfailed',request=>console.error(request.url(),request.failure()));
  await page.route('**/*',async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/')return route.fulfill({contentType:'text/html',body:`<!doctype html>
      <style>body>button{position:absolute;top:200px;width:50px;height:50px}</style>
      <button id="camara-abrir" title="Camera (P)" style="left:100px">A</button><button id="menu-abrir" style="left:300px">B</button>
      <button id="avisos-abrir" title="Notices (N)" style="left:700px">D<span class="insignia-n">7</span></button>
      <button id="foto-abrir" style="left:500px">C</button>`});
    if(!/^\/(apps|packages|features)\/[\w/-]+\.(ts|css)$/.test(path))return route.abort();
    const source=await readFile('.'+path,'utf8');
    const body=path.endsWith('.ts')?stripTypeScriptTypes(source):`document.head.appendChild(document.createElement('style')).textContent=${JSON.stringify(source)}`;
    await route.fulfill({contentType:'application/javascript',body});
  });
  await page.goto('http://editor.invalid/');
  const open=()=>page.evaluate(async()=>{
    const {abrirAutor}=await import('/apps/plaza/autor-pc.ts');
    window.orbit=[];
    abrirAutor({rumboPropio:()=>0,cam:{estado:()=>({yaw:0,pitch:0}),bloquear(){},previewOrbit(v){window.orbit.push(v)}}});
  });
  if(process.argv.includes('--preview')){
    const {checkPreview}=await import('./autor-preview-check.mjs');
    await checkPreview(page);
    assert.deepEqual(errors,[]);
  } else if(process.argv.includes('--oclusion')){
    const {checkOclusion}=await import('./autor-oclusion-check.mjs');
    await checkOclusion(page);
    assert.deepEqual(errors,[]);
  } else {
  await open();
  const piece=id=>page.locator(`[data-pieza="${id}"]`);
  const button=name=>page.getByRole('button',{name,exact:true}).click();
  const pos=async id=>Math.round((await piece(id).boundingBox()).x);
  const a='camara-abrir',b='menu-abrir',bar='barra-pc-1';
  if(process.argv.includes('--groups')){
    const c='foto-abrir';
    const select=(name,value)=>page.getByRole('combobox',{name,exact:true}).selectOption(value);
    const control=name=>page.getByRole('button',{name,exact:true});
    const xs=()=>Promise.all([a,b,c].map(pos));
    const count=()=>page.locator('.pieza[aria-pressed=true]').count();
    const draft=()=>page.evaluate(()=>JSON.parse(sessionStorage.getItem('numinia.autor.sesion.pc.v1')));
    await piece(a).click();await piece(b).click({modifiers:['Shift']});await button('Group selection');
    await piece(c).click({modifiers:['Shift']});await button('Group selection');
    assert.deepEqual((await draft()).grupos,{'Group 1':'Group 2'});
    await select('Select',c);await select('Select',a);assert.equal(await count(),3);
    await select('Selection level','Group 1');assert.equal(await count(),2);
    await piece(a).focus();await page.keyboard.press('Shift+ArrowRight');assert.deepEqual(await xs(),[110,310,500]);
    await button('Undo');assert.deepEqual(await xs(),[100,300,500]);
    // Keyboard only: focus stays on the control after the redraw.
    await select('Selection level','Group 2');await control('Align right').press('Enter');
    assert.deepEqual(await xs(),[100,100,100]);
    assert.equal(await page.evaluate(()=>document.activeElement.textContent),'Align right');
    await button('Undo');assert.deepEqual(await xs(),[100,300,500]);
    for(const name of ['Align bottom','Center horizontally','Center vertically'])assert.equal(await control(name).count(),1);
    await select('Selection level','Group 1');await button('Detach group');assert.equal((await draft()).grupos,undefined);
    await button('Undo');await select('Selection level','Group 2');await button('Ungroup');
    assert.deepEqual([(await draft()).grupos,(await draft()).piezas[a].grupo],[undefined,'Group 1']);
    await button('Undo');assert.deepEqual((await draft()).grupos,{'Group 1':'Group 2'});
    await button('Detach');assert.equal((await draft()).piezas[a].grupo,'Group 2');
    await button('Undo');await button('Exit');
    await page.evaluate(async()=>{(await import('/packages/feature/src/idioma.ts')).fijarIdioma('es',document)});
    await open();await select('Seleccionar',a);assert.equal(await count(),3);
    assert.equal(await page.getByRole('combobox',{name:'Nivel de selección',exact:true}).count(),1);
    assert.deepEqual(errors,[]);console.log('PASS nested groups, levels, align right by keyboard, detach, ungroup, undo, recovery, ES');
  }else if(process.argv.includes('--compare')){
    await button('Exit');
    await page.evaluate(()=>{
      const label=document.getElementById('foto-abrir');
      label.style.cssText+=';overflow:hidden;white-space:nowrap';
      label.textContent='Long label not to be copied';
      localStorage.setItem('numinia.ui.disposicion','unchanged');
    });
    await open();
    const number=async(name,value)=>{
      const field=page.getByRole('spinbutton',{name,exact:true});
      await field.fill(String(value));await field.press('Tab');
    };
    const select=(name,value)=>page.getByRole('combobox',{name,exact:true}).selectOption(value);
    const draft=()=>page.evaluate(()=>sessionStorage.getItem('numinia.autor.sesion.pc.v1'));
    await page.locator('summary',{hasText:'Simulate locally'}).click();
    await page.locator('[data-foco="Aviso"]').click();
    await select('Select',a);await number('X',300);
    const snapshot=await draft();await button('Compare');
    const plans=page.locator('#autor-planos');
    assert.doesNotMatch(await plans.innerText(),/Long label/);
    assert.equal(await plans.locator('[data-component="foto-abrir"][data-text-cut]').count(),2);
    const sizes=['900x600','1280x720','1440x900','1920x1080','2560x1440','3440x1440'];
    for(const size of sizes){
      await select('Resolution',size);
      const width=Number(size.split('x')[0]);
      const left=await plans.locator('[data-plano="1"][data-component="hud.avisos"]').evaluate(n=>parseFloat(n.style.left));
      assert.equal(Math.round(width*left/100),width/2-170);
    }
    await select('Resolution','1280x720');await number('UI scale (%)',150);
    await plans.locator('#autor-solapes button').first().click();
    assert.equal(await plans.locator('[data-edit]').count(),2);
    assert.match(await plans.innerText(),/75 × 75 px/);
    await plans.locator(`[data-edit="${a}"]`).click();
    assert.equal(await draft(),snapshot);
    assert.equal(await page.locator('[data-inspector] summary:focus').count(),1);
    await number('X',100);await button('Compare');
    assert.equal(await page.getByRole('spinbutton',{name:'UI scale (%)'}).inputValue(),'150');
    assert.match(await plans.locator('#autor-solapes strong').innerText(),/New overlaps: 0/);
    assert.equal(await plans.locator('#autor-solapes button',{hasText:'existing'}).count(),2);
    await plans.locator('[data-component="hud.avisos"]:not([data-plano])').click();
    await plans.locator('[data-edit="hud.avisos"]').click();
    await number('Width',32);await button('Compare');
    assert.equal(await plans.locator('[data-component="hud.avisos"][data-text-cut]').count(),1);
    await button('Back');await button('Undo');await button('Compare');
    assert.equal(await plans.locator('[data-component="hud.avisos"][data-text-cut]').count(),0);
    await button('Back');await select('Select',a);await number('X',1240);await button('Compare');
    const cut=plans.locator(`[data-plano="1"][data-component="${a}"][data-text-cut]`);
    await number('UI scale (%)',100);assert.equal(await cut.count(),0);
    await number('UI scale (%)',200);assert.equal(await cut.count(),1);
    assert.deepEqual(await page.evaluate(()=>({...localStorage})),{'numinia.ui.disposicion':'unchanged'});
    assert.deepEqual(errors,[]);console.log('PASS',sizes.length,'sample layouts, real button clipping, scaled overlap, inspect, correct, undo, unchanged preferences');
  }else if(process.argv.includes('--slots')){
    const notices='avisos-abrir';
    const select=(name,value)=>page.getByRole('combobox',{name,exact:true}).selectOption(value);
    await page.evaluate(()=>{
      window.actions=0;
      for(const button of document.querySelectorAll('body > button'))button.onclick=()=>window.actions++;
    });
    await button('New bar');await piece(a).click();await page.locator('.hueco[data-slot="2"]').click();
    const cell=await piece(a).boundingBox();
    assert.match(await piece(a).getAttribute('aria-label'),/Camera \(P\).*Slot 3/);
    await select('Other button',notices);await button('Swap');
    assert.deepEqual(await piece(a).boundingBox(),cell);
    assert.match(await piece(a).getAttribute('aria-label'),/Notices \(N\).*7 unread/);
    await page.evaluate(()=>{
      document.getElementById('avisos-abrir').disabled=true;
      document.getElementById('camara-abrir').dataset.estado='grabando';
    });
    assert.match(await piece(a).getAttribute('aria-label'),/Not usable now/);
    assert.equal(await piece(notices).getAttribute('data-indicator'),'●');
    await select('Button slot','0');assert.ok(await pos(a)<cell.x);
    await button('Undo');assert.deepEqual(await piece(a).boundingBox(),cell);
    await button('Exit');
    await page.evaluate(async()=>{(await import('/packages/feature/src/idioma.ts')).fijarIdioma('es',document)});
    await open();assert.match(await piece(a).getAttribute('aria-label'),/Hueco 3.*7 sin leer.*No utilizable/);
    await piece(a).click();await select('Hueco del botón','1');
    assert.equal(await piece(a).getAttribute('data-indicator'),'7');
    const grip=page.locator(`[data-funcion="${notices}"] .asa`);
    await grip.scrollIntoViewIfNeeded();
    const start=await grip.boundingBox(),end=await page.locator('.hueco[data-slot="2"]').boundingBox();
    await page.mouse.move(start.x+8,start.y+8);await page.mouse.down();
    await page.mouse.move(end.x+15,end.y+15,{steps:5});await page.mouse.up();
    assert.match(await piece(a).getAttribute('aria-label'),/Hueco 3/);
    await piece(a).click();await select('Otro botón',notices);await button('Transferir');
    assert.equal(await piece(a).count(),0);assert.equal(await page.locator('.hueco[data-slot="2"]').count(),1);
    await button('Deshacer');assert.match(await piece(a).getAttribute('aria-label'),/Hueco 3/);
    await button('Nueva barra');
    // Leave room for the second row and drop affordances, away from the first bar.
    const y=page.getByRole('spinbutton',{name:'Y',exact:true});
    await y.fill('320');await y.press('Tab');
    const second='barra-pc-2';
    await piece(a).focus();await page.keyboard.press('Enter');
    await select('Barra de destino',second);await select('Hueco de destino','5');
    await page.getByRole('button',{name:'Mover aquí',exact:true}).press('Enter');
    assert.equal(await piece(a).getAttribute('data-hueco-barra'),second);
    assert.equal(await piece(a).getAttribute('data-slot'),'5');
    await button('Vaciar hueco');
    const free=(id,index)=>page.locator(`.hueco[data-hueco-barra="${id}"][data-slot="${index}"]`);
    assert.equal(await free(second,5).count(),1);
    await button('Deshacer');await button('Rehacer');assert.equal(await free(second,5).count(),1);
    await button('Deshacer');
    const drag=async(from,to)=>{
      const source=await from.boundingBox(),target=await to.boundingBox();
      await page.mouse.move(source.x+12,source.y+12);await page.mouse.down();
      await page.mouse.move(target.x+12,target.y+12,{steps:6});await page.mouse.up();
    };
    await drag(piece(b),free(bar,1));
    assert.equal(await piece(b).getAttribute('data-slot'),'1');
    const position=await piece(b).boundingBox();
    await drag(piece(a),piece(b));
    assert.equal(await piece(b).getAttribute('data-binding'),notices);
    assert.deepEqual(await piece(b).boundingBox(),position);assert.equal(await free(second,5).count(),1);
    await button('Deshacer');assert.equal(await piece(a).getAttribute('data-slot'),'5');
    await piece(a).click();await select('Barra de destino',bar);await select('Hueco de destino','1');
    await page.getByRole('button',{name:'Sustituir función',exact:true}).press('Space');
    assert.equal(await piece(b).getAttribute('data-binding'),notices);
    assert.equal(await piece(a).count(),0);
    await button('Salir');await open();assert.equal(await free(second,5).count(),1);
    await button('Salir');assert.equal(await page.evaluate(()=>window.actions),0);
    assert.deepEqual(errors,[]);console.log('PASS ES/EN slots, swap, shortcuts, indicators, disabled state, undo, session recovery; no actions fired');
  }else{
  await piece(a).click();await piece(b).focus();await page.keyboard.press('Shift+Space');
  assert.equal(await page.locator('.pieza[aria-pressed=true]').count(),2);
  await button('Group selection');await page.keyboard.press('ArrowRight');await page.keyboard.press('Shift+ArrowRight');
  assert.deepEqual([await pos(a),await pos(b)],[111,311]);
  await button('Snap');await page.mouse.move(130,220);await page.mouse.down();await page.mouse.move(267,220);
  assert.equal(await page.locator('.guide-x').count(),1);await page.mouse.up();
  assert.deepEqual([await pos(a),await pos(b)],[250,450]);
  await button('Undo');assert.deepEqual([await pos(a),await pos(b)],[111,311]);
  await piece(a).click({modifiers:['Shift']});assert.equal(await page.locator('.pieza[aria-pressed=true]').count(),1);
  console.log('PASS selection, group, precise/fast keys, magnetic drag and undo');
  await button('New bar');
  const select=(name,value)=>page.locator('label').filter({hasText:name}).locator('select').selectOption(value);
  await select('Orientation','vertical');await select('Anchor','se');
  const check=async width=>{
    const box=await piece(bar).boundingBox();assert.deepEqual(box,{x:width-66,y:550,width:56,height:160});
  };
  await check(1280);await page.setViewportSize({width:1440,height:720});
  await page.waitForFunction(()=>document.querySelector('#autor-pc footer').textContent.startsWith('1440 × 720'));
  await check(1440);
  await button('Compare');await button('Back');await button('Exit');await open();await check(1440);
  await piece(bar).focus();await page.keyboard.press('Enter');await page.keyboard.press('ArrowLeft');
  assert.equal(await pos(bar),1373);await button('Undo');await check(1440);
  console.log('PASS vertical bar, resize, comparison, session recovery, release and undo');
  await button('Exit');
  await page.evaluate(async()=>{(await import('/packages/feature/src/idioma.ts')).fijarIdioma('es',document)});
  await open();await select('Seleccionar',bar);await select('Orientación','horizontal');
  assert.deepEqual(await piece(bar).boundingBox(),{x:1270,y:654,width:160,height:56});
  await select('Añadir o quitar',a);
  assert.equal(await page.locator('.pieza[aria-pressed=true]').count(),2);
  await button('Agrupar selección');await button('Desagrupar');
  assert.deepEqual(errors,[]);console.log('PASS Spanish controls, horizontal flow and list selection');
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.evaluate(()=>document.documentElement.classList.add('alto-contraste'));
  await page.locator('#autor-clean').click();
  assert.equal(await page.evaluate(()=>window.orbit.at(-1)),undefined);
  await page.keyboard.press('Escape');
  await select('Seleccionar',a);
  const setNumber=async(name,value)=>{
    const field=page.getByRole('spinbutton',{name,exact:true});
    await field.fill(String(value));await field.press('Tab');
  };
  await setNumber('X',1440);
  await button('Comparar');
  const status=page.locator('#autor-planos [role=status]');
  assert.match(await status.innerText(),/Controles fuera de pantalla/);
  assert.equal(await page.locator('#autor-planos input').first().evaluate(n=>getComputedStyle(n).backgroundColor),'rgb(0, 0, 0)');
  await setNumber('Escala de interfaz (%)',150);
  const sizes=['900x600','1280x720','1440x900','1920x1080','2560x1440','3440x1440'];
  for(const size of sizes){
    await select('Resolución',size);
    assert.equal(await page.locator('#autor-planos strong',{hasText:size.replace('x',' × ')+' · Centro libre'}).count(),2);
    assert.match(await status.innerText(),/Controles fuera de pantalla/);
  }
  console.log('PASS projected sizes at 150%',sizes.length);
  await button('Volver');await button('Mostrar y centrar');assert.equal(await pos(a),695);
  await button('Deshacer');assert.equal(await pos(a),1440);
  await select('Visibilidad','Chat');await button('Comparar');
  assert.doesNotMatch(await status.innerText(),/Controles fuera de pantalla/);
  await button('Volver');
  await select('Visibilidad','Oculto');await button('Comparar');
  assert.match(await status.innerText(),/Controles ocultos/);
  await button('Volver');await button('Mostrar y centrar');assert.equal(await pos(a),695);
  console.log('PASS reduced motion, contrast style, scale, offscreen and hidden controls, recovery and undo');
  await page.locator('summary',{hasText:'Simular localmente'}).click();
  await page.locator('[data-foco="Aviso"]').click();
  await select('Seleccionar','hud.avisos');await setNumber('Ancho',32);
  await button('Comparar');
  assert.match(await status.innerText(),/Borrador · Texto de muestra cortado/);
  assert.doesNotMatch(await status.innerText(),/Original · Texto de muestra cortado/);
  assert.deepEqual(errors,[]);console.log('PASS isolated sample text clipping in draft only');
  }
  }
} finally {await browser.close()}
